# Custom Categories Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let hosts add validated custom categories while retaining the existing category bank, rename the landing action to `Empezar`, and publish the result to Netlify.

**Architecture:** A pure shared parser produces normalized custom category names for immediate UI feedback. The online-room API sends those names separately from trusted predefined IDs, and the Netlify function validates them again before combining both groups into the room's existing `Category[]` model.

**Tech Stack:** React 19, TypeScript 5.9, Vite 8, Netlify Functions and Netlify Blobs.

## Global Constraints

- Keep all existing predefined categories available.
- Accept custom names separated by commas or line breaks.
- Maximum custom name length is 40 characters.
- Maximum custom category count is 20 and maximum total category count is 40.
- Compare duplicates without case or accent sensitivity.
- Do not add a new dependency.

---

### Task 1: Shared category normalization

**Files:**
- Create: `src/customCategories.ts`
- Create: `tests/customCategories.test.ts`

**Interfaces:**
- Produces: `parseCustomCategoryNames(value: string, existingNames?: string[]): string[]`.

- [ ] Write a failing executable test covering comma/newline splitting, whitespace normalization, duplicate removal, accent-insensitive comparison and limits.
- [ ] Run the test with `node --experimental-strip-types tests/customCategories.test.ts` and confirm it fails because the module does not exist.
- [ ] Implement constants and the pure parser in `src/customCategories.ts`.
- [ ] Run the executable test and confirm all assertions pass.

### Task 2: Host form and API payload

**Files:**
- Modify: `src/components/HomeScreen.tsx`
- Modify: `src/components/OnlineGame.tsx`
- Modify: `src/onlineApi.ts`
- Modify: `src/styles.css`

**Interfaces:**
- Consumes: `parseCustomCategoryNames` from Task 1.
- Produces: `createOnlineRoom(..., customCategoryNames: string[], ...)` payload property.

- [ ] Change the landing button text to `Empezar`.
- [ ] Add textarea state, parsed preview chips, removal behavior and count-aware validation to the host form.
- [ ] Pass the parsed custom names through `createOnlineRoom`.
- [ ] Add responsive styles for the editor and removable preview chips.
- [ ] Compile with `npm run build` and resolve TypeScript or layout integration errors.

### Task 3: Server validation and room creation

**Files:**
- Modify: `netlify/functions/game.ts`

**Interfaces:**
- Consumes: `categoryIds: string[]` and `customCategoryNames: string[]` from the create request.
- Produces: one validated `Category[]` stored in `room.categories`.

- [ ] Add server-side custom category cleaning with the same length, count and duplicate rules.
- [ ] Generate stable per-room IDs with a `custom-` prefix and cryptographic random suffix.
- [ ] Combine selected predefined categories and custom categories before enforcing total limits.
- [ ] Run `npm run build` and `npm run netlify:build`.

### Task 4: Browser verification and production deployment

**Files:**
- No committed files.

**Interfaces:**
- Consumes: production build in `dist` and linked Netlify site metadata.

- [ ] Start the online local environment and verify `Empezar`, custom entry, preview removal and room creation.
- [ ] Check mobile and desktop layouts and browser console health.
- [ ] Run `npx netlify status`, then `npx netlify deploy --prod --dir=dist`.
- [ ] Open the production URL and verify the deployed interface and custom-category flow.
