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
