import { motion, AnimatePresence } from 'motion/react';
import { Volume2, VolumeX } from 'lucide-react';
import { useAudio } from '../context/AudioContext';

export default function SoundToggle() {
  const { isMuted, toggleMute, hasInteracted, setHasInteracted } = useAudio();

  const handleToggle = () => {
    if (!hasInteracted) {
      setHasInteracted(true);
    }
    toggleMute();
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className="fixed bottom-6 left-6 md:bottom-8 md:left-8 z-[100]"
    >
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isMuted ? "Unmute studio sound effects" : "Mute studio sound effects"}
        aria-pressed={!isMuted}
        className="group relative flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/40 backdrop-blur-md text-white transition-all hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-white cursor-pointer"
        title={isMuted ? "Unmute" : "Mute"}
      >
        <AnimatePresence mode="wait">
          {isMuted ? (
            <motion.div
              key="muted"
              initial={{ opacity: 0, rotate: -45 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: 45 }}
              transition={{ duration: 0.2 }}
            >
              <VolumeX size={16} />
            </motion.div>
          ) : (
            <motion.div
              key="unmuted"
              initial={{ opacity: 0, rotate: -45 }}
              animate={{ opacity: 1, rotate: 0 }}
              exit={{ opacity: 0, rotate: 45 }}
              transition={{ duration: 0.2 }}
            >
              <Volume2 size={16} />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pulsing indicator if not interacted yet */}
        {!hasInteracted && (
          <span className="absolute -right-1 -top-1 flex h-3 w-3" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75"></span>
            <span className="relative inline-flex h-3 w-3 rounded-full bg-white/80"></span>
          </span>
        )}
      </button>
    </motion.div>
  );
}
