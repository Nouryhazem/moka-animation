import { motion, useScroll, useTransform, useSpring, useInView, useReducedMotion } from 'motion/react';
import { useRef, useEffect, useState } from 'react';
import { useAudio } from '../context/AudioContext';
import { useMedia } from '../context/MediaContext';
import { useDeviceCapabilities, videoPlaybackManager } from '../utils/videoManager';

export default function About() {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isInView = useInView(containerRef, { amount: 0.25 });
  const isNearViewport = useInView(containerRef, { margin: '400px 0px', once: true });
  const [videoFailed, setVideoFailed] = useState(false);
  const { isMuted } = useAudio();
  const { media } = useMedia();
  const { isLowPower, saveData } = useDeviceCapabilities();
  const prefersReducedMotion = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start end", "end start"]
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 25,
    restDelta: 0.001
  });

  const textOpacity = useTransform(smoothProgress, [0, 0.15, 0.45, 0.65], [0, 1, 1, 0]);
  const textY = useTransform(smoothProgress, [0, 0.2], [40, 0]);

  const videoOpacity = useTransform(smoothProgress, [0.12, 0.32, 0.68, 0.88], [0, 1, 1, 0]);
  const videoScale = useTransform(smoothProgress, [0.2, 0.5, 0.8], [0.94, 1, 0.96]);
  const videoRotateX = useTransform(smoothProgress, [0.2, 0.5, 0.8], [8, 0, -6]);
  const videoY = useTransform(smoothProgress, [0.2, 0.5, 0.8], [60, 0, -60]);
  const focusScale = useTransform(smoothProgress, [0.4, 0.5, 0.6], [0.98, 1, 0.98]);

  const sources = (
    media.aboutVideoSources && media.aboutVideoSources.length > 0
      ? media.aboutVideoSources
      : media.aboutVideo
        ? [{ src: media.aboutVideo, type: 'video/webm' }]
        : []
  ).filter((s) => Boolean(s.src));
  const sourcesKey = sources.map((s) => s.src).join('|');

  useEffect(() => {
    setVideoFailed(false);
    if (isNearViewport && videoRef.current && sourcesKey) {
      videoRef.current.load();
    }
  }, [isNearViewport, sourcesKey]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    videoPlaybackManager.register(video, 7);

    if (prefersReducedMotion || saveData) {
      videoPlaybackManager.pause(video);
      return () => videoPlaybackManager.unregister(video);
    }

    if (isInView) {
      video.muted = isMuted;
      videoPlaybackManager.play(video, 7).then((started) => {
        if (!started) {
          video.muted = true;
          videoPlaybackManager.play(video, 7);
        }
      });
    } else {
      videoPlaybackManager.pause(video);
    }

    return () => {
      videoPlaybackManager.unregister(video);
    };
  }, [isInView, isMuted, prefersReducedMotion, saveData, sourcesKey]);

  return (
    <section
      ref={containerRef}
      aria-label="About Moka Studio"
      className="relative min-h-screen w-full bg-background py-20 md:py-32 overflow-hidden"
    >
      <div className="max-w-[1400px] mx-auto px-6 md:px-12 flex flex-col items-center">
        {/* TEXT */}
        <motion.div
          style={prefersReducedMotion ? undefined : { opacity: textOpacity, y: textY }}
          className="text-center mb-16 md:mb-28 max-w-[900px]"
        >
          <span className="text-[10px] uppercase tracking-[0.6em] text-foreground/55 mb-6 block">
            The Philosophy
          </span>

          <h2 className="text-4xl sm:text-5xl md:text-6xl lg:text-8xl font-medium tracking-tighter leading-[0.9] mb-8">
            I don’t create visuals<br />
            <span className="italic font-serif text-foreground/85">
              I create worlds
            </span>
          </h2>

          <p className="text-base sm:text-lg md:text-xl text-foreground/65 max-w-[600px] mx-auto leading-relaxed">
            Moka is a creative studio specializing in high-end animation and cinematic direction.
            We bridge imagination and reality.
          </p>
        </motion.div>

        {/* VIDEO */}
        <motion.div
          style={
            prefersReducedMotion
              ? undefined
              : {
                  opacity: videoOpacity,
                  scale: videoScale,
                  rotateX: isLowPower ? 0 : videoRotateX,
                  y: videoY
                }
          }
          whileHover={isLowPower ? undefined : { scale: 1.03 }}
          transition={{ duration: 0.3, ease: "easeOut" }}
          className="relative w-full aspect-video rounded-[1.5rem] sm:rounded-[2rem] md:rounded-[4rem] overflow-hidden group cursor-pointer shadow-[0_50px_100px_-20px_rgba(0,0,0,0.6)] glass-sweep bg-neutral-950"
        >
          {!videoFailed && sources.length > 0 && (
            <motion.video
              key={sourcesKey}
              ref={videoRef}
              onLoadedData={() => {
                if (videoRef.current && videoRef.current.currentTime === 0) {
                  videoRef.current.currentTime = 0.05;
                }
              }}
              onError={() => setVideoFailed(true)}
              playsInline
              loop
              muted
              preload={isNearViewport && !saveData ? 'metadata' : 'none'}
              style={prefersReducedMotion ? undefined : { scale: focusScale }}
              className="w-full h-full object-cover scale-[1.05] group-hover:scale-[1.08] transition-transform duration-1000 ease-[0.22,1,0.36,1]"
            >
              {isNearViewport &&
                sources.map((source) => (
                  <source key={source.src} src={source.src} type={source.type} />
                ))}
            </motion.video>
          )}

          {/* DEPTH OVERLAY */}
          <div className="absolute inset-0 bg-black/30 group-hover:bg-black/10 transition-colors duration-700" />

          {/* LIGHT REFLECTION */}
          <div className="absolute inset-0 bg-gradient-to-tr from-white/5 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-700" />

          {/* CINEMATIC FADE */}
          <div className="absolute inset-0 bg-gradient-to-t from-background/60 via-transparent to-background/20 pointer-events-none" />

          {/* INFO */}
          <div className="absolute bottom-5 left-5 right-5 sm:bottom-8 sm:left-8 sm:right-8 md:bottom-10 md:left-10 md:right-10 flex flex-wrap justify-between items-end gap-4 text-white pointer-events-none">
            <div>
              <span className="text-[10px] tracking-[0.3em] text-white/55">Studio</span>
              <p className="text-xs sm:text-sm font-medium">Moka Visuals</p>
            </div>

            <div className="flex gap-6 sm:gap-10">
              <div className="text-right">
                <span className="text-[10px] tracking-[0.3em] text-white/55">Direction</span>
                <p className="text-xs sm:text-sm font-medium">Cinematic</p>
              </div>
              <div className="text-right">
                <span className="text-[10px] tracking-[0.3em] text-white/55">Motion</span>
                <p className="text-xs sm:text-sm font-medium">High-End</p>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* GRAIN */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-[0.03] mix-blend-overlay film-grain" />
    </section>
  );
}