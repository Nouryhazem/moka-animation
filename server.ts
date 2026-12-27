import express, { type Request } from "express";
import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { createServer as createViteServer } from "vite";
import {
  buildAdminMediaItems,
  buildMediaInventory,
  DEFAULT_R2_MEDIA_URL,
  DEV_PROBE_CANDIDATE_KEYS,
  encodeMediaUrl,
  getLogicalProjectIdFromKey,
  isSupportedImage,
  KNOWN_R2_VIDEO_KEYS,
  type MediaFileEntry,
} from "./src/media/catalog";
import {
  validateManagedKey,
  validateMetadataUpdatePayload,
  validateUploadForSection,
} from "./src/media/validation";
import type { ProjectMetadataRecord, ProjectsMetadataStore } from "./src/types";

const ADMIN_NOINDEX_HEADERS = {
  "Cache-Control": "no-store, private",
  "X-Robots-Tag": "noindex, nofollow",
  "X-Content-Type-Options": "nosniff",
};

const LOCAL_DEV_EMAIL = "local-dev@ai-studio.preview";
const LOCAL_METADATA_FILE = path.join(process.cwd(), ".local-projects-metadata.json");

function encodeLocalAssetUrl(relPath: string, mtimeMs?: number): string {
  const encoded = relPath
    .split("/")
    .filter(Boolean)
    .map((seg) => encodeURIComponent(seg))
    .join("/");
  const base = `/src/assets/${encoded}`;
  return mtimeMs ? `${base}?v=${Math.floor(mtimeMs)}` : base;
}

function computeLocalMetadataEtag(rawJson: string): string {
  const hash = crypto.createHash("sha256").update(rawJson).digest("hex").slice(0, 12);
  return `W/"${hash}"`;
}

async function readLocalMetadata(): Promise<{ store: ProjectsMetadataStore; etag: string }> {
  try {
    const text = await fs.readFile(LOCAL_METADATA_FILE, "utf8");
    const parsed = JSON.parse(text) as Partial<ProjectsMetadataStore> | null;
    const projects =
      parsed && parsed.projects && typeof parsed.projects === "object" && !Array.isArray(parsed.projects)
        ? (parsed.projects as Record<string, ProjectMetadataRecord>)
        : {};
    return {
      store: {
        version: 1,
        updatedAt: typeof parsed?.updatedAt === "string" ? parsed.updatedAt : "",
        projects,
      },
      etag: computeLocalMetadataEtag(text),
    };
  } catch {
    return {
      store: { version: 1, updatedAt: "", projects: {} },
      etag: "",
    };
  }
}

async function writeLocalMetadata(projects: Record<string, ProjectMetadataRecord>): Promise<string> {
  const payload = JSON.stringify(
    {
      version: 1,
      updatedAt: new Date().toISOString(),
      projects,
    },
    null,
    2
  );
  await fs.writeFile(LOCAL_METADATA_FILE, payload, "utf8");
  return computeLocalMetadataEtag(payload);
}

const R2_PROBE_TTL_MS = 5 * 60_000;
let cachedR2PreviewEntries: MediaFileEntry[] | null = null;
let cachedR2PreviewBase = "";
let cachedR2PreviewAt = 0;

async function getReachableR2PreviewEntries(mediaBaseUrl: string): Promise<MediaFileEntry[]> {
  const now = Date.now();
  if (
    cachedR2PreviewEntries &&
    cachedR2PreviewBase === mediaBaseUrl &&
    now - cachedR2PreviewAt < R2_PROBE_TTL_MS
  ) {
    return cachedR2PreviewEntries;
  }

  try {
    const results = await Promise.all(
      DEV_PROBE_CANDIDATE_KEYS.map(async (key): Promise<MediaFileEntry | null> => {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 2000);
        try {
          const url = encodeMediaUrl(mediaBaseUrl, key);
          const resp = await fetch(url, { method: "HEAD", signal: controller.signal });
          if (!resp.ok) return null;
          const len = Number(resp.headers.get("content-length") || "0");
          if (!Number.isFinite(len) || len <= 0) return null;
          return {
            key,
            size: len,
            etag: resp.headers.get("etag") || undefined,
          };
        } catch {
          return null;
        } finally {
          clearTimeout(timer);
        }
      })
    );

    const found = results.filter((item): item is MediaFileEntry => item !== null);
    if (found.length > 0) {
      cachedR2PreviewEntries = found;
      cachedR2PreviewBase = mediaBaseUrl;
      cachedR2PreviewAt = now;
      return found;
    }
  } catch {
    // Fall back below
  }

  return KNOWN_R2_VIDEO_KEYS.map((key) => ({ key, size: 1 }));
}

async function scanLocalAssets(assetsDir: string): Promise<MediaFileEntry[]> {
  const entries: MediaFileEntry[] = [];

  async function walk(currentDir: string, relativePrefix = "") {
    let dirItems;
    try {
      dirItems = await fs.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const item of dirItems) {
      const fullPath = path.join(currentDir, item.name);
      const relPath = relativePrefix ? `${relativePrefix}/${item.name}` : item.name;

      if (item.isDirectory()) {
        await walk(fullPath, relPath);
      } else if (item.isFile()) {
        try {
          const stat = await fs.stat(fullPath);
          if (stat.size > 0) {
            entries.push({
              key: relPath,
              size: stat.size,
              url: encodeLocalAssetUrl(relPath, stat.mtimeMs),
              uploaded: stat.mtime.toISOString(),
              etag: String(Math.floor(stat.mtimeMs)),
            });
          }
        } catch {
          // Ignore unreadable files
        }
      }
    }
  }

  await walk(assetsDir);
  return entries;
}

async function getMergedDevEntries(assetsDir: string, mediaBaseUrl: string): Promise<MediaFileEntry[]> {
  const localEntries = await scanLocalAssets(assetsDir);
  const localKeysLower = new Set(localEntries.map((e) => e.key.toLowerCase()));
  const r2Entries = await getReachableR2PreviewEntries(mediaBaseUrl);
  return [
    ...localEntries,
    ...r2Entries.filter((entry) => !localKeysLower.has(entry.key.toLowerCase())),
  ];
}

async function resolveSafeLocalPath(
  assetsDir: string,
  managedKey: string
): Promise<{ absPath: string; relPath: string } | null> {
  const rootResolved = path.resolve(assetsDir);
  const parts = managedKey.split("/").filter(Boolean);
  if (parts.length === 0 || parts.length > 2) return null;

  let relPath = managedKey;
  if (parts.length === 2) {
    const [folder, file] = parts;
    const exactFolder = path.join(rootResolved, folder);
    const lowerFolder = path.join(rootResolved, folder.toLowerCase());
    let chosenFolder = folder;
    try {
      await fs.access(exactFolder);
      chosenFolder = folder;
    } catch {
      try {
        await fs.access(lowerFolder);
        chosenFolder = folder.toLowerCase();
      } catch {
        chosenFolder = folder.toLowerCase();
      }
    }
    relPath = `${chosenFolder}/${file}`;
  }

  const candidate = path.resolve(rootResolved, relPath);
  if (!candidate.startsWith(rootResolved + path.sep)) {
    return null;
  }

  return { absPath: candidate, relPath };
}

function verifyDevCsrf(req: Request): boolean {
  if (req.get("X-Requested-With") !== "MokaAdmin") {
    return false;
  }

  const forwardedHost = req.get("x-forwarded-host");
  const host = (forwardedHost || req.get("host") || "").split(",")[0].trim();
  if (!host) return false;

  const origin = req.get("origin");
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const referer = req.get("referer");
  if (referer) {
    try {
      return new URL(referer).host === host;
    } catch {
      return false;
    }
  }

  return false;
}

async function startServer() {
  const app = express();
  const isProd = process.env.NODE_ENV === "production";
  const PORT = isProd && process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
  const assetsDir = path.join(process.cwd(), "src", "assets");

  app.all("/api/health", (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      return res.status(405).json({ error: "Method Not Allowed" });
    }
    return res.json({ status: "ok", runtime: "local-dev" });
  });

  app.all("/api/media", async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.setHeader("Allow", "GET, HEAD");
      return res.status(405).json({ error: "Method Not Allowed" });
    }

    try {
      const mediaBaseUrl =
        process.env.R2_PUBLIC_URL ||
        process.env.VITE_R2_MEDIA_URL ||
        DEFAULT_R2_MEDIA_URL;
      const [mergedEntries, metaState] = await Promise.all([
        getMergedDevEntries(assetsDir, mediaBaseUrl),
        readLocalMetadata(),
      ]);

      const inventory = buildMediaInventory(mergedEntries, {
        mediaBaseUrl,
        source: "local-dev",
        fallbackOnEmpty: true,
        metadataStore: metaState.store,
      });

      res.setHeader("Cache-Control", "no-store");
      if (req.method === "HEAD") {
        return res.status(200).end();
      }
      return res.json(inventory);
    } catch (error) {
      console.error("Failed to scan local dev assets:", error);
      return res.status(500).json({ error: "Failed to build local media inventory" });
    }
  });

  if (!isProd) {
    app.get("/api/admin/session", (_req, res) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      return res.json({
        authenticated: true,
        configured: true,
        mode: "local-dev",
        userEmail: LOCAL_DEV_EMAIL,
      });
    });

    app.get("/api/admin/metadata", async (_req, res) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      const metaState = await readLocalMetadata();
      return res.json({ store: metaState.store, metadataEtag: metaState.etag });
    });

    app.put("/api/admin/metadata", express.json({ limit: "256kb" }), async (req, res) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      if (!verifyDevCsrf(req)) {
        return res.status(403).json({ error: "Invalid CSRF origin or header" });
      }

      const validation = validateMetadataUpdatePayload(req.body);
      if ("error" in validation) {
        return res.status(400).json({ error: validation.error });
      }

      const { patch } = validation;
      const current = await readLocalMetadata();
      const expectedEtag = typeof req.body?.expectedEtag === "string" ? req.body.expectedEtag : "";
      if (expectedEtag && current.etag && expectedEtag !== current.etag) {
        return res.status(409).json({
          error: "Project metadata was updated concurrently. Refresh and try again.",
          code: "METADATA_CONFLICT",
        });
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

      const nextProjects = { ...current.store.projects, [patch.projectId]: nextRecord };
      const newEtag = await writeLocalMetadata(nextProjects);
      return res.json({ record: nextRecord, metadataEtag: newEtag });
    });

    app.get("/api/admin/media", async (_req, res) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      try {
        const mediaBaseUrl =
          process.env.R2_PUBLIC_URL ||
          process.env.VITE_R2_MEDIA_URL ||
          DEFAULT_R2_MEDIA_URL;
        const [entries, metaState] = await Promise.all([
          getMergedDevEntries(assetsDir, mediaBaseUrl),
          readLocalMetadata(),
        ]);
        const items = buildAdminMediaItems(entries, {
          mediaBaseUrl,
          metadataStore: metaState.store,
          includeInvalid: true,
        });
        const totalBytes = items.reduce((sum, item) => sum + item.size, 0);
        const availableImages = items
          .filter((item) => !item.isInvalid && item.kind === "image" && isSupportedImage(item.key))
          .map((item) => ({ key: item.key, url: item.url }))
          .sort((a, b) => a.key.localeCompare(b.key));

        return res.json({
          mode: "local-dev",
          mediaBaseUrl,
          totalBytes,
          totalCount: items.length,
          userEmail: LOCAL_DEV_EMAIL,
          metadataEtag: metaState.etag,
          availableImages,
          items,
        });
      } catch (error) {
        console.error("Failed to list local dev admin media:", error);
        return res.status(500).json({ error: "Failed to list local preview assets" });
      }
    });

    app.delete("/api/admin/media", express.json({ limit: "256kb" }), async (req, res) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      if (!verifyDevCsrf(req)) {
        return res.status(403).json({ error: "Invalid CSRF origin or header" });
      }

      const body = req.body as { keys?: unknown; confirm?: unknown } | undefined;
      if (!body || body.confirm !== true) {
        return res
          .status(400)
          .json({ error: "Explicit confirmation (confirm: true) is required before deleting media." });
      }

      if (!Array.isArray(body.keys) || body.keys.length === 0 || body.keys.length > 100) {
        return res
          .status(400)
          .json({ error: "Provide between 1 and 100 valid object keys to delete." });
      }

      const deleted: string[] = [];
      for (const rawKey of body.keys) {
        if (typeof rawKey !== "string") {
          return res.status(400).json({ error: "All keys must be strings." });
        }
        const check = validateManagedKey(rawKey);
        if ("error" in check) {
          return res.status(400).json({ error: check.error });
        }
        const resolved = await resolveSafeLocalPath(assetsDir, check.key);
        if (!resolved) {
          return res.status(400).json({ error: "Invalid local asset path." });
        }
        try {
          await fs.unlink(resolved.absPath);
          deleted.push(check.key);
        } catch (err) {
          const code = (err as NodeJS.ErrnoException)?.code;
          if (code !== "ENOENT") {
            console.error("Failed to delete local asset:", err);
            return res.status(500).json({ error: "Failed to delete local preview file." });
          }
          deleted.push(check.key);
        }
      }

      // Clean up local metadata for deleted projects
      const metaState = await readLocalMetadata();
      const remainingLocal = await scanLocalAssets(assetsDir);
      const remainingIds = new Set(
        remainingLocal
          .map((e) => getLogicalProjectIdFromKey(e.key))
          .filter((id): id is string => Boolean(id))
      );
      const deletedSet = new Set(deleted);
      const nextProjects: Record<string, ProjectMetadataRecord> = {};
      let changed = false;

      for (const [id, rec] of Object.entries(metaState.store.projects)) {
        const hadDeleted = deleted.some((k) => getLogicalProjectIdFromKey(k) === id);
        if (hadDeleted && !remainingIds.has(id)) {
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
        await writeLocalMetadata(nextProjects);
      }

      return res.json({ deleted, count: deleted.length });
    });

    const rawMultipart = express.raw({
      type: (req) => (req.headers["content-type"] || "").startsWith("multipart/form-data"),
      limit: "105mb",
    });

    const handleUploadOrReplace = (isReplace: boolean) => async (req: Request, res: express.Response) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      if (!verifyDevCsrf(req)) {
        return res.status(403).json({ error: "Invalid CSRF origin or header" });
      }

      const contentTypeHeader = req.headers["content-type"];
      if (!contentTypeHeader || !Buffer.isBuffer(req.body)) {
        return res.status(400).json({ error: "Expected multipart/form-data upload." });
      }

      let formData: FormData;
      try {
        const webRes = new Response(new Uint8Array(req.body), {
          headers: { "content-type": contentTypeHeader },
        });
        formData = await webRes.formData();
      } catch {
        return res.status(400).json({ error: "Failed to parse multipart upload." });
      }

      const section = String(formData.get("section") || "").trim();
      const targetKeyRaw = formData.get("targetKey");
      const targetKey = typeof targetKeyRaw === "string" && targetKeyRaw.trim() ? targetKeyRaw.trim() : undefined;
      const overwrite = isReplace || String(formData.get("overwrite") || "") === "true";
      const fileEntry = formData.get("file");

      if (!(fileEntry instanceof File)) {
        return res.status(400).json({ error: "No media file provided in upload." });
      }

      const validation = validateUploadForSection({
        section,
        filename: fileEntry.name,
        contentType: fileEntry.type,
        size: fileEntry.size,
        targetKey,
      });

      if ("error" in validation) {
        return res.status(validation.status).json({ error: validation.error });
      }

      const resolved = await resolveSafeLocalPath(assetsDir, validation.key);
      if (!resolved) {
        return res.status(400).json({ error: "Invalid target path." });
      }

      if (!overwrite) {
        try {
          await fs.access(resolved.absPath);
          return res.status(409).json({
            error: `A file already exists at "${validation.key}". Use Replace to overwrite it.`,
            code: "ALREADY_EXISTS",
            key: validation.key,
          });
        } catch {
          // Proceed
        }
      }

      try {
        await fs.mkdir(path.dirname(resolved.absPath), { recursive: true });
        const arrayBuffer = await fileEntry.arrayBuffer();
        await fs.writeFile(resolved.absPath, Buffer.from(arrayBuffer));
        const stat = await fs.stat(resolved.absPath);

        const mediaBaseUrl =
          process.env.R2_PUBLIC_URL ||
          process.env.VITE_R2_MEDIA_URL ||
          DEFAULT_R2_MEDIA_URL;

        const items = buildAdminMediaItems(
          [
            {
              key: resolved.relPath,
              size: stat.size,
              url: encodeLocalAssetUrl(resolved.relPath, stat.mtimeMs),
              uploaded: stat.mtime.toISOString(),
              etag: String(Math.floor(stat.mtimeMs)),
            },
          ],
          { mediaBaseUrl }
        );

        return res.json({
          uploaded: items[0],
          replaced: overwrite,
        });
      } catch (error) {
        console.error("Failed to write local dev media:", error);
        return res.status(500).json({ error: "Failed to save local preview asset." });
      }
    };

    app.post("/api/admin/upload", rawMultipart, handleUploadOrReplace(false));
    app.put("/api/admin/replace", rawMultipart, handleUploadOrReplace(true));
    app.post("/api/admin/replace", rawMultipart, handleUploadOrReplace(true));
  } else {
    app.all("/api/admin*", (_req, res) => {
      res.set(ADMIN_NOINDEX_HEADERS);
      return res.status(503).json({
        authenticated: false,
        configured: false,
        error: "Admin API is only available behind Cloudflare Access in Worker production.",
      });
    });
  }

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Dev server running on port ${PORT}`);
  });
}

startServer();
