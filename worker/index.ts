/// <reference types="@cloudflare/workers-types" />

import {
  buildAdminMediaItems,
  buildMediaInventory,
  DEFAULT_R2_MEDIA_URL,
  getLogicalProjectIdFromKey,
  isSupportedImage,
  type MediaFileEntry,
} from '../src/media/catalog';
import {
  METADATA_OBJECT_KEY,
  validateManagedKey,
  validateMetadataUpdatePayload,
  validateUploadForSection,
} from '../src/media/validation';
import type { ProjectMetadataRecord, ProjectsMetadataStore } from '../src/types';
import {
  authenticateCloudflareAccess,
  verifySameOriginCsrf,
  type AccessAuthEnv,
} from './auth';

export interface Env extends AccessAuthEnv {
  MOKA_BUCKET: R2Bucket;
  ASSETS: Fetcher;
  R2_PUBLIC_URL?: string;
}

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
};

const ADMIN_NOINDEX_HEADERS = {
  'Cache-Control': 'no-store, private',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};

function jsonResponse(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...JSON_HEADERS,
      ...extraHeaders,
    },
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function adminDeniedHtml(
  status: number,
  title: string,
  detail: string,
  options?: { missingVars?: string[] }
): Response {
  const missingList = options?.missingVars?.length
    ? `<div class="box">
        <div class="box-title">Required Worker Variables / Secrets</div>
        <ul>${options.missingVars.map((name) => `<li><code>${escapeHtml(name)}</code></li>`).join('')}</ul>
        <p class="hint">Set these in Cloudflare Dashboard → Workers &amp; Pages → <strong>moka-animation</strong> → Settings → Variables and Secrets, and protect <code>/admin*</code> and <code>/api/admin*</code> with a Cloudflare Zero Trust Self-Hosted Access application.</p>
      </div>`
    : '';

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>${escapeHtml(title)} | Moka Studio</title>
  <style>
    body { margin:0; min-height:100vh; display:grid; place-items:center; background:#07050d; color:#f4f3f6; font-family:system-ui,-apple-system,sans-serif; padding:24px; }
    .card { max-width:540px; width:100%; border:1px solid rgba(255,255,255,0.12); border-radius:20px; padding:32px; background:rgba(255,255,255,0.03); }
    .tag { font-size:11px; letter-spacing:0.3em; text-transform:uppercase; color:#a78bfa; margin-bottom:12px; }
    h1 { font-size:22px; font-weight:500; margin:0 0 12px; }
    p { font-size:14px; line-height:1.6; color:rgba(244,243,246,0.72); margin:0 0 20px; }
    .box { border:1px solid rgba(167,139,250,0.25); background:rgba(139,92,246,0.08); border-radius:14px; padding:14px 16px; margin:0 0 20px; }
    .box-title { font-size:11px; text-transform:uppercase; letter-spacing:0.2em; color:#c4b5fd; margin-bottom:8px; }
    ul { margin:0 0 10px 18px; padding:0; font-size:13px; color:#f4f3f6; }
    li { margin-bottom:4px; }
    code { font-family:ui-monospace,SFMono-Regular,Menlo,monospace; background:rgba(255,255,255,0.08); padding:2px 6px; border-radius:6px; font-size:12px; }
    .hint { font-size:12px; color:rgba(244,243,246,0.68); margin:0; }
    .actions { display:flex; flex-wrap:wrap; gap:10px; }
    a { color:#f4f3f6; font-size:12px; letter-spacing:0.18em; text-transform:uppercase; text-decoration:none; border:1px solid rgba(255,255,255,0.2); padding:10px 18px; border-radius:999px; display:inline-block; }
    a.primary { background:rgba(139,92,246,0.22); border-color:rgba(167,139,250,0.45); color:#ede9fe; }
  </style>
</head>
<body>
  <div class="card">
    <div class="tag">Moka Studio Admin</div>
    <h1>${escapeHtml(title)}</h1>
    <p>${escapeHtml(detail)}</p>
    ${missingList}
    <div class="actions">
      <a class="primary" href="/admin">Retry Admin</a>
      <a href="/">Return to Portfolio</a>
    </div>
  </div>
</body>
</html>`;

  return new Response(html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      ...ADMIN_NOINDEX_HEADERS,
    },
  });
}

async function listAllR2Objects(bucket: R2Bucket, includeZeroByte = false): Promise<MediaFileEntry[]> {
  const entries: MediaFileEntry[] = [];
  let cursor: string | undefined;

  do {
    const listed = await bucket.list(
      cursor ? { cursor, limit: 1000 } : { limit: 1000 }
    );

    for (const obj of listed.objects) {
      if (!obj.key || obj.key.endsWith('/') || obj.key === METADATA_OBJECT_KEY) {
        continue;
      }
      const isZeroByte = typeof obj.size === 'number' && obj.size <= 0;
      if (isZeroByte && !includeZeroByte) {
        continue;
      }

      const uploadedIso =
        obj.uploaded instanceof Date
          ? obj.uploaded.toISOString()
          : typeof obj.uploaded === 'string'
            ? obj.uploaded
            : undefined;

      entries.push({
        key: obj.key,
        size: typeof obj.size === 'number' ? obj.size : 0,
        uploaded: uploadedIso,
        etag: obj.httpEtag || obj.etag,
      });
    }

    cursor = listed.truncated ? listed.cursor : undefined;
  } while (cursor);

  return entries;
}

function emptyMetadataStore(): ProjectsMetadataStore {
  return {
    version: 1,
    updatedAt: '',
    projects: {},
  };
}

async function readProjectsMetadata(bucket: R2Bucket): Promise<{
  store: ProjectsMetadataStore;
  rawEtag: string | null;
  httpEtag: string | null;
  exists: boolean;
}> {
  try {
    const obj = await bucket.get(METADATA_OBJECT_KEY);
    if (!obj) {
      return { store: emptyMetadataStore(), rawEtag: null, httpEtag: null, exists: false };
    }
    const text = await obj.text();
    const parsed = JSON.parse(text) as Partial<ProjectsMetadataStore> | null;
    const projects =
      parsed && parsed.projects && typeof parsed.projects === 'object' && !Array.isArray(parsed.projects)
        ? parsed.projects
        : {};
    return {
      store: {
        version: 1,
        updatedAt: typeof parsed?.updatedAt === 'string' ? parsed.updatedAt : '',
        projects: projects as Record<string, ProjectMetadataRecord>,
      },
      rawEtag: obj.etag,
      httpEtag: obj.httpEtag || obj.etag,
      exists: true,
    };
  } catch {
    return { store: emptyMetadataStore(), rawEtag: null, httpEtag: null, exists: false };
  }
}

async function writeProjectsMetadata(
  bucket: R2Bucket,
  projects: Record<string, ProjectMetadataRecord>,
  current: { rawEtag: string | null; exists: boolean }
): Promise<{ ok: true; httpEtag: string } | { ok: false; conflict: boolean }> {
  const nextStore: ProjectsMetadataStore = {
    version: 1,
    updatedAt: new Date().toISOString(),
    projects,
  };

  const onlyIf: R2Conditional =
    current.exists && current.rawEtag
      ? { etagMatches: current.rawEtag }
      : { etagDoesNotMatch: '*' };

  const putRes = await bucket.put(METADATA_OBJECT_KEY, JSON.stringify(nextStore, null, 2), {
    onlyIf,
    httpMetadata: {
      contentType: 'application/json; charset=utf-8',
      cacheControl: 'no-cache, must-revalidate',
    },
  });

  if (!putRes) {
    return { ok: false, conflict: true };
  }

  return { ok: true, httpEtag: putRes.httpEtag || putRes.etag };
}

async function computeWeakETag(
  entries: MediaFileEntry[],
  mediaBaseUrl: string,
  metadataEtag: string | null
): Promise<string> {
  const fingerprint =
    mediaBaseUrl +
    '|meta:' +
    (metadataEtag || '') +
    '|' +
    entries.map((e) => `${e.key}:${e.size}:${e.etag || ''}:${e.uploaded || ''}`).join(';');
  const data = new TextEncoder().encode(fingerprint);
  const digest = await crypto.subtle.digest('SHA-256', data);
  const hashHex = Array.from(new Uint8Array(digest).slice(0, 12))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `W/"${hashHex}"`;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    try {
      const url = new URL(request.url);

    // 1. Public Health Endpoint
    if (url.pathname === '/api/health') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse({ error: 'Method Not Allowed' }, 405, { Allow: 'GET, HEAD' });
      }
      return jsonResponse({
        status: 'ok',
        runtime: 'cloudflare-worker',
        bucketBound: Boolean(env.MOKA_BUCKET),
      });
    }

    // 2. Public Read-Only Media Inventory API
    if (url.pathname === '/api/media') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return jsonResponse({ error: 'Method Not Allowed' }, 405, { Allow: 'GET, HEAD' });
      }

      if (!env.MOKA_BUCKET) {
        return jsonResponse({ error: 'R2 bucket binding MOKA_BUCKET is not configured' }, 500);
      }

      try {
        const mediaBaseUrl = env.R2_PUBLIC_URL || DEFAULT_R2_MEDIA_URL;
        const [entries, metaState] = await Promise.all([
          listAllR2Objects(env.MOKA_BUCKET, false),
          readProjectsMetadata(env.MOKA_BUCKET),
        ]);
        const bypassCache = url.searchParams.has('refresh');
        const etag = await computeWeakETag(entries, mediaBaseUrl, metaState.httpEtag);
        const cacheHeaders = {
          'Cache-Control': bypassCache ? 'no-store' : 'no-cache, must-revalidate',
          ETag: etag,
        };

        const ifNoneMatch = request.headers.get('If-None-Match');
        if (!bypassCache && ifNoneMatch && ifNoneMatch === etag) {
          return new Response(null, { status: 304, headers: cacheHeaders });
        }

        if (request.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: { ...JSON_HEADERS, ...cacheHeaders },
          });
        }

        const inventory = buildMediaInventory(entries, {
          mediaBaseUrl,
          source: 'r2',
          fallbackOnEmpty: false,
          metadataStore: metaState.store,
        });

        return jsonResponse(inventory, 200, cacheHeaders);
      } catch (error) {
        console.error('Failed to list R2 media objects:', error);
        return jsonResponse({ error: 'Failed to retrieve media inventory' }, 500);
      }
    }

    // 3. Protected Admin HTML Routes (/admin and /admin/*)
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
      const auth = await authenticateCloudflareAccess(request, env);
      if ('error' in auth) {
        const title =
          auth.status === 503
            ? 'Administration Setup Required'
            : auth.status === 403
              ? 'Access Denied'
              : 'Authentication Required';
        return adminDeniedHtml(auth.status, title, auth.error, {
          missingVars: auth.missingVars,
        });
      }

      if (!env.ASSETS) {
        return adminDeniedHtml(
          500,
          'Static Assets Unavailable',
          'The Worker ASSETS binding is not available. Rebuild and deploy with Vite static assets enabled.'
        );
      }

      const assetUrl = new URL('/', url.origin);
      const assetResp = await env.ASSETS.fetch(new Request(assetUrl.toString(), { method: 'GET' }));
      if (!assetResp.ok) {
        return adminDeniedHtml(
          500,
          'Admin Shell Unavailable',
          `Static assets returned HTTP ${assetResp.status}. Redeploy the production build (npm run build) to restore /admin.`
        );
      }

      const headers = new Headers(assetResp.headers);
      headers.set('Cache-Control', 'no-store, private');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      return new Response(request.method === 'HEAD' ? null : assetResp.body, {
        status: assetResp.status,
        headers,
      });
    }

    // 4. Protected Admin API Routes (/api/admin/*)
    if (url.pathname.startsWith('/api/admin')) {
      const auth = await authenticateCloudflareAccess(request, env);
      if ('error' in auth) {
        return jsonResponse(
          {
            error: auth.error,
            configured: auth.configured,
            authenticated: false,
            missingVars: auth.missingVars,
          },
          auth.status,
          ADMIN_NOINDEX_HEADERS
        );
      }

      if (!env.MOKA_BUCKET) {
        return jsonResponse(
          { error: 'R2 bucket binding MOKA_BUCKET is not configured' },
          500,
          ADMIN_NOINDEX_HEADERS
        );
      }

      if (url.pathname === '/api/admin/session') {
        if (request.method !== 'GET') {
          return jsonResponse({ error: 'Method Not Allowed' }, 405, { ...ADMIN_NOINDEX_HEADERS, Allow: 'GET' });
        }
        return jsonResponse(
          {
            authenticated: true,
            configured: true,
            mode: 'r2',
            userEmail: auth.email,
          },
          200,
          ADMIN_NOINDEX_HEADERS
        );
      }

      // Admin persistent project metadata endpoint
      if (url.pathname === '/api/admin/metadata') {
        if (request.method === 'GET') {
          const metaState = await readProjectsMetadata(env.MOKA_BUCKET);
          return jsonResponse(
            {
              store: metaState.store,
              metadataEtag: metaState.httpEtag || '',
            },
            200,
            ADMIN_NOINDEX_HEADERS
          );
        }

        if (request.method === 'PUT') {
          if (!verifySameOriginCsrf(request, url)) {
            return jsonResponse({ error: 'Invalid CSRF origin or header' }, 403, ADMIN_NOINDEX_HEADERS);
          }

          let body: { expectedEtag?: unknown; [key: string]: unknown };
          try {
            body = (await request.json()) as { expectedEtag?: unknown; [key: string]: unknown };
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body' }, 400, ADMIN_NOINDEX_HEADERS);
          }

          const validation = validateMetadataUpdatePayload(body);
          if ('error' in validation) {
            return jsonResponse({ error: validation.error }, 400, ADMIN_NOINDEX_HEADERS);
          }

          const { patch } = validation;
          if (patch.posterKey) {
            const posterHead = await env.MOKA_BUCKET.head(patch.posterKey);
            if (!posterHead || posterHead.size <= 0) {
              return jsonResponse(
                { error: 'Selected poster image does not exist or is a zero-byte file.' },
                400,
                ADMIN_NOINDEX_HEADERS
              );
            }
          }

          const current = await readProjectsMetadata(env.MOKA_BUCKET);
          const expectedEtag = typeof body.expectedEtag === 'string' ? body.expectedEtag : '';
          if (expectedEtag && current.httpEtag && expectedEtag !== current.httpEtag) {
            return jsonResponse(
              {
                error: 'Project metadata was updated by another session. Refresh and try again.',
                code: 'METADATA_CONFLICT',
              },
              409,
              ADMIN_NOINDEX_HEADERS
            );
          }

          const existing = current.store.projects[patch.projectId] || { id: patch.projectId };
          const nextRecord: ProjectMetadataRecord = {
            ...existing,
            id: patch.projectId,
            updatedAt: new Date().toISOString(),
          };

          if (patch.title !== undefined) {
            if (patch.title) nextRecord.title = patch.title;
            else delete nextRecord.title;
          }
          if (patch.description !== undefined) {
            if (patch.description) nextRecord.description = patch.description;
            else delete nextRecord.description;
          }
          if (patch.categoryLabel !== undefined) {
            if (patch.categoryLabel) nextRecord.categoryLabel = patch.categoryLabel;
            else delete nextRecord.categoryLabel;
          }
          if (patch.section !== undefined) {
            nextRecord.section = patch.section;
          }
          if (patch.posterKey !== undefined) {
            if (patch.posterKey) nextRecord.posterKey = patch.posterKey;
            else delete nextRecord.posterKey;
          }
          if (patch.order !== undefined) {
            nextRecord.order = patch.order;
          }

          const nextProjects = {
            ...current.store.projects,
            [patch.projectId]: nextRecord,
          };

          const writeResult = await writeProjectsMetadata(env.MOKA_BUCKET, nextProjects, current);
          if ('conflict' in writeResult) {
            return jsonResponse(
              {
                error: 'Concurrent metadata write detected. Please refresh and save again.',
                code: 'METADATA_CONFLICT',
              },
              409,
              ADMIN_NOINDEX_HEADERS
            );
          }

          return jsonResponse(
            {
              record: nextRecord,
              metadataEtag: writeResult.httpEtag,
            },
            200,
            ADMIN_NOINDEX_HEADERS
          );
        }

        return jsonResponse({ error: 'Method Not Allowed' }, 405, {
          ...ADMIN_NOINDEX_HEADERS,
          Allow: 'GET, PUT',
        });
      }

      // Admin media inventory
      if (url.pathname === '/api/admin/media') {
        if (request.method === 'GET') {
          try {
            const mediaBaseUrl = env.R2_PUBLIC_URL || DEFAULT_R2_MEDIA_URL;
            const [entries, metaState] = await Promise.all([
              listAllR2Objects(env.MOKA_BUCKET, true),
              readProjectsMetadata(env.MOKA_BUCKET),
            ]);
            const items = buildAdminMediaItems(entries, {
              mediaBaseUrl,
              metadataStore: metaState.store,
              includeInvalid: true,
            });
            const totalBytes = items.reduce((acc, item) => acc + item.size, 0);
            const availableImages = items
              .filter((item) => !item.isInvalid && item.kind === 'image' && isSupportedImage(item.key))
              .map((item) => ({ key: item.key, url: item.url }))
              .sort((a, b) => a.key.localeCompare(b.key));

            return jsonResponse(
              {
                mode: 'r2',
                mediaBaseUrl,
                totalBytes,
                totalCount: items.length,
                userEmail: auth.email,
                metadataEtag: metaState.httpEtag || '',
                availableImages,
                items,
              },
              200,
              ADMIN_NOINDEX_HEADERS
            );
          } catch (error) {
            console.error('Failed to list admin media:', error);
            return jsonResponse({ error: 'Failed to load media library' }, 500, ADMIN_NOINDEX_HEADERS);
          }
        }

        if (request.method === 'DELETE') {
          if (!verifySameOriginCsrf(request, url)) {
            return jsonResponse({ error: 'Invalid CSRF origin or header' }, 403, ADMIN_NOINDEX_HEADERS);
          }

          let body: { keys?: unknown; confirm?: unknown };
          try {
            body = (await request.json()) as { keys?: unknown; confirm?: unknown };
          } catch {
            return jsonResponse({ error: 'Invalid JSON request body' }, 400, ADMIN_NOINDEX_HEADERS);
          }

          if (body.confirm !== true) {
            return jsonResponse(
              { error: 'Explicit confirmation (confirm: true) is required before deleting media.' },
              400,
              ADMIN_NOINDEX_HEADERS
            );
          }

          if (!Array.isArray(body.keys) || body.keys.length === 0 || body.keys.length > 100) {
            return jsonResponse(
              { error: 'Provide between 1 and 100 valid object keys to delete.' },
              400,
              ADMIN_NOINDEX_HEADERS
            );
          }

          const validatedKeys: string[] = [];
          for (const rawKey of body.keys) {
            if (typeof rawKey !== 'string') {
              return jsonResponse({ error: 'All keys must be strings.' }, 400, ADMIN_NOINDEX_HEADERS);
            }
            const check = validateManagedKey(rawKey);
            if ('error' in check) {
              return jsonResponse({ error: check.error }, 400, ADMIN_NOINDEX_HEADERS);
            }
            validatedKeys.push(check.key);
          }

          try {
            await env.MOKA_BUCKET.delete(validatedKeys);

            // Clean up metadata entries if deleted project videos no longer have any variant in R2
            const [remainingEntries, metaState] = await Promise.all([
              listAllR2Objects(env.MOKA_BUCKET, false),
              readProjectsMetadata(env.MOKA_BUCKET),
            ]);

            if (metaState.exists && Object.keys(metaState.store.projects).length > 0) {
              const remainingProjectIds = new Set(
                remainingEntries
                  .map((e) => getLogicalProjectIdFromKey(e.key))
                  .filter((id): id is string => Boolean(id))
              );
              const deletedSet = new Set(validatedKeys);
              const nextProjects: Record<string, ProjectMetadataRecord> = {};
              let changed = false;

              for (const [id, rec] of Object.entries(metaState.store.projects)) {
                const hadDeletedVideoForProject = validatedKeys.some(
                  (k) => getLogicalProjectIdFromKey(k) === id
                );
                if (hadDeletedVideoForProject && !remainingProjectIds.has(id)) {
                  changed = true;
                  continue;
                }
                if (rec.posterKey && deletedSet.has(rec.posterKey)) {
                  const cleaned = { ...rec };
                  delete cleaned.posterKey;
                  nextProjects[id] = cleaned;
                  changed = true;
                } else {
                  nextProjects[id] = rec;
                }
              }

              if (changed) {
                await writeProjectsMetadata(env.MOKA_BUCKET, nextProjects, metaState);
              }
            }

            return jsonResponse(
              { deleted: validatedKeys, count: validatedKeys.length },
              200,
              ADMIN_NOINDEX_HEADERS
            );
          } catch (error) {
            console.error('Failed to delete R2 objects:', error);
            return jsonResponse({ error: 'Failed to delete media from R2' }, 500, ADMIN_NOINDEX_HEADERS);
          }
        }

        return jsonResponse({ error: 'Method Not Allowed' }, 405, {
          ...ADMIN_NOINDEX_HEADERS,
          Allow: 'GET, DELETE',
        });
      }

      // Admin upload / replace endpoint
      if (url.pathname === '/api/admin/upload' || url.pathname === '/api/admin/replace') {
        const isReplaceRoute = url.pathname === '/api/admin/replace';
        const expectedMethod = isReplaceRoute ? 'PUT' : 'POST';
        if (request.method !== expectedMethod && request.method !== 'POST') {
          return jsonResponse({ error: 'Method Not Allowed' }, 405, {
            ...ADMIN_NOINDEX_HEADERS,
            Allow: isReplaceRoute ? 'PUT, POST' : 'POST',
          });
        }

        if (!verifySameOriginCsrf(request, url)) {
          return jsonResponse({ error: 'Invalid CSRF origin or header' }, 403, ADMIN_NOINDEX_HEADERS);
        }

        let formData: FormData;
        try {
          formData = await request.formData();
        } catch {
          return jsonResponse({ error: 'Expected multipart/form-data upload.' }, 400, ADMIN_NOINDEX_HEADERS);
        }

        const section = String(formData.get('section') || '').trim();
        const targetKeyRaw = formData.get('targetKey');
        const targetKey = typeof targetKeyRaw === 'string' && targetKeyRaw.trim() ? targetKeyRaw.trim() : undefined;
        const overwrite = isReplaceRoute || String(formData.get('overwrite') || '') === 'true';
        const fileEntry = formData.get('file');

        if (!(fileEntry instanceof File)) {
          return jsonResponse({ error: 'No media file provided in upload.' }, 400, ADMIN_NOINDEX_HEADERS);
        }

        const validation = validateUploadForSection({
          section,
          filename: fileEntry.name,
          contentType: fileEntry.type,
          size: fileEntry.size,
          targetKey,
        });

        if ('error' in validation) {
          return jsonResponse({ error: validation.error }, validation.status, ADMIN_NOINDEX_HEADERS);
        }

        if (!overwrite) {
          const existing = await env.MOKA_BUCKET.head(validation.key);
          if (existing) {
            return jsonResponse(
              {
                error: `A file already exists at "${validation.key}". Use Replace to overwrite it.`,
                code: 'ALREADY_EXISTS',
                key: validation.key,
              },
              409,
              ADMIN_NOINDEX_HEADERS
            );
          }
        }

        try {
          const putResult = await env.MOKA_BUCKET.put(validation.key, fileEntry.stream(), {
            httpMetadata: {
              contentType: validation.contentType,
              cacheControl: 'public, max-age=3600, must-revalidate',
            },
            customMetadata: {
              uploadedBy: auth.email,
              section: validation.section,
            },
          });

          const mediaBaseUrl = env.R2_PUBLIC_URL || DEFAULT_R2_MEDIA_URL;
          const items = buildAdminMediaItems(
            [
              {
                key: validation.key,
                size: putResult?.size ?? fileEntry.size,
                uploaded: putResult?.uploaded?.toISOString() || new Date().toISOString(),
                etag: putResult?.httpEtag || putResult?.etag,
              },
            ],
            { mediaBaseUrl }
          );

          return jsonResponse(
            {
              uploaded: items[0],
              replaced: overwrite,
            },
            200,
            ADMIN_NOINDEX_HEADERS
          );
        } catch (error) {
          console.error('R2 put failed:', error);
          return jsonResponse({ error: 'Failed to store file in R2' }, 500, ADMIN_NOINDEX_HEADERS);
        }
      }

      return jsonResponse({ error: 'Admin endpoint not found' }, 404, ADMIN_NOINDEX_HEADERS);
    }

    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ error: 'Not Found' }, 404);
    }

      if (!env.ASSETS) {
        return jsonResponse({ error: 'Static assets binding is not configured.' }, 500);
      }

      return env.ASSETS.fetch(request);
    } catch (error) {
      console.error('Unhandled Worker error:', error);
      const pathname = (() => {
        try {
          return new URL(request.url).pathname;
        } catch {
          return '';
        }
      })();
      if (pathname.startsWith('/api/')) {
        return jsonResponse({ error: 'Internal server error while processing request.' }, 500);
      }
      if (pathname === '/admin' || pathname.startsWith('/admin/')) {
        return adminDeniedHtml(
          500,
          'Admin Temporarily Unavailable',
          'The Worker encountered an unexpected error loading the admin console. Check Worker logs in Cloudflare Dashboard and try again.'
        );
      }
      return new Response('Internal Server Error', { status: 500 });
    }
  },
} satisfies ExportedHandler<Env>;
