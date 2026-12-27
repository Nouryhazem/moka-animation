import { motion, AnimatePresence, useInView, useReducedMotion, useScroll, useTransform, useSpring, MotionValue } from 'motion/react';
import React, { useRef, useState } from 'react';
import Magnetic from './Magnetic';
import { useMedia } from '../context/MediaContext';
import type { FloatingItem } from '../types';
import { useDeviceCapabilities } from '../utils/videoManager';

interface FloatingLogoItemProps {
  key?: React.Key;
  item: FloatingItem;
  smoothProgress: MotionValue<number>;
  hoveredId: number | null;
  setHoveredId: (id: number | null) => void;
  animateFloat: boolean;
  isTouch: boolean;
}

function FloatingLogoItem({
  item,
  smoothProgress,
  hoveredId,
  setHoveredId,
  animateFloat,
  isTouch,
}: FloatingLogoItemProps) {
  const [imgError, setImgError] = useState(false);
  const xMove = useTransform(smoothProgress, [0, 1], [0, item.targetPos.x * 0.45]);
  const yMove = useTransform(smoothProgress, [0, 1], [0, item.targetPos.y * 0.45]);

  if (imgError) return null;

  return (
    <Magnetic strength={0}>
      <motion.div
        style={{
          ...item.initialPos,
          width: item.size,
          height: item.size,
          position: 'absolute',
          x: animateFloat ? xMove : 0,
          y: animateFloat ? yMove : 0,
        }}
        onMouseEnter={() => !isTouch && setHoveredId(item.id)}
        onMouseLeave={() => !isTouch && setHoveredId(null)}
        onClick={() => isTouch && setHoveredId(hoveredId === item.id ? null : item.id)}
        className="relative pointer-events-auto cursor-pointer z-30 scale-[0.68] sm:scale-[0.85] md:scale-100 origin-center"
      >
        <motion.div
          animate={
            animateFloat
              ? {
                  y: [0, 10, 0, -10, 0],
                  x: [0, -6, 0, 6, 0],
                }
              : undefined
          }
          transition={{
            duration: 9 + (item.id % 4) * 2,
            repeat: Infinity,
            ease: "easeInOut",
            delay: item.id * 0.4
          }}
          data-cursor="view"
          className="w-full h-full"
        >
          <motion.div
            whileHover={isTouch ? undefined : { scale: 1.1 }}
            transition={{ type: "spring", stiffness: 200, damping: 20 }}
            className="w-full h-full rounded-xl overflow-hidden liquid-glass shadow-2xl glass-sweep"
          >
            <img
              src={item.src}
              alt={item.name}
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          </motion.div>
        </motion.div>

        {/* Styled professional name tag on hover / tap */}
        <AnimatePresence>
          {hoveredId === item.id && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.9 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="absolute -bottom-9 left-1/2 -translate-x-1/2 bg-neutral-900/95 border border-white/15 text-[10px] md:text-[11px] text-white px-2.5 py-1 rounded-full whitespace-nowrap shadow-xl backdrop-blur-md font-sans font-medium pointer-events-none tracking-wider z-50 flex items-center gap-1.5"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              {item.name}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </Magnetic>
  );
}

export default function Collaborations() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const { media } = useMedia();
  const isInView = useInView(containerRef, { margin: '100px 0px' });
  const prefersReducedMotion = useReducedMotion();
  const { isTouch, isLowPower } = useDeviceCapabilities();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"]
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001
  });

  const ecosystemScale = useTransform(smoothProgress, [0, 1], [1, 1.08]);
  const animateFloat = isInView && !prefersReducedMotion && !isLowPower;

  return (
    <section
      id="social-section"
      ref={containerRef}
      aria-label="Collaborations and creative network"
      className="relative h-[90vh] md:h-[100vh] bg-background"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden flex items-center justify-center">
        {/* Background Texture */}
        <div aria-hidden="true" className="absolute inset-0 z-0 opacity-[0.03] pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.15)_1px,transparent_0)] bg-[length:40px_40px]" />
          <div className="absolute inset-0 opacity-20 mix-blend-overlay film-grain" />
        </div>

        {/* FLOATING ECOSYSTEM */}
        <motion.div
          style={prefersReducedMotion ? undefined : { scale: ecosystemScale }}
          className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center px-6"
        >
          {/* Floating Images */}
          <div className="absolute inset-0 pointer-events-none">
            {media.floating.map((item) => (
              <FloatingLogoItem
                key={item.key || item.id}
                item={item}
                smoothProgress={smoothProgress}
                hoveredId={hoveredId}
                setHoveredId={setHoveredId}
                animateFloat={animateFloat}
                isTouch={isTouch}
              />
            ))}
          </div>

          <div className="max-w-[720px] relative z-20 pointer-events-auto px-4 py-6 rounded-3xl bg-background/55 backdrop-blur-[2px] md:bg-transparent md:backdrop-blur-none">
            <h2 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-sans font-medium tracking-tight text-foreground leading-[1.1]">
              You don’t just watch motion<br />
              <span className="text-foreground/85 italic font-serif">you become part of it</span>
            </h2>
            <p className="mt-5 md:mt-6 text-sm sm:text-base md:text-lg text-foreground/70 max-w-[540px] mx-auto leading-relaxed">
              A network of creators, brands, and stories brought to life through motion.
            </p>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
