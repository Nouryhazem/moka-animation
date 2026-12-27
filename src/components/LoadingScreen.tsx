import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { useState, useEffect, useMemo } from 'react';
import { useMedia } from '../context/MediaContext';

interface LoadingScreenProps {
  onComplete: () => void;
  key?: string;
}

export default function LoadingScreen({ onComplete }: LoadingScreenProps) {
  const [count, setCount] = useState(0);
  const words = useMemo(() => ["Moka", "Animation", "World"], []);
  const { media, isLoading: isMediaLoading } = useMedia();
  const prefersReducedMotion = useReducedMotion();

  const wordIndex = useMemo(() => {
    if (count < 35) return 0;
    if (count < 75) return 1;
    return 2;
  }, [count]);

  useEffect(() => {
    if (prefersReducedMotion) {
      const timer = setTimeout(onComplete, 180);
      return () => clearTimeout(timer);
    }

    let active = true;
    let frameId = 0;
    const startTime = performance.now();
    const minDurationMs = 550;

    // Warm fonts and hero metadata without blocking first paint
    const fontsPromise = document.fonts ? document.fonts.ready : Promise.resolve();
    const routeWarmup = import('../pages/HomePage');
    const heroWarmup = new Promise<void>((resolve) => {
      if (!media.heroVideo) {
        resolve();
        return;
      }
      const video = document.createElement('video');
      video.src = media.heroVideo;
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.onloadedmetadata = () => resolve();
      video.onerror = () => resolve();
      setTimeout(resolve, 750);
    });

    const tick = (now: number) => {
      if (!active) return;
      const elapsed = now - startTime;
      const targetProgress = Math.min(88, Math.round((elapsed / minDurationMs) * 88));
      setCount((prev) => (targetProgress > prev ? targetProgress : prev));
      if (elapsed < minDurationMs) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);

    Promise.all([
      fontsPromise,
      routeWarmup,
      heroWarmup,
      new Promise<void>((resolve) => setTimeout(resolve, minDurationMs)),
    ]).then(() => {
      if (!active) return;
      cancelAnimationFrame(frameId);
      setCount(100);
      setTimeout(() => {
        if (active) onComplete();
      }, 220);
    });

    return () => {
      active = false;
      cancelAnimationFrame(frameId);
    };
  }, [isMediaLoading, media.heroVideo, onComplete, prefersReducedMotion]);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: "easeOut" }}
      aria-hidden="true"
      className="fixed inset-0 z-[9999] bg-[#0a0a0a] flex items-center justify-center overflow-hidden font-sans pointer-events-none"
    >
      {/* NOISE OVERLAY */}
      <div className="absolute inset-0 z-0 opacity-[0.04] film-grain pointer-events-none" />

      {/* TOP LEFT LABEL */}
      <motion.div
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.05 }}
        className="absolute top-8 left-8 md:top-10 md:left-10"
      >
        <span className="text-[10px] uppercase tracking-[0.4em] text-[#9e9e9e] font-medium">Moka Studio</span>
      </motion.div>

      {/* CENTER SYSTEM */}
      <div className="flex items-center gap-6 md:gap-10">
        {/* DOT */}
        <motion.div
          animate={prefersReducedMotion ? undefined : {
            scale: [1, 1.35, 1],
            opacity: [0.65, 1, 0.7],
          }}
          transition={{
            duration: 1.1,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{
            boxShadow: `0 0 ${12 + (count / 100) * 12}px rgba(137,170,204,${0.5 + (count / 100) * 0.3})`,
          }}
          className="w-2.5 h-2.5 rounded-full bg-[#89aacc] relative"
        />

        {/* ROTATING WORDS */}
        <div className="h-[1.2em] relative flex items-center min-w-[180px] md:min-w-[280px]">
          <AnimatePresence mode="wait">
            <motion.span
              key={words[wordIndex]}
              initial={{ opacity: 0, y: 12 }}
              animate={{
                opacity: words[wordIndex] === "World" ? 1 : 0.65,
                y: 0
              }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
              className="text-4xl md:text-6xl lg:text-7xl font-display italic tracking-tight block absolute inset-0 text-white"
            >
              {words[wordIndex]}
            </motion.span>
          </AnimatePresence>
        </div>
      </div>

      {/* COUNTER */}
      <div className="absolute bottom-16 right-8 md:bottom-20 md:right-20 pointer-events-none">
        <div className="text-[72px] md:text-[140px] lg:text-[180px] font-display text-white tabular-nums leading-none">
          {count.toString().padStart(3, '0')}
        </div>
      </div>

      {/* PROGRESS BAR */}
      <div className="absolute bottom-0 left-0 w-full h-[3px] bg-white/5">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: count / 100 }}
          transition={{ duration: 0.15, ease: "linear" }}
          style={{ originX: 0 }}
          className="w-full h-full bg-linear-to-r from-[#5a7a9c] to-[#89aacc] shadow-[0_0_15px_rgba(137,170,204,0.5)]"
        />
      </div>
    </motion.div>
  );
}
