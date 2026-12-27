import type {
  AdminMediaItem,
  CategoryData,
  CategoryId,
  FloatingItem,
  MediaInventory,
  MediaSectionId,
  Project,
  ProjectsMetadataStore,
  VideoSource,
} from '../types';

export const DEFAULT_R2_MEDIA_URL = 'https://pub-b6238abcaaf441fbb270c18af88da13a.r2.dev';

export const SUPPORTED_VIDEO_EXTENSIONS = new Set(['.webm', '.mp4', '.mov', '.m4v']);
export const SUPPORTED_IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.webp', '.avif', '.gif']);

const VIDEO_EXTENSION_PRIORITY: Record<string, number> = {
  '.webm': 1,
  '.mp4': 2,
  '.m4v': 3,
  '.mov': 4,
};

export function getVideoMimeType(urlOrKey: string): string {
  const ext = getExtension(urlOrKey);
  if (ext === '.webm') return 'video/webm';
  if (ext === '.mp4' || ext === '.m4v') return 'video/mp4';
  if (ext === '.mov') return 'video/quicktime';
  return 'video/webm';
}

export interface MediaFileEntry {
  key: string;
  size: number;
  url?: string;
  uploaded?: string;
  etag?: string;
}

interface KnownProjectMeta {
  id: number;
  title: string;
  category: string;
  aspectRatio: 'square' | 'portrait' | 'wide';
  order: number;
}

interface KnownFloatingMeta {
  id: number;
  size: number;
  initialPos: { top?: string; left?: string; right?: string; bottom?: string };
  targetPos: { x: number; y: number };
  name: string;
  order: number;
}

interface CategoryConfig {
  id: CategoryId;
  title: string;
  label: string;
  description: string;
  defaultCoverKey: string;
  preferredPreviewStems: string[];
}

export const CATEGORY_CONFIGS: Record<CategoryId, CategoryConfig> = {
  ai: {
    id: 'ai',
    title: 'AI Projects',
    label: 'AI Direction',
    description: 'Neural synthesis and generative cinematic experiences.',
    defaultCoverKey: 'Cover/ai.png',
    preferredPreviewStems: ['vid1', 'vid12', 'vid5 (2)', 'vid2'],
  },
  '2d': {
    id: '2d',
    title: '2D Animation',
    label: '2D Animation',
    description: 'Fluid motion and hand-crafted digital storytelling.',
    defaultCoverKey: 'Cover/2D.png',
    preferredPreviewStems: ['vid4', 'vid3', 'vid5', 'vid6'],
  },
  films: {
    id: 'films',
    title: 'Films',
    label: 'Cinematic Films',
    description: 'High-end direction for commercial and artistic films.',
    defaultCoverKey: 'Cover/film.png',
    preferredPreviewStems: ['vid2', 'vid4 (2)', 'vid3', 'vid4'],
  },
  ads: {
    id: 'ads',
    title: 'Commercial Ads',
    label: 'Commercial Ads',
    description: 'Premium dynamic advertisement and high-velocity brand films.',
    defaultCoverKey: 'Cover/ads.png',
    preferredPreviewStems: ['vid7', 'vid3 (1)', 'vid4 (1)', 'vid5 (1)', 'vid3'],
  },
};

const KNOWN_PROJECTS: Record<CategoryId, Record<string, KnownProjectMeta>> = {
  ai: {
    vid0: { id: 1, title: 'Zoz Real Star', category: 'Loman', aspectRatio: 'square', order: 1 },
    vid1: { id: 2, title: 'tshivo', category: 'Hara', aspectRatio: 'portrait', order: 2 },
    vid2: { id: 3, title: 'Oka', category: 'Oka by7arb El Mll', aspectRatio: 'wide', order: 3 },
    vid3: { id: 4, title: 'Mousv', category: 'AI', aspectRatio: 'portrait', order: 4 },
    vid4: { id: 5, title: 'K.Anani', category: 'Nar', aspectRatio: 'square', order: 5 },
    vid5: { id: 6, title: 'tshivo', category: 'Van gogh', aspectRatio: 'wide', order: 6 },
    vid6: { id: 7, title: 'Mousv', category: 'Mg3bd', aspectRatio: 'portrait', order: 7 },
    vid7: { id: 8, title: 'Mousv', category: 'Do not Call Me Today', aspectRatio: 'square', order: 8 },
    vid8: { id: 9, title: 'Mousv', category: 'Do not Call Me Today', aspectRatio: 'wide', order: 9 },
    vid9: { id: 10, title: 'Zoz Real Star', category: '3la Ma2ask', aspectRatio: 'portrait', order: 10 },
    vid12: { id: 12, title: 'Mousv', category: 'Ana Hena', aspectRatio: 'wide', order: 11 },
  },
  '2d': {
    vid1: { id: 11, title: 'Mousv', category: 'El Gded Shded', aspectRatio: 'portrait', order: 1 },
    vid2: { id: 12, title: 'Samawah Studio', category: 'Series Assaf', aspectRatio: 'wide', order: 2 },
    vid3: { id: 13, title: 'Yhya & Knoz', category: 'Myrorama Production', aspectRatio: 'square', order: 3 },
    vid4: { id: 14, title: 'Promo', category: 'Moka Animation', aspectRatio: 'square', order: 4 },
    vid5: { id: 15, title: 'Series ElAhrof', category: 'Artful Media', aspectRatio: 'portrait', order: 5 },
    vid6: { id: 16, title: '2D project', category: 'Moka Animation', aspectRatio: 'wide', order: 6 },
    vid7: { id: 17, title: 'Series ElAhrof', category: 'Artful Media', aspectRatio: 'portrait', order: 7 },
    vid8: { id: 18, title: 'Series ElAhrof', category: 'Artful Media', aspectRatio: 'square', order: 8 },
    vid9: { id: 19, title: 'Series ElAhrof', category: 'Artful Media', aspectRatio: 'wide', order: 9 },
    vid10: { id: 20, title: 'Mr.chips', category: 'Animatex', aspectRatio: 'portrait', order: 10 },
  },
  films: {
    vid1: { id: 21, title: 'Oops!', category: 'Animatex', aspectRatio: 'wide', order: 1 },
    vid2: { id: 22, title: 'MR.Chips', category: 'Animatex', aspectRatio: 'portrait', order: 2 },
    vid3: { id: 23, title: 'Kalaks', category: 'Animatex', aspectRatio: 'square', order: 3 },
    vid4: { id: 24, title: 'Contrast', category: 'Graduation Project', aspectRatio: 'square', order: 4 },
  },
  ads: {
    vid3: { id: 33, title: 'خليك دايمًا في المقدمة 🏁', category: 'vivo Y31d', aspectRatio: 'portrait', order: 1 },
    vid4: { id: 34, title: ' المعركة مع الأداء القوي ', category: 'vivo Y31d', aspectRatio: 'wide', order: 2 },
    vid5: { id: 35, title: 'سيطر على المباراة من أول دقيقة', category: 'vivo Y31d', aspectRatio: 'wide', order: 3 },
    vid7: { id: 37, title: 'إعلان مورو', category: 'Cadbury Moro', aspectRatio: 'portrait', order: 4 },
  },
};

function lookupKnownProject(catId: CategoryId, stemLower: string): KnownProjectMeta | undefined {
  const map = KNOWN_PROJECTS[catId];
  if (map[stemLower]) return map[stemLower];
  const baseStem = stemLower.replace(/\s*\(\d+\)$/, '');
  return map[baseStem];
}

const KNOWN_FLOATING: Record<string, KnownFloatingMeta> = {
  '1.jpg': { id: 1, size: 76, initialPos: { top: '12%', left: '12%' }, targetPos: { x: -120, y: -60 }, name: 'The Basement Records', order: 1 },
  '2.png': { id: 2, size: 64, initialPos: { top: '8%', left: '42%' }, targetPos: { x: -10, y: -130 }, name: 'nnc', order: 2 },
  '3.png': { id: 3, size: 70, initialPos: { top: '14%', right: '12%' }, targetPos: { x: 130, y: -70 }, name: 'Okhtbout', order: 3 },
  '4.jpg': { id: 4, size: 64, initialPos: { top: '42%', left: '6%' }, targetPos: { x: -160, y: 10 }, name: 'Myriorama', order: 4 },
  '5.jpg': { id: 5, size: 76, initialPos: { top: '35%', right: '8%' }, targetPos: { x: 160, y: 15 }, name: 'Moro', order: 5 },
  '6.jpg': { id: 6, size: 68, initialPos: { bottom: '16%', left: '10%' }, targetPos: { x: -130, y: 90 }, name: 'Concave', order: 6 },
  '7.jpg': { id: 7, size: 60, initialPos: { bottom: '12%', left: '38%' }, targetPos: { x: -30, y: 160 }, name: 'MBC3', order: 7 },
  '8.png': { id: 8, size: 76, initialPos: { bottom: '15%', right: '14%' }, targetPos: { x: 110, y: 110 }, name: 'Oka', order: 8 },
  '9.jpg': { id: 9, size: 64, initialPos: { top: '50%', right: '4%' }, targetPos: { x: 190, y: -20 }, name: 'Tahalip studio', order: 9 },
  '10.png': { id: 10, size: 70, initialPos: { top: '24%', left: '26%' }, targetPos: { x: -60, y: -90 }, name: 'Mousv', order: 10 },
  '11.png': { id: 11, size: 64, initialPos: { bottom: '26%', right: '28%' }, targetPos: { x: 70, y: 70 }, name: 'Samawah', order: 11 },
};

function computeDynamicFloatingSlot(index: number, totalDynamic: number): Omit<KnownFloatingMeta, 'id' | 'name' | 'order'> {
  const angle = ((index / Math.max(totalDynamic, 1)) * Math.PI * 2) - Math.PI / 2;
  const rx = 38;
  const ry = 34;
  const leftPct = Math.round(50 + Math.cos(angle) * rx);
  const topPct = Math.round(50 + Math.sin(angle) * ry);
  return {
    size: 64 + (index % 3) * 6,
    initialPos: {
      top: `${Math.min(82, Math.max(8, topPct))}%`,
      left: `${Math.min(84, Math.max(6, leftPct))}%`,
    },
    targetPos: {
      x: Math.round(Math.cos(angle) * 140),
      y: Math.round(Math.sin(angle) * 110),
    },
  };
}

export function normalizeBaseUrl(url?: string): string {
  const trimmed = (url || DEFAULT_R2_MEDIA_URL).trim();
  return trimmed.replace(/\/+$/, '') || DEFAULT_R2_MEDIA_URL;
}

export function encodeMediaUrl(baseUrl: string, key: string, version?: string): string {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const cleanKey = key.replace(/^\/+/, '');
  const encodedPath = cleanKey
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const baseHref = `${cleanBase}/${encodedPath}`;
  if (!version) return baseHref;
  return `${baseHref}?v=${encodeURIComponent(version)}`;
}

export function getExtension(key: string): string {
  const clean = key.split('?')[0];
  const filename = clean.split('/').pop() || '';
  const dotIndex = filename.lastIndexOf('.');
  if (dotIndex <= 0) return '';
  return filename.slice(dotIndex).toLowerCase();
}

function getStem(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

export function isSupportedVideo(key: string): boolean {
  return SUPPORTED_VIDEO_EXTENSIONS.has(getExtension(key));
}

export function isSupportedImage(key: string): boolean {
  return SUPPORTED_IMAGE_EXTENSIONS.has(getExtension(key));
}

function getVersionToken(entry: MediaFileEntry): string | undefined {
  if (entry.etag) {
    return entry.etag.replace(/["']/g, '').slice(0, 12);
  }
  if (entry.uploaded) {
    const ms = Date.parse(entry.uploaded);
    if (!Number.isNaN(ms)) return String(ms);
  }
  return undefined;
}

function resolveCoverCategory(filenameLower: string): CategoryId | null {
  const stem = getStem(filenameLower);
  if (stem === 'ai') return 'ai';
  if (stem === '2d') return '2d';
  if (stem === 'film' || stem === 'films') return 'films';
  if (stem === 'ads' || stem === 'ad') return 'ads';
  return null;
}

function sortVideoSources(items: Array<{ url: string; ext: string }>): VideoSource[] {
  return [...items]
    .sort((a, b) => (VIDEO_EXTENSION_PRIORITY[a.ext] ?? 99) - (VIDEO_EXTENSION_PRIORITY[b.ext] ?? 99))
    .map((item) => ({
      src: item.url,
      type: getVideoMimeType(item.url),
    }));
}

export function resolveSectionFromKey(key: string): MediaSectionId | null {
  const cleanKey = key.replace(/^\/+/, '');
  const parts = cleanKey.split('/').filter(Boolean);
  if (parts.length === 0) return null;

  if (parts.length === 1) {
    const stemLower = getStem(parts[0]).toLowerCase();
    if (isSupportedVideo(cleanKey)) {
      if (stemLower === 'hero-video') return 'hero';
      if (stemLower === 'about') return 'about';
    }
    return null;
  }

  const folderLower = parts[0].toLowerCase();
  if ((folderLower === 'cover' || folderLower === 'covers') && isSupportedImage(cleanKey)) {
    return 'covers';
  }
  if (folderLower === 'floating' && isSupportedImage(cleanKey)) {
    return 'floating';
  }
  if (!isSupportedVideo(cleanKey)) {
    return null;
  }
  if (folderLower === 'ai') return 'ai';
  if (folderLower === '2d') return '2d';
  if (folderLower === 'film' || folderLower === 'films') return 'films';
  if (folderLower === 'ads') return 'ads';
  return null;
}

export function getLogicalProjectIdFromKey(key: string): string | null {
  const cleanKey = key.replace(/^\/+/, '');
  const parts = cleanKey.split('/').filter(Boolean);
  if (parts.length < 2 || !isSupportedVideo(cleanKey)) return null;
  const section = resolveSectionFromKey(cleanKey);
  if (section !== 'ai' && section !== '2d' && section !== 'films' && section !== 'ads') {
    return null;
  }
  const relativeStemLower = getStem(parts.slice(1).join('/').toLowerCase());
  return `${section}:${relativeStemLower}`;
}

export function buildAdminMediaItems(
  rawEntries: MediaFileEntry[],
  options: {
    mediaBaseUrl?: string;
    metadataStore?: ProjectsMetadataStore | null;
    includeInvalid?: boolean;
  }
): AdminMediaItem[] {
  const mediaBaseUrl = normalizeBaseUrl(options.mediaBaseUrl);
  const metadataMap = options.metadataStore?.projects || {};
  const includeInvalid = options.includeInvalid ?? true;
  const items: AdminMediaItem[] = [];

  for (const entry of rawEntries) {
    if (!entry || !entry.key || entry.key.endsWith('/')) continue;

    const isZeroByte = typeof entry.size === 'number' && entry.size <= 0;
    if (isZeroByte && !includeInvalid) continue;

    const filename = entry.key.split('/').pop() || '';
    if (!filename || filename.startsWith('.')) continue;

    const section = resolveSectionFromKey(entry.key);
    if (!section) continue;

    const isVideo = isSupportedVideo(entry.key);
    const ext = getExtension(entry.key).replace('.', '').toUpperCase();
    const version = entry.url ? undefined : getVersionToken(entry);
    const url = entry.url || encodeMediaUrl(mediaBaseUrl, entry.key, version);
    const stemLower = getStem(filename).toLowerCase();

    let projectId: string | undefined;
    let mappedTitle: string | undefined;
    let mappedSubtitle: string | undefined;
    let metaTitle: string | undefined;
    let metaDescription: string | undefined;
    let metaCategoryLabel: string | undefined;
    let metaSection: CategoryId | undefined;
    let metaPosterKey: string | undefined;
    let metaOrder: number | undefined;

    if (section === 'ai' || section === '2d' || section === 'films' || section === 'ads') {
      projectId = getLogicalProjectIdFromKey(entry.key) || undefined;
      const known = lookupKnownProject(section, stemLower);
      const saved = projectId ? metadataMap[projectId] : undefined;

      mappedTitle = saved?.title || known?.title;
      mappedSubtitle = saved?.categoryLabel ?? known?.category;

      metaTitle = saved?.title ?? known?.title ?? getStem(filename);
      metaDescription = saved?.description ?? '';
      metaCategoryLabel = saved?.categoryLabel ?? known?.category ?? '';
      metaSection = saved?.section ?? section;
      metaPosterKey = saved?.posterKey ?? '';
      metaOrder = saved?.order ?? known?.order;
    } else if (section === 'floating') {
      const known = KNOWN_FLOATING[filename.toLowerCase()];
      if (known) {
        mappedTitle = known.name;
      }
    }

    items.push({
      key: entry.key,
      filename,
      section,
      url,
      size: entry.size,
      format: ext,
      kind: isVideo ? 'video' : 'image',
      uploaded: entry.uploaded,
      etag: entry.etag,
      projectId,
      mappedTitle,
      mappedSubtitle,
      metaTitle,
      metaDescription,
      metaCategoryLabel,
      metaSection,
      metaPosterKey,
      metaOrder,
      isInvalid: isZeroByte,
      invalidReason: isZeroByte ? 'Zero-byte file (excluded from public site until replaced)' : undefined,
    });
  }

  return items.sort((a, b) => {
    if (Boolean(a.isInvalid) !== Boolean(b.isInvalid)) {
      return a.isInvalid ? -1 : 1;
    }
    const timeA = a.uploaded ? Date.parse(a.uploaded) : 0;
    const timeB = b.uploaded ? Date.parse(b.uploaded) : 0;
    if (timeB !== timeA) return timeB - timeA;
    return a.key.localeCompare(b.key);
  });
}

export function buildMediaInventory(
  rawEntries: MediaFileEntry[],
  options: {
    mediaBaseUrl?: string;
    source: 'r2' | 'local-dev' | 'fallback';
    fallbackOnEmpty?: boolean;
    metadataStore?: ProjectsMetadataStore | null;
  }
): MediaInventory {
  const mediaBaseUrl = normalizeBaseUrl(options.mediaBaseUrl);
  const fallbackOnEmpty = options.fallbackOnEmpty ?? (options.source !== 'r2');
  const metadataMap = options.metadataStore?.projects || {};

  const validEntries = rawEntries.filter((entry) => {
    if (!entry || !entry.key || entry.key.endsWith('/')) return false;
    if (typeof entry.size === 'number' && entry.size <= 0) return false;
    const filename = entry.key.split('/').pop() || '';
    if (!filename || filename.startsWith('.')) return false;
    return isSupportedVideo(entry.key) || isSupportedImage(entry.key);
  });

  const validImageUrlByKey = new Map<string, string>();
  const validImageUrlByLowerKey = new Map<string, string>();

  const heroVariants: Array<{ url: string; ext: string }> = [];
  const aboutVariants: Array<{ url: string; ext: string }> = [];

  const covers: Record<CategoryId, string> = {
    ai: '',
    '2d': '',
    films: '',
    ads: '',
  };

  type GroupedVideo = {
    folderCategory: CategoryId;
    projectId: string;
    stemLower: string;
    displayFilename: string;
    primaryKey: string;
    primarySize: number;
    primaryExt: string;
    variants: Array<{ url: string; ext: string }>;
  };

  const projectGroupsById = new Map<string, GroupedVideo>();
  const floatingEntries: Array<{ entry: MediaFileEntry; filename: string; url: string }> = [];

  for (const entry of validEntries) {
    const cleanKey = entry.key.replace(/^\/+/, '');
    const parts = cleanKey.split('/').filter(Boolean);
    if (parts.length === 0) continue;

    const version = entry.url ? undefined : getVersionToken(entry);
    const url = entry.url || encodeMediaUrl(mediaBaseUrl, cleanKey, version);
    const ext = getExtension(cleanKey);

    if (parts.length === 1) {
      const stemLower = getStem(parts[0]).toLowerCase();
      if (isSupportedVideo(cleanKey)) {
        if (stemLower === 'hero-video') {
          heroVariants.push({ url, ext });
        } else if (stemLower === 'about') {
          aboutVariants.push({ url, ext });
        }
      }
      continue;
    }

    const folderLower = parts[0].toLowerCase();
    const filename = parts[parts.length - 1];
    const filenameLower = filename.toLowerCase();
    const relativeInsideFolderLower = parts.slice(1).join('/').toLowerCase();

    if ((folderLower === 'cover' || folderLower === 'covers') && isSupportedImage(cleanKey)) {
      validImageUrlByKey.set(cleanKey, url);
      validImageUrlByLowerKey.set(cleanKey.toLowerCase(), url);
      const matchedCategory = resolveCoverCategory(filenameLower);
      if (matchedCategory) {
        covers[matchedCategory] = url;
      }
      continue;
    }

    if (folderLower === 'floating' && isSupportedImage(cleanKey)) {
      validImageUrlByKey.set(cleanKey, url);
      validImageUrlByLowerKey.set(cleanKey.toLowerCase(), url);
      floatingEntries.push({ entry, filename, url });
      continue;
    }

    if (!isSupportedVideo(cleanKey)) {
      continue;
    }

    let folderCategory: CategoryId | null = null;
    if (folderLower === 'ai') folderCategory = 'ai';
    else if (folderLower === '2d') folderCategory = '2d';
    else if (folderLower === 'film' || folderLower === 'films') folderCategory = 'films';
    else if (folderLower === 'ads') folderCategory = 'ads';

    if (!folderCategory) continue;

    const relativeStemLower = getStem(relativeInsideFolderLower);
    const projectId = `${folderCategory}:${relativeStemLower}`;
    const stemLower = parts.length === 2 ? getStem(filenameLower) : relativeStemLower;
    const existing = projectGroupsById.get(projectId);
    if (existing) {
      existing.variants.push({ url, ext });
    } else {
      projectGroupsById.set(projectId, {
        folderCategory,
        projectId,
        stemLower,
        displayFilename: filename,
        primaryKey: entry.key,
        primarySize: entry.size,
        primaryExt: ext,
        variants: [{ url, ext }],
      });
    }
  }

  let heroVideoSources = sortVideoSources(heroVariants);
  let aboutVideoSources = sortVideoSources(aboutVariants);

  if (fallbackOnEmpty) {
    if (heroVideoSources.length === 0) {
      heroVideoSources = [{ src: encodeMediaUrl(mediaBaseUrl, 'hero-video.webm'), type: 'video/webm' }];
    }
    if (aboutVideoSources.length === 0) {
      aboutVideoSources = [{ src: encodeMediaUrl(mediaBaseUrl, 'about.webm'), type: 'video/webm' }];
    }
  }

  const heroVideo = heroVideoSources[0]?.src || '';
  const aboutVideo = aboutVideoSources[0]?.src || '';

  type BucketProjectItem = {
    order: number;
    hasExplicitOrder: boolean;
    filename: string;
    stemLower: string;
    project: Project;
  };

  const categoryBuckets: Record<CategoryId, BucketProjectItem[]> = {
    ai: [],
    '2d': [],
    films: [],
    ads: [],
  };

  let nextDynamicId = 1000;

  for (const group of projectGroupsById.values()) {
    const videoSources = sortVideoSources(group.variants);
    const primarySrc = videoSources[0]?.src || '';
    const saved = metadataMap[group.projectId];
    const targetCategory: CategoryId = saved?.section || group.folderCategory;
    const known = lookupKnownProject(group.folderCategory, group.stemLower);

    const resolvedTitle = saved?.title || known?.title || getStem(group.displayFilename);
    const resolvedCategoryLabel =
      saved?.categoryLabel !== undefined ? saved.categoryLabel : known?.category || '';
    const resolvedDescription = saved?.description || '';

    let resolvedPosterUrl: string | undefined;
    if (saved?.posterKey) {
      resolvedPosterUrl =
        validImageUrlByKey.get(saved.posterKey) ||
        validImageUrlByLowerKey.get(saved.posterKey.toLowerCase());
    }

    const hasExplicitOrder = typeof saved?.order === 'number' || Boolean(known);
    const order =
      typeof saved?.order === 'number'
        ? saved.order
        : known
          ? known.order
          : Number.MAX_SAFE_INTEGER;

    const project: Project = {
      id: known ? known.id : nextDynamicId++,
      projectId: group.projectId,
      title: resolvedTitle,
      category: resolvedCategoryLabel,
      description: resolvedDescription || undefined,
      poster: resolvedPosterUrl,
      posterKey: saved?.posterKey || undefined,
      order: typeof saved?.order === 'number' ? saved.order : known?.order,
      video: primarySrc,
      videoSources,
      aspectRatio: known ? known.aspectRatio : 'auto',
      key: group.primaryKey,
      filename: group.displayFilename,
      size: group.primarySize,
      format: group.primaryExt.replace('.', '').toUpperCase(),
    };

    categoryBuckets[targetCategory].push({
      order,
      hasExplicitOrder,
      filename: group.displayFilename,
      stemLower: group.stemLower,
      project,
    });
  }

  const categories = {} as Record<CategoryId, CategoryData>;

  for (const catId of ['ai', '2d', 'films', 'ads'] as CategoryId[]) {
    const config = CATEGORY_CONFIGS[catId];
    const bucketItems = categoryBuckets[catId];

    bucketItems.sort((a, b) => {
      if (a.order !== b.order) return a.order - b.order;
      return a.filename.localeCompare(b.filename);
    });

    const projects = bucketItems.map((i) => i.project);

    let previewVideo = '';
    let previewVideoSources: VideoSource[] = [];
    for (const preferredStem of config.preferredPreviewStems) {
      const matched = bucketItems.find(
        (item) =>
          item.stemLower === preferredStem ||
          item.stemLower.replace(/\s*\(\d+\)$/, '') === preferredStem
      );
      if (matched) {
        previewVideo = matched.project.video;
        previewVideoSources = matched.project.videoSources || [];
        break;
      }
    }
    if (!previewVideo && projects.length > 0) {
      previewVideo = projects[0].video;
      previewVideoSources = projects[0].videoSources || [];
    }

    categories[catId] = {
      id: config.id,
      title: config.title,
      label: config.label,
      description: config.description,
      coverImage: covers[catId],
      previewVideo,
      previewVideoSources,
      projects,
    };
  }

  const knownFloatingItems: Array<{ order: number; item: FloatingItem }> = [];
  const extraFloatingItems: Array<{ filename: string; url: string; key: string }> = [];

  for (const item of floatingEntries) {
    const filenameLower = item.filename.toLowerCase();
    const known = KNOWN_FLOATING[filenameLower];
    if (known) {
      knownFloatingItems.push({
        order: known.order,
        item: {
          id: known.id,
          src: item.url,
          size: known.size,
          initialPos: known.initialPos,
          targetPos: known.targetPos,
          name: known.name,
          key: item.entry.key,
        },
      });
    } else {
      extraFloatingItems.push({
        filename: item.filename,
        url: item.url,
        key: item.entry.key,
      });
    }
  }

  knownFloatingItems.sort((a, b) => a.order - b.order);
  extraFloatingItems.sort((a, b) => a.filename.localeCompare(b.filename));

  const floating: FloatingItem[] = [
    ...knownFloatingItems.map((i) => i.item),
    ...extraFloatingItems.map((extra, index) => {
      const slot = computeDynamicFloatingSlot(index, extraFloatingItems.length);
      return {
        id: 100 + index,
        src: extra.url,
        size: slot.size,
        initialPos: slot.initialPos,
        targetPos: slot.targetPos,
        name: getStem(extra.filename),
        key: extra.key,
      };
    }),
  ];

  return {
    source: options.source,
    mediaBaseUrl,
    heroVideo,
    heroVideoSources,
    aboutVideo,
    aboutVideoSources,
    covers,
    categories,
    floating,
  };
}

export function createEmptyInventory(
  mediaBaseUrl = DEFAULT_R2_MEDIA_URL,
  source: MediaInventory['source'] = 'r2'
): MediaInventory {
  return buildMediaInventory([], {
    mediaBaseUrl,
    source,
    fallbackOnEmpty: false,
  });
}

// Exact verified non-zero video keys currently in the R2 bucket `moka`
export const KNOWN_R2_VIDEO_KEYS = [
  'hero-video.webm',
  'about.webm',
  'ai/vid1.webm',
  'ai/vid12.webm',
  'ai/vid5 (2).webm',
  '2d/vid3.webm',
  '2d/vid4.webm',
  '2d/vid5.webm',
  '2d/vid8.webm',
  '2d/vid9.webm',
  '2d/vid10.webm',
  'Film/vid2.webm',
  'Film/vid4 (2).webm',
  'ads/vid3 (1).webm',
  'ads/vid4 (1).webm',
  'ads/vid5 (1).webm',
  'ads/vid7.webm',
] as const;

export const DEV_PROBE_CANDIDATE_KEYS: string[] = Array.from(
  new Set([
    ...KNOWN_R2_VIDEO_KEYS,
    'hero-video.mp4',
    'about.mp4',
    ...Object.keys(KNOWN_PROJECTS.ai).flatMap((stem) => [`ai/${stem}.webm`, `ai/${stem}.mp4`]),
    ...Object.keys(KNOWN_PROJECTS['2d']).flatMap((stem) => [`2d/${stem}.webm`, `2d/${stem}.mp4`]),
    ...Object.keys(KNOWN_PROJECTS.films).flatMap((stem) => [`Film/${stem}.webm`, `Film/${stem}.mp4`]),
    ...Object.keys(KNOWN_PROJECTS.ads).flatMap((stem) => [`ads/${stem}.webm`, `ads/${stem}.mp4`]),
  ])
);

export function buildDevFallbackInventory(mediaBaseUrl = DEFAULT_R2_MEDIA_URL): MediaInventory {
  const localEntries: MediaFileEntry[] = [
    ...KNOWN_R2_VIDEO_KEYS.map((key) => ({ key, size: 1 })),
    { key: 'Cover/ai.png', size: 1, url: '/src/assets/cover/ai.png' },
    { key: 'Cover/2D.png', size: 1, url: '/src/assets/cover/2D.png' },
    { key: 'Cover/film.png', size: 1, url: '/src/assets/cover/film.png' },
    { key: 'Cover/ads.png', size: 1, url: '/src/assets/cover/ads.png' },
    { key: 'Floating/1.jpg', size: 1, url: '/src/assets/floating/1.jpg' },
    { key: 'Floating/2.png', size: 1, url: '/src/assets/floating/2.png' },
    { key: 'Floating/3.png', size: 1, url: '/src/assets/floating/3.png' },
    { key: 'Floating/4.jpg', size: 1, url: '/src/assets/floating/4.jpg' },
    { key: 'Floating/5.jpg', size: 1, url: '/src/assets/floating/5.jpg' },
    { key: 'Floating/6.jpg', size: 1, url: '/src/assets/floating/6.jpg' },
    { key: 'Floating/7.jpg', size: 1, url: '/src/assets/floating/7.jpg' },
    { key: 'Floating/8.png', size: 1, url: '/src/assets/floating/8.png' },
    { key: 'Floating/9.jpg', size: 1, url: '/src/assets/floating/9.jpg' },
    { key: 'Floating/10.png', size: 1, url: '/src/assets/floating/10.png' },
    { key: 'Floating/11.png', size: 1, url: '/src/assets/floating/11.png' },
  ];

  return buildMediaInventory(localEntries, {
    mediaBaseUrl,
    source: 'local-dev',
    fallbackOnEmpty: true,
  });
}

export function buildProdFallbackInventory(mediaBaseUrl = DEFAULT_R2_MEDIA_URL): MediaInventory {
  const r2Entries: MediaFileEntry[] = KNOWN_R2_VIDEO_KEYS.map((key) => ({ key, size: 1 }));

  return buildMediaInventory(r2Entries, {
    mediaBaseUrl,
    source: 'fallback',
    fallbackOnEmpty: true,
  });
}
