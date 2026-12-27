/// <reference types="@cloudflare/workers-types" />

export interface AccessAuthEnv {
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_ALLOWED_EMAILS?: string;
}

export type AccessAuthResult =
  | { ok: true; email: string }
  | { ok: false; status: 401 | 403 | 503; configured: boolean; error: string };

interface JwkKey extends JsonWebKey {
  kid?: string;
  kty?: string;
  alg?: string;
  use?: string;
}

interface JwksCache {
  issuer: string;
  keys: JwkKey[];
  fetchedAt: number;
}

const JWKS_CACHE_TTL_MS = 60 * 60 * 1000;
let jwksCache: JwksCache | null = null;

function normalizeTeamDomain(raw?: string): string | null {
  const value = (raw || '').trim().replace(/\/+$/, '');
  if (!value) return null;
  const withScheme = value.startsWith('https://') ? value : `https://${value.replace(/^http:\/\//, '')}`;
  try {
    const parsed = new URL(withScheme);
    if (parsed.protocol !== 'https:' || !parsed.hostname.endsWith('.cloudflareaccess.com')) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function parseAllowedEmails(raw?: string): string[] {
  return (raw || '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeJwtSegment<T>(segment: string): T {
  const bytes = base64UrlToUint8Array(segment);
  const json = new TextDecoder().decode(bytes);
  return JSON.parse(json) as T;
}

function extractAccessToken(request: Request): string | null {
  const headerToken = request.headers.get('Cf-Access-Jwt-Assertion');
  if (headerToken && headerToken.trim()) {
    return headerToken.trim();
  }

  const cookieHeader = request.headers.get('Cookie');
  if (!cookieHeader) return null;

  for (const part of cookieHeader.split(';')) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const name = part.slice(0, eqIndex).trim();
    if (name === 'CF_Authorization') {
      const value = part.slice(eqIndex + 1).trim();
      if (value) return decodeURIComponent(value);
    }
  }

  return null;
}

async function getAccessJwks(issuer: string, forceRefresh = false): Promise<JwkKey[]> {
  const now = Date.now();
  if (!forceRefresh && jwksCache && jwksCache.issuer === issuer && now - jwksCache.fetchedAt < JWKS_CACHE_TTL_MS) {
    return jwksCache.keys;
  }

  const certsUrl = `${issuer}/cdn-cgi/access/certs`;
  const res = await fetch(certsUrl, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch Cloudflare Access JWKS (${res.status})`);
  }

  const data = (await res.json()) as { keys?: JwkKey[] };
  if (!data || !Array.isArray(data.keys)) {
    throw new Error('Invalid JWKS payload from Cloudflare Access');
  }

  jwksCache = {
    issuer,
    keys: data.keys,
    fetchedAt: now,
  };
  return data.keys;
}

async function verifyRs256Signature(
  signingInput: string,
  signatureBytes: Uint8Array,
  jwk: JwkKey
): Promise<boolean> {
  const key = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify']
  );

  const inputBytes = new TextEncoder().encode(signingInput);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signatureBytes, inputBytes);
}

export async function authenticateCloudflareAccess(
  request: Request,
  env: AccessAuthEnv
): Promise<AccessAuthResult> {
  const issuer = normalizeTeamDomain(env.CF_ACCESS_TEAM_DOMAIN);
  const audience = (env.CF_ACCESS_AUD || '').trim();
  const allowedEmails = parseAllowedEmails(env.ADMIN_ALLOWED_EMAILS);

  // Fail closed when Cloudflare Access environment configuration is incomplete
  if (!issuer || !audience || allowedEmails.length === 0) {
    return {
      ok: false,
      status: 503,
      configured: false,
      error: 'Administration is disabled until Cloudflare Access (CF_ACCESS_TEAM_DOMAIN, CF_ACCESS_AUD, ADMIN_ALLOWED_EMAILS) is configured.',
    };
  }

  const token = extractAccessToken(request);
  if (!token) {
    return {
      ok: false,
      status: 401,
      configured: true,
      error: 'Cloudflare Access authentication token is required.',
    };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return {
      ok: false,
      status: 401,
      configured: true,
      error: 'Malformed authentication token.',
    };
  }

  try {
    const [rawHeader, rawPayload, rawSignature] = parts;
    const header = decodeJwtSegment<{ alg?: string; kid?: string }>(rawHeader);
    const payload = decodeJwtSegment<{
      iss?: string;
      aud?: string | string[];
      exp?: number;
      nbf?: number;
      email?: string;
      type?: string;
    }>(rawPayload);

    if (header.alg !== 'RS256' || !header.kid) {
      return { ok: false, status: 401, configured: true, error: 'Unsupported token algorithm.' };
    }

    let keys = await getAccessJwks(issuer, false);
    let matchingKey = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');

    if (!matchingKey) {
      keys = await getAccessJwks(issuer, true);
      matchingKey = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
    }

    if (!matchingKey) {
      return { ok: false, status: 401, configured: true, error: 'Signing key not found.' };
    }

    const signatureBytes = base64UrlToUint8Array(rawSignature);
    const validSig = await verifyRs256Signature(`${rawHeader}.${rawPayload}`, signatureBytes, matchingKey);
    if (!validSig) {
      return { ok: false, status: 401, configured: true, error: 'Invalid token signature.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || nowSec >= payload.exp) {
      return { ok: false, status: 401, configured: true, error: 'Authentication token has expired.' };
    }
    if (typeof payload.nbf === 'number' && nowSec + 30 < payload.nbf) {
      return { ok: false, status: 401, configured: true, error: 'Authentication token is not yet active.' };
    }

    const tokenIssuer = (payload.iss || '').replace(/\/+$/, '');
    if (tokenIssuer !== issuer) {
      return { ok: false, status: 401, configured: true, error: 'Token issuer mismatch.' };
    }

    const audList = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    if (!audList.includes(audience)) {
      return { ok: false, status: 401, configured: true, error: 'Token audience mismatch.' };
    }

    const email = (payload.email || '').trim().toLowerCase();
    if (!email || !allowedEmails.includes(email)) {
      return {
        ok: false,
        status: 403,
        configured: true,
        error: 'Your identity is not authorized to administer this studio.',
      };
    }

    return { ok: true, email };
  } catch {
    return {
      ok: false,
      status: 401,
      configured: true,
      error: 'Authentication verification failed.',
    };
  }
}

export function verifySameOriginCsrf(request: Request, url: URL): boolean {
  const csrfHeader = request.headers.get('X-Requested-With');
  if (csrfHeader !== 'MokaAdmin') {
    return false;
  }

  const origin = request.headers.get('Origin');
  if (origin) {
    return origin === url.origin;
  }

  const referer = request.headers.get('Referer');
  if (referer) {
    try {
      return new URL(referer).origin === url.origin;
    } catch {
      return false;
    }
  }

  return false;
}
