import { useRef, useEffect, useState } from 'react';
import { motion, useInView, useReducedMotion } from 'motion/react';
import Magnetic from './Magnetic';
import {
  Sparkles,
  Wand2,
  BookOpen,
  ArrowRight,
  Instagram,
  Facebook,
  Youtube,
  X
} from 'lucide-react';
import { useMedia } from '../context/MediaContext';
import { useDeviceCapabilities, videoPlaybackManager } from '../utils/videoManager';

interface ContactProps {
  onClose?: () => void;
  isSection?: boolean;
  key?: string;
}

export default function Contact({ onClose, isSection = false }: ContactProps) {
  const containerClasses = isSection
    ? "relative w-full min-h-screen bg-background flex flex-col lg:flex-row overflow-hidden"
    : "fixed inset-0 z-[200] bg-background overflow-y-auto flex flex-col lg:flex-row";

  const containerRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoFailed, setVideoFailed] = useState(false);
  const { media } = useMedia();
  const { saveData } = useDeviceCapabilities();
  const prefersReducedMotion = useReducedMotion();
  const isInView = useInView(containerRef, { amount: 0.1 });
  const isNearViewport = useInView(containerRef, { margin: '300px 0px', once: true });

  const shouldLoadVideo = !isSection || isNearViewport;
  const shouldPlay = (!isSection || isInView) && !prefersReducedMotion && !saveData;

  const sources = (
    media.heroVideoSources && media.heroVideoSources.length > 0
      ? media.heroVideoSources
      : media.heroVideo
        ? [{ src: media.heroVideo, type: 'video/webm' }]
        : []
  ).filter((s) => Boolean(s.src));
  const sourcesKey = sources.map((s) => s.src).join('|');

  useEffect(() => {
    setVideoFailed(false);
    if (shouldLoadVideo && videoRef.current && sourcesKey) {
      videoRef.current.load();
    }
  }, [shouldLoadVideo, sourcesKey]);

  useEffect(() => {
    if (isSection || !onClose) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSection, onClose]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !shouldLoadVideo) return;

    videoPlaybackManager.register(video, 3);

    if (shouldPlay) {
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('muted', 'true');
      video.setAttribute('playsinline', 'true');
      videoPlaybackManager.play(video, 3);
    } else {
      videoPlaybackManager.pause(video);
    }

    return () => {
      videoPlaybackManager.unregister(video);
    };
  }, [shouldLoadVideo, shouldPlay, sourcesKey]);

  return (
    <motion.section
      ref={containerRef}
      aria-label="Contact Moka Studio"
      initial={isSection ? {} : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className={containerClasses}
    >
      {/* Background Video (deferred until near viewport) */}
      {!videoFailed && sources.length > 0 && (
        <video
          key={sourcesKey}
          ref={videoRef}
          autoPlay={shouldPlay}
          loop
          muted
          playsInline
          preload={shouldLoadVideo && !saveData ? 'metadata' : 'none'}
          onError={() => setVideoFailed(true)}
          className="absolute inset-0 w-full h-full object-cover z-0 opacity-70"
        >
          {shouldLoadVideo &&
            sources.map((source) => (
              <source key={source.src} src={source.src} type={source.type} />
            ))}
        </video>
      )}

      {/* Dark scrim for contrast */}
      <div aria-hidden="true" className="absolute inset-0 bg-black/45 z-[1] pointer-events-none" />

      {/* Content Layer */}
      <div className="relative z-10 flex flex-col lg:flex-row w-full min-h-full">
        {/* Left Panel (52%) */}
        <div className="relative w-full lg:w-[52%] min-h-[75vh] lg:h-screen p-4 lg:p-6">
          <div className="liquid-glass-strong h-full rounded-3xl flex flex-col p-6 sm:p-8 lg:p-12">
            {/* Nav */}
            <div className="flex justify-between items-start mb-10 lg:mb-auto">
              <div className="flex flex-col gap-1">
                <div className="text-2xl font-semibold tracking-tighter text-foreground">
                  Moka
                </div>
                <div className="text-[9px] tracking-[0.3em] uppercase text-foreground/60">
                  AVAILABLE FOR WORK
                </div>
              </div>
              {!isSection && onClose && (
                <Magnetic strength={0.15}>
                  <motion.button
                    type="button"
                    aria-label="Close contact panel"
                    onClick={onClose}
                    whileHover={{ scale: 1.04 }}
                    className="liquid-glass px-6 py-2 rounded-full flex items-center gap-2 text-sm transition-all duration-300 cursor-pointer glass-sweep focus-visible:outline-2 focus-visible:outline-white"
                  >
                    Close <X size={16} />
                  </motion.button>
                </Magnetic>
              )}
            </div>

            {/* Hero Center */}
            <div className="flex-1 flex flex-col justify-center py-8 lg:py-0">
              <h2 className="text-3xl sm:text-4xl lg:text-5xl xl:text-6xl tracking-[-0.05em] text-foreground leading-[1.1] mb-8">
                Let’s create something that / <em className="font-serif text-foreground/45 not-italic">moves</em>
              </h2>

              <div className="flex flex-wrap gap-2.5 sm:gap-3 mb-10 lg:mb-12">
                {["2D Animation", "3D Motion", "AI Video"].map((pill) => (
                  <span key={pill} className="liquid-glass px-4 py-1.5 rounded-full text-xs text-foreground/85">
                    {pill}
                  </span>
                ))}
              </div>

              <Magnetic strength={0.2} className="self-start">
                <motion.a
                  href="mailto:adobemoka@gmail.com"
                  whileHover={{ scale: 1.04 }}
                  className="liquid-glass-strong px-7 sm:px-8 py-4 rounded-full flex items-center gap-4 transition-all duration-300 group glass-sweep focus-visible:outline-2 focus-visible:outline-white"
                >
                  <span className="text-base sm:text-lg font-medium">Start a Project</span>
                  <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center">
                    <ArrowRight size={16} className="group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </motion.a>
              </Magnetic>
            </div>

            {/* Bottom Quote */}
            <div className="mt-auto pt-10 lg:pt-0">
              <div className="flex items-center gap-4">
                <div className="h-[1px] flex-1 bg-foreground/15" />
                <p className="text-base sm:text-lg font-serif italic text-foreground/85">
                  Animation that feels alive.
                </p>
                <div className="h-[1px] flex-1 bg-foreground/15" />
              </div>
              <div className="text-center mt-4 text-[10px] tracking-[0.4em] text-foreground/55">
                MOKA
              </div>
            </div>
          </div>
        </div>

        {/* Right Panel (48%) */}
        <div className="flex w-full lg:w-[48%] lg:h-screen flex-col p-4 lg:p-6 gap-6">
          {/* Top Bar */}
          <div className="flex justify-between items-center">
            <div className="liquid-glass px-4 py-2 rounded-full flex items-center gap-4">
              <a
                href="https://www.instagram.com/moka.animation/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Moka Studio on Instagram"
                className="hover:scale-110 transition-transform focus-visible:outline-2 focus-visible:outline-white rounded"
              >
                <Instagram size={18} className="text-foreground/85" />
              </a>
              <a
                href="https://www.facebook.com/Moka.animation/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Moka Studio on Facebook"
                className="hover:scale-110 transition-transform focus-visible:outline-2 focus-visible:outline-white rounded"
              >
                <Facebook size={18} className="text-foreground/85" />
              </a>
              <a
                href="https://www.youtube.com/@MokaAnimaiotn"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Moka Studio on YouTube"
                className="hover:scale-110 transition-transform focus-visible:outline-2 focus-visible:outline-white rounded"
              >
                <Youtube size={19} className="text-foreground/85" />
              </a>
              <a
                href="https://wa.me/201068318185"
                target="_blank"
                rel="noopener noreferrer"
                className="hover:scale-110 transition-transform focus-visible:outline-2 focus-visible:outline-white rounded"
              >
                <div className="text-xs font-medium text-foreground/85">WhatsApp</div>
              </a>
              <ArrowRight size={14} className="text-foreground/50" aria-hidden="true" />
            </div>

            <Magnetic strength={0.1}>
              <a
                href="mailto:adobemoka@gmail.com"
                aria-label="Email Moka Studio"
                className="liquid-glass w-10 h-10 rounded-full flex items-center justify-center transition-all duration-300 glass-sweep focus-visible:outline-2 focus-visible:outline-white"
              >
                <Sparkles size={18} className="text-foreground/85" />
              </a>
            </Magnetic>
          </div>

          {/* Community Card */}
          <div className="liquid-glass w-full lg:w-64 p-6 rounded-3xl mt-2 lg:mt-12">
            <h3 className="text-sm font-medium text-foreground mb-2">Get in touch</h3>
            <p className="text-xs text-foreground/70 leading-relaxed">
              Reach out for projects, collaborations, or creative direction.
            </p>
          </div>

          {/* Bottom Feature Section */}
          <div className="mt-auto liquid-glass p-3 rounded-[2.5rem]">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <a
                href="mailto:adobemoka@gmail.com"
                className="liquid-glass rounded-3xl p-6 flex flex-col gap-4 hover:scale-[1.02] transition-transform focus-visible:outline-2 focus-visible:outline-white"
              >
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                  <Wand2 size={16} />
                </div>
                <div className="text-sm font-medium">Email</div>
              </a>
              <a
                href="https://wa.me/201068318185"
                target="_blank"
                rel="noreferrer"
                className="liquid-glass rounded-3xl p-6 flex flex-col gap-4 hover:scale-[1.02] transition-transform focus-visible:outline-2 focus-visible:outline-white"
              >
                <div className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center">
                  <BookOpen size={16} />
                </div>
                <div className="text-sm font-medium">WhatsApp</div>
              </a>
            </div>

            <div className="liquid-glass rounded-3xl p-6 flex justify-between items-center">
              <div>
                <h4 className="text-sm font-medium mb-1">Follow on Instagram</h4>
                <p className="text-xs text-foreground/65">@moka.animation</p>
              </div>
              <a
                href="https://www.instagram.com/moka.animation/"
                target="_blank"
                rel="noreferrer"
                aria-label="Follow Moka Studio on Instagram"
                className="w-10 h-10 rounded-full bg-foreground text-background flex items-center justify-center hover:scale-110 transition-transform focus-visible:outline-2 focus-visible:outline-white"
              >
                <span className="text-xl font-light" aria-hidden="true">+</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Glass Light Sweep */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          initial={{ x: '-100%' }}
          animate={{ x: '200%' }}
          transition={{ duration: 1.5, delay: 0.2, ease: "easeInOut" }}
          className="absolute inset-0 z-20 pointer-events-none bg-linear-to-r from-transparent via-white/5 to-transparent skew-x-[-20deg] blur-3xl"
        />
      )}
    </motion.section>
  );
}
