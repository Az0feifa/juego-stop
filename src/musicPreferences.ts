export const MUSIC_VOLUME = 0.5;
export const MUSIC_MUTED_STORAGE_KEY = "stop-background-music-muted-v1";

export const readStoredMuted = (value: string | null) => value === "true";

export const getMusicToggleState = (isMuted: boolean) => ({
  isMuted: !isMuted,
  shouldPlay: isMuted,
});
