import assert from "node:assert/strict";
import {
  MUSIC_MUTED_STORAGE_KEY,
  MUSIC_VOLUME,
  getMusicToggleState,
  readStoredMuted,
} from "../src/musicPreferences.ts";

assert.equal(MUSIC_VOLUME, 0.5);
assert.equal(MUSIC_MUTED_STORAGE_KEY, "stop-background-music-muted-v1");
assert.equal(readStoredMuted("true"), true);
assert.equal(readStoredMuted("false"), false);
assert.equal(readStoredMuted(null), false);
assert.equal(readStoredMuted("1"), false);
assert.deepEqual(getMusicToggleState(true), {
  isMuted: false,
  shouldPlay: true,
});
assert.deepEqual(getMusicToggleState(false), {
  isMuted: true,
  shouldPlay: false,
});

console.log("musicPreferences tests passed");
