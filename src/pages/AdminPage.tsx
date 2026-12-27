import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckSquare,
  Cloud,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Pencil,
  Play,
  RefreshCw,
  Replace,
  Save,
  Search,
  Sparkles,
  Square,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useMedia } from '../context/MediaContext';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_VIDEO_EXTENSIONS,
  IMAGE_SECTIONS,
  MAX_UPLOAD_BYTES,
  SECTION_FOLDER_PREFIX,
  VIDEO_SECTIONS,
} from '../media/validation';
import type {
  AdminMediaItem,
  AdminMediaResponse,
  AdminSessionStatus,
  CategoryId,
  MediaSectionId,
} from '../types';

type NavSectionId = 'all' | MediaSectionId;
type SortOption = 'newest' | 'name' | 'size' | 'section';

interface SectionMeta {
  id: NavSectionId;
  label: string;
  shortLabel: string;
  hint: string;
}

const SECTION_LIST: SectionMeta[] = [
  {
    id: 'all',
    label: 'All Media',
    shortLabel: 'All',
    hint: 'Complete media library across your storage bucket.',
  },
  {
    id: 'hero',
    label: 'Hero Video',
    shortLabel: 'Hero',
    hint: 'Homepage hero background loop. Uploads target hero-video.<ext>.',
  },
  {
    id: 'about',
    label: 'About Video',
    shortLabel: 'About',
    hint: 'Philosophy showcase video. Uploads target about.<ext>.',
  },
  {
    id: 'ai',
    label: 'AI Videos',
    shortLabel: 'AI',
    hint: 'Stored in ai/. Edit titles, descriptions, posters, and category assignments on each video.',
  },
  {
    id: '2d',
    label: '2D Animation',
    shortLabel: '2D',
    hint: 'Stored in 2d/. Edit titles, descriptions, posters, and order persistently.',
  },
  {
    id: 'films',
    label: 'Films',
    shortLabel: 'Films',
    hint: 'Stored in Film/ (case-sensitive folder).',
  },
  {
    id: 'ads',
    label: 'Commercials',
    shortLabel: 'Ads',
    hint: 'Stored in ads/. Supports Unicode and Arabic titles seamlessly.',
  },
  {
    id: 'covers',
    label: 'Category Covers',
    shortLabel: 'Covers',
    hint: 'Stored in Cover/. Standard slot names: 2D.png, ai.png, film.png, ads.png.',
  },
  {
    id: 'floating',
    label: 'Floating Media',
    shortLabel: 'Floating',
    hint: 'Stored in Floating/. Displayed in the collaborations orbital showcase.',
  },
];

const PORTFOLIO_CATEGORY_OPTIONS: Array<{ id: CategoryId; label: string }> = [
  { id: 'ai', label: 'AI Projects' },
  { id: '2d', label: '2D Animation' },
  { id: 'films', label: 'Films' },
  { id: 'ads', label: 'Commercial Ads' },
];

interface UploadJob {
  id: string;
  file: File;
  section: MediaSectionId;
  targetKey?: string;
  progress: number;
  status: 'uploading' | 'done' | 'conflict' | 'error';
  message?: string;
  conflictKey?: string;
}

interface MetadataFormState {
  title: string;
  categoryLabel: string;
  description: string;
  section: CategoryId;
  posterKey: string;
  order: string;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / Math.pow(1024, exp);
  return `${value >= 10 || exp === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[exp]}`;
}

function formatDate(iso?: string): string {
  if (!iso) return '—';
  const ts = Date.parse(iso);
  if (Number.isNaN(ts)) return '—';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(new Date(ts));
}

function getSectionLabel(section: MediaSectionId): string {
  return SECTION_LIST.find((s) => s.id === section)?.label || section;
}

function getAcceptForSection(section: MediaSectionId): string {
  if (IMAGE_SECTIONS.has(section)) {
    return Array.from(ALLOWED_IMAGE_EXTENSIONS).join(',');
  }
  return Array.from(ALLOWED_VIDEO_EXTENSIONS).join(',');
}

function isPortfolioSection(section: MediaSectionId): section is CategoryId {
  return section === 'ai' || section === '2d' || section === 'films' || section === 'ads';
}

export default function AdminPage() {
  const { refreshMedia } = useMedia();
  const [session, setSession] = useState<AdminSessionStatus | null>(null);
  const [inventory, setInventory] = useState<AdminMediaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [accessError, setAccessError] = useState<{
    status: number;
    message: string;
    missingVars?: string[];
  } | null>(null);

  const [activeSection, setActiveSection] = useState<NavSectionId>('all');
  const [uploadSection, setUploadSection] = useState<MediaSectionId>('ai');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [showInvalidOnly, setShowInvalidOnly] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());

  const [isDragging, setIsDragging] = useState(false);
  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [bannerFeedback, setBannerFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const [replaceTarget, setReplaceTarget] = useState<AdminMediaItem | null>(null);
  const [deleteTargets, setDeleteTargets] = useState<AdminMediaItem[]>([]);
  const [isDeleting, setIsDeleting] = useState(false);
  const [previewItem, setPreviewItem] = useState<AdminMediaItem | null>(null);

  const [editingItem, setEditingItem] = useState<AdminMediaItem | null>(null);
  const [metaForm, setMetaForm] = useState<MetadataFormState>({
    title: '',
    categoryLabel: '',
    description: '',
    section: 'ai',
    posterKey: '',
    order: '',
  });
  const [savingMeta, setSavingMeta] = useState(false);
  const [metaError, setMetaError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Media Studio | Moka Admin';

    let robotsMeta = document.querySelector('meta[name="robots"]') as HTMLMetaElement | null;
    const createdMeta = !robotsMeta;
    const prevContent = robotsMeta?.content || '';
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.content = 'noindex, nofollow';

    return () => {
      document.title = prevTitle;
      if (robotsMeta) {
        if (createdMeta) {
          robotsMeta.remove();
        } else {
          robotsMeta.content = prevContent;
        }
      }
    };
  }, []);

  useEffect(() => {
    if (activeSection !== 'all') {
      setUploadSection(activeSection);
    }
    setSelectedKeys(new Set());
  }, [activeSection]);

  const loadAdminData = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }

    try {
      const sessionResp = await fetch('/api/admin/session', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      const sessionContentType = (sessionResp.headers.get('content-type') || '').toLowerCase();
      if (sessionResp.redirected || (!sessionContentType.includes('application/json') && sessionResp.ok)) {
        setAccessError({
          status: 401,
          message:
            'Your Cloudflare Access session requires re-authentication. Click "Sign In / Reload" to continue.',
        });
        setInventory(null);
        return;
      }

      const sessionPayload = (await sessionResp.json().catch(() => null)) as
        | (AdminSessionStatus & { error?: string; missingVars?: string[] })
        | null;

      if (!sessionResp.ok || !sessionPayload?.authenticated) {
        setAccessError({
          status: sessionResp.status || 401,
          message:
            sessionPayload?.error ||
            'Cloudflare Access authentication is required to open the Moka Media Studio.',
          missingVars: sessionPayload?.missingVars,
        });
        setSession(sessionPayload);
        setInventory(null);
        return;
      }

      setSession(sessionPayload);
      setAccessError(null);

      const mediaResp = await fetch('/api/admin/media', {
        method: 'GET',
        cache: 'no-store',
        headers: { Accept: 'application/json' },
      });

      const mediaContentType = (mediaResp.headers.get('content-type') || '').toLowerCase();
      if (mediaResp.redirected || (!mediaContentType.includes('application/json') && mediaResp.ok)) {
        setAccessError({
          status: 401,
          message:
            'Your Cloudflare Access session expired while loading media. Click "Sign In / Reload" to continue.',
        });
        setInventory(null);
        return;
      }

      const mediaPayload = (await mediaResp.json().catch(() => null)) as
        | (AdminMediaResponse & { error?: string })
        | null;

      if (!mediaResp.ok || !mediaPayload || !Array.isArray(mediaPayload.items)) {
        throw new Error(mediaPayload?.error || `Failed to load media (${mediaResp.status})`);
      }

      setInventory(mediaPayload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to reach media management API.';
      const looksLikeAccessRedirect =
        err instanceof TypeError && /fetch|network/i.test(msg);

      if (isInitial || looksLikeAccessRedirect) {
        setAccessError({
          status: looksLikeAccessRedirect ? 401 : 500,
          message: looksLikeAccessRedirect
            ? 'Could not verify your Cloudflare Access session (browser blocked a cross-origin Access login redirect). Reload the page to sign in cleanly.'
            : msg,
        });
        setInventory(null);
      } else {
        setBannerFeedback({
          type: 'error',
          text: msg,
        });
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadAdminData(true);
  }, [loadAdminData]);

  useEffect(() => {
    if (!previewItem && !editingItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingItem && !savingMeta) setEditingItem(null);
        else if (previewItem) setPreviewItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewItem, editingItem, savingMeta]);

  const invalidCount = useMemo(() => {
    if (!inventory) return 0;
    return inventory.items.filter((i) => i.isInvalid).length;
  }, [inventory]);

  useEffect(() => {
    if (invalidCount === 0 && showInvalidOnly) {
      setShowInvalidOnly(false);
    }
  }, [invalidCount, showInvalidOnly]);

  const countsBySection = useMemo(() => {
    const counts: Record<NavSectionId, number> = {
      all: 0,
      hero: 0,
      about: 0,
      ai: 0,
      '2d': 0,
      films: 0,
      ads: 0,
      covers: 0,
      floating: 0,
    };
    if (!inventory) return counts;
    counts.all = inventory.items.length;
    for (const item of inventory.items) {
      counts[item.section] = (counts[item.section] || 0) + 1;
    }
    return counts;
  }, [inventory]);

  const filteredItems = useMemo(() => {
    if (!inventory) return [];
    const q = searchQuery.trim().toLowerCase();

    const list = inventory.items.filter((item) => {
      if (showInvalidOnly && !item.isInvalid) {
        return false;
      }
      if (activeSection !== 'all') {
        const matchesStorageSection = item.section === activeSection;
        const matchesDisplaySection = item.metaSection === activeSection;
        if (!matchesStorageSection && !matchesDisplaySection) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.filename.toLowerCase().includes(q) ||
        item.key.toLowerCase().includes(q) ||
        (item.mappedTitle || '').toLowerCase().includes(q) ||
        (item.mappedSubtitle || '').toLowerCase().includes(q) ||
        (item.metaDescription || '').toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    sorted.sort((a, b) => {
      if (sortBy === 'name') return a.filename.localeCompare(b.filename);
      if (sortBy === 'size') return b.size - a.size;
      if (sortBy === 'section') {
        if (a.section !== b.section) return a.section.localeCompare(b.section);
        return a.filename.localeCompare(b.filename);
      }
      if (Boolean(a.isInvalid) !== Boolean(b.isInvalid)) {
        return a.isInvalid ? -1 : 1;
      }
      const timeA = a.uploaded ? Date.parse(a.uploaded) : 0;
      const timeB = b.uploaded ? Date.parse(b.uploaded) : 0;
      if (timeB !== timeA) return timeB - timeA;
      return a.key.localeCompare(b.key);
    });

    return sorted;
  }, [inventory, activeSection, searchQuery, sortBy, showInvalidOnly]);

  const activeSectionMeta = useMemo(
    () => SECTION_LIST.find((s) => s.id === activeSection) || SECTION_LIST[0],
    [activeSection]
  );

  const openMetadataEditor = (item: AdminMediaItem) => {
    const defaultSection: CategoryId = isPortfolioSection(item.section) ? item.section : 'ai';
    setEditingItem(item);
    setMetaError(null);
    setMetaForm({
      title: item.metaTitle ?? item.mappedTitle ?? item.filename.replace(/\.[^/.]+$/, ''),
      categoryLabel: item.metaCategoryLabel ?? item.mappedSubtitle ?? '',
      description: item.metaDescription ?? '',
      section: item.metaSection ?? defaultSection,
      posterKey: item.metaPosterKey ?? '',
      order: typeof item.metaOrder === 'number' ? String(item.metaOrder) : '',
    });
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem || !editingItem.projectId) return;

    setSavingMeta(true);
    setMetaError(null);

    try {
      const orderTrimmed = metaForm.order.trim();
      const bodyPayload: Record<string, unknown> = {
        projectId: editingItem.projectId,
        expectedEtag: inventory?.metadataEtag || '',
        title: metaForm.title,
        categoryLabel: metaForm.categoryLabel,
        description: metaForm.description,
        section: metaForm.section,
        posterKey: metaForm.posterKey,
      };
      if (orderTrimmed !== '') {
        bodyPayload.order = Number(orderTrimmed);
      }

      const resp = await fetch('/api/admin/metadata', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MokaAdmin',
        },
        body: JSON.stringify(bodyPayload),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        error?: string;
        code?: string;
        metadataEtag?: string;
      };

      if (resp.status === 409) {
        setMetaError(payload.error || 'Metadata was updated concurrently. Refreshing latest library...');
        await loadAdminData(false);
        return;
      }

      if (!resp.ok) {
        throw new Error(payload.error || `Failed to save details (${resp.status})`);
      }

      const updatedTitle = metaForm.title.trim() || editingItem.filename;
      setEditingItem(null);
      setBannerFeedback({
        type: 'success',
        text: `Saved project details for "${updatedTitle}".`,
      });
      await Promise.all([loadAdminData(false), refreshMedia({ bustCache: true })]);
    } catch (err) {
      setMetaError(err instanceof Error ? err.message : 'Failed to save project details.');
    } finally {
      setSavingMeta(false);
    }
  };

  const runUpload = useCallback(
    (
      file: File,
      section: MediaSectionId,
      options?: { targetKey?: string; overwrite?: boolean; jobId?: string }
    ) => {
      const jobId = options?.jobId || `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const isReplace = Boolean(options?.targetKey);
      const overwrite = isReplace || Boolean(options?.overwrite);

      const initialJob: UploadJob = {
        id: jobId,
        file,
        section,
        targetKey: options?.targetKey,
        progress: 0,
        status: 'uploading',
      };

      setUploadJobs((prev) => {
        const exists = prev.some((j) => j.id === jobId);
        return exists
          ? prev.map((j) => (j.id === jobId ? initialJob : j))
          : [initialJob, ...prev].slice(0, 12);
      });

      return new Promise<void>((resolve) => {
        if (file.size <= 0) {
          setUploadJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? { ...j, status: 'error', message: 'Empty or zero-byte files are not allowed.' }
                : j
            )
          );
          resolve();
          return;
        }

        if (file.size > MAX_UPLOAD_BYTES) {
          setUploadJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? { ...j, status: 'error', message: 'File exceeds the 100 MiB single-upload limit.' }
                : j
            )
          );
          resolve();
          return;
        }

        const formData = new FormData();
        formData.append('section', section);
        if (options?.targetKey) {
          formData.append('targetKey', options.targetKey);
        }
        if (overwrite) {
          formData.append('overwrite', 'true');
        }
        formData.append('file', file);

        const xhr = new XMLHttpRequest();
        xhr.open(isReplace ? 'PUT' : 'POST', isReplace ? '/api/admin/replace' : '/api/admin/upload');
        xhr.setRequestHeader('X-Requested-With', 'MokaAdmin');

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            const pct = Math.min(99, Math.round((event.loaded / event.total) * 100));
            setUploadJobs((prev) =>
              prev.map((j) => (j.id === jobId ? { ...j, progress: pct } : j))
            );
          }
        };

        xhr.onload = async () => {
          let payload: { error?: string; code?: string; key?: string; uploaded?: AdminMediaItem } = {};
          try {
            payload = JSON.parse(xhr.responseText || '{}');
          } catch {
            // ignore non-JSON body
          }

          if (xhr.status >= 200 && xhr.status < 300) {
            setUploadJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      progress: 100,
                      status: 'done',
                      message: isReplace ? 'Replaced successfully' : 'Uploaded to library',
                    }
                  : j
              )
            );
            setBannerFeedback({
              type: 'success',
              text: `${isReplace ? 'Replaced' : 'Uploaded'} ${payload.uploaded?.key || file.name}.`,
            });
            await Promise.all([loadAdminData(false), refreshMedia({ bustCache: true })]);
          } else if (xhr.status === 409) {
            setUploadJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: 'conflict',
                      conflictKey: payload.key,
                      message: payload.error || 'A file with this key already exists.',
                    }
                  : j
              )
            );
          } else {
            setUploadJobs((prev) =>
              prev.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      status: 'error',
                      message: payload.error || `Upload failed (${xhr.status})`,
                    }
                  : j
              )
            );
          }
          resolve();
        };

        xhr.onerror = () => {
          setUploadJobs((prev) =>
            prev.map((j) =>
              j.id === jobId ? { ...j, status: 'error', message: 'Network error during upload.' } : j
            )
          );
          resolve();
        };

        xhr.send(formData);
      });
    },
    [loadAdminData, refreshMedia]
  );

  const handleFilesSelected = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    setBannerFeedback(null);
    const targetSection = activeSection === 'all' ? uploadSection : activeSection;

    for (const file of files) {
      await runUpload(file, targetSection);
    }
  };

  const handleReplacePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const target = replaceTarget;
    e.target.value = '';
    setReplaceTarget(null);
    if (!file || !target) return;
    setBannerFeedback(null);
    await runUpload(file, target.section, { targetKey: target.key, overwrite: true });
  };

  const triggerReplace = (item: AdminMediaItem) => {
    setReplaceTarget(item);
    setTimeout(() => {
      replaceInputRef.current?.click();
    }, 0);
  };

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    if (filteredItems.length === 0) return;
    const allSelected = filteredItems.every((item) => selectedKeys.has(item.key));
    if (allSelected) {
      setSelectedKeys(new Set());
    } else {
      setSelectedKeys(new Set(filteredItems.map((item) => item.key)));
    }
  };

  const openBulkDelete = () => {
    if (!inventory || selectedKeys.size === 0) return;
    const targets = inventory.items.filter((item) => selectedKeys.has(item.key));
    if (targets.length > 0) setDeleteTargets(targets);
  };

  const confirmDelete = async () => {
    if (deleteTargets.length === 0) return;
    setIsDeleting(true);
    setBannerFeedback(null);

    try {
      const resp = await fetch('/api/admin/media', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'MokaAdmin',
        },
        body: JSON.stringify({
          keys: deleteTargets.map((t) => t.key),
          confirm: true,
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as { error?: string; count?: number };
      if (!resp.ok) {
        throw new Error(payload.error || `Delete failed (${resp.status})`);
      }

      const removedCount = payload.count ?? deleteTargets.length;
      setSelectedKeys((prev) => {
        const next = new Set(prev);
        for (const t of deleteTargets) next.delete(t.key);
        return next;
      });
      setDeleteTargets([]);
      setBannerFeedback({
        type: 'success',
        text: `Removed ${removedCount} ${removedCount === 1 ? 'file' : 'files'} from ${
          inventory?.mode === 'r2' ? 'Cloudflare R2' : 'local preview assets'
        }.`,
      });
      await Promise.all([loadAdminData(false), refreshMedia({ bustCache: true })]);
    } catch (err) {
      setBannerFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete selected media.',
      });
    } finally {
      setIsDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="w-8 h-8 rounded-full border-2 border-violet-400/30 border-t-violet-400 animate-spin" />
          <p className="text-xs uppercase tracking-[0.35em] text-white/60">
            Verifying Studio Session
          </p>
        </div>
      </div>
    );
  }

  if (accessError) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center p-6">
        <div className="max-w-lg w-full rounded-2xl border border-white/10 bg-white/[0.02] p-8">
          <div className="w-11 h-11 rounded-full bg-violet-500/15 border border-violet-400/30 flex items-center justify-center mb-5 text-violet-300">
            <Lock size={18} />
          </div>
          <p className="text-[10px] uppercase tracking-[0.35em] text-violet-300 mb-2">
            Moka Studio Admin
          </p>
          <h1 className="text-2xl font-medium tracking-tight mb-3">
            {accessError.status === 503
              ? 'Administration Setup Required'
              : accessError.status === 403
                ? 'Access Denied'
                : accessError.status >= 500
                  ? 'Media Library Error'
                  : 'Authentication Required'}
          </h1>
          <p className="text-sm text-white/65 leading-relaxed mb-5">{accessError.message}</p>

          {accessError.missingVars && accessError.missingVars.length > 0 && (
            <div className="mb-6 rounded-xl border border-violet-400/25 bg-violet-500/10 p-4 text-xs text-white/80 space-y-2">
              <p className="font-medium text-violet-200 uppercase tracking-[0.18em] text-[10px]">
                Missing Worker Variables / Secrets
              </p>
              <ul className="list-disc pl-5 space-y-1 font-mono text-white/90">
                {accessError.missingVars.map((name) => (
                  <li key={name}>{name}</li>
                ))}
              </ul>
              <p className="text-white/60 leading-relaxed pt-1">
                Configure these in Cloudflare Dashboard → Workers &amp; Pages → moka-animation → Settings → Variables and Secrets, and protect <code className="text-violet-200">/admin*</code> and <code className="text-violet-200">/api/admin*</code> in Cloudflare Zero Trust.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {accessError.status === 401 && (
              <button
                type="button"
                onClick={() => window.location.assign('/admin')}
                className="px-5 py-2.5 rounded-full bg-violet-500 text-white text-xs uppercase tracking-[0.25em] hover:bg-violet-400 transition-colors cursor-pointer"
              >
                Sign In / Reload
              </button>
            )}
            <button
              type="button"
              onClick={() => loadAdminData(true)}
              className="px-5 py-2.5 rounded-full bg-violet-500/20 border border-violet-400/40 text-xs uppercase tracking-[0.25em] text-violet-200 hover:bg-violet-500/30 transition-colors cursor-pointer"
            >
              Retry Check
            </button>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-full border border-white/20 text-xs uppercase tracking-[0.25em] hover:bg-white hover:text-black transition-colors"
            >
              Return to Portfolio
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const effectiveUploadSection = activeSection === 'all' ? uploadSection : activeSection;
  const acceptString =
    activeSection === 'all'
      ? Array.from(new Set([...ALLOWED_VIDEO_EXTENSIONS, ...ALLOWED_IMAGE_EXTENSIONS])).join(',')
      : getAcceptForSection(effectiveUploadSection);
  const allVisibleSelected =
    filteredItems.length > 0 && filteredItems.every((item) => selectedKeys.has(item.key));

  const selectedPosterPreviewUrl =
    metaForm.posterKey && inventory?.availableImages
      ? inventory.availableImages.find((img) => img.key === metaForm.posterKey)?.url || ''
      : '';

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-violet-500/30">
      {/* Hidden input for exact-key replacement */}
      <input
        ref={replaceInputRef}
        type="file"
        accept={replaceTarget ? getAcceptForSection(replaceTarget.section) : undefined}
        onChange={handleReplacePicked}
        className="hidden"
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-background/90 backdrop-blur-xl">
        <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Link
              to="/"
              className="text-lg sm:text-xl font-medium tracking-tight text-white hover:text-violet-300 transition-colors shrink-0"
            >
              Moka <span className="font-display italic text-white/70">Studio</span>
            </Link>
            <span className="hidden sm:inline-block h-4 w-px bg-white/15" />
            <span
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium border ${
                inventory?.mode === 'r2'
                  ? 'bg-violet-500/12 border-violet-400/30 text-violet-200'
                  : 'bg-amber-500/12 border-amber-400/30 text-amber-200'
              }`}
            >
              <Cloud size={12} />
              {inventory?.mode === 'r2'
                ? 'Cloudflare R2 · MOKA_BUCKET'
                : 'AI Studio Local Dev Preview'}
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
            {session?.userEmail && (
              <span className="hidden lg:inline-block text-xs text-white/55 truncate max-w-[220px]">
                {session.userEmail}
              </span>
            )}
            <button
              type="button"
              onClick={() => loadAdminData(false)}
              disabled={refreshing}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-white/85 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white text-black hover:bg-violet-200 text-xs font-medium transition-colors"
            >
              <span>Public Site</span>
              <ArrowUpRight size={13} />
            </Link>
          </div>
        </div>
      </header>

      {/* Local Dev Notice */}
      {inventory?.mode === 'local-dev' && (
        <div className="border-b border-amber-400/20 bg-amber-500/[0.06] px-4 sm:px-6 lg:px-8 py-2.5">
          <p className="max-w-[1600px] mx-auto text-xs text-amber-200/90 flex items-center gap-2">
            <Sparkles size={13} className="shrink-0 text-amber-300" />
            <span>
              Local Preview Mode: uploads, replacements, deletions, and project details sync with your local workspace. Production deployments manage live objects in Cloudflare R2{' '}
              <code className="text-amber-100">moka</code>.
            </span>
          </p>
        </div>
      )}

      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Sidebar Navigation (Desktop) & Horizontal Tabs (Mobile/Tablet) */}
        <aside className="lg:w-64 shrink-0">
          <nav
            aria-label="Media sections"
            className="flex lg:flex-col gap-1.5 overflow-x-auto no-scrollbar pb-2 lg:pb-0 lg:sticky lg:top-28"
          >
            {SECTION_LIST.map((sec) => {
              const isActive = activeSection === sec.id;
              const count = countsBySection[sec.id] ?? 0;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSection(sec.id)}
                  className={`flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-left text-sm transition-all shrink-0 cursor-pointer border ${
                    isActive
                      ? 'bg-violet-500/15 border-violet-400/40 text-white shadow-[0_0_24px_rgba(139,92,246,0.12)]'
                      : 'border-transparent text-white/65 hover:text-white hover:bg-white/[0.04]'
                  }`}
                >
                  <span className="font-medium whitespace-nowrap">
                    <span className="lg:hidden">{sec.shortLabel}</span>
                    <span className="hidden lg:inline">{sec.label}</span>
                  </span>
                  <span
                    className={`text-[11px] px-2 py-0.5 rounded-full tabular-nums ${
                      isActive ? 'bg-violet-400/25 text-violet-100' : 'bg-white/[0.06] text-white/50'
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}

            {/* Storage Usage Summary Card (Desktop Sidebar) */}
            <div className="hidden lg:block mt-4 p-4 rounded-2xl border border-white/10 bg-white/[0.02]">
              <div className="flex items-center gap-2 text-xs text-white/55 mb-3">
                <HardDrive size={14} className="text-violet-300" />
                <span>Storage Usage</span>
              </div>
              <div className="text-2xl font-medium tracking-tight text-white tabular-nums">
                {formatBytes(inventory?.totalBytes || 0)}
              </div>
              <p className="text-xs text-white/50 mt-1">
                {inventory?.totalCount || 0} bucket objects
              </p>
              {invalidCount > 0 && (
                <p className="text-[11px] text-amber-300 mt-1.5">
                  {invalidCount} zero-byte {invalidCount === 1 ? 'file' : 'files'} need replacement
                </p>
              )}
              {inventory?.mediaBaseUrl && (
                <p className="text-[11px] text-white/40 mt-3 pt-3 border-t border-white/10 truncate">
                  {inventory.mediaBaseUrl}
                </p>
              )}
            </div>
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 space-y-6">
          {/* Section Header + Mobile Storage Summary */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.35em] text-violet-300/85 mb-1.5">
                Media Dashboard
              </p>
              <h1 className="text-2xl sm:text-3xl font-medium tracking-tight text-white">
                {activeSectionMeta.label}
              </h1>
              <p className="text-xs sm:text-sm text-white/55 mt-1">{activeSectionMeta.hint}</p>
            </div>

            <div className="flex lg:hidden items-center gap-4 text-xs text-white/65 bg-white/[0.03] border border-white/10 rounded-xl px-3.5 py-2 self-start sm:self-auto">
              <span>{inventory?.totalCount || 0} files</span>
              <span className="h-3 w-px bg-white/15" />
              <span className="font-medium text-white">{formatBytes(inventory?.totalBytes || 0)}</span>
            </div>
          </div>

          {/* Zero-byte warning notice */}
          {invalidCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl border border-amber-400/30 bg-amber-500/10 text-xs sm:text-sm text-amber-100">
              <div className="flex items-center gap-2.5">
                <AlertTriangle size={16} className="text-amber-300 shrink-0" />
                <span>
                  {invalidCount} zero-byte {invalidCount === 1 ? 'file is' : 'files are'} excluded from the public portfolio. Replace or delete them below.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActiveSection('all');
                  setShowInvalidOnly((prev) => !prev);
                }}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  showInvalidOnly
                    ? 'bg-amber-400 text-black border-amber-300'
                    : 'bg-black/30 border-amber-400/40 text-amber-100 hover:bg-amber-500/20'
                }`}
              >
                {showInvalidOnly ? 'Showing Invalid Only' : `Inspect ${invalidCount} Invalid`}
              </button>
            </div>
          )}

          {/* Feedback Banner */}
          {bannerFeedback && (
            <div
              role="status"
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs sm:text-sm ${
                bannerFeedback.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                  : 'bg-rose-500/10 border-rose-400/30 text-rose-200'
              }`}
            >
              <span className="flex items-center gap-2">
                {bannerFeedback.type === 'success' ? <Check size={15} /> : <AlertTriangle size={15} />}
                {bannerFeedback.text}
              </span>
              <button
                type="button"
                onClick={() => setBannerFeedback(null)}
                aria-label="Dismiss message"
                className="p-1 hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
          )}

          {/* Upload Dropzone */}
          <section
            aria-label="Upload media"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFilesSelected(e.dataTransfer.files);
            }}
            className={`rounded-2xl border border-dashed transition-all p-5 sm:p-6 ${
              isDragging
                ? 'border-violet-400 bg-violet-500/10'
                : 'border-white/15 bg-white/[0.02] hover:border-white/25'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <div className="w-11 h-11 rounded-xl bg-violet-500/15 border border-violet-400/30 flex items-center justify-center text-violet-300 shrink-0">
                  <Upload size={18} />
                </div>
                <div>
                  <h2 className="text-sm sm:text-base font-medium text-white">
                    Upload to {getSectionLabel(effectiveUploadSection)}
                  </h2>
                  <p className="text-xs text-white/55 mt-1 leading-relaxed">
                    Drag and drop files here or browse.{' '}
                    {VIDEO_SECTIONS.has(effectiveUploadSection)
                      ? 'WebM, MP4, MOV, M4V up to 100 MB.'
                      : 'PNG, JPG, WebP, AVIF, GIF up to 100 MB.'}
                    {SECTION_FOLDER_PREFIX[effectiveUploadSection] && (
                      <>
                        {' '}
                        Target folder:{' '}
                        <code className="text-violet-200">
                          {SECTION_FOLDER_PREFIX[effectiveUploadSection]}
                        </code>
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {activeSection === 'all' && (
                  <label className="flex items-center gap-2 text-xs text-white/65">
                    <span className="sr-only">Target section</span>
                    <select
                      value={uploadSection}
                      onChange={(e) => setUploadSection(e.target.value as MediaSectionId)}
                      className="bg-neutral-950 border border-white/15 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-violet-400"
                    >
                      {SECTION_LIST.filter((s) => s.id !== 'all').map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple={effectiveUploadSection !== 'hero' && effectiveUploadSection !== 'about'}
                  accept={acceptString}
                  onChange={(e) => {
                    handleFilesSelected(e.target.files);
                    e.target.value = '';
                  }}
                  className="hidden"
                />

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-medium transition-colors cursor-pointer"
                >
                  <Upload size={14} />
                  <span>Select Files</span>
                </button>
              </div>
            </div>

            {/* Active / Recent Upload Queue */}
            {uploadJobs.length > 0 && (
              <div className="mt-5 pt-4 border-t border-white/10 space-y-2.5">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-[0.2em] text-white/45">
                  <span>Upload Queue</span>
                  <button
                    type="button"
                    onClick={() =>
                      setUploadJobs((prev) => prev.filter((j) => j.status === 'uploading'))
                    }
                    className="hover:text-white transition-colors cursor-pointer"
                  >
                    Clear finished
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {uploadJobs.map((job) => (
                    <div
                      key={job.id}
                      className="rounded-xl border border-white/10 bg-black/30 px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span dir="auto" className="font-medium text-white truncate">
                          {job.file.name}
                        </span>
                        <span className="text-white/50 shrink-0 tabular-nums">
                          {job.status === 'uploading'
                            ? `${job.progress}%`
                            : job.status === 'done'
                              ? 'Complete'
                              : job.status === 'conflict'
                                ? 'Exists'
                                : 'Failed'}
                        </span>
                      </div>

                      <div className="h-1 rounded-full bg-white/10 overflow-hidden mb-1.5">
                        <div
                          className={`h-full transition-all duration-200 ${
                            job.status === 'error'
                              ? 'bg-rose-400'
                              : job.status === 'conflict'
                                ? 'bg-amber-400'
                                : job.status === 'done'
                                  ? 'bg-emerald-400'
                                  : 'bg-violet-400'
                          }`}
                          style={{ width: `${job.status === 'uploading' ? job.progress : 100}%` }}
                        />
                      </div>

                      {job.message && (
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={
                              job.status === 'error'
                                ? 'text-rose-300'
                                : job.status === 'conflict'
                                  ? 'text-amber-200'
                                  : 'text-white/55'
                            }
                          >
                            {job.message}
                          </span>
                          {job.status === 'conflict' && (
                            <button
                              type="button"
                              onClick={() =>
                                runUpload(job.file, job.section, {
                                  targetKey: job.conflictKey,
                                  overwrite: true,
                                  jobId: job.id,
                                })
                              }
                              className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-100 hover:bg-amber-500/30 shrink-0 cursor-pointer"
                            >
                              Overwrite
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Search, Sort & Bulk Toolbar */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                size={15}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search filename, title, client, or description..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs sm:text-sm text-white placeholder:text-white/40 focus:outline-none focus:border-violet-400/60"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Sort media"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                className="bg-neutral-950 border border-white/10 rounded-xl px-3 py-2 text-xs text-white/85 focus:outline-none focus:border-violet-400/60"
              >
                <option value="newest">Sort: Newest</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="size">Sort: Size (Largest)</option>
                <option value="section">Sort: Section</option>
              </select>

              <button
                type="button"
                onClick={toggleSelectAllVisible}
                disabled={filteredItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-white/10 bg-white/[0.03] hover:bg-white/[0.08] text-xs text-white/80 cursor-pointer disabled:opacity-40"
              >
                {allVisibleSelected ? <CheckSquare size={14} className="text-violet-300" /> : <Square size={14} />}
                <span>{allVisibleSelected ? 'Deselect All' : 'Select All'}</span>
              </button>

              {selectedKeys.size > 0 && (
                <button
                  type="button"
                  onClick={openBulkDelete}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 hover:bg-rose-500/30 text-xs font-medium cursor-pointer"
                >
                  <Trash2 size={14} />
                  <span>Delete ({selectedKeys.size})</span>
                </button>
              )}
            </div>
          </div>

          {/* Media Grid */}
          {filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] py-20 px-6 text-center">
              <FolderOpen size={28} className="mx-auto text-white/30 mb-3" />
              <p className="text-sm font-medium text-white/80">No media files found</p>
              <p className="text-xs text-white/45 mt-1">
                {searchQuery || showInvalidOnly
                  ? 'Try clearing your filter or switching sections.'
                  : 'Upload a file above to populate this section.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
              {filteredItems.map((item) => (
                <AdminMediaCard
                  key={item.key}
                  item={item}
                  selected={selectedKeys.has(item.key)}
                  onToggleSelect={() => toggleSelectKey(item.key)}
                  onPreview={() => setPreviewItem(item)}
                  onEditDetails={item.projectId ? () => openMetadataEditor(item) : undefined}
                  onReplace={() => triggerReplace(item)}
                  onDelete={() => setDeleteTargets([item])}
                />
              ))}
            </div>
          )}
        </main>
      </div>

      {/* Project Details Metadata Modal */}
      {editingItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Edit details for ${editingItem.filename}`}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => !savingMeta && setEditingItem(null)}
        >
          <div
            className="max-w-2xl w-full rounded-2xl border border-white/15 bg-[#0c0914] p-5 sm:p-6 shadow-2xl my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-5">
              <div className="min-w-0">
                <p className="text-[10px] uppercase tracking-[0.3em] text-violet-300 mb-1">
                  Edit Project Details
                </p>
                <h2 dir="auto" className="text-lg font-medium text-white truncate">
                  {editingItem.mappedTitle || editingItem.filename}
                </h2>
                <p className="text-xs text-white/45 font-mono truncate mt-0.5">
                  {editingItem.key} · {editingItem.format} · {formatBytes(editingItem.size)}
                </p>
              </div>
              <button
                type="button"
                disabled={savingMeta}
                onClick={() => setEditingItem(null)}
                aria-label="Close details editor"
                className="p-2 rounded-full hover:bg-white/10 text-white/70 hover:text-white cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {!editingItem.isInvalid && editingItem.kind === 'video' && (
              <div className="mb-5 rounded-xl overflow-hidden border border-white/10 bg-black aspect-video max-h-56 w-full">
                <video
                  key={editingItem.url}
                  src={editingItem.url}
                  poster={selectedPosterPreviewUrl || undefined}
                  controls
                  muted
                  playsInline
                  preload="metadata"
                  className="w-full h-full object-contain bg-black"
                />
              </div>
            )}

            {metaError && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl border border-rose-400/35 bg-rose-500/10 text-xs text-rose-200 flex items-center gap-2">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{metaError}</span>
              </div>
            )}

            <form onSubmit={handleSaveMetadata} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="meta-title" className="block text-xs font-medium text-white/75 mb-1.5">
                    Project Title
                  </label>
                  <input
                    id="meta-title"
                    type="text"
                    dir="auto"
                    maxLength={140}
                    value={metaForm.title}
                    onChange={(e) => setMetaForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Enter project title"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-violet-400"
                  />
                </div>

                <div>
                  <label htmlFor="meta-client" className="block text-xs font-medium text-white/75 mb-1.5">
                    Client / Subtitle
                  </label>
                  <input
                    id="meta-client"
                    type="text"
                    dir="auto"
                    maxLength={100}
                    value={metaForm.categoryLabel}
                    onChange={(e) => setMetaForm((f) => ({ ...f, categoryLabel: e.target.value }))}
                    placeholder="e.g. Animatex or vivo Y31d"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-violet-400"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="meta-description" className="block text-xs font-medium text-white/75">
                    Description
                  </label>
                  <span className="text-[11px] text-white/40 tabular-nums">
                    {metaForm.description.length}/600
                  </span>
                </div>
                <textarea
                  id="meta-description"
                  dir="auto"
                  rows={3}
                  maxLength={600}
                  value={metaForm.description}
                  onChange={(e) => setMetaForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Optional story, creative direction, or client notes..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-violet-400 resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="meta-section" className="block text-xs font-medium text-white/75 mb-1.5">
                    Display Category
                  </label>
                  <select
                    id="meta-section"
                    value={metaForm.section}
                    onChange={(e) => setMetaForm((f) => ({ ...f, section: e.target.value as CategoryId }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-neutral-950 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-violet-400"
                  >
                    {PORTFOLIO_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="meta-poster" className="block text-xs font-medium text-white/75 mb-1.5">
                    Thumbnail / Poster
                  </label>
                  <select
                    id="meta-poster"
                    value={metaForm.posterKey}
                    onChange={(e) => setMetaForm((f) => ({ ...f, posterKey: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-neutral-950 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-violet-400"
                  >
                    <option value="">Default (video frame / cover)</option>
                    {(inventory?.availableImages || []).map((img) => (
                      <option key={img.key} value={img.key}>
                        {img.key}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="meta-order" className="block text-xs font-medium text-white/75 mb-1.5">
                    Display Order
                  </label>
                  <input
                    id="meta-order"
                    type="number"
                    min={0}
                    max={99999}
                    step={1}
                    value={metaForm.order}
                    onChange={(e) => setMetaForm((f) => ({ ...f, order: e.target.value }))}
                    placeholder="Auto"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 text-sm text-white placeholder:text-white/35 focus:outline-none focus:border-violet-400 tabular-nums"
                  />
                </div>
              </div>

              {selectedPosterPreviewUrl && (
                <div className="flex items-center gap-3 p-2.5 rounded-xl border border-white/10 bg-black/30">
                  <img
                    src={selectedPosterPreviewUrl}
                    alt={metaForm.posterKey}
                    className="w-12 h-12 rounded-lg object-cover border border-white/10"
                  />
                  <div className="min-w-0">
                    <p className="text-xs text-white/80 font-medium truncate">Selected Poster</p>
                    <p className="text-[11px] text-white/45 font-mono truncate">{metaForm.posterKey}</p>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-white/10">
                <button
                  type="button"
                  disabled={savingMeta}
                  onClick={() => setEditingItem(null)}
                  className="px-4 py-2 rounded-xl border border-white/15 text-xs font-medium text-white/80 hover:bg-white/10 cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingMeta}
                  className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
                >
                  <Save size={14} />
                  <span>{savingMeta ? 'Saving...' : 'Save Changes'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTargets.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm media deletion"
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4"
          onClick={() => !isDeleting && setDeleteTargets([])}
        >
          <div
            className="max-w-md w-full rounded-2xl border border-white/15 bg-[#0c0914] p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-10 rounded-full bg-rose-500/15 border border-rose-400/30 flex items-center justify-center text-rose-300 mb-4">
              <Trash2 size={18} />
            </div>
            <h2 className="text-lg font-medium text-white mb-2">
              Delete {deleteTargets.length === 1 ? 'media file' : `${deleteTargets.length} media files`}?
            </h2>
            <p className="text-xs sm:text-sm text-white/65 leading-relaxed mb-4">
              This removes the object{deleteTargets.length > 1 ? 's' : ''} immediately from{' '}
              {inventory?.mode === 'r2' ? 'Cloudflare R2 storage' : 'your local preview workspace'} and
              cleans up associated project metadata.
            </p>

            <div className="max-h-40 overflow-y-auto rounded-xl border border-white/10 bg-black/40 p-3 space-y-1.5 mb-5">
              {deleteTargets.map((t) => (
                <div key={t.key} className="text-xs text-white/80 font-mono truncate">
                  {t.key}
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTargets([])}
                className="px-4 py-2 rounded-xl border border-white/15 text-xs font-medium text-white/80 hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDelete}
                className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-medium cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full Lightbox Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.filename}
          className="fixed inset-0 z-50 bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-8"
          onClick={() => setPreviewItem(null)}
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setPreviewItem(null)}
            className="absolute top-5 right-5 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
          >
            <X size={20} />
          </button>

          <div
            className="max-w-5xl w-full flex flex-col items-center gap-4"
            onClick={(e) => e.stopPropagation()}
          >
            {previewItem.isInvalid ? (
              <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-10 text-center max-w-md">
                <AlertTriangle size={28} className="mx-auto text-amber-300 mb-3" />
                <p className="text-sm font-medium text-white mb-1">Zero-Byte File ({previewItem.key})</p>
                <p className="text-xs text-white/65">
                  This placeholder contains 0 bytes and is excluded from the public website until you upload a valid replacement.
                </p>
              </div>
            ) : previewItem.kind === 'video' ? (
              <video
                key={previewItem.url}
                src={previewItem.url}
                controls
                autoPlay
                playsInline
                className="max-h-[75vh] max-w-full rounded-2xl border border-white/10 bg-black shadow-2xl"
              />
            ) : (
              <img
                src={previewItem.url}
                alt={previewItem.filename}
                className="max-h-[75vh] max-w-full rounded-2xl border border-white/10 bg-neutral-950 object-contain shadow-2xl"
              />
            )}

            <div className="text-center max-w-2xl">
              <p dir="auto" className="text-sm font-medium text-white">
                {previewItem.mappedTitle || previewItem.filename}
              </p>
              {previewItem.metaDescription && (
                <p dir="auto" className="text-xs text-white/70 mt-1">
                  {previewItem.metaDescription}
                </p>
              )}
              <p className="text-xs text-white/55 font-mono mt-1">
                {previewItem.key} · {previewItem.format} · {formatBytes(previewItem.size)}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface AdminMediaCardProps {
  key?: React.Key;
  item: AdminMediaItem;
  selected: boolean;
  onToggleSelect: () => void;
  onPreview: () => void;
  onEditDetails?: () => void;
  onReplace: () => void;
  onDelete: () => void;
}

function AdminMediaCard({
  item,
  selected,
  onToggleSelect,
  onPreview,
  onEditDetails,
  onReplace,
  onDelete,
}: AdminMediaCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hovered, setHovered] = useState(false);

  const handleMouseEnter = () => {
    setHovered(true);
    if (!item.isInvalid && item.kind === 'video' && videoRef.current) {
      videoRef.current.muted = true;
      videoRef.current.play().catch(() => {});
    }
  };

  const handleMouseLeave = () => {
    setHovered(false);
    if (!item.isInvalid && item.kind === 'video' && videoRef.current) {
      videoRef.current.pause();
    }
  };

  const reassignedSection =
    item.metaSection && item.metaSection !== item.section ? item.metaSection : null;

  return (
    <article
      className={`rounded-2xl border transition-all overflow-hidden flex flex-col bg-white/[0.02] ${
        selected
          ? 'border-violet-400/70 ring-1 ring-violet-400/30'
          : item.isInvalid
            ? 'border-amber-400/35 hover:border-amber-300/60'
            : 'border-white/10 hover:border-white/25'
      }`}
    >
      {/* Preview Frame */}
      <div
        onMouseEnter={handleMouseEnter}
        onMouseLeave={handleMouseLeave}
        onClick={onPreview}
        className={`relative aspect-video overflow-hidden cursor-pointer group ${
          item.section === 'floating' ? 'bg-neutral-900' : 'bg-black'
        }`}
      >
        {item.isInvalid ? (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-amber-950/20 px-4 text-center">
            <AlertTriangle size={22} className="text-amber-300/90" />
            <span className="text-[11px] font-medium text-amber-200">Zero-Byte Object</span>
            <span className="text-[10px] text-amber-200/60">Replace to publish</span>
          </div>
        ) : item.kind === 'video' ? (
          <video
            ref={videoRef}
            src={item.url}
            muted
            loop
            playsInline
            preload="metadata"
            className="w-full h-full object-cover"
          />
        ) : (
          <img
            src={item.url}
            alt={item.filename}
            loading="lazy"
            decoding="async"
            className={`w-full h-full ${
              item.section === 'floating' ? 'object-contain p-4' : 'object-cover'
            }`}
          />
        )}

        {/* Top-left Select Checkbox */}
        <button
          type="button"
          aria-label={`Select ${item.filename}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect();
          }}
          className={`absolute top-2.5 left-2.5 w-7 h-7 rounded-lg flex items-center justify-center backdrop-blur-md border transition-colors cursor-pointer ${
            selected
              ? 'bg-violet-500 border-violet-300 text-white'
              : 'bg-black/60 border-white/20 text-white/75 hover:text-white'
          }`}
        >
          {selected ? <Check size={14} /> : <span className="w-2.5 h-2.5 rounded-sm border border-white/50" />}
        </button>

        {/* Top-right Type & Invalid Badges */}
        <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
          {item.isInvalid && (
            <span className="px-2 py-0.5 rounded-md bg-amber-500/85 text-black text-[10px] font-semibold">
              0 B · Invalid
            </span>
          )}
          <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-md border border-white/15 text-[10px] font-medium text-white/85 flex items-center gap-1">
            {item.kind === 'video' ? <Film size={10} /> : <ImageIcon size={10} />}
            {item.format}
          </span>
          <span className="w-7 h-7 rounded-lg bg-black/65 backdrop-blur-md border border-white/15 flex items-center justify-center text-white/80 opacity-0 group-hover:opacity-100 transition-opacity">
            <Maximize2 size={12} />
          </span>
        </div>

        {/* Center Video Play Hint */}
        {!item.isInvalid && item.kind === 'video' && !hovered && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div className="w-9 h-9 rounded-full bg-black/55 backdrop-blur-md border border-white/20 flex items-center justify-center text-white/90">
              <Play size={14} fill="currentColor" />
            </div>
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h3 dir="auto" className="text-sm font-medium text-white truncate">
              {item.mappedTitle || item.filename}
            </h3>
            <span
              className={`text-[11px] shrink-0 tabular-nums ${
                item.isInvalid ? 'text-amber-300 font-medium' : 'text-white/50'
              }`}
            >
              {formatBytes(item.size)}
            </span>
          </div>

          {item.mappedSubtitle && (
            <p dir="auto" className="text-xs text-violet-300/85 truncate mt-0.5">
              {item.mappedSubtitle}
            </p>
          )}

          {item.metaDescription && (
            <p dir="auto" className="text-[11px] text-white/60 line-clamp-2 mt-1 leading-relaxed">
              {item.metaDescription}
            </p>
          )}

          <p className="text-[11px] text-white/45 font-mono truncate mt-1" title={item.key}>
            {item.key}
          </p>

          <div className="flex items-center justify-between gap-2 text-[11px] text-white/40 mt-2">
            <span className="truncate">
              {getSectionLabel(item.section)}
              {reassignedSection ? ` → ${getSectionLabel(reassignedSection)}` : ''}
            </span>
            <span className="shrink-0">{formatDate(item.uploaded)}</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2 pt-2 border-t border-white/10">
          {onEditDetails && (
            <button
              type="button"
              onClick={onEditDetails}
              aria-label={`Edit details for ${item.filename}`}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-violet-400/30 bg-violet-500/12 hover:bg-violet-500/25 text-xs font-medium text-violet-200 transition-colors cursor-pointer"
            >
              <Pencil size={12} />
              <span>Edit</span>
            </button>
          )}
          <button
            type="button"
            onClick={onReplace}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.08] text-xs font-medium text-white/85 transition-colors cursor-pointer"
          >
            <Replace size={13} />
            <span>Replace</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${item.filename}`}
            className="inline-flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl border border-rose-400/25 bg-rose-500/10 hover:bg-rose-500/20 text-xs font-medium text-rose-200 transition-colors cursor-pointer"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>
    </article>
  );
}
