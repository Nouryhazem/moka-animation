import { motion, useReducedMotion, useScroll, useTransform, useSpring, useMotionValue, MotionValue } from 'motion/react';
import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import Magnetic from './Magnetic';
import { useMedia } from '../context/MediaContext';
import { BUNDLED_COVERS } from '../media/bundledAssets';
import type { CategoryId, VideoSource } from '../types';
import { releaseVideoElement, useDeviceCapabilities, videoPlaybackManager } from '../utils/videoManager';

interface CategoryCardItem {
  id: CategoryId;
  label: string;
  previewImage: string;
  previewVideo: string;
  previewVideoSources: VideoSource[];
  description: string;
}

export default function Projects() {
  const navigate = useNavigate();
  const scrollRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLDivElement>(null);
  const { media, hasLoaded, isFallback, isLoading, error, refreshMedia } = useMedia();
  const prefersReducedMotion = useReducedMotion();

  const categories: CategoryCardItem[] = useMemo(() => (
    ['ai', '2d', 'films', 'ads'] as const
  ).map((id) => ({
    id,
    label: media.categories[id].label,
    previewImage: media.categories[id].coverImage,
    previewVideo: media.categories[id].previewVideo,
    previewVideoSources: media.categories[id].previewVideoSources && media.categories[id].previewVideoSources.length > 0
      ? media.categories[id].previewVideoSources
      : media.categories[id].previewVideo
        ? [{ src: media.categories[id].previewVideo, type: 'video/webm' }]
        : [],
    description: media.categories[id].description,
  })), [media]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start end", "end start"]
  });

  const headerY = useTransform(scrollYProgress, [0, 0.5], [80, 0]);
  const headerOpacity = useTransform(scrollYProgress, [0, 0.3], [0, 1]);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const { scrollLeft, clientWidth } = scrollRef.current;
      const step = Math.min(clientWidth * 0.85, 650);
      const scrollTo = direction === 'left' ? scrollLeft - step : scrollLeft + step;
      scrollRef.current.scrollTo({ left: scrollTo, behavior: 'smooth' });
    }
  };

  return (
    <section
      ref={sectionRef}
      aria-label="Selected Works"
      className="relative min-h-screen bg-background flex flex-col justify-center py-20 md:py-32 overflow-hidden"
    >
      {/* Background Ambient Glow */}
      <div aria-hidden="true" className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] md:w-[800px] h-[600px] md:h-[800px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />

      <div className="px-6 md:px-12 mb-10 md:mb-12 relative z-10">
        <motion.div
          style={prefersReducedMotion ? undefined : { opacity: headerOpacity, y: headerY }}
          className="flex items-end justify-between gap-4"
        >
          <div>
            <span className="text-[10px] uppercase tracking-[0.6em] text-foreground/55 mb-4 block">
              Portfolio
            </span>
            <h2 className="text-4xl sm:text-5xl md:text-7xl font-sans font-medium tracking-tighter text-foreground">
              Selected <span className="text-foreground/70 italic font-serif">Works</span>
            </h2>
          </div>
          <div className="flex items-center gap-2 md:gap-4">
            <Magnetic strength={0.2}>
              <button
                type="button"
                aria-label="Scroll portfolio works left"
                onClick={() => scroll('left')}
                className="p-3 md:p-4 rounded-full border border-white/15 hover:bg-white hover:text-black transition-all duration-500 glass-sweep cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronLeft size={20} className="md:w-6 md:h-6" />
              </button>
            </Magnetic>
            <Magnetic strength={0.2}>
              <button
                type="button"
                aria-label="Scroll portfolio works right"
                onClick={() => scroll('right')}
                className="p-3 md:p-4 rounded-full border border-white/15 hover:bg-white hover:text-black transition-all duration-500 glass-sweep cursor-pointer focus-visible:outline-2 focus-visible:outline-white"
              >
                <ChevronRight size={20} className="md:w-6 md:h-6" />
              </button>
            </Magnetic>
          </div>
        </motion.div>
      </div>

      {/* Horizontal Scroll Container */}
      {error && !hasLoaded && !isFallback && !isLoading ? (
        <div className="px-6 md:px-12 relative z-10">
          <div className="rounded-3xl border border-white/10 bg-neutral-950/60 p-10 text-center max-w-xl">
            <p className="text-xs uppercase tracking-[0.35em] text-white/80 mb-3">
              Unable to load selected works
            </p>
            <p className="text-xs text-white/55 mb-6">{error}</p>
            <button
              type="button"
              onClick={() => refreshMedia({ bustCache: true })}
              className="px-6 py-2.5 rounded-full border border-white/25 text-xs uppercase tracking-[0.3em] text-white hover:bg-white hover:text-black transition-colors cursor-pointer"
            >
              Retry
            </button>
          </div>
        </div>
      ) : (
        <div
          ref={scrollRef}
          style={{ position: 'relative' }}
          className="flex gap-6 sm:gap-8 md:gap-12 px-6 md:px-12 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-10 md:pb-12 relative z-10"
        >
          {categories.map((cat, index) => (
            <ProjectCard
              key={cat.id}
              cat={cat}
              index={index}
              onClick={() => navigate(`/projects/${cat.id}`)}
              scrollYProgress={scrollYProgress}
              containerRef={scrollRef}
            />
          ))}

          {/* Spacer for ending scroll */}
          <div className="flex-shrink-0 w-[6vw] md:w-[20vw]" />
        </div>
      )}

      {/* Scroll Hint */}
      <div className="px-6 md:px-12 mt-6 md:mt-8 flex items-center gap-4">
        <div className="h-[1px] flex-1 bg-white/10" />
        <span className="text-[9px] uppercase tracking-[0.4em] text-white/45">
          Scroll to explore
        </span>
        <div className="h-[1px] w-16 md:w-20 bg-white/10" />
      </div>
    </section>
  );
}

function ProjectCard({
  cat,
  index,
  onClick,
  scrollYProgress,
  containerRef
}: {
  cat: CategoryCardItem;
  index: number;
  onClick: () => void;
  key?: string | number;
  scrollYProgress: MotionValue<number>;
  containerRef: React.RefObject<HTMLDivElement | null>;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [videoLoaded, setVideoLoaded] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [activeCoverSrc, setActiveCoverSrc] = useState<string>(
    cat.previewImage || BUNDLED_COVERS[cat.id]
  );
  const [imageError, setImageError] = useState(false);
  const hasInitialized = useRef(false);
  const isCurrentlyHovered = useRef(false);

  const { isTouch, isLowPower, saveData } = useDeviceCapabilities();
  const prefersReducedMotion = useReducedMotion();

  const { scrollXProgress } = useScroll({
    container: containerRef,
    target: cardRef,
    offset: ["start end", "end start"]
  });

  const springConfig = { stiffness: 100, damping: 30, restDelta: 0.001 };

  const focusScale = useSpring(useTransform(scrollXProgress, [0, 0.5, 1], [0.94, 1, 0.94]), springConfig);
  const focusOpacity = useSpring(useTransform(scrollXProgress, [0, 0.5, 1], [0.65, 1, 0.65]), springConfig);
  const verticalShift = useSpring(useTransform(scrollYProgress, [0, 1], [60, -60]), springConfig);
  const verticalRotate = useSpring(useTransform(scrollYProgress, [0, 1], [4, -4]), springConfig);
  const cardX = useSpring(useTransform(scrollXProgress, [0, 1], [45, -45]), springConfig);
  const innerParallaxX = useSpring(useTransform(scrollXProgress, [0, 1], [-24, 24]), springConfig);
  const glowParallaxX = useSpring(useTransform(scrollXProgress, [0, 1], [-40, 40]), springConfig);

  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const mouseRotateX = useSpring(useTransform(mouseY, [-0.5, 0.5], [8, -8]), springConfig);
  const mouseRotateY = useSpring(useTransform(mouseX, [-0.5, 0.5], [-8, 8]), springConfig);
  const mouseContentX = useSpring(useTransform(mouseX, [-0.5, 0.5], [-12, 12]), springConfig);
  const mouseContentY = useSpring(useTransform(mouseY, [-0.5, 0.5], [-12, 12]), springConfig);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (isTouch || isLowPower || prefersReducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    mouseX.set(x);
    mouseY.set(y);
  };

  const sourcesKey = cat.previewVideoSources.map((s) => s.src).join('|');
  const hasValidCover = Boolean(activeCoverSrc) && !imageError;

  useEffect(() => {
    hasInitialized.current = false;
    setVideoLoaded(false);
    setVideoError(false);
    setActiveCoverSrc(cat.previewImage || BUNDLED_COVERS[cat.id]);
    setImageError(false);
    if (videoRef.current && sourcesKey) {
      videoRef.current.load();
    }
  }, [sourcesKey, cat.previewImage, cat.id]);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      videoPlaybackManager.register(video, 5);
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
    if (hasInitialized.current) return;

    if (video && video.duration && !isNaN(video.duration)) {
      hasInitialized.current = true;
      video.currentTime = getTargetCoverTime(video.duration);
    }
  };

  const handleVideoFrameReady = () => {
    if (!videoError) {
      setVideoLoaded(true);
    }
  };

  const handleMouseEnter = () => {
    if (isTouch) return;
    setIsHovered(true);
    isCurrentlyHovered.current = true;
    const video = videoRef.current;
    if (!video || videoError || saveData || prefersReducedMotion) return;

    video.muted = true;
    video.playsInline = true;
    videoPlaybackManager.play(video, 8).then((started) => {
      if (started && !isCurrentlyHovered.current) {
        videoPlaybackManager.pause(video);
      }
    });
  };

  const handleMouseLeave = () => {
    if (isTouch) return;
    setIsHovered(false);
    isCurrentlyHovered.current = false;
    mouseX.set(0);
    mouseY.set(0);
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

  const showDetails = isTouch || isHovered;
  const disable3DTransforms = isTouch || isLowPower || prefersReducedMotion;
  const showRestingVideoFrame = (!hasValidCover || isHovered) && videoLoaded && !videoError;
  const shouldRenderVideo = !videoError && !saveData && cat.previewVideoSources.length > 0 && (!isTouch || !hasValidCover);

  return (
    <motion.div
      ref={cardRef}
      role="button"
      tabIndex={0}
      aria-label={`Open ${cat.label} projects`}
      onKeyDown={handleKeyDown}
      initial={{ opacity: 0, y: 30, scale: 0.97 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{
        duration: 0.7,
        delay: index * 0.08,
        ease: [0.22, 1, 0.36, 1]
      }}
      onMouseMove={handleMouseMove}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onClick={onClick}
      data-cursor="view"
      whileHover={disable3DTransforms ? undefined : { scale: 1.03 }}
      className="relative flex-shrink-0 w-[86vw] sm:w-[70vw] md:w-[600px] h-[54vh] min-h-[340px] max-h-[460px] md:h-[400px] rounded-[2rem] md:rounded-[2.5rem] overflow-hidden cursor-pointer group snap-center liquid-glass glass-sweep bg-neutral-950 focus-visible:outline-2 focus-visible:outline-white"
      style={
        disable3DTransforms
          ? undefined
          : {
              perspective: '1200px',
              rotateX: isHovered ? mouseRotateX : verticalRotate,
              rotateY: isHovered ? mouseRotateY : 0,
              scale: focusScale,
              opacity: focusOpacity,
              x: cardX,
              y: verticalShift
            }
      }
    >
      {/* Glassmorphism Border */}
      <div className="absolute inset-0 border border-white/10 rounded-[2rem] md:rounded-[2.5rem] z-30 pointer-events-none group-hover:border-white/30 transition-colors duration-500" />

      {/* Main Content Container */}
      <motion.div
        className="relative w-full h-full overflow-hidden"
        animate={disable3DTransforms ? undefined : { scale: isHovered ? 1.05 : 1 }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      >
        {hasValidCover && (
          <motion.img
            src={activeCoverSrc}
            alt={cat.label}
            loading="eager"
            decoding="async"
            onError={() => {
              const fallback = BUNDLED_COVERS[cat.id];
              if (fallback && activeCoverSrc !== fallback) {
                setActiveCoverSrc(fallback);
              } else {
                setImageError(true);
              }
            }}
            style={
              disable3DTransforms
                ? undefined
                : {
                    x: isHovered ? mouseContentX : innerParallaxX,
                    y: mouseContentY,
                    scale: 1.18
                  }
            }
            className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-[700ms] ease-out z-10 ${
              isHovered && videoLoaded && !videoError
                ? 'opacity-0 scale-110 pointer-events-none'
                : 'opacity-100 scale-100'
            }`}
            referrerPolicy="no-referrer"
          />
        )}

        {/* Video Layer with Parallax (also provides resting visual frame when Cover/*.png is absent or 0-byte) */}
        {shouldRenderVideo && (
          <motion.video
            key={sourcesKey}
            ref={videoRef}
            poster={hasValidCover ? activeCoverSrc : undefined}
            onLoadedMetadata={handleLoadedMetadata}
            onLoadedData={handleVideoFrameReady}
            onSeeked={handleVideoFrameReady}
            onError={() => setVideoError(true)}
            muted
            loop
            playsInline
            preload="metadata"
            style={
              disable3DTransforms
                ? undefined
                : {
                    x: isHovered ? mouseContentX : innerParallaxX,
                    y: mouseContentY,
                    scale: 1.22
                  }
            }
            className={`absolute inset-0 w-full h-full object-cover transition-all duration-[700ms] ease-out ${
              isHovered ? 'brightness-100 scale-105' : 'brightness-[0.75] scale-100'
            } ${
              showRestingVideoFrame ? 'opacity-100' : 'opacity-0 pointer-events-none'
            }`}
          >
            {cat.previewVideoSources.map((source, idx) => (
              <source
                key={source.src}
                src={source.src}
                type={source.type}
                onError={idx === cat.previewVideoSources.length - 1 ? () => setVideoError(true) : undefined}
              />
            ))}
          </motion.video>
        )}

        {/* Dynamic Overlay */}
        <div
          className={`absolute inset-0 z-15 bg-gradient-to-t from-black/90 via-black/30 to-transparent transition-opacity duration-700 ${
            isHovered ? 'opacity-65' : 'opacity-100'
          }`}
        />

        {/* Info Overlay */}
        <div className="absolute inset-0 p-7 sm:p-10 md:p-12 flex flex-col justify-end z-20">
          <motion.div
            animate={disable3DTransforms ? undefined : { y: isHovered ? -10 : 0 }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          >
            <span className="text-[9px] uppercase tracking-[0.5em] text-white/65 mb-2.5 block">
              {cat.id === 'ai' ? 'Generative' : cat.id === '2d' ? 'Animation' : cat.id === 'ads' ? 'Advertising' : 'Film'}
            </span>
            <h3 className="text-2xl sm:text-3xl md:text-5xl font-sans font-medium tracking-tighter text-white mb-3 md:mb-4">
              {cat.label}
            </h3>

            <motion.div
              initial={false}
              animate={{
                opacity: showDetails ? 1 : 0,
                y: showDetails ? 0 : 18
              }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="text-xs sm:text-sm text-white/75 max-w-[300px] leading-relaxed mb-4 md:mb-6">
                {cat.description}
              </p>
              <div className="flex items-center gap-3 text-white group/btn">
                <span className="text-[10px] uppercase tracking-[0.3em] font-medium">View Project</span>
                <div className="w-8 h-8 rounded-full bg-white/15 flex items-center justify-center group-hover/btn:bg-white group-hover/btn:text-black transition-all">
                  <ArrowRight size={14} />
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>

        {/* Play Icon Hint */}
        {!isTouch && (
          <div className="absolute top-8 right-8 md:top-10 md:right-10 z-20">
            <motion.div
              animate={{
                opacity: isHovered ? 1 : 0,
                scale: isHovered ? 1 : 0.6,
                rotate: isHovered ? 0 : -45
              }}
              className="w-12 h-12 rounded-full bg-white/10 backdrop-blur-md border border-white/20 flex items-center justify-center"
            >
              <Play size={18} className="text-white fill-white" />
            </motion.div>
          </div>
        )}
      </motion.div>

      {/* Hover Glow Effect with Parallax */}
      {!disable3DTransforms && (
        <motion.div
          style={{ x: glowParallaxX }}
          className="absolute inset-0 bg-primary/20 opacity-0 group-hover:opacity-100 blur-[80px] transition-opacity duration-1000 pointer-events-none z-0"
        />
      )}
    </motion.div>
  );
}
