import { motion, useReducedMotion, useScroll, useTransform, useSpring } from 'motion/react';
import { useRef } from 'react';
import { useDeviceCapabilities } from '../utils/videoManager';

interface Step {
  number: string;
  title: string;
  description: string;
}

const STEPS: Step[] = [
  {
    number: "01",
    title: "Concept",
    description: "Every project starts with a clear idea — emotion, message, and purpose.",
  },
  {
    number: "02",
    title: "Visual Direction",
    description: "Designing the world — style, lighting, composition, and storytelling.",
  },
  {
    number: "03",
    title: "Production",
    description: "Bringing it to life using 2D, 3D, and AI-driven workflows.",
  },
  {
    number: "04",
    title: "Final Output",
    description: "Polished visuals crafted for impact, clarity, and cinematic presence.",
  }
];

export default function Process() {
  const containerRef = useRef<HTMLDivElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const { isLowPower } = useDeviceCapabilities();

  const { scrollYProgress } = useScroll({
    target: containerRef,
    offset: ["start start", "end end"]
  });

  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 100,
    damping: 30,
    restDelta: 0.001
  });

  const headerOpacity = useTransform(smoothProgress, [0, 0.1], [1, 0]);
  const headerY = useTransform(smoothProgress, [0, 0.1], [0, -40]);
  const lineHeight = useTransform(smoothProgress, [0.1, 0.9], ["0%", "100%"]);
  const dotY = useTransform(smoothProgress, [0.1, 0.9], ["0%", "100%"]);

  if (prefersReducedMotion) {
    return (
      <section aria-label="Creative process" className="relative bg-background py-24 px-6 md:px-12">
        <div className="max-w-[1000px] mx-auto">
          <div className="text-center mb-16">
            <h2 className="text-4xl md:text-6xl font-sans font-medium tracking-tight text-foreground">
              From Idea to Motion
            </h2>
            <p className="text-foreground/70 mt-4 text-lg max-w-[480px] mx-auto">
              A structured approach to crafting cinematic experiences.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {STEPS.map((step) => (
              <div key={step.number} className="p-8 rounded-2xl border border-white/10 bg-white/[0.02]">
                <span className="text-[10px] uppercase tracking-[0.5em] text-foreground/60 font-medium block mb-3">
                  {step.number} — {step.title}
                </span>
                <h3 className="text-2xl font-sans font-medium tracking-tight text-foreground leading-tight">
                  {step.description}
                </h3>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      ref={containerRef}
      aria-label="Creative process"
      className="relative h-[340vh] md:h-[400vh] bg-background"
    >
      <div className="sticky top-0 h-screen w-full flex items-center justify-center overflow-hidden">
        {/* Header (Initial View) */}
        <motion.div
          style={{ opacity: headerOpacity, y: headerY }}
          className="absolute inset-0 z-50 flex flex-col items-center justify-center text-center px-6 pointer-events-none"
        >
          <h2 className="text-4xl sm:text-5xl lg:text-6xl font-sans font-medium tracking-tight text-foreground">
            From Idea to Motion
          </h2>
          <p className="text-foreground/70 mt-4 text-base sm:text-lg max-w-[480px]">
            A structured approach to crafting cinematic experiences.
          </p>
        </motion.div>

        {/* Timeline Container */}
        <div className="relative w-full h-full max-w-[1400px] mx-auto px-6 md:px-12 flex items-center">
          {/* Timeline Line */}
          <div className="absolute left-7 sm:left-8 md:left-[40%] top-[20%] bottom-[20%] w-[1px] bg-foreground/10">
            <motion.div
              style={{ height: lineHeight }}
              className="absolute top-0 left-0 w-full bg-foreground/45 origin-top"
            />
            <motion.div
              style={{ top: dotY }}
              className="absolute left-1/2 -translate-x-1/2 w-2 h-2 rounded-full bg-foreground shadow-[0_0_15px_rgba(255,255,255,0.5)] z-10"
            />
          </div>

          {/* Steps */}
          <div className="ml-12 sm:ml-16 md:ml-[45%] w-full max-w-[420px] pr-4 relative">
            {STEPS.map((step, index) => (
              <ProcessStep
                key={step.number}
                step={step}
                index={index}
                smoothProgress={smoothProgress}
                disableBlur={isLowPower}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Background Grain */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none opacity-[0.025] mix-blend-overlay z-0 film-grain" />
    </section>
  );
}

function ProcessStep({
  step,
  index,
  smoothProgress,
  disableBlur,
}: {
  key?: string;
  step: Step;
  index: number;
  smoothProgress: ReturnType<typeof useSpring>;
  disableBlur: boolean;
}) {
  const stepStart = 0.1 + index * 0.2;
  const stepEnd = stepStart + 0.2;

  const opacity = useTransform(smoothProgress, [stepStart, stepStart + 0.05, stepEnd - 0.05, stepEnd], [0, 1, 1, 0]);
  const y = useTransform(smoothProgress, [stepStart, stepStart + 0.05], [36, 0]);
  const blur = useTransform(smoothProgress, [stepStart, stepStart + 0.05], ["blur(4px)", "blur(0px)"]);
  const scale = useTransform(smoothProgress, [stepStart, stepStart + 0.05, stepEnd - 0.05, stepEnd], [1, 1.02, 1.02, 1]);
  const x = useTransform(smoothProgress, [stepStart, stepEnd], [0, 16]);

  return (
    <div className="absolute top-1/2 -translate-y-1/2 w-full">
      <motion.div
        style={{
          opacity,
          y,
          filter: disableBlur ? undefined : blur,
          scale,
          x
        }}
        className="flex flex-col gap-4"
      >
        <span className="text-[10px] uppercase tracking-[0.5em] text-foreground/55 font-medium">
          {step.number} — {step.title}
        </span>
        <h3 className="text-xl sm:text-2xl md:text-3xl font-sans font-medium tracking-tight text-foreground leading-tight">
          {step.description}
        </h3>
      </motion.div>
    </div>
  );
}
