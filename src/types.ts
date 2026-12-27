export type CategoryId = 'ai' | '2d' | 'films' | 'ads';

export type MediaSectionId =
  | 'hero'
  | 'about'
  | 'ai'
  | '2d'
  | 'films'
  | 'ads'
  | 'covers'
  | 'floating';

export interface VideoSource {
  src: string;
  type: string;
}

export interface Project {
  id: number;
  projectId?: string;
  title: string;
  category: string;
  description?: string;
  poster?: string;
  posterKey?: string;
  order?: number;
  video: string;
  videoSources?: VideoSource[];
  aspectRatio: 'square' | 'portrait' | 'wide' | 'auto';
  key?: string;
  filename?: string;
  size?: number;
  format?: string;
}

export interface CategoryData {
  id: CategoryId;
  title: string;
  label: string;
  description: string;
  coverImage: string;
  previewVideo: string;
  previewVideoSources?: VideoSource[];
  projects: Project[];
}

export interface FloatingItem {
  id: number;
  src: string;
  size: number;
  initialPos: { top?: string; left?: string; right?: string; bottom?: string };
  targetPos: { x: number; y: number };
  name: string;
  key?: string;
}

export interface MediaInventory {
  source: 'r2' | 'local-dev' | 'fallback';
  mediaBaseUrl: string;
  heroVideo: string;
  heroVideoSources?: VideoSource[];
  aboutVideo: string;
  aboutVideoSources?: VideoSource[];
  covers: Record<CategoryId, string>;
  categories: Record<CategoryId, CategoryData>;
  floating: FloatingItem[];
}

export interface ProjectMetadataRecord {
  id: string;
  title?: string;
  description?: string;
  categoryLabel?: string;
  section?: CategoryId;
  posterKey?: string;
  order?: number;
  updatedAt?: string;
}

export interface ProjectsMetadataStore {
  version: 1;
  updatedAt: string;
  projects: Record<string, ProjectMetadataRecord>;
}

export interface AdminMediaItem {
  key: string;
  filename: string;
  section: MediaSectionId;
  url: string;
  size: number;
  format: string;
  kind: 'video' | 'image';
  uploaded?: string;
  etag?: string;
  projectId?: string;
  mappedTitle?: string;
  mappedSubtitle?: string;
  metaTitle?: string;
  metaDescription?: string;
  metaCategoryLabel?: string;
  metaSection?: CategoryId;
  metaPosterKey?: string;
  metaOrder?: number;
  isInvalid?: boolean;
  invalidReason?: string;
}

export interface AdminMediaResponse {
  mode: 'r2' | 'local-dev';
  mediaBaseUrl: string;
  totalBytes: number;
  totalCount: number;
  userEmail: string;
  metadataEtag?: string;
  availableImages: Array<{ key: string; url: string }>;
  items: AdminMediaItem[];
}

export interface AdminSessionStatus {
  authenticated: boolean;
  configured: boolean;
  mode: 'r2' | 'local-dev';
  userEmail?: string;
  error?: string;
}
