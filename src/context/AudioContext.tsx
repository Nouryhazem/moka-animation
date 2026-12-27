import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';

interface AudioContextType {
  isMuted: boolean;
  toggleMute: () => void;
  playHover: () => void;
  playClick: () => void;
  playWhoosh: () => void;
  playTone: () => void;
  hasInteracted: boolean;
  setHasInteracted: (val: boolean) => void;
}

const AudioContext = createContext<AudioContextType | undefined>(undefined);

const SOUNDS = {
  hover: 'https://assets.mixkit.co/active_storage/sfx/2571/2571-preview.mp3',
  click: 'https://assets.mixkit.co/active_storage/sfx/2569/2569-preview.mp3',
  whoosh: 'https://assets.mixkit.co/active_storage/sfx/2568/2568-preview.mp3',
  tone: 'https://assets.mixkit.co/active_storage/sfx/2578/2578-preview.mp3'
};

export const AudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isMuted, setIsMuted] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const audioRefs = useRef<Partial<Record<keyof typeof SOUNDS, HTMLAudioElement>>>({});
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const soundsLoadedRef = useRef(false);

  // Defer preloading external audio SFX until the user actually interacts
  useEffect(() => {
    if (!hasInteracted || soundsLoadedRef.current) return;
    soundsLoadedRef.current = true;

    Object.entries(SOUNDS).forEach(([key, url]) => {
      const audio = new Audio(url);
      audio.preload = 'metadata';
      audioRefs.current[key as keyof typeof SOUNDS] = audio;
    });
  }, [hasInteracted]);

  useEffect(() => {
    const handleFirstInteraction = () => {
      setHasInteracted(true);
    };

    window.addEventListener('click', handleFirstInteraction, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstInteraction, { once: true, passive: true });
    window.addEventListener('touchstart', handleFirstInteraction, { once: true, passive: true });

    return () => {
      window.removeEventListener('click', handleFirstInteraction);
      window.removeEventListener('keydown', handleFirstInteraction);
      window.removeEventListener('touchstart', handleFirstInteraction);
    };
  }, []);

  const playSound = useCallback((name: keyof typeof SOUNDS, volume: number) => {
    if (isMuted || !hasInteracted) return;
    const audio = audioRefs.current[name];
    if (audio) {
      audio.currentTime = 0;
      audio.volume = volume;
      audio.play().catch(() => {});
    }
  }, [hasInteracted, isMuted]);

  const toggleMute = useCallback(() => setIsMuted((prev) => !prev), []);

  const playSyntheticSound = useCallback((freq: number, duration: number, vol: number) => {
    if (isMuted || !hasInteracted) return;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof window.AudioContext }).webkitAudioContext;
      if (!Ctx) return;

      if (!webAudioCtxRef.current || webAudioCtxRef.current.state === 'closed') {
        webAudioCtxRef.current = new Ctx();
      }
      const audioCtx = webAudioCtxRef.current;
      if (audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }

      const oscillator = audioCtx.createOscillator();
      const gainNode = audioCtx.createGain();

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gainNode.gain.setValueAtTime(vol, audioCtx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);

      oscillator.connect(gainNode);
      gainNode.connect(audioCtx.destination);

      oscillator.start();
      oscillator.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore WebAudio fallback errors on restricted environments
    }
  }, [hasInteracted, isMuted]);

  const playHover = useCallback(() => {
    playSound('hover', 0.05);
    playSyntheticSound(880, 0.05, 0.02);
  }, [playSound, playSyntheticSound]);

  const playClick = useCallback(() => {
    playSound('click', 0.12);
    playSyntheticSound(440, 0.1, 0.02);
  }, [playSound, playSyntheticSound]);

  const playWhoosh = useCallback(() => {
    playSound('whoosh', 0.08);
  }, [playSound]);

  const playTone = useCallback(() => {
    playSound('tone', 0.15);
  }, [playSound]);

  return (
    <AudioContext.Provider
      value={{
        isMuted,
        toggleMute,
        playHover,
        playClick,
        playWhoosh,
        playTone,
        hasInteracted,
        setHasInteracted,
      }}
    >
      {children}
    </AudioContext.Provider>
  );
};

export const useAudio = () => {
  const context = useContext(AudioContext);
  if (!context) throw new Error('useAudio must be used within AudioProvider');
  return context;
};
