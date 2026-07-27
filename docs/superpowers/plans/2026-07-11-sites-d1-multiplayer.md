# Sites D1 Multiplayer Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish STOP Live on Sites with its complete shared-room multiplayer state stored in D1 instead of Netlify Blobs.

**Architecture:** Preserve the React client and its `/api/game/:action` contract while moving server behavior into a Cloudflare Worker-compatible Sites entrypoint. Store each authoritative room snapshot in D1 with optimistic version checks and atomic prepared-statement batches; keep session tokens hashed and return only sanitized room state.

**Tech Stack:** React 19, TypeScript 5.9, Vite 8, Sites Vite plugin, Cloudflare Workers runtime, D1/SQLite, Node test runner.

## Global Constraints

- Preserve the current visual experience, game rules, Spanish copy, and public client API.
- Room codes remain exactly six digits.
- Rounds last exactly 60 seconds.
- Rooms expire after 30 minutes without activity or two hours of total life.
- Store host and player tokens only as SHA-256 hashes.
- Keep request, name, answer, category, and player limits at their current values.
- Return `Cache-Control: no-store` from every game API response.
- Keep browser storage limited to the current device-local session token and answer drafts.
- Declare logical D1 binding `DB` and no R2 binding in `.openai/hosting.json`.
- Do not retain a runtime dependency on Netlify Functions or Netlify Blobs.

---

### Task 1: Sites runtime and D1 foundation

**Files:**
- Create: `.openai/hosting.json`
- Create: `db/schema.ts`
- Create: `db/migrations/0001_rooms.sql`
- Create: `src/server/runtime.ts`
- Create: `src/server/roomRepository.ts`
- Create: `tests/roomRepository.test.ts`
- Modify: `vite.config.ts`
- Modify: `package.json`
- Modify: `tsconfig.app.json`

**Interfaces:**
- Produces: `Env { DB: D1Database }`, `StoredRoom`, `RoomRepository`, and `createRoomRepository(db: D1Database): RoomRepository`.
- `RoomRepository` exposes `insert(room)`, `read(code)`, `replace(code, expectedVersion, room)`, `delete(code)`, and `deleteExpired(nowIso)`.

- [ ] **Step 1: Add a failing repository contract test**

```ts
import assert from "node:assert/strict";
import test from "node:test";
import { createMemoryRoomRepository } from "../src/server/roomRepository";

test("replace rejects a stale room version", async () => {
  const repository = createMemoryRoomRepository();
  const room = fixtureRoom({ code: "123456", version: 1 });
  await repository.insert(room);
  await repository.replace(room.code, 1, { ...room, version: 2 });
  await assert.rejects(
    repository.replace(room.code, 1, { ...room, version: 2 }),
    /conflict/i,
  );
});
```

- [ ] **Step 2: Run the focused test and confirm the missing module failure**

Run: `node --import tsx --test tests/roomRepository.test.ts`

Expected: FAIL because `src/server/roomRepository.ts` does not exist.

- [ ] **Step 3: Define the D1 schema and repository boundary**

Use one row per authoritative room snapshot so every game mutation can use a single compare-and-swap statement:

```sql
CREATE TABLE IF NOT EXISTS rooms (
  code TEXT PRIMARY KEY CHECK(length(code) = 6),
  version INTEGER NOT NULL,
  state_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS rooms_expiration_idx ON rooms(expires_at, updated_at);
```

Implement `replace` as `UPDATE rooms SET version = ?, state_json = ?, updated_at = ?, expires_at = ? WHERE code = ? AND version = ?` and throw `RoomConflictError` when `meta.changes !== 1`. Keep each SQL statement in a separate `prepare()` call.

- [ ] **Step 4: Configure Sites**

Set `.openai/hosting.json` to:

```json
{
  "project_id": null,
  "d1": { "DB": "stop-online-db" },
  "r2": null
}
```

Add the Sites Vite plugin without replacing React, include server and test TypeScript inputs, add `tsx` and the Cloudflare worker types needed by compilation, and add scripts `test` and `build:sites`.

- [ ] **Step 5: Run the repository test and production build**

Run: `npm test -- tests/roomRepository.test.ts && npm run build`

Expected: PASS and a Sites-compatible `dist/server/index.js` plus static assets.

- [ ] **Step 6: Commit the foundation when Git is available**

```bash
git add .openai/hosting.json db src/server/runtime.ts src/server/roomRepository.ts tests/roomRepository.test.ts vite.config.ts package.json package-lock.json tsconfig.app.json
git commit -m "Add Sites D1 room repository"
```

If the workspace still has no Git repository, record the skipped commit and continue without initializing one.

### Task 2: Extract and port multiplayer domain behavior

**Files:**
- Create: `src/server/gameService.ts`
- Create: `tests/gameService.test.ts`
- Modify: `netlify/functions/game.ts`

**Interfaces:**
- Consumes: `RoomRepository` from Task 1.
- Produces: `createGameService(repository, clock, random): GameService` with methods matching `create`, `join`, `state`, `start`, `answer`, `stop`, `score`, `saveRound`, `nextRound`, `leave`, and `finish`.
- Produces: `GameServiceError` with `status: 400 | 401 | 404 | 409` and safe Spanish `message`.

- [ ] **Step 1: Write failing behavior tests before extraction**

```ts
test("players cannot see another player's answers during a round", async () => {
  const { service, host, ana, luis } = await startedRoomFixture();
  await service.answer(ana, [{ categoryId: "nombre", value: "Ana" }]);
  const luisState = await service.state(luis);
  assert.deepEqual(luisState.room.currentRound?.answers, []);
  const hostState = await service.state(host);
  assert.equal(hostState.room.currentRound?.answers.length, 1);
});

test("a room expires after thirty idle minutes", async () => {
  const fixture = await roomFixture();
  fixture.clock.advance(30 * 60 * 1000 + 1);
  await assert.rejects(fixture.service.state(fixture.host), /no existe/i);
});
```

Add focused tests for token rejection, lobby-only joins, 60-second auto-stop, serialized scoring conflicts, save/next-round ordering, leave, finish, and the 24-player limit.

- [ ] **Step 2: Run the service suite and confirm it fails**

Run: `npm test -- tests/gameService.test.ts`

Expected: FAIL because `createGameService` is not implemented.

- [ ] **Step 3: Extract the current rules into a runtime-neutral service**

Move validation and mutations out of `netlify/functions/game.ts`. Inject time and randomness so expiry and collision behavior are deterministic in tests. Use Web Crypto (`crypto.getRandomValues`, `crypto.subtle.digest`) rather than `node:crypto` so the implementation runs in Workers.

Wrap every mutation in a bounded retry that rereads after `RoomConflictError` and retries at most three times; after the third conflict return HTTP 409 with `La sala cambió mientras realizabas la acción. Intenta de nuevo.`

- [ ] **Step 4: Make the old Netlify handler a temporary adapter**

Keep only request parsing and response mapping in `netlify/functions/game.ts`, calling `GameService`. This preserves a local comparison path until the Sites endpoint is complete.

- [ ] **Step 5: Run all domain tests**

Run: `npm test -- tests/gameService.test.ts tests/answerDrafts.test.ts tests/customCategories.test.ts tests/musicPreferences.test.ts`

Expected: all tests PASS.

- [ ] **Step 6: Commit when Git is available**

```bash
git add src/server/gameService.ts netlify/functions/game.ts tests/gameService.test.ts
git commit -m "Port multiplayer rules to a shared game service"
```

### Task 3: Add the Sites API entrypoint

**Files:**
- Create: `src/server/index.ts`
- Create: `tests/gameApi.test.ts`
- Modify: `src/onlineApi.ts`
- Modify: `vite.config.ts`

**Interfaces:**
- Consumes: `Env`, `createRoomRepository`, and `createGameService`.
- Produces: Worker `fetch(request: Request, env: Env): Promise<Response>` serving `POST /api/game/:action`, `OPTIONS /api/game/:action`, static assets, and SPA fallback.

- [ ] **Step 1: Write failing HTTP contract tests**

```ts
test("create returns a private session and no-store response", async () => {
  const response = await request("/api/game/create", {
    hostName: "Ana",
    categoriesPerRound: 7,
    targetPlayerCount: 4,
    includeDifficultLetters: false,
    categoryIds: DEFAULT_CATEGORIES.map(({ id }) => id),
    customCategoryNames: [],
    hostParticipates: true,
  });
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.match((await response.json()).session.token, /^[a-f0-9]{64}$/);
});
```

Also test malformed JSON, bodies over 32,000 characters, unknown actions, wrong methods, expired rooms, unauthorized tokens, and 409 conflicts.

- [ ] **Step 2: Run the API suite and confirm the missing handler failure**

Run: `npm test -- tests/gameApi.test.ts`

Expected: FAIL because the Worker handler is absent.

- [ ] **Step 3: Implement request routing and safe responses**

Map the eleven existing actions to `GameService`, return 204 for OPTIONS, 405 for unsupported methods, 404 for unknown actions, and JSON errors with only `GameServiceError.message`. Set `Content-Type: application/json` and `Cache-Control: no-store` on every API response.

- [ ] **Step 4: Preserve the browser contract**

Keep `API_BASE = "/api/game"` and all exported functions in `src/onlineApi.ts`. Add handling for HTTP 409 without changing callers; the existing visible message path must display the safe Spanish conflict message.

- [ ] **Step 5: Run API, domain, and build checks**

Run: `npm test && npm run build`

Expected: all tests PASS and the Worker entrypoint exists in `dist/server/index.js`.

- [ ] **Step 6: Commit when Git is available**

```bash
git add src/server/index.ts src/onlineApi.ts vite.config.ts tests/gameApi.test.ts
git commit -m "Serve STOP multiplayer through Sites"
```

### Task 4: Remove Netlify runtime coupling and finish deployment metadata

**Files:**
- Delete: `netlify/functions/game.ts`
- Delete: `netlify/functions/cleanup-games.ts`
- Delete: `netlify.toml`
- Modify: `package.json`
- Modify: `package-lock.json`
- Modify: `docs/NETLIFY_DEPLOYMENT.md`
- Create: `docs/SITES_DEPLOYMENT.md`
- Modify: `index.html`

**Interfaces:**
- Consumes: complete Sites API and D1 migration.
- Produces: a single Sites build with no `@netlify/*` dependency or Netlify-only scripts.

- [ ] **Step 1: Add a failing packaging assertion**

Add a test that reads `package.json` and asserts `@netlify/blobs`, `@netlify/functions`, `dev:online`, `netlify:build`, and Netlify deploy scripts are absent.

- [ ] **Step 2: Run it and confirm the old configuration fails the assertion**

Run: `npm test -- tests/sitesPackaging.test.ts`

Expected: FAIL listing the retained Netlify fields.

- [ ] **Step 3: Remove Netlify-only code and dependencies**

Delete the two functions and `netlify.toml`; remove Netlify packages and scripts with `npm uninstall @netlify/blobs @netlify/functions`; preserve the regular Vite development flow and Sites build script.

- [ ] **Step 4: Replace deployment documentation and metadata**

Archive the former Netlify URL as historical context in `docs/NETLIFY_DEPLOYMENT.md`, document Sites local/build/publish behavior in `docs/SITES_DEPLOYMENT.md`, and set the document title and description to `STOP Live` and `Crea una sala, comparte el código y juega STOP en tiempo real.`

- [ ] **Step 5: Run packaging test and full validation**

Run: `npm test && npm run build`

Expected: all tests PASS; `dist/server/index.js`, `dist/.openai/hosting.json`, and `dist/.openai/drizzle/0001_rooms.sql` exist.

- [ ] **Step 6: Commit when Git is available**

```bash
git add -A
git commit -m "Complete migration from Netlify to Sites"
```

### Task 5: Package and publish privately on Sites

**Files:**
- Modify: `.openai/hosting.json` with the assigned `project_id`
- Create outside source: `/tmp/juego-stop-sites.tar.gz`

**Interfaces:**
- Consumes: validated production output from Task 4.
- Produces: a successful private Sites deployment URL.

- [ ] **Step 1: Re-run the final validation without changing source**

Run: `npm test && npm run build`

Expected: all tests PASS and the deployment artifacts are present.

- [ ] **Step 2: Create or reuse the Sites project**

If `.openai/hosting.json` has no project ID, call Sites `create_site` once with a STOP-specific slug and persist the returned `project_id`. If it already has a project ID, reuse it and request a fresh write credential only if required.

- [ ] **Step 3: Save the exact validated source revision**

Push the validated source using the short-lived per-command authorization header. Use the resulting branch-head SHA for version creation; never store the credential in a remote URL or Git configuration.

- [ ] **Step 4: Package the validated output**

Run:

```bash
/Users/az0feifa/.codex/plugins/cache/openai-bundled/sites/0.1.27/scripts/package-site.sh \
  "/Users/az0feifa/Documents/Juego Stop" \
  "/tmp/juego-stop-sites.tar.gz"
```

Expected: the archive contains the Worker, static assets, hosting metadata, and D1 migration.

- [ ] **Step 5: Save and deploy one private version**

Call Sites `save_site_version` with the pushed commit SHA and archive, then `deploy_private_site_version`. Poll deployment status directly until it reports `succeeded` or a terminal failure.

- [ ] **Step 6: Open and hand off the deployed site**

On success, open the exact deployed URL in Codex and provide it as the primary deliverable. State that the site supports creating and joining shared rooms; do not expose credentials, internal IDs, or packaging details.
