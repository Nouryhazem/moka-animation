import { useMemo } from 'react';
import { motion, useReducedMotion, useScroll, useTransform, useSpring } from 'motion/react';
import { useDeviceCapabilities } from '../utils/videoManager';

const COLORS = [
  'rgba(255, 255, 255, 0.35)',
  'rgba(255, 220, 150, 0.28)',
  'rgba(150, 200, 255, 0.28)',
];

export default function Atmosphere() {
  const prefersReducedMotion = useReducedMotion();
  const { isLowPower } = useDeviceCapabilities();
  const { scrollY } = useScroll();

  const bgScroll = useTransform(scrollY, [0, 5000], [0, -25]);
  const midScroll = useTransform(scrollY, [0, 5000], [0, -45]);
  const fgScroll = useTransform(scrollY, [0, 5000], [0, -70]);

  const bgY = useSpring(bgScroll, { stiffness: 50, damping: 20 });
  const midY = useSpring(midScroll, { stiffness: 50, damping: 20 });
  const fgY = useSpring(fgScroll, { stiffness: 50, damping: 20 });

  const particleCount = prefersReducedMotion ? 8 : isLowPower ? 10 : 18;

  const particles = useMemo(() => {
    return Array.from({ length: particleCount }, (_, i) => {
      const layer = i < Math.ceil(particleCount * 0.4) ? 'bg' : i < Math.ceil(particleCount * 0.75) ? 'mid' : 'fg';
      const baseSize = layer === 'bg' ? 18 : layer === 'mid' ? 12 : 7;
      const size = baseSize + ((i * 5) % 8);
      const color = COLORS[i % COLORS.length];
      const speedMult = layer === 'bg' ? 0.65 : layer === 'mid' ? 1 : 1.35;

      // Deterministic pseudo-random spread for consistent SSR/CSR and zero layout jitter
      const seedA = ((i * 37 + 13) % 97) / 97;
      const seedB = ((i * 53 + 29) % 97) / 97;
      const seedC = ((i * 71 + 41) % 97) / 97;

      return {
        id: i,
        layer,
        size,
        color,
        initialX: 4 + seedA * 92,
        initialY: 4 + seedB * 92,
        driftX: (seedC - 0.5) * 90,
        driftY: (seedA - 0.5) * 120,
        duration: (22 + seedB * 18) / speedMult,
        delay: seedC * -24,
        rareGlow: i % 6 === 0,
      };
    });
  }, [particleCount]);

  return (
    <div aria-hidden="true" className="fixed inset-0 pointer-events-none z-[1] overflow-hidden">
      {/* 1. Base Subtle Light Breathing */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,rgba(255,255,255,0.03)_0%,transparent_70%)]" />

      {/* 2. GPU-composited soft radial particles (no dynamic CSS blur filter) */}
      {particles.map((p) => (
        <motion.div
          key={p.id}
          style={{
            position: 'absolute',
            left: `${p.initialX}%`,
            top: `${p.initialY}%`,
            width: p.size,
            height: p.size,
            borderRadius: '50%',
            background: `radial-gradient(circle, ${p.color} 0%, transparent 72%)`,
            y: prefersReducedMotion ? 0 : p.layer === 'bg' ? bgY : p.layer === 'mid' ? midY : fgY,
          }}
          animate={
            prefersReducedMotion
              ? { opacity: 0.45 }
              : {
                  x: [0, p.driftX, -p.driftX / 2, 0],
                  y: [0, p.driftY, p.driftY / 2, 0],
                  opacity: p.rareGlow ? [0.35, 0.85, 0.35] : [0.25, 0.55, 0.25],
                }
          }
          transition={
            prefersReducedMotion
              ? undefined
              : {
                  x: {
                    duration: p.duration,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: p.delay,
                  },
                  y: {
                    duration: p.duration * 1.2,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: p.delay,
                  },
                  opacity: {
                    duration: p.rareGlow ? 5 : p.duration * 0.8,
                    repeat: Infinity,
                    ease: 'easeInOut',
                  },
                }
          }
        />
      ))}

      {/* 3. Local inline SVG film grain */}
      <div className="absolute inset-0 opacity-[0.03] mix-blend-overlay film-grain" />
    </div>
  );
}
