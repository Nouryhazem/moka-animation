import { useEffect, useState } from 'react';

export interface DeviceCapabilities {
  isTouch: boolean;
  isMobileViewport: boolean;
  isLowPower: boolean;
  saveData: boolean;
  maxConcurrentVideos: number;
}

interface NetworkInfoLike {
  saveData?: boolean;
  effectiveType?: string;
}

export function getDeviceCapabilities(): DeviceCapabilities {
  if (typeof window === 'undefined') {
    return {
      isTouch: false,
      isMobileViewport: false,
      isLowPower: false,
      saveData: false,
      maxConcurrentVideos: 2,
    };
  }

  const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
  const isMobileViewport = window.innerWidth < 768;
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: NetworkInfoLike };
  const saveData = Boolean(nav.connection?.saveData) || nav.connection?.effectiveType === '2g' || nav.connection?.effectiveType === 'slow-2g';
  const lowCores = typeof navigator.hardwareConcurrency === 'number' && navigator.hardwareConcurrency <= 4;
  const lowMem = typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4;
  const isLowPower = isMobileViewport || lowCores || lowMem || saveData;

  return {
    isTouch,
    isMobileViewport,
    isLowPower,
    saveData,
    maxConcurrentVideos: isLowPower || isTouch ? 1 : 2,
  };
}

export function useDeviceCapabilities(): DeviceCapabilities {
  const [caps, setCaps] = useState<DeviceCapabilities>(() => getDeviceCapabilities());

  useEffect(() => {
    const update = () => setCaps(getDeviceCapabilities());
    const mediaQuery = window.matchMedia('(hover: none), (pointer: coarse)');
    mediaQuery.addEventListener('change', update);
    window.addEventListener('resize', update, { passive: true });
    return () => {
      mediaQuery.removeEventListener('change', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  return caps;
}

class VideoPlaybackManager {
  private activeVideos = new Map<HTMLVideoElement, number>();
  private priorityWeights = new Map<HTMLVideoElement, number>();

  register(video: HTMLVideoElement, priority = 1) {
    this.priorityWeights.set(video, priority);
  }

  unregister(video: HTMLVideoElement) {
    this.activeVideos.delete(video);
    this.priorityWeights.delete(video);
  }

  async play(video: HTMLVideoElement, priority = 1): Promise<boolean> {
    this.priorityWeights.set(video, priority);
    const { maxConcurrentVideos } = getDeviceCapabilities();

    // Evict lowest-priority or oldest playing videos when exceeding device concurrency budget
    while (this.activeVideos.size >= maxConcurrentVideos && !this.activeVideos.has(video)) {
      let victim: HTMLVideoElement | null = null;
      let lowestScore = Infinity;

      for (const [candidate, startedAt] of this.activeVideos.entries()) {
        if (candidate === video) continue;
        const weight = this.priorityWeights.get(candidate) ?? 1;
        const score = weight * 1_000_000_000 + startedAt;
        if (score < lowestScore) {
          lowestScore = score;
          victim = candidate;
        }
      }

      if (!victim) break;
      try {
        victim.pause();
      } catch {
        // Ignore pause errors
      }
      this.activeVideos.delete(victim);
    }

    this.activeVideos.set(video, Date.now());

    try {
      await video.play();
      return true;
    } catch {
      this.activeVideos.delete(video);
      return false;
    }
  }

  pause(video: HTMLVideoElement) {
    this.activeVideos.delete(video);
    try {
      video.pause();
    } catch {
      // Ignore pause errors
    }
  }
}

export const videoPlaybackManager = new VideoPlaybackManager();

export function releaseVideoElement(video: HTMLVideoElement | null) {
  if (!video) return;
  videoPlaybackManager.unregister(video);
  try {
    video.pause();
    video.removeAttribute('src');
    while (video.firstChild) {
      video.removeChild(video.firstChild);
    }
    video.load();
  } catch {
    // Ignore cleanup errors
  }
}
