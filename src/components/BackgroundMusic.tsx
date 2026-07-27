import { useEffect, useRef, useState } from "react";
import {
  MUSIC_MUTED_STORAGE_KEY,
  MUSIC_VOLUME,
  getMusicToggleState,
  readStoredMuted,
} from "../musicPreferences";

export default function BackgroundMusic() {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [isMuted, setIsMuted] = useState(() =>
    readStoredMuted(window.localStorage.getItem(MUSIC_MUTED_STORAGE_KEY)),
  );

  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    audio.volume = MUSIC_VOLUME;
    audio.muted = isMuted;
    window.localStorage.setItem(MUSIC_MUTED_STORAGE_KEY, String(isMuted));

    if (isMuted) {
      return;
    }

    const removePlaybackListeners = () => {
      document.removeEventListener("pointerdown", startPlayback);
      document.removeEventListener("keydown", startPlayback);
    };
    const startPlayback = () => {
      void audio.play().then(removePlaybackListeners).catch(() => undefined);
    };

    void audio.play().then(removePlaybackListeners).catch(() => {
      document.addEventListener("pointerdown", startPlayback, { once: true });
      document.addEventListener("keydown", startPlayback, { once: true });
    });

    return removePlaybackListeners;
  }, [isMuted]);

  const handleToggle = () => {
    const nextState = getMusicToggleState(isMuted);
    const audio = audioRef.current;

    if (audio) {
      audio.muted = nextState.isMuted;

      if (nextState.shouldPlay) {
        void audio.play().catch(() => undefined);
      }
    }

    setIsMuted(nextState.isMuted);
  };

  return (
    <>
      <audio
        ref={audioRef}
        className="background-music-audio"
        src="/music/musica.mp3"
        autoPlay
        loop
        preload="auto"
      />
      <button
        className="music-toggle"
        type="button"
        aria-label={isMuted ? "Activar música" : "Silenciar música"}
        aria-pressed={isMuted}
        title={isMuted ? "Activar música" : "Silenciar música"}
        onClick={handleToggle}
      >
        {isMuted ? <MutedIcon /> : <VolumeIcon />}
      </button>
    </>
  );
}

function VolumeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
      <path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

function MutedIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor" />
      <path d="m16 9 5 5m0-5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
