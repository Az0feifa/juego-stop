# Background Music Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Play the supplied music continuously across every app screen with a persistent global mute control.

**Architecture:** A `BackgroundMusic` component stays mounted beside the current screen in `App`. It owns one audio element, retries browser-blocked autoplay on the first user gesture, and stores only the muted preference.

**Tech Stack:** React 19, TypeScript, HTML Audio, Vite, CSS.

## Global Constraints

- Initial volume is exactly `0.5`.
- Playback uses loop.
- Muted preference persists in localStorage.
- The control remains visible without covering gameplay controls.
- No new dependency is added.

---

### Task 1: Music configuration and test

**Files:**
- Create: `src/musicPreferences.ts`
- Create: `tests/musicPreferences.test.ts`

**Interfaces:**
- Produces: `MUSIC_VOLUME`, `MUSIC_MUTED_STORAGE_KEY`, and `readStoredMuted(value)`.

- [ ] Write a failing executable test for volume `0.5` and strict stored-muted parsing.
- [ ] Run `node --experimental-strip-types tests/musicPreferences.test.ts` and confirm the module is missing.
- [ ] Implement the constants and parser.
- [ ] Run the test and confirm it passes.

### Task 2: Global player and control

**Files:**
- Create: `src/components/BackgroundMusic.tsx`
- Modify: `src/App.tsx`
- Modify: `src/styles.css`
- Copy: `music/musica.mp3` to `public/music/musica.mp3`

**Interfaces:**
- Consumes: the constants from Task 1 and `/music/musica.mp3`.
- Produces: one persistent looping audio element and one global mute button.

- [ ] Implement autoplay attempt, first-interaction retry, mute persistence and accessible SVG icons.
- [ ] Mount `BackgroundMusic` outside the conditional screen selection in `App`.
- [ ] Style the fixed control for desktop and mobile safe areas.
- [ ] Copy the provided audio to Vite's public directory.
- [ ] Run all executable tests and `npm run build`.

### Task 3: Browser verification

**Files:**
- No committed files.

**Interfaces:**
- Consumes: the local Vite app.

- [ ] Verify audio source, loop, 50% volume and mute interaction.
- [ ] Navigate from home to online setup and confirm the same audio element remains mounted.
- [ ] Check desktop and mobile placement, console health and screenshot evidence.
