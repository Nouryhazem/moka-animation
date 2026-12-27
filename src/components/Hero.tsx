import { useRef, useEffect, useState } from 'react';
import { motion, useInView, useReducedMotion, useScroll, useTransform, useSpring } from 'motion/react';
import Magnetic from './Magnetic';
import { useAudio } from '../context/AudioContext';
import { useMedia } from '../context/MediaContext';
import { useDeviceCapabilities, videoPlaybackManager } from '../utils/videoManager';

interface HeroProps {
  onContactClick: () => void;
}

export default function Hero({ onContactClick }: HeroProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const { playHover, playClick } = useAudio();
  const { media } = useMedia();
  const { isLowPower, saveData } = useDeviceCapabilities();
  const prefersReducedMotion = useReducedMotion();
  const isInView = useInView(containerRef, { amount: 0.05 });

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"]
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 70,
    damping: 30,
    restDelta: 0.001
  });

  const videoBlur = useTransform(smoothProgress, [0, 0.6], ["blur(0px)", "blur(12px)"]);
  const textOpacity = useTransform(smoothProgress, [0, 0.2], [1, 0]);
  const textY = useTransform(smoothProgress, [0, 0.2], [0, -40]);
  const overlayOpacity = useTransform(smoothProgress, [0, 0.35], [0.4, 0.9]);

  const sources = (
    media.heroVideoSources && media.heroVideoSources.length > 0
      ? media.heroVideoSources
      : media.heroVideo
        ? [{ src: media.heroVideo, type: 'video/webm' }]
        : []
  ).filter((s) => Boolean(s.src));

  const sourcesKey = sources.map((s) => s.src).join('|');

  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [sourcesKey]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    videoPlaybackManager.register(video, 10);

    if (prefersReducedMotion || saveData) {
      videoPlaybackManager.pause(video);
      return () => videoPlaybackManager.unregister(video);
    }

    if (isInView) {
      video.muted = true;
      video.playsInline = true;
      video.setAttribute('muted', 'true');
      video.setAttribute('playsinline', 'true');
      videoPlaybackManager.play(video, 10);
    } else {
      videoPlaybackManager.pause(video);
    }

    return () => {
      videoPlaybackManager.unregister(video);
    };
  }, [isInView, prefersReducedMotion, saveData, sourcesKey]);

  return (
    <section
      id="hero"
      ref={containerRef}
      aria-label="Hero showcase"
      className="relative h-[180vh] md:h-[200vh] bg-[#050505]"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center">
        {/* FULL SCREEN BACKGROUND */}
        <motion.div
          style={
            prefersReducedMotion || isLowPower
              ? undefined
              : { filter: videoBlur }
          }
          className="absolute inset-0 w-full h-full overflow-hidden z-10 bg-black"
        >
          {!videoFailed && sources.length > 0 && (
            <video
              key={sourcesKey}
              ref={videoRef}
              autoPlay={!prefersReducedMotion && !saveData}
              loop
              muted
              playsInline
              preload={saveData ? 'metadata' : 'auto'}
              onLoadedData={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className={`w-full h-full object-cover origin-center transition-opacity duration-700 ${
                videoReady ? 'opacity-100' : 'opacity-90'
              }`}
            >
              {sources.map((source) => (
                <source key={source.src} src={source.src} type={source.type} />
              ))}
            </video>
          )}

          {/* Premium Vignette Layer */}
          <motion.div
            style={{ opacity: overlayOpacity }}
            className="absolute inset-0 z-[11] pointer-events-none bg-[radial-gradient(circle_at_center,transparent_20%,rgba(0,0,0,0.9)_100%)]"
          />
          <div className="absolute inset-0 z-[12] pointer-events-none opacity-[0.04] mix-blend-overlay film-grain" />
        </motion.div>

        {/* EDITORIAL UI LAYER */}
        <div className="relative z-20 w-full h-full max-w-[1700px] mx-auto px-6 sm:px-8 md:px-16 flex flex-col justify-center py-10 md:py-16">
          <div className="grid grid-cols-12 h-fit items-center">
            {/* Left: Main Content */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
              style={{ opacity: textOpacity, y: textY }}
              className="col-span-12 md:col-span-7 lg:col-span-5 flex flex-col items-center md:items-start text-center md:text-left"
            >
              <div className="flex flex-col">
                {/* TITLE BLOCK */}
                <div className="flex flex-col text-white">
                  <span className="text-[12px] uppercase tracking-[0.8em] text-white/60 block mb-3">Moka</span>
                  <h1 className="text-5xl sm:text-6xl md:text-7xl lg:text-[100px] font-display italic leading-[0.85] tracking-tighter">
                    Beyond <br /> Motion
                  </h1>
                </div>

                {/* SUBTEXT */}
                <p className="mt-5 text-[11px] md:text-xs uppercase tracking-[0.35em] text-white/75 font-light leading-relaxed max-w-[400px]">
                  2D &amp; 3D Animator, Director, <br className="hidden md:block" /> AI Video Cinematic Creator
                </p>

                {/* CTA BUTTONS */}
                <div className="flex flex-wrap justify-center md:justify-start items-center gap-3 sm:gap-4 mt-8 pointer-events-auto">
                  <Magnetic strength={0.05}>
                    <button
                      type="button"
                      onMouseEnter={() => playHover()}
                      onClick={() => {
                        playClick();
                        document.getElementById('projects-section')?.scrollIntoView({ behavior: 'smooth' });
                      }}
                      className="px-6 py-3.5 min-w-[145px] sm:min-w-[150px] rounded-full bg-white/[0.05] backdrop-blur-2xl border border-white/25 text-[10px] uppercase tracking-[0.4em] text-white/90 hover:bg-white/[0.12] hover:border-white/50 hover:text-white transition-all duration-500 font-medium cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.05)] hover:shadow-[0_0_40px_rgba(255,255,255,0.12)] focus-visible:outline-2 focus-visible:outline-white"
                    >
                      View Work
                    </button>
                  </Magnetic>
                  <Magnetic strength={0.05}>
                    <button
                      type="button"
                      onMouseEnter={() => playHover()}
                      onClick={() => {
                        playClick();
                        const contactEl = document.getElementById('contact-section');
                        if (contactEl) {
                          contactEl.scrollIntoView({ behavior: 'smooth' });
                        } else {
                          onContactClick();
                        }
                      }}
                      className="px-6 py-3.5 min-w-[145px] sm:min-w-[150px] rounded-full bg-white/[0.05] backdrop-blur-2xl border border-white/25 text-[10px] uppercase tracking-[0.4em] text-white/90 hover:bg-white/[0.12] hover:border-white/50 hover:text-white transition-all duration-500 font-medium cursor-pointer shadow-[0_0_20px_rgba(255,255,255,0.05)] hover:shadow-[0_0_40px_rgba(255,255,255,0.12)] focus-visible:outline-2 focus-visible:outline-white"
                    >
                      Start Project
                    </button>
                  </Magnetic>
                </div>
              </div>
            </motion.div>

            {/* Right: Breathing Space */}
            <div className="hidden md:block col-span-5 lg:col-span-7" />
          </div>

          {/* Bottom Indicators */}
          <div className="absolute bottom-8 md:bottom-10 left-6 sm:left-8 md:left-16 right-6 sm:right-8 md:right-16 flex justify-between items-end pointer-events-none">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.6 }}
              className="hidden lg:flex items-center gap-8"
            >
              <div className="w-12 h-px bg-white/15" />
              <span className="text-[9px] uppercase tracking-[0.6em] text-white/30">Establishing Studio</span>
            </motion.div>

            <div className="flex flex-col items-center gap-4 mx-auto md:mx-0">
              <span className="text-[9px] uppercase tracking-[1em] text-white/30">Discover</span>
              <div className="w-px h-12 bg-white/10 relative overflow-hidden">
                <motion.div
                  animate={prefersReducedMotion ? undefined : { y: [-48, 48] }}
                  transition={{
                    duration: 2,
                    repeat: Infinity,
                    ease: "easeInOut"
                  }}
                  className="absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-transparent via-white/40 to-transparent"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
