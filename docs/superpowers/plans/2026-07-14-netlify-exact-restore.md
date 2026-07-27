# Netlify Exact Restore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restore the local project to the runtime and deployment shape of Netlify production deploy `6a527041516e21db2f5a3abb` so future updates use Netlify Functions and Netlify Blobs without Sites, Worker, or D1 artifacts.

**Architecture:** Keep the Vite + React browser client and its relative `/api/game` contract. Restore the historical `game` and hourly `cleanup-games` Netlify Functions byte-for-byte from the source maps embedded in the published local artifacts, store rooms in the strongly consistent global Blob store `stop-online-rooms`, and serve the SPA through Netlify's CDN configuration.

**Tech Stack:** React 19, TypeScript 5.9, Vite 8, Netlify Functions 5.3, Netlify Blobs 10.1, Node 22, Node test runner.

## Global Constraints

- Production reference: Netlify site `ee617d77-11b1-468a-9b01-20af6b8701dc`, deploy `6a527041516e21db2f5a3abb`.
- Preserve the browser API surface `/api/game/:action` and all eleven historical actions.
- Restore `netlify/functions/game.ts` SHA-256 `2c6ec523eb86d9df694ce2df5408aecfd5c050b6668ced66ef705485b2bb8ff7`.
- Restore `netlify/functions/cleanup-games.ts` SHA-256 `1373747b9969f4f429f084cc04bd19699a955a885e3a8e1c35fd4c388693d94a`.
- Use the global Blob store `stop-online-rooms` with strong consistency.
- Keep the cleanup schedule `@hourly`.
- Do not add CORS headers or repository secrets.
- Remove executable Sites, Cloudflare Worker, Wrangler, and D1 configuration.
- The workspace has no `.git`; replace commit steps with explicit verification checkpoints and do not initialize a repository without user authorization.

---

### Task 1: Add restoration invariants before changing the runtime

**Files:**
- Create: `tests/netlifyRestore.test.ts`
- Modify: `package.json`

**Interfaces:**
- Consumes: Node's `node:test`, `node:assert/strict`, `node:crypto`, and `node:fs/promises`.
- Produces: automated assertions for historical Function hashes, Netlify scripts/configuration, and absence of Sites/D1 runtime files.

- [ ] **Step 1: Write the failing restoration tests**

Create `tests/netlifyRestore.test.ts` with these exact checks:

```ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { access, readFile } from "node:fs/promises";
import test from "node:test";

const exists = (path: string) => access(path).then(() => true, () => false);
const sha256 = (value: string) =>
  createHash("sha256").update(value).digest("hex");

test("restores the exact Netlify Functions published in production", async () => {
  const game = await readFile("netlify/functions/game.ts", "utf8");
  const cleanup = await readFile("netlify/functions/cleanup-games.ts", "utf8");
  assert.equal(sha256(game), "2c6ec523eb86d9df694ce2df5408aecfd5c050b6668ced66ef705485b2bb8ff7");
  assert.equal(sha256(cleanup), "1373747b9969f4f429f084cc04bd19699a955a885e3a8e1c35fd4c388693d94a");
});

test("uses the historical Netlify deployment contract", async () => {
  const packageJson = JSON.parse(await readFile("package.json", "utf8"));
  const config = await readFile("netlify.toml", "utf8");
  const vite = await readFile("vite.config.ts", "utf8");
  assert.equal(packageJson.dependencies["@netlify/blobs"], "^10.1.0");
  assert.equal(packageJson.devDependencies["@netlify/functions"], "^5.3.0");
  assert.equal(packageJson.scripts["netlify:build"], "npx netlify build");
  assert.equal(packageJson.scripts["deploy:preview"], "npx netlify deploy --dir=dist");
  assert.equal(packageJson.scripts["deploy:prod"], "npx netlify deploy --dir=dist --prod");
  assert.match(config, /functions\s*=\s*"netlify\/functions"/);
  assert.doesNotMatch(vite, /cloudflare|sites|d1/i);
});

test("contains no executable Sites or D1 runtime", async () => {
  for (const path of [
    ".openai/hosting.json",
    "build/sites-vite-plugin.ts",
    "db/schema.ts",
    "drizzle/0001_rooms.sql",
    "src/server/index.ts",
    "src/server/gameService.ts",
    "src/server/roomRepository.ts",
    "src/server/runtime.ts",
  ]) {
    assert.equal(await exists(path), false, `${path} should be absent`);
  }
});
```

Add the historical Netlify scripts and dependencies to `package.json`, but do not remove Sites/D1 yet. Keep `test: "node --import tsx --test"` and `tsx` temporarily so the red test can run.

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/netlifyRestore.test.ts`

Expected: FAIL because `netlify/functions/game.ts`, `netlify/functions/cleanup-games.ts`, and `netlify.toml` do not yet exist and Sites/D1 files are still present.

- [ ] **Step 3: Record the checkpoint**

Save the failing output in the task notes. Do not change the assertions to accommodate the current Sites layout.

---

### Task 2: Restore the exact published Netlify Functions

**Files:**
- Create: `netlify/functions/game.ts`
- Create: `netlify/functions/cleanup-games.ts`
- Test: `tests/netlifyRestore.test.ts`

**Interfaces:**
- Consumes: `@netlify/blobs`, `@netlify/functions`, `src/gameData.ts`, `src/customCategories.ts`, `src/types.ts`, and `src/onlineTypes.ts`.
- Produces: a default Netlify handler with `Config.path = "/api/game/:action"` and a default scheduled cleanup handler with `Config.schedule = "@hourly"`.

- [ ] **Step 1: Extract the authoritative TypeScript to the terminal**

For `game.ts`, run this read-only extraction command:

```bash
node -e 'const fs=require("fs");const p=".netlify/functions-serve/game/netlify/functions/game.mjs";const t=fs.readFileSync(p,"utf8");const m=t.match(/sourceMappingURL=data:application\/json;base64,([^\n]+)/);const j=JSON.parse(Buffer.from(m[1],"base64"));process.stdout.write(j.sourcesContent[j.sources.indexOf("netlify/functions/game.ts")]);'
```

For `cleanup-games.ts`, run:

```bash
node -e 'const fs=require("fs");const p=".netlify/functions-serve/cleanup-games/netlify/functions/cleanup-games.mjs";const t=fs.readFileSync(p,"utf8");const m=t.match(/sourceMappingURL=data:application\/json;base64,([^\n]+)/);const j=JSON.parse(Buffer.from(m[1],"base64"));process.stdout.write(j.sourcesContent[j.sources.indexOf("netlify/functions/cleanup-games.ts")]);'
```

Expected: complete TypeScript beginning with imports from `@netlify/blobs`, with no generated bootstrap code.

- [ ] **Step 2: Create the source files with the extracted content**

Use `apply_patch` to create each file from the exact extraction output. Do not reformat, refactor, or substitute the current `src/server` implementation.

- [ ] **Step 3: Verify exact source hashes**

Run: `npm test -- tests/netlifyRestore.test.ts`

Expected: the Function hash assertion passes; the configuration and Sites-removal assertions still fail.

- [ ] **Step 4: Inspect the public contract**

Run:

```bash
rg -n 'stop-online-rooms|/api/game/:action|"create"|"join"|"state"|"start"|"answer"|"stop"|"score"|"save-round"|"next-round"|"leave"|"finish"|@hourly' netlify/functions
```

Expected: the route and eleven actions appear in `game.ts`; store name appears in both Functions; `@hourly` appears in `cleanup-games.ts`.

---

### Task 3: Restore Netlify package, Vite, and CDN configuration

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `vite.config.ts`
- Create: `netlify.toml`
- Test: `tests/netlifyRestore.test.ts`

**Interfaces:**
- Consumes: the two restored Functions and the existing React entrypoint.
- Produces: `dist/`, Netlify Function bundles, SPA fallback, security headers, immutable asset caching, and deployment scripts.

- [ ] **Step 1: Restore the package contract**

Set the package scripts and platform dependencies to:

```json
{
  "scripts": {
    "dev": "vite",
    "dev:online": "npx netlify dev --offline",
    "build": "tsc -b && vite build",
    "preview": "vite preview",
    "test": "node --import tsx --test",
    "netlify:build": "npx netlify build",
    "deploy:preview": "npx netlify deploy --dir=dist",
    "deploy:prod": "npx netlify deploy --dir=dist --prod"
  },
  "dependencies": {
    "@netlify/blobs": "^10.1.0",
    "react": "latest",
    "react-dom": "latest"
  },
  "devDependencies": {
    "@netlify/functions": "^5.3.0",
    "@types/node": "^22.19.19",
    "@types/react": "^19.2.17",
    "@types/react-dom": "^19.2.3",
    "@vitejs/plugin-react": "^6.0.3",
    "tsx": "^4.23.0",
    "typescript": "^5.9.3",
    "vite": "^8.1.3"
  }
}
```

Keep `name`, `private`, `version`, and `type` unchanged. Remove `@cloudflare/vite-plugin` and `@cloudflare/workers-types`.

- [ ] **Step 2: Restore the Vite configuration**

Replace `vite.config.ts` with:

```ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
});
```

- [ ] **Step 3: Restore `netlify.toml`**

Create:

```toml
[build]
  command = "npm run build"
  publish = "dist"
  functions = "netlify/functions"

[build.environment]
  NODE_VERSION = "22"

[dev]
  command = "vite --host 127.0.0.1 --port 5175 --strictPort"
  port = 8888
  targetPort = 5175
  framework = "vite"

[functions]
  node_bundler = "esbuild"

[[headers]]
  for = "/*"
  [headers.values]
    X-Frame-Options = "DENY"
    X-Content-Type-Options = "nosniff"
    Referrer-Policy = "strict-origin-when-cross-origin"
    Permissions-Policy = "camera=(), microphone=(), geolocation=(), payment=(), usb=()"
    Content-Security-Policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"

[[headers]]
  for = "/assets/*"
  [headers.values]
    Cache-Control = "public, max-age=31536000, immutable"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

- [ ] **Step 4: Refresh the lockfile**

Run: `npm install`

Expected: `package-lock.json` contains `@netlify/blobs@10.1.x` and `@netlify/functions@5.3.x`, and no `@cloudflare/vite-plugin` or `@cloudflare/workers-types` root dependency.

- [ ] **Step 5: Run the focused test**

Run: `npm test -- tests/netlifyRestore.test.ts`

Expected: Function and Netlify contract assertions pass; the Sites-removal assertion remains red.

---

### Task 4: Remove Sites, Worker, Wrangler, and D1 runtime files

**Files:**
- Delete: `.openai/hosting.json`
- Delete: `build/sites-vite-plugin.ts`
- Delete: `db/schema.ts`
- Delete: `drizzle/0001_rooms.sql`
- Delete: `src/server/gameService.ts`
- Delete: `src/server/index.ts`
- Delete: `src/server/roomRepository.ts`
- Delete: `src/server/runtime.ts`
- Delete: `tests/gameApi.test.ts`
- Delete: `tests/gameService.test.ts`
- Delete: `tests/roomRepository.test.ts`
- Delete: `tests/sitesPackaging.test.ts`
- Remove generated directory: `.wrangler/`
- Test: `tests/netlifyRestore.test.ts`

**Interfaces:**
- Consumes: the restored Netlify runtime from Tasks 2 and 3.
- Produces: one deploy target only, with no code path capable of producing a Sites/D1 package.

- [ ] **Step 1: Delete source-controlled Sites/D1 files**

Use `apply_patch` with `Delete File` entries for every text file listed above. Remove empty directories after their files are gone.

- [ ] **Step 2: Remove generated Wrangler state**

Confirm `.wrangler/` contains only generated local state, then remove it. Do not touch `.netlify/state.json`, which links the existing Netlify site.

- [ ] **Step 3: Verify GREEN for restoration invariants**

Run: `npm test -- tests/netlifyRestore.test.ts`

Expected: all three restoration tests pass.

- [ ] **Step 4: Search for executable platform residue**

Run:

```bash
rg -n -i '@cloudflare|wrangler|D1Database|hosting\.json|sites-vite-plugin|build:sites' --glob '!docs/superpowers/**' --glob '!dist/**' --glob '!.netlify/**' .
```

Expected: no matches in executable code, package manifests, active tests, or deployment configuration.

---

### Task 5: Align active documentation and repository guidance with Netlify

**Files:**
- Modify: `README.md`
- Modify: `AGENTS.md`
- Modify: `docs/NETLIFY_DEPLOYMENT.md`
- Delete: `docs/SITES_DEPLOYMENT.md`
- Test: `tests/netlifyRestore.test.ts`

**Interfaces:**
- Consumes: the restored scripts and configuration.
- Produces: one documented workflow for development, testing, preview deployment, and production deployment.

- [ ] **Step 1: Add a failing documentation assertion**

Append to `tests/netlifyRestore.test.ts`:

```ts
test("documents Netlify as the only active deployment target", async () => {
  const readme = await readFile("README.md", "utf8");
  const agents = await readFile("AGENTS.md", "utf8");
  const deploy = await readFile("docs/NETLIFY_DEPLOYMENT.md", "utf8");
  assert.match(readme, /Netlify Functions/);
  assert.match(readme, /Netlify Blobs/);
  assert.match(deploy, /npm run deploy:preview/);
  assert.match(deploy, /npm run deploy:prod/);
  assert.doesNotMatch(`${readme}\n${agents}\n${deploy}`, /Sites|D1|Cloudflare Worker/);
  assert.equal(await exists("docs/SITES_DEPLOYMENT.md"), false);
});
```

- [ ] **Step 2: Run the test and verify RED**

Run: `npm test -- tests/netlifyRestore.test.ts`

Expected: FAIL because the active docs still describe Sites/D1 and the Sites deployment guide exists.

- [ ] **Step 3: Rewrite the active guidance**

Document these exact commands and responsibilities:

```bash
npm install
npm run dev:online
npm test
npm run build
npm run netlify:build
npm run deploy:preview
npm run deploy:prod
```

State that Functions live in `netlify/functions/`, rooms use `stop-online-rooms`, cleanup is hourly, `.netlify/state.json` links the existing project locally, and `dist/` plus `.netlify/` are generated.

- [ ] **Step 4: Remove the Sites guide and verify GREEN**

Delete `docs/SITES_DEPLOYMENT.md` with `apply_patch`, then run `npm test -- tests/netlifyRestore.test.ts`.

Expected: all documentation assertions pass.

---

### Task 6: Verify the complete local restoration and Netlify packaging

**Files:**
- Verify: `dist/`
- Verify: `.netlify/functions/manifest.json`
- Verify: `.netlify/netlify.toml`

**Interfaces:**
- Consumes: all restored source, dependencies, tests, and Netlify configuration.
- Produces: a clean frontend build and two Netlify Function bundles ready for preview deployment.

- [ ] **Step 1: Run the entire test suite**

Run: `npm test`

Expected: all retained frontend tests and `netlifyRestore.test.ts` pass with zero failures.

- [ ] **Step 2: Build the frontend**

Run: `npm run build`

Expected: TypeScript exits successfully and Vite writes `dist/index.html` plus `dist/assets/*`; no `dist/server`, `.openai`, Wrangler, or D1 migration output exists.

- [ ] **Step 3: Build through Netlify**

Run: `npm run netlify:build`

Expected: Netlify reports two bundled Functions, route `/api/game/:action`, schedule `@hourly`, publish directory `dist`, one SPA redirect, and the historical header rules without errors.

- [ ] **Step 4: Inspect the generated manifest**

Run:

```bash
node -e 'const m=require("./.netlify/functions/manifest.json"); console.log(m.functions.map(({name,routes,schedule})=>({name,routes,schedule})));'
```

Expected: exactly `game` with the `/api/game/:action` route and `cleanup-games` with `@hourly`.

- [ ] **Step 5: Re-run tests after packaging**

Run: `npm test`

Expected: zero failures, confirming the Netlify build did not alter maintained source.

---

### Task 7: Validate a deploy preview and production alignment

**Files:**
- Read: `.netlify/state.json`
- External target: Netlify site `ee617d77-11b1-468a-9b01-20af6b8701dc`

**Interfaces:**
- Consumes: the verified `dist/` and Netlify Functions.
- Produces: a preview URL, multiplayer smoke-test evidence, and a production deploy only after preview success.

- [ ] **Step 1: Confirm the existing site link**

Run: `npx netlify status`

Expected: linked site ID `ee617d77-11b1-468a-9b01-20af6b8701dc` and project `stopjuego`. Do not run `netlify init` or create a new site.

- [ ] **Step 2: Publish a deploy preview**

Run: `npm run deploy:preview`

Expected: a unique HTTPS deploy URL on `stopjuego.netlify.app`, state `ready`, with both Functions included.

- [ ] **Step 3: Smoke-test the static app and API**

Open the preview URL and verify the page loads. Send a `POST` to `/api/game/create` with a valid historical payload, join the returned six-digit room from a second session, read state from both sessions, and confirm shared state. Finish the room to remove the test data.

Expected: HTTP 200 for create/join/state, private tokens returned only to their sessions, and both sessions observe the same room.

- [ ] **Step 4: Compare preview metadata with production reference**

Use the Netlify project/deploy reader to confirm: framework `vite`, Functions `game` and `cleanup-games`, `game` route `/api/game/:action`, schedule `@hourly`, and no edge functions.

- [ ] **Step 5: Publish production only if all preview checks pass**

Run: `npm run deploy:prod`

Expected: `https://stopjuego.netlify.app` advances to a new `ready` deploy with no error message and the same Function contract as preview.

- [ ] **Step 6: Verify production**

Repeat the load and multiplayer smoke test against production, finish the test room, and retrieve the final deploy details from Netlify. Record the final deploy ID, publication time, Function names, route, schedule, and URL.

- [ ] **Step 7: Final evidence checkpoint**

Run `npm test`, `npm run build`, and `npm run netlify:build` one final time. Report exact pass counts and exit codes, together with preview and production deploy IDs. Do not claim completion if any command, deploy, or smoke test fails.
