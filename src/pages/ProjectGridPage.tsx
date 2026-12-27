import { motion, AnimatePresence } from 'motion/react';
import React, { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Play, X } from 'lucide-react';
import { useMedia } from '../context/MediaContext';
import type { CategoryId, Project } from '../types';
import { releaseVideoElement, useDeviceCapabilities, videoPlaybackManager } from '../utils/videoManager';

const transition = {
  duration: 0.7,
  ease: [0.22, 1, 0.36, 1] as const
};

function resolveCategoryId(param?: string): CategoryId | null {
  const normalized = (param || '').trim().toLowerCase();
  if (normalized === 'ai') return 'ai';
  if (normalized === '2d') return '2d';
  if (normalized === 'films' || normalized === 'film') return 'films';
  if (normalized === 'ads' || normalized === 'ad' || normalized === 'commercials') return 'ads';
  return null;
}

export default function ProjectGridPage() {
  const { category } = useParams<{ category: string }>();
  const navigate = useNavigate();
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);
  const { media, isLoading, hasAuthoritativeInventory, error, refreshMedia } = useMedia();

  const categoryId = resolveCategoryId(category);
  const data = categoryId ? media.categories[categoryId] : undefined;

  useEffect(() => {
    if (data) {
      document.title = `${data.title} | Moka Studio`;
    } else {
      document.title = 'Works | Moka Studio';
    }
  }, [data]);

  useEffect(() => {
    if (!selectedProject) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedProject(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedProject]);

  if (!data) {
    return (
      <div className="h-screen bg-background text-foreground flex flex-col items-center justify-center gap-4 px-6">
        <p className="text-sm uppercase tracking-[0.3em] text-white/70">Category not found</p>
        <button
          type="button"
          onClick={() => navigate('/')}
          className="px-6 py-2.5 rounded-full border border-white/20 text-xs uppercase tracking-[0.3em] hover:bg-white hover:text-black transition-colors cursor-pointer"
        >
          Back Home
        </button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-16">
      {/* Header */}
      <header className="fixed top-0 left-0 right-0 z-50 h-20 md:h-24 flex items-center px-6 bg-background/85 backdrop-blur-md border-b border-white/5">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="flex items-center gap-2 text-xs uppercase tracking-[0.25em] text-white/80 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded py-1 px-2"
        >
          <ArrowLeft size={14} />
          Back
        </button>

        <h1 className="flex-1 text-center text-xs sm:text-sm uppercase tracking-widest pr-12">
          {data.title}
        </h1>
      </header>

      {/* Grid */}
      <main className="pt-28 md:pt-32 px-4 sm:px-6 max-w-[1400px] mx-auto">
        {isLoading && data.projects.length === 0 ? (
          <div className="columns-1 md:columns-2 lg:columns-3 gap-6 space-y-6">
            {[0, 1, 2].map((idx) => (
              <div
                key={idx}
                className="aspect-[16/9] rounded-xl bg-neutral-900/70 border border-white/5 animate-pulse break-inside-avoid mb-6"
              />
            ))}
          </div>
        ) : data.projects.length === 0 && !hasAuthoritativeInventory ? (
          <div className="py-24 px-6 text-center border border-white/10 rounded-2xl bg-neutral-950/60 max-w-xl mx-auto">
            <p className="text-xs uppercase tracking-[0.35em] text-white/80 mb-3">
              Unable to load portfolio media
            </p>
            <p className="text-xs text-white/50 mb-6 leading-relaxed">
              {error || 'Media inventory could not be verified from /api/media.'}
            </p>
            <button
              type="button"
              onClick={() => refreshMedia({ bustCache: true })}
              className="px-6 py-2.5 rounded-full border border-white/25 text-xs uppercase tracking-[0.3em] text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : hasAuthoritativeInventory && data.projects.length === 0 ? (
          <div className="py-28 text-center border border-white/10 rounded-2xl bg-neutral-950/60">
            <p className="text-xs uppercase tracking-[0.35em] text-white/60">
              No media in this category yet
            </p>
          </div>
        ) : (
          <div className="columns-1 md:columns-2 lg:columns-3 gap-6 space-y-6">
            {data.projects.map((project, idx) => (
              <ProjectCard
                key={project.key || project.id}
                project={project}
                index={idx}
                poster={project.poster || data.coverImage}
                onClick={() => setSelectedProject(project)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Modal */}
      <AnimatePresence>
        {selectedProject && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={selectedProject.title}
            className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 sm:p-6 cursor-zoom-out"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedProject(null)}
          >
            <button
              type="button"
              aria-label="Close video player"
              onClick={() => setSelectedProject(null)}
              className="absolute top-5 right-5 md:top-6 md:right-6 text-white z-50 p-2.5 bg-black/40 hover:bg-white/15 rounded-full transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
            >
              <X size={26} />
            </button>

            <div
              className="max-w-6xl w-full flex flex-col items-center gap-4 z-40 cursor-default"
              onClick={(e) => e.stopPropagation()}
            >
              <motion.video
                key={selectedProject.video}
                autoPlay
                playsInline
                controls
                preload="auto"
                poster={selectedProject.poster || data.coverImage || undefined}
                className="max-w-full max-h-[78vh] rounded-xl shadow-2xl bg-black"
              >
                {(selectedProject.videoSources && selectedProject.videoSources.length > 0
                  ? selectedProject.videoSources
                  : [{ src: selectedProject.video, type: 'video/webm' }]
                ).map((source) => (
                  <source key={source.src} src={source.src} type={source.type} />
                ))}
              </motion.video>

              <div className="max-w-2xl w-full text-center px-2">
                <h2 dir="auto" className="text-base sm:text-lg font-medium text-white tracking-tight">
                  {selectedProject.title}
                </h2>
                {selectedProject.category && (
                  <p dir="auto" className="text-xs uppercase tracking-[0.25em] text-white/55 mt-1">
                    {selectedProject.category}
                  </p>
                )}
                {selectedProject.description && (
                  <p
                    dir="auto"
                    className="text-xs sm:text-sm text-white/75 mt-2.5 leading-relaxed whitespace-pre-line"
                  >
                    {selectedProject.description}
                  </p>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface ProjectCardProps {
  key?: React.Key;
  project: Project;
  index: number;
  poster: string;
  onClick: () => void;
}

function ProjectCard({ project, index, poster, onClick }: ProjectCardProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [posterError, setPosterError] = useState(false);
  const [autoAspectRatio, setAutoAspectRatio] = useState<number | null>(null);
  const [isNearViewport, setIsNearViewport] = useState(index < 3);
  const isCurrentlyHovered = useRef(false);
  const hasInitialized = useRef(false);
  const { isTouch, saveData } = useDeviceCapabilities();

  const sources = project.videoSources && project.videoSources.length > 0
    ? project.videoSources
    : [{ src: project.video, type: 'video/webm' }];
  const sourcesKey = sources.map((s) => s.src).join('|');
  const activePoster = poster && !posterError ? poster : '';

  // Lazy-activate video metadata loading as card approaches viewport, pause when leaving
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsNearViewport(true);
          } else if (videoRef.current) {
            isCurrentlyHovered.current = false;
            videoPlaybackManager.pause(videoRef.current);
          }
        }
      },
      { rootMargin: '250px 0px' }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    hasInitialized.current = false;
    setVideoLoaded(false);
    setVideoError(false);
  }, [sourcesKey]);

  useEffect(() => {
    setPosterError(false);
  }, [poster]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      videoPlaybackManager.register(video, 4);
    }
    return () => {
      releaseVideoElement(videoRef.current);
    };
  }, []);

  const getTargetCoverTime = (duration: number): number => {
    if (!duration || isNaN(duration)) return 0;
    if (duration <= 5) {
      return Math.max(0, duration - 0.5);
    }
    return 5;
  };

  const handleLoadedMetadata = (event: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = event.currentTarget;
    if (project.aspectRatio === 'auto' && video.videoWidth > 0 && video.videoHeight > 0) {
      setAutoAspectRatio(video.videoWidth / video.videoHeight);
    }
    if (hasInitialized.current) return;

    if (video && video.duration && !isNaN(video.duration)) {
      hasInitialized.current = true;
      video.currentTime = getTargetCoverTime(video.duration);
      setVideoLoaded(true);
    }
  };

  const handleEnter = () => {
    if (isTouch || saveData || videoError) return;
    setIsNearViewport(true);
    isCurrentlyHovered.current = true;
    const video = videoRef.current;
    if (!video) return;

    video.muted = true;
    video.playsInline = true;
    videoPlaybackManager.play(video, 9).then((started) => {
      if (started && !isCurrentlyHovered.current) {
        videoPlaybackManager.pause(video);
      }
    });
  };

  const handleLeave = () => {
    if (isTouch) return;
    isCurrentlyHovered.current = false;
    const video = videoRef.current;
    if (!video) return;

    videoPlaybackManager.pause(video);
    if (video.duration && !isNaN(video.duration)) {
      const targetTime = getTargetCoverTime(video.duration);
      if (Math.abs(video.currentTime - targetTime) > 0.5) {
        video.currentTime = targetTime;
      }
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick();
    }
  };

  const aspectClass =
    project.aspectRatio === 'square'
      ? 'aspect-square'
      : project.aspectRatio === 'portrait'
        ? 'aspect-[9/16]'
        : project.aspectRatio === 'wide'
          ? 'aspect-[16/9]'
          : autoAspectRatio
            ? ''
            : 'aspect-[16/9]';

  const attachMedia = isNearViewport && !saveData && !videoError;

  useEffect(() => {
    if (attachMedia && videoRef.current) {
      videoRef.current.load();
    }
  }, [attachMedia, sourcesKey]);

  return (
    <motion.div
      ref={containerRef}
      role="button"
      tabIndex={0}
      aria-label={project.category ? `Play ${project.title} — ${project.category}` : `Play ${project.title}`}
      onKeyDown={handleKeyDown}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ ...transition, delay: Math.min(index * 0.04, 0.25) }}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onClick={onClick}
      whileHover={isTouch ? undefined : { scale: 1.025 }}
      style={
        project.aspectRatio === 'auto' && autoAspectRatio
          ? { aspectRatio: String(autoAspectRatio) }
          : undefined
      }
      className={`relative ${aspectClass} rounded-xl overflow-hidden cursor-pointer break-inside-avoid mb-6 group bg-neutral-900 border border-white/5 shadow-lg hover:shadow-2xl hover:shadow-black/70 transition-shadow duration-500 focus-visible:outline-2 focus-visible:outline-white`}
    >
      {/* Optimized Poster Layer visible until video frame seeks cleanly (or always when explicit poster set? keep seeking behavior smooth!) */}
      {activePoster && (
        <img
          src={activePoster}
          alt={project.title}
          loading="lazy"
          decoding="async"
          onError={() => setPosterError(true)}
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-500 ${
            videoLoaded && !videoError ? 'opacity-0 pointer-events-none' : 'opacity-75'
          }`}
          referrerPolicy="no-referrer"
        />
      )}

      {/* Video element showing the high-fidelity native video middle frame */}
      {!videoError && (
        <video
          key={sourcesKey}
          ref={videoRef}
          poster={activePoster || undefined}
          onLoadedMetadata={handleLoadedMetadata}
          onError={() => setVideoError(true)}
          muted
          loop
          playsInline
          preload={attachMedia ? 'metadata' : 'none'}
          className={`absolute inset-0 w-full h-full object-cover transition-all duration-[700ms] ease-out ${
            videoLoaded ? 'opacity-100' : 'opacity-0'
          } group-hover:scale-[1.06]`}
        >
          {attachMedia &&
            sources.map((source, idx) => (
              <source
                key={source.src}
                src={source.src}
                type={source.type}
                onError={idx === sources.length - 1 ? () => setVideoError(true) : undefined}
              />
            ))}
        </video>
      )}

      {/* Dynamic Overlay */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 pointer-events-none ${
          isTouch
            ? 'bg-gradient-to-t from-black/85 via-black/20 to-transparent opacity-100'
            : 'bg-black/55 opacity-0 group-hover:opacity-100'
        }`}
      />

      {/* Info panel */}
      <div
        className={`absolute bottom-4 left-4 right-4 text-white transition-all duration-300 pointer-events-none pr-6 text-left ${
          isTouch
            ? 'opacity-100 translate-y-0'
            : 'opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0'
        }`}
      >
        <h2 dir="auto" className="font-medium text-sm md:text-base leading-snug">{project.title}</h2>
        {project.category && <p dir="auto" className="text-xs text-white/75 mt-1">{project.category}</p>}
        {project.description && (
          <p dir="auto" className="text-[11px] text-white/60 mt-1 line-clamp-2 leading-relaxed">
            {project.description}
          </p>
        )}
      </div>

      {/* Play indicator */}
      <div
        className={`absolute top-4 right-4 transition-all duration-300 pointer-events-none text-white ${
          isTouch
            ? 'opacity-90 scale-100 bg-black/45 p-2 rounded-full backdrop-blur-sm'
            : 'opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100'
        }`}
      >
        <Play size={16} fill="currentColor" />
      </div>
    </motion.div>
  );
}