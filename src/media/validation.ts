import type { MediaSectionId } from '../types';

export const MAX_UPLOAD_BYTES = 100 * 1024 * 1024; // 100 MiB (Cloudflare Workers single request limit)

export const ALLOWED_VIDEO_EXTENSIONS = new Set(['.webm', '.mp4', '.mov', '.m4v']);
export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif']);

export const ALLOWED_VIDEO_MIME_TYPES = new Set([
  'video/webm',
  'video/mp4',
  'video/quicktime',
  'video/x-m4v',
]);

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/avif',
  'image/gif',
]);

export const VIDEO_SECTIONS = new Set<MediaSectionId>([
  'hero',
  'about',
  'ai',
  '2d',
  'films',
  'ads',
]);

export const IMAGE_SECTIONS = new Set<MediaSectionId>(['covers', 'floating']);

export const VALID_SECTIONS = new Set<MediaSectionId>([
  'hero',
  'about',
  'ai',
  '2d',
  'films',
  'ads',
  'covers',
  'floating',
]);

export const SECTION_FOLDER_PREFIX: Record<MediaSectionId, string> = {
  hero: '',
  about: '',
  ai: 'ai/',
  '2d': '2d/',
  films: 'Film/',
  ads: 'ads/',
  covers: 'Cover/',
  floating: 'Floating/',
};

export function isValidSection(value: string): value is MediaSectionId {
  return VALID_SECTIONS.has(value as MediaSectionId);
}

export function sanitizeFilename(rawName: string): { ok: true; filename: string; ext: string } | { ok: false; error: string } {
  const trimmed = rawName.trim();
  if (!trimmed) {
    return { ok: false, error: 'Filename is required.' };
  }
  if (trimmed.length > 180) {
    return { ok: false, error: 'Filename exceeds maximum length (180 characters).' };
  }
  if (
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes('..') ||
    trimmed.startsWith('.') ||
    /[\x00-\x1f\x7f]/.test(trimmed)
  ) {
    return { ok: false, error: 'Filename contains disallowed path characters.' };
  }

  const dotIdx = trimmed.lastIndexOf('.');
  if (dotIdx <= 0 || dotIdx === trimmed.length - 1) {
    return { ok: false, error: 'Filename must include a valid file extension.' };
  }

  const ext = trimmed.slice(dotIdx).toLowerCase();
  return { ok: true, filename: trimmed, ext };
}

export function validateUploadForSection(params: {
  section: string;
  filename: string;
  contentType: string;
  size: number;
  targetKey?: string;
}):
  | { ok: true; key: string; contentType: string; kind: 'video' | 'image'; section: MediaSectionId }
  | { ok: false; error: string; status: number } {
  if (!isValidSection(params.section)) {
    return { ok: false, error: 'Invalid media section.', status: 400 };
  }

  const section = params.section;

  if (!Number.isFinite(params.size) || params.size <= 0) {
    return { ok: false, error: 'Empty or zero-byte files are not allowed.', status: 400 };
  }

  if (params.size > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      error: 'File exceeds the 100 MiB single-upload limit.',
      status: 413,
    };
  }

  const nameCheck = sanitizeFilename(params.filename);
  if ('error' in nameCheck) {
    return { ok: false, error: nameCheck.error, status: 400 };
  }

  const { filename, ext } = nameCheck;
  const cleanMime = (params.contentType || '').split(';')[0].trim().toLowerCase();

  if (VIDEO_SECTIONS.has(section)) {
    if (!ALLOWED_VIDEO_EXTENSIONS.has(ext)) {
      return {
        ok: false,
        error: `Unsupported video format (${ext}). Allowed: .webm, .mp4, .mov, .m4v.`,
        status: 400,
      };
    }
    if (cleanMime && cleanMime !== 'application/octet-stream' && !ALLOWED_VIDEO_MIME_TYPES.has(cleanMime)) {
      return {
        ok: false,
        error: `Unsupported video MIME type (${cleanMime}).`,
        status: 400,
      };
    }

    let key = '';
    if (params.targetKey) {
      const targetCheck = validateManagedKey(params.targetKey);
      if (!targetCheck.ok || targetCheck.section !== section) {
        return { ok: false, error: 'Invalid replacement target key for this section.', status: 400 };
      }
      key = targetCheck.key;
    } else if (section === 'hero') {
      key = `hero-video${ext}`;
    } else if (section === 'about') {
      key = `about${ext}`;
    } else {
      key = `${SECTION_FOLDER_PREFIX[section]}${filename}`;
    }

    const resolvedMime =
      cleanMime && ALLOWED_VIDEO_MIME_TYPES.has(cleanMime)
        ? cleanMime
        : ext === '.webm'
          ? 'video/webm'
          : ext === '.mov'
            ? 'video/quicktime'
            : 'video/mp4';

    return { ok: true, key, contentType: resolvedMime, kind: 'video', section };
  }

  // Image sections: covers & floating
  if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    return {
      ok: false,
      error: `Unsupported image format (${ext}). Allowed: .png, .jpg, .jpeg, .webp, .avif, .gif.`,
      status: 400,
    };
  }
  if (cleanMime && cleanMime !== 'application/octet-stream' && !ALLOWED_IMAGE_MIME_TYPES.has(cleanMime)) {
    return {
      ok: false,
      error: `Unsupported image MIME type (${cleanMime}).`,
      status: 400,
    };
  }

  let key = '';
  if (params.targetKey) {
    const targetCheck = validateManagedKey(params.targetKey);
    if (!targetCheck.ok || targetCheck.section !== section) {
      return { ok: false, error: 'Invalid replacement target key for this section.', status: 400 };
    }
    key = targetCheck.key;
  } else {
    key = `${SECTION_FOLDER_PREFIX[section]}${filename}`;
  }

  const resolvedMime =
    cleanMime && ALLOWED_IMAGE_MIME_TYPES.has(cleanMime)
      ? cleanMime
      : ext === '.png'
        ? 'image/png'
        : ext === '.webp'
          ? 'image/webp'
          : ext === '.avif'
            ? 'image/avif'
            : ext === '.gif'
              ? 'image/gif'
              : 'image/jpeg';

  return { ok: true, key, contentType: resolvedMime, kind: 'image', section };
}

export function validateManagedKey(
  rawKey: string
): { ok: true; key: string; section: MediaSectionId } | { ok: false; error: string } {
  const key = rawKey.trim();
  if (!key || key.startsWith('/') || key.endsWith('/') || key.includes('\\') || key.includes('..') || /[\x00-\x1f\x7f]/.test(key)) {
    return { ok: false, error: 'Invalid media object key.' };
  }

  const parts = key.split('/');
  if (parts.length === 1) {
    const lower = parts[0].toLowerCase();
    const nameCheck = sanitizeFilename(parts[0]);
    if ('error' in nameCheck) return { ok: false, error: nameCheck.error };
    if (lower.startsWith('hero-video.') && ALLOWED_VIDEO_EXTENSIONS.has(nameCheck.ext)) {
      return { ok: true, key, section: 'hero' };
    }
    if (lower.startsWith('about.') && ALLOWED_VIDEO_EXTENSIONS.has(nameCheck.ext)) {
      return { ok: true, key, section: 'about' };
    }
    return { ok: false, error: 'Root key must be hero-video or about video.' };
  }

  if (parts.length !== 2) {
    return { ok: false, error: 'Nested subdirectories are not supported.' };
  }

  const [folder, file] = parts;
  const nameCheck = sanitizeFilename(file);
  if ('error' in nameCheck) return { ok: false, error: nameCheck.error };

  const folderLower = folder.toLowerCase();
  if (folder === 'ai' && ALLOWED_VIDEO_EXTENSIONS.has(nameCheck.ext)) {
    return { ok: true, key, section: 'ai' };
  }
  if (folder === '2d' && ALLOWED_VIDEO_EXTENSIONS.has(nameCheck.ext)) {
    return { ok: true, key, section: '2d' };
  }
  if ((folder === 'Film' || folderLower === 'film') && ALLOWED_VIDEO_EXTENSIONS.has(nameCheck.ext)) {
    return { ok: true, key, section: 'films' };
  }
  if (folder === 'ads' && ALLOWED_VIDEO_EXTENSIONS.has(nameCheck.ext)) {
    return { ok: true, key, section: 'ads' };
  }
  if ((folder === 'Cover' || folderLower === 'cover') && ALLOWED_IMAGE_EXTENSIONS.has(nameCheck.ext)) {
    return { ok: true, key, section: 'covers' };
  }
  if ((folder === 'Floating' || folderLower === 'floating') && ALLOWED_IMAGE_EXTENSIONS.has(nameCheck.ext)) {
    return { ok: true, key, section: 'floating' };
  }

  return { ok: false, error: 'Object key does not match an allowed media folder or file format.' };
}

export const METADATA_OBJECT_KEY = 'metadata/projects.json';
export const PORTFOLIO_CATEGORY_IDS = new Set(['ai', '2d', 'films', 'ads']);

function sanitizePlainText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '').trim().slice(0, maxLen);
}

export interface ValidatedMetadataPatch {
  projectId: string;
  title?: string;
  description?: string;
  categoryLabel?: string;
  section?: 'ai' | '2d' | 'films' | 'ads';
  posterKey?: string;
  order?: number;
}

export function validateMetadataUpdatePayload(
  raw: unknown
): { ok: true; patch: ValidatedMetadataPatch } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Invalid metadata payload.' };
  }

  const record = raw as Record<string, unknown>;
  const projectId = sanitizePlainText(record.projectId, 200);
  if (!projectId || !/^(ai|2d|films|ads):.+/.test(projectId) || projectId.includes('..')) {
    return { ok: false, error: 'Invalid project identifier.' };
  }

  const patch: ValidatedMetadataPatch = { projectId };

  if (record.title !== undefined) {
    patch.title = sanitizePlainText(record.title, 140);
  }
  if (record.description !== undefined) {
    patch.description = sanitizePlainText(record.description, 600);
  }
  if (record.categoryLabel !== undefined) {
    patch.categoryLabel = sanitizePlainText(record.categoryLabel, 100);
  }
  if (record.section !== undefined && record.section !== '') {
    const sec = String(record.section).trim();
    if (!PORTFOLIO_CATEGORY_IDS.has(sec)) {
      return { ok: false, error: 'Category must be one of ai, 2d, films, or ads.' };
    }
    patch.section = sec as 'ai' | '2d' | 'films' | 'ads';
  }

  if (record.posterKey !== undefined) {
    const posterRaw = sanitizePlainText(record.posterKey, 200);
    if (posterRaw === '') {
      patch.posterKey = '';
    } else {
      const keyCheck = validateManagedKey(posterRaw);
      if ('error' in keyCheck || !IMAGE_SECTIONS.has(keyCheck.section)) {
        return { ok: false, error: 'Poster thumbnail must reference a valid image in Cover/ or Floating/.' };
      }
      patch.posterKey = keyCheck.key;
    }
  }

  if (record.order !== undefined && record.order !== null && record.order !== '') {
    const num = Number(record.order);
    if (!Number.isFinite(num) || num < 0 || num > 99999) {
      return { ok: false, error: 'Display order must be a number between 0 and 99999.' };
    }
    patch.order = Math.round(num);
  }

  return { ok: true, patch };
}

