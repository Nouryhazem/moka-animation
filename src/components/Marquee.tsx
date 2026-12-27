import { motion, useInView, useReducedMotion } from 'motion/react';
import { useRef } from 'react';

const marqueeText = "Cinematic Motion — 2D & 3D Animation — AI Films — Visual Storytelling — Direction — Creative Vision — Digital Art — ";

export default function Marquee() {
  const containerRef = useRef<HTMLDivElement>(null);
  const isInView = useInView(containerRef, { margin: '100px 0px' });
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-[64px] md:h-[70px] bg-black/20 backdrop-blur-sm border-y border-white/5 overflow-hidden flex items-center z-30"
    >
      <motion.div
        initial={{ x: 0 }}
        animate={!prefersReducedMotion && isInView ? { x: "-50%" } : undefined}
        transition={{
          duration: 220,
          ease: "linear",
          repeat: Infinity,
        }}
        className="flex whitespace-nowrap will-change-transform"
      >
        <span className="text-xs uppercase tracking-[0.4em] text-white/60 px-4">
          {marqueeText.repeat(4)}
        </span>
        <span className="text-xs uppercase tracking-[0.4em] text-white/60 px-4">
          {marqueeText.repeat(4)}
        </span>
      </motion.div>
    </div>
  );
}
