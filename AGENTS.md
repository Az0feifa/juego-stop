# Repository Guidelines

## Project Structure & Module Organization

This is a Vite + React + TypeScript implementation of the Stop/Basta game. The
browser app lives in `src/`, with entry points in `src/main.tsx` and
`src/App.tsx`. Reusable UI is in `src/components/`; shared game data,
persistence, API types, and API clients are modules directly under `src/`.
Netlify Functions live in `netlify/functions/`: `game.ts` handles online room
requests and `cleanup-games.ts` removes expired rooms every hour. Deployment
configuration is in `netlify.toml`, and deployment notes live in `docs/`.
`dist/` and `.netlify/` are generated and must not be edited by hand.

## Build, Test, and Development Commands

- `npm install`: install dependencies from `package-lock.json`.
- `npm run dev:online`: start Netlify Dev with Vite and local `/api/*` Function routes.
- `npm test`: run the Node test suite through `tsx`.
- `npm run build`: run TypeScript checks and build the browser app in `dist/`.
- `npm run netlify:build`: reproduce the complete Netlify build and Function packaging.
- `npm run deploy:preview`: deploy the current `dist/` as a preview.
- `npm run deploy:prod`: deploy the current `dist/` to production.

The existing Netlify project is linked locally by `.netlify/state.json`. Do not
initialize or link a different project when preparing a deployment.

## Coding Style & Naming Conventions

Use TypeScript with `strict` mode. Components are PascalCase
(`RoundScreen.tsx`), hooks and state helpers use camelCase, and shared types are
explicit and exported from the relevant types file. Group imports by external
packages, local modules, and type imports. Follow the existing two-space
indentation, double quotes, trailing commas in multiline structures, and small
pure helper functions near their call sites.

## Testing Guidelines

Run `npm test` and `npm run build` for every change. Place tests near the
behavior they cover using `*.test.ts` or `*.test.tsx`. For online gameplay
changes, manually exercise room creation, joining, scoring, and cleanup with
`npm run dev:online`. For packaging changes, also run `npm run netlify:build`
and confirm that both Functions are bundled, the game route is preserved, and
cleanup remains hourly.

## Commit & Pull Request Guidelines

Use clear, imperative commit messages such as `Add online room cleanup` or
`Fix category rotation`. Pull requests should include a short summary,
verification steps, a linked issue when available, and screenshots or screen
recordings for visible UI changes. Note changes to Netlify configuration,
Functions, Blob storage, or deployment behavior explicitly.

## Security & Configuration Tips

Do not commit secrets or deployment credentials. Keep room tokens, input
validation, request-size guards, and authorization checks in
`netlify/functions/`. Online rooms use the strongly consistent Netlify Blobs
store `stop-online-rooms`; preserve that store name and the published Function
contract unless a migration is explicitly planned. Update
`docs/NETLIFY_DEPLOYMENT.md` whenever build or deployment behavior changes.
