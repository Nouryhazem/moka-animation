import { useState, useEffect, useRef } from 'react';
import { AnimatePresence } from 'motion/react';
import { Instagram, Facebook, Youtube } from 'lucide-react';
import Hero from '../components/Hero';
import Header from '../components/Header';
import Marquee from '../components/Marquee';
import Contact from '../components/Contact';
import Collaborations from '../components/Collaborations';
import About from '../components/About';
import Process from '../components/Process';
import Projects from '../components/Projects';
import SoundToggle from '../components/SoundToggle';
import { useAudio } from '../context/AudioContext';

export default function HomePage() {
  const [showContact, setShowContact] = useState(false);
  const { playWhoosh } = useAudio();
  const currentSection = useRef<string>('');

  useEffect(() => {
    document.title = 'Moka Studio | 2D & 3D Animation, Film & AI Direction';
  }, []);

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            if (id && id !== currentSection.current) {
              playWhoosh();
              currentSection.current = id;
            }
          }
        });
      },
      { threshold: 0.3 }
    );

    ['hero', 'about-section', 'projects-section', 'process-section', 'collaborations-section', 'contact-section'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, [playWhoosh]);

  return (
    <div className="relative min-h-screen bg-background">
      <SoundToggle />

      <AnimatePresence>
        {showContact && (
          <Contact key="contact" onClose={() => setShowContact(false)} />
        )}
      </AnimatePresence>

      <Header onContactClick={() => setShowContact(true)} />

      <main id="main-content" className="relative">
        <Hero onContactClick={() => setShowContact(true)} />

        <div className="py-12 md:py-24">
          <Marquee />
        </div>

        <div id="about-section" className="py-12 md:py-24">
          <About />
        </div>

        {/* Projects Section */}
        <div id="projects-section">
          <Projects />
        </div>

        <div id="process-section">
          <Process />
        </div>

        {/* Main Content Sections */}
        <div className="relative z-30 bg-background py-12 md:py-24">
          <div id="collaborations-section">
            <Collaborations />
          </div>

          {/* Contact Section */}
          <div id="contact-section" className="py-12 md:py-24">
            <Contact isSection={true} />
          </div>
        </div>
      </main>

      <footer className="relative z-30 bg-background w-full max-w-[1280px] mx-auto px-6 sm:px-12">
        <div className="py-12 md:py-16 border-t border-white/10 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6">
          <div className="text-muted text-[10px] uppercase tracking-[0.4em]">
            © Moka Studio
          </div>

          <nav aria-label="Social links" className="flex flex-wrap items-center gap-6">
            <a
              href="https://www.instagram.com/moka.animation/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Moka Studio on Instagram"
              className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-white/60 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-white rounded py-1"
            >
              <Instagram size={13} aria-hidden="true" />
              <span>Instagram</span>
            </a>
            <a
              href="https://www.facebook.com/Moka.animation/"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Moka Studio on Facebook"
              className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-white/60 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-white rounded py-1"
            >
              <Facebook size={13} aria-hidden="true" />
              <span>Facebook</span>
            </a>
            <a
              href="https://www.youtube.com/@MokaAnimaiotn"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Moka Studio on YouTube"
              className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.3em] text-white/60 hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-white rounded py-1"
            >
              <Youtube size={14} aria-hidden="true" />
              <span>YouTube</span>
            </a>
          </nav>

          <div className="text-white/55 text-[10px] uppercase tracking-[0.4em]">
            Beyond Motion
          </div>
        </div>
      </footer>
    </div>
  );
}