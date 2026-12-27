import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import Magnetic from './Magnetic';

interface HeaderProps {
  onContactClick: () => void;
}

export default function Header({ onContactClick }: HeaderProps) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <motion.header
      initial={{ y: -20, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.3 }}
      className={`fixed top-0 left-0 right-0 z-[100] transition-all duration-700 ${
        isScrolled
          ? 'py-4 bg-black/50 backdrop-blur-xl border-b border-white/10'
          : 'py-8 md:py-10 bg-transparent'
      }`}
    >
      <div className="max-w-[1700px] mx-auto px-6 md:px-16 flex justify-between items-center">
        <Magnetic strength={0.1}>
          <button
            type="button"
            aria-label="Scroll to top of Moka Studio"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="text-[12px] tracking-[0.6em] font-medium text-white/75 hover:text-white transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-white rounded"
          >
            MOKA
          </button>
        </Magnetic>

        <nav aria-label="Primary navigation" className="flex gap-6 sm:gap-10 md:gap-16">
          {(['Work', 'About', 'Contact'] as const).map((item) => (
            <Magnetic key={item} strength={0.05}>
              <button
                type="button"
                onClick={() => {
                  const idMap: Record<string, string> = {
                    Work: 'projects-section',
                    About: 'about-section',
                    Contact: 'contact-section'
                  };
                  const el = document.getElementById(idMap[item]);
                  if (el) {
                    el.scrollIntoView({ behavior: 'smooth' });
                  } else if (item === 'Contact') {
                    onContactClick();
                  }
                }}
                className="text-[10px] uppercase tracking-[0.4em] text-white/55 hover:text-white transition-colors cursor-pointer py-1 focus-visible:outline-2 focus-visible:outline-white rounded"
              >
                {item}
              </button>
            </Magnetic>
          ))}
        </nav>
      </div>
    </motion.header>
  );
}
