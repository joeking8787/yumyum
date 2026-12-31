# YumYum

## Overview
Offline-first territory game (PWA): strict TypeScript, Vite, Canvas 2D. No runtime dependencies or backend, and it must work with no network after the first visit. Pushes to `main` are tested, built and deployed to GitHub Pages.

## Commands
- `npm ci`: install.
- `npm run dev`: dev server (no service worker; that is registered only in production builds).
- `npm run build`: typecheck, then build to `dist/`. `npm run preview` serves `dist/`.
- `npx tsc --noEmit`: typecheck only. Covers `src/`, not `tests/`.
- `npm test`: all `tests/*.test.ts` in Node. One file: `node tests/run.mjs ghost` (matches part of the name).
- `node tests/e2e.mjs [screenshotDir] [flow,flow]`: Chromium flows against `dist/`, so **build first**. One flow without screenshots: `node tests/e2e.mjs "" update`.
- `node tests/audio.mjs`: renders every sound and checks levels.
- `node scripts/balance.mjs`: simulates matches to check fairness.
- `node scripts/icons.mjs`: redraws the app icons.
- e2e, audio and icons need Playwright, which is not in `package.json`. There is no linter.

## Architecture
- `src/main.ts`: frame loop, page lifecycle, service worker updates. `src/app.ts` (`App`): screens, sessions, input, saving; everything meets here.
- `src/game/`: the simulation. `Engine` steps at a fixed 60 Hz (`DT`) and emits `GameEvent`s, which `App` drains with `takeEvents()` for sound, HUD and effects. Tuning lives in `config.ts`, modes in `MODES` (`engine.ts`).
- `src/ghosts/replay.ts`: a ghost is a seed plus heading bytes, re-simulated in a second `Engine`, not recorded positions.
- `src/net/`: serverless WebRTC, signalled by QR code. The host runs the engine; the guest renders its state.
- `src/meta/`: progression, unlocks, quests, cosmetics. `applyMatch` (`progression.ts`) pays out a finished match.
- `src/render/screens.ts`: pure HTML string builders. Buttons carry `data-act`/`data-v`, handled by the `switch` in `App.act()`.
- `src/storage/save.ts`: `localStorage` save, defaults and migration.
- `public/sw.js`: cache-first app shell. `vite.config.ts` fills in its asset list and build hash.
- `App.pending` holds a finished match while "Keep going" is on offer; `commit()` banks it.

## Invariants & Gotchas
**Determinism** (`src/game/`)
- Use the engine's `Prng`, never `Math.random` or the clock. Use `dsin`, `dcos`, `datan2` from `prng.ts`, not `Math.sin` and friends: one differing bit breaks replays. `Math.sqrt` is safe.
- Steering is one quantized byte every 6 ticks, live and in replays alike. Don't pass raw angles to the engine.
- Any change to rules, tuning, bots or PRNG call order can change how existing ghost codes replay. If it does, bump the code version and extend `isOldChallenge` in `replay.ts`.
- `KeyHunt` sits outside the engine so keys can't affect replays. Battle can't be shared as a ghost, because codes don't store Use presses.
- The seed's last digit is the league and rebuilds the bots: use `makeSeed` and `botsForSeed`.

**Serialization**
- `CHARACTERS` (`meta/characters.ts`): append only. Face codes store positions.
- Every save field needs a default in `defaultSave()`; `merge` drops unknown keys, including new feats and characters. Validate enum-like settings in `migrateSave`.
- Bump `NET_VERSION` (`webrtcQr.ts`) when different builds could no longer share a match.
- Entity ids are 1 to 13; grid cells use 0 for empty and 255 for wall.

**UI**
- Screens are set through `innerHTML`: pass names and other outside text through `esc()`.
- Go through `App.show`/`go`/`refresh`; `show()` replaces the DOM, so don't keep element references across it.
- Colours are the CSS variables at the top of `src/style.css`. Art is drawn in code, with no image files besides the app icons.

**Updates**
- `main.ts` calls `reg.update()` at launch, because browsers do not reliably check by themselves.
- A new build must never reload mid-match: it waits for the menu banner or Force update in Settings.
- `sw.js` serves from cache first. Files in `public/` need adding to `SHELL` to work offline; the build adds bundled assets itself.

## Verification
1. `npm run build`
2. `npm test`
3. `node tests/e2e.mjs` (after the build; about 3 minutes). `battle` can time out on a busy machine: rerun it alone with `node tests/e2e.mjs "" battle`.
4. If sound changed: `node tests/audio.mjs`
5. If rules, bots or tuning changed: `node scripts/balance.mjs`
