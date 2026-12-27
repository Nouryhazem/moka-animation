/// <reference types="@cloudflare/workers-types" />

export interface AccessAuthEnv {
  CF_ACCESS_TEAM_DOMAIN?: string;
  CF_ACCESS_AUD?: string;
  ADMIN_ALLOWED_EMAILS?: string;
}

export type AccessAuthResult =
  | { ok: true; email: string }
  | {
      ok: false;
      status: 401 | 403 | 503;
      configured: boolean;
      error: string;
      missingVars?: string[];
    };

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

function stripQuotesAndTrim(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function isDisallowedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal')
  ) {
    return true;
  }
  // Reject IPv4 or bracketed IPv6 literals
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(lower) || lower.startsWith('[')) {
    return true;
  }
  return false;
}

function normalizeTeamDomain(raw?: string): string | null {
  const cleaned = stripQuotesAndTrim(raw).replace(/\/+$/, '');
  if (!cleaned) return null;

  const hasScheme = /^https?:\/\//i.test(cleaned);
  let candidate = cleaned;
  if (!hasScheme && !cleaned.includes('.') && !cleaned.includes('/')) {
    // Allow short Zero Trust team name (e.g. "moka" -> "https://moka.cloudflareaccess.com")
    candidate = `https://${cleaned}.cloudflareaccess.com`;
  } else if (!hasScheme) {
    candidate = `https://${cleaned}`;
  } else {
    candidate = cleaned.replace(/^http:\/\//i, 'https://');
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || !parsed.hostname || isDisallowedHostname(parsed.hostname)) {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function parseAudiences(raw?: string): string[] {
  const trimmed = (raw || '').trim();
  const unwrapped =
    trimmed.includes(',') ? trimmed : stripQuotesAndTrim(trimmed);
  return unwrapped
    .split(',')
    .map((entry) => stripQuotesAndTrim(entry))
    .filter(Boolean);
}

function parseAllowedEmails(raw?: string): string[] {
  const trimmed = (raw || '').trim();
  const unwrapped =
    trimmed.includes(',') ? trimmed : stripQuotesAndTrim(trimmed);
  return unwrapped
    .split(',')
    .map((entry) => stripQuotesAndTrim(entry).toLowerCase())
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
      if (value) {
        try {
          return decodeURIComponent(value);
        } catch {
          return value;
        }
      }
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
    throw new Error(`Failed to fetch Cloudflare Access JWKS (${res.status}) from ${issuer}`);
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
  const rawTeam = stripQuotesAndTrim(env.CF_ACCESS_TEAM_DOMAIN);
  const issuer = normalizeTeamDomain(rawTeam);
  const audiences = parseAudiences(env.CF_ACCESS_AUD);
  const allowedEmails = parseAllowedEmails(env.ADMIN_ALLOWED_EMAILS);

  const missingVars: string[] = [];
  if (!issuer) missingVars.push('CF_ACCESS_TEAM_DOMAIN');
  if (audiences.length === 0) missingVars.push('CF_ACCESS_AUD');
  if (allowedEmails.length === 0) missingVars.push('ADMIN_ALLOWED_EMAILS');

  // Fail closed when Cloudflare Access environment configuration is incomplete
  if (missingVars.length > 0 || !issuer) {
    const invalidTeamNote =
      rawTeam && !issuer
        ? ' (CF_ACCESS_TEAM_DOMAIN must be your Zero Trust team domain, e.g. your-team.cloudflareaccess.com)'
        : '';
    return {
      ok: false,
      status: 503,
      configured: false,
      missingVars,
      error: `Administration requires Cloudflare Worker variables: ${missingVars.join(', ')}.${invalidTeamNote}`,
    };
  }

  const token = extractAccessToken(request);
  if (!token) {
    return {
      ok: false,
      status: 401,
      configured: true,
      error:
        'No Cloudflare Access session token was found on this request. Protect /admin* and /api/admin* with a Cloudflare Zero Trust Access application and sign in.',
    };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return {
      ok: false,
      status: 401,
      configured: true,
      error: 'Malformed Cloudflare Access authentication token.',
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

    let keys: JwkKey[];
    try {
      keys = await getAccessJwks(issuer, false);
    } catch {
      return {
        ok: false,
        status: 503,
        configured: true,
        error: `Unable to reach Cloudflare Access signing keys for ${issuer}. Verify CF_ACCESS_TEAM_DOMAIN in Worker settings.`,
      };
    }

    let matchingKey = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');

    if (!matchingKey) {
      try {
        keys = await getAccessJwks(issuer, true);
        matchingKey = keys.find((k) => k.kid === header.kid && k.kty === 'RSA');
      } catch {
        return {
          ok: false,
          status: 503,
          configured: true,
          error: `Unable to refresh Cloudflare Access signing keys for ${issuer}.`,
        };
      }
    }

    if (!matchingKey) {
      return { ok: false, status: 401, configured: true, error: 'Access signing key not found. Sign in again to refresh your session.' };
    }

    const signatureBytes = base64UrlToUint8Array(rawSignature);
    const validSig = await verifyRs256Signature(`${rawHeader}.${rawPayload}`, signatureBytes, matchingKey);
    if (!validSig) {
      return { ok: false, status: 401, configured: true, error: 'Invalid Access token signature. Verify CF_ACCESS_TEAM_DOMAIN matches your Access application.' };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || nowSec >= payload.exp) {
      return { ok: false, status: 401, configured: true, error: 'Your Cloudflare Access session has expired. Reload to sign in again.' };
    }
    if (typeof payload.nbf === 'number' && nowSec + 30 < payload.nbf) {
      return { ok: false, status: 401, configured: true, error: 'Authentication token is not yet active.' };
    }

    const tokenIssuer = (payload.iss || '').replace(/\/+$/, '');
    if (tokenIssuer !== issuer) {
      return {
        ok: false,
        status: 401,
        configured: true,
        error: `CF_ACCESS_TEAM_DOMAIN (${issuer}) does not match the token issuer (${tokenIssuer || 'unknown'}).`,
      };
    }

    const audList = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
    const hasMatchingAud = audList.some((aud) => audiences.includes(aud));
    if (!hasMatchingAud) {
      return {
        ok: false,
        status: 401,
        configured: true,
        error: 'CF_ACCESS_AUD does not match the Cloudflare Access Application Audience (AUD) tag.',
      };
    }

    const email = (payload.email || '').trim().toLowerCase();
    if (!email || !allowedEmails.includes(email)) {
      return {
        ok: false,
        status: 403,
        configured: true,
        error: email
          ? `Signed in as ${email}, which is not listed in ADMIN_ALLOWED_EMAILS.`
          : 'Your Access token did not include an authorized user email.',
      };
    }

    return { ok: true, email };
  } catch {
    return {
      ok: false,
      status: 401,
      configured: true,
      error: 'Authentication verification failed. Reload to sign in again.',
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
