import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  buildDevFallbackInventory,
  buildProdFallbackInventory,
  createEmptyInventory,
  DEFAULT_R2_MEDIA_URL,
  normalizeBaseUrl,
} from '../media/catalog';
import { hydrateInventoryWithBundledAssets } from '../media/bundledAssets';
import type { MediaInventory } from '../types';

interface MediaContextValue {
  media: MediaInventory;
  isLoading: boolean;
  hasLoaded: boolean;
  hasAuthoritativeInventory: boolean;
  isFallback: boolean;
  error: string | null;
  refreshMedia: (options?: { bustCache?: boolean }) => Promise<void>;
}

const configuredBaseUrl = normalizeBaseUrl(
  import.meta.env.VITE_R2_MEDIA_URL || DEFAULT_R2_MEDIA_URL
);

const initialInventory: MediaInventory = hydrateInventoryWithBundledAssets(
  createEmptyInventory(
    configuredBaseUrl,
    import.meta.env.DEV ? 'local-dev' : 'r2'
  )
);

const CACHE_TTL_MS = 15_000;
let cachedMedia: MediaInventory | null = null;
let hasAuthoritativeCache = false;
let cachedAt = 0;
let inFlightFetch: Promise<MediaInventory> | null = null;

async function fetchMediaInventoryDeduplicated(forceRefresh = false): Promise<MediaInventory> {
  const now = Date.now();
  if (!forceRefresh && hasAuthoritativeCache && cachedMedia && now - cachedAt < CACHE_TTL_MS) {
    return cachedMedia;
  }

  if (!forceRefresh && inFlightFetch) {
    return inFlightFetch;
  }

  const endpoint = forceRefresh ? `/api/media?refresh=${now}` : '/api/media';
  const requestPromise = (async () => {
    const response = await fetch(endpoint, {
      method: 'GET',
      cache: forceRefresh ? 'no-store' : 'no-cache',
      headers: {
        Accept: 'application/json',
      },
    });

    const contentType = (response.headers.get('content-type') || '').toLowerCase();

    if (!response.ok) {
      let detail = `Media API returned ${response.status}`;
      if (contentType.includes('application/json')) {
        const errPayload = (await response.json().catch(() => null)) as { error?: string } | null;
        if (errPayload?.error) {
          detail = errPayload.error;
        }
      }
      throw new Error(detail);
    }

    if (!contentType.includes('application/json')) {
      throw new Error(
        'Media endpoint (/api/media) did not return JSON. Verify Cloudflare Worker routing for /api/*.'
      );
    }

    const rawData = (await response.json()) as MediaInventory;
    if (
      !rawData ||
      !rawData.categories ||
      typeof rawData.heroVideo !== 'string' ||
      !Array.isArray(rawData.floating)
    ) {
      throw new Error('Invalid media inventory payload received from /api/media.');
    }

    const data = hydrateInventoryWithBundledAssets(rawData);
    cachedMedia = data;
    hasAuthoritativeCache = true;
    cachedAt = Date.now();
    return data;
  })();

  if (!forceRefresh) {
    inFlightFetch = requestPromise;
  }

  try {
    return await requestPromise;
  } finally {
    if (inFlightFetch === requestPromise) {
      inFlightFetch = null;
    }
  }
}

function buildRecoveryFallbackInventory(): MediaInventory {
  const base = import.meta.env.DEV
    ? buildDevFallbackInventory(configuredBaseUrl)
    : buildProdFallbackInventory(configuredBaseUrl);
  return hydrateInventoryWithBundledAssets(base);
}

const MediaContext = createContext<MediaContextValue>({
  media: initialInventory,
  isLoading: true,
  hasLoaded: false,
  hasAuthoritativeInventory: false,
  isFallback: false,
  error: null,
  refreshMedia: async () => {},
});

export const MediaProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [media, setMedia] = useState<MediaInventory>(() => cachedMedia || initialInventory);
  const [isLoading, setIsLoading] = useState<boolean>(() => !hasAuthoritativeCache);
  const [hasLoaded, setHasLoaded] = useState<boolean>(() => Boolean(cachedMedia));
  const [hasAuthoritativeInventory, setHasAuthoritativeInventory] = useState<boolean>(
    () => hasAuthoritativeCache
  );
  const [isFallback, setIsFallback] = useState<boolean>(
    () => Boolean(cachedMedia && !hasAuthoritativeCache)
  );
  const [error, setError] = useState<string | null>(null);

  const refreshMedia = useCallback(async (options?: { bustCache?: boolean }) => {
    const bustCache = Boolean(options?.bustCache);
    if (bustCache) {
      cachedAt = 0;
      inFlightFetch = null;
    }

    if (!hasAuthoritativeCache) {
      setIsLoading(true);
    }

    try {
      const fresh = await fetchMediaInventoryDeduplicated(bustCache);
      setMedia(fresh);
      setHasLoaded(true);
      setHasAuthoritativeInventory(true);
      setIsFallback(false);
      setError(null);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load media from /api/media.';
      console.warn('Media refresh failed:', err);

      // Never overwrite an authoritative live inventory with fallback data or restore deleted assets
      if (hasAuthoritativeCache && cachedMedia) {
        setMedia(cachedMedia);
        setHasLoaded(true);
        setHasAuthoritativeInventory(true);
        setIsFallback(false);
        setError(message);
        return;
      }

      const recovery = buildRecoveryFallbackInventory();
      cachedMedia = recovery;
      setMedia(recovery);
      setHasLoaded(true);
      setHasAuthoritativeInventory(false);
      setIsFallback(true);
      setError(import.meta.env.DEV ? null : message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (hasAuthoritativeCache && cachedMedia && Date.now() - cachedAt < CACHE_TTL_MS) {
      setMedia(cachedMedia);
      setHasLoaded(true);
      setHasAuthoritativeInventory(true);
      setIsFallback(false);
      setIsLoading(false);
      return;
    }

    let active = true;

    fetchMediaInventoryDeduplicated(false)
      .then((data) => {
        if (!active) return;
        setMedia(data);
        setHasLoaded(true);
        setHasAuthoritativeInventory(true);
        setIsFallback(false);
        setError(null);
      })
      .catch((err) => {
        if (!active) return;

        const message = err instanceof Error ? err.message : 'Failed to load media from /api/media.';
        console.warn('Failed to fetch /api/media:', err);

        // Preserve any prior authoritative inventory rather than reverting to static fallback
        if (hasAuthoritativeCache && cachedMedia) {
          setMedia(cachedMedia);
          setHasLoaded(true);
          setHasAuthoritativeInventory(true);
          setIsFallback(false);
          setError(message);
          return;
        }

        const recovery = buildRecoveryFallbackInventory();
        cachedMedia = recovery;
        setMedia(recovery);
        setHasLoaded(true);
        setHasAuthoritativeInventory(false);
        setIsFallback(true);
        setError(import.meta.env.DEV ? null : message);
      })
      .finally(() => {
        if (active) {
          setIsLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <MediaContext.Provider
      value={{
        media,
        isLoading,
        hasLoaded,
        hasAuthoritativeInventory,
        isFallback,
        error,
        refreshMedia,
      }}
    >
      {children}
    </MediaContext.Provider>
  );
};

export function useMedia(): MediaContextValue {
  return useContext(MediaContext);
}
