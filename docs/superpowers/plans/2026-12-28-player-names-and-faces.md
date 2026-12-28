# Player Names and Faces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every player a typed name and a face they build, shown on the map, leaderboard, results, two-player matches and ghosts.

**Architecture:** A face is a seven-digit string. `src/meta/faces.ts` holds the pure rules (cleaning, defaults, names to faces) and `src/render/faces.ts` draws. The engine only carries `face` as a label, so match results can't change.

**Tech Stack:** TypeScript 5.6, Vite 5, Canvas 2D, Node's test runner, Playwright (preinstalled).

**Spec:** `docs/superpowers/specs/2026-12-28-player-names-and-faces-design.md`

## Global Constraints

- No runtime dependencies, network calls or image files. Art is drawn in code.
- Names and faces never touch the engine's random stream.
- Names are cut to 12 characters and always escaped or drawn as text.
- British spelling. Everything in the face maker is free.
- Work on `claude/eager-thompson-4txevg`. Never push to `main`, which deploys the live site.

## Review Focus

1. **A name such as `<img onerror=…>`, typed or sent by a friend's phone:** shown as text. (Tasks 1, 4)
2. **A name of only spaces or invisible characters:** treated as blank. (Task 1)
3. **"Starlight Unicorn", longer than the old 16-character code limit:** its ghost code can be raced. (Task 2)
4. **Typing W, A, S, D or P in the name box:** letters appear and nothing else happens. (Task 3)
5. **Racing an old `YUM.2` ghost, then choosing Play again:** it races again. (Task 2)

> **Merged with `main`, 28 December:** `main` took `YUM.3` and `YUM.4` for rules, map sizes and player counts, so the version with names and faces is `YUM.5`. `YUM.3` and `YUM.4` still race; `YUM.2` no longer does. Version numbers below are the originals.

## File Structure

| File | Responsibility |
|---|---|
| `src/meta/faces.ts` (new) | Face codes, name clean-up, fallbacks |
| `src/render/faces.ts` (new) | Face drawing, cached face pictures, colours |
| `tests/faces.test.ts` (new) | Rules, saves, replays unaffected |
| `types`, `engine`, `save`, `replay`, `webrtcQr`, `renderer`, `hud`, `screens`, `app`, `style.css` | Hooks |

### Task 1: Rules, saves and the engine label

**Files:** Create `src/meta/faces.ts`, `tests/faces.test.ts`. Modify `src/game/types.ts`, `src/game/engine.ts`, `src/storage/save.ts`.

**Produces:**
- `FACE_PARTS = ['shape','skin','eyes','mouth','hair','hairColour','background']`, `FACE_COUNTS = [5,9,6,6,8,8,8]`
- `cleanName(raw: unknown, max = 12): string`, `cleanFace(raw: unknown): string` (`''` unless a string; bad digits become `0`)
- `faceFor(name: string): string`, `randomFace(rand?: () => number): string`, `withPart(face, part, value): string`
- `apart(name: string, other: string): string` (adds " 2" when equal, ignoring case)
- `Entity.face: string`, `HumanSpec.face?: string`, `SaveDataV2.profile: { name, face, name2, face2 }` (all `''` by default)
- `ensureFaces(s: SaveDataV2): boolean` fills blank faces at random; true if it did

- [x] Write failing tests: `cleanName('  Zoë   B ') === 'Zoë B'`; 13 letters cut to 12; `cleanName(' \u200b\u202e\u3164 ') === ''`; `cleanName(7) === ''`; `cleanFace('9x99999') === '0000000'`; `cleanFace('4855777') === '4855777'`; `faceFor('Mochi')` stable and valid; `apart('joe','Joe') === 'joe 2'`; an old save gains a blank profile and a junk one is cleaned; two engines with the same seed but different names and faces have identical positions and turf after 60 seconds.
- [x] Run `node tests/run.mjs faces`; expect failure. Implement. Run again; expect a pass. Commit.

### Task 2: Ghost codes

**Files:** Modify `src/ghosts/replay.ts`, `src/app.ts`. Test `tests/ghost.test.ts`.

**Produces:** `GhostChallengeCode` gains `face: string` and `v: 2 | 3`. `encodeChallenge` always writes `YUM.3.seed.mode.<base64url UTF-8 name>.creature.pct.kills.dur.bytes.face.crc`. `decodeChallenge` also accepts `YUM.2`, with `faceFor(name)`.

- [x] Write failing tests: names `Zoë`, `さくら` and `Starlight Unicorn` survive a round trip with their face; a hand-built `YUM.2` code decodes and re-encodes; a changed face digit, invalid UTF-8 or blank name returns `null`.
- [x] Implement, run `node tests/run.mjs ghost`, commit.

### Task 3: Drawing and the face maker

**Files:** Create `src/render/faces.ts`. Modify `screens.ts`, `app.ts`, `style.css`. Test `tests/e2e.mjs`.

**Produces:** `drawFace(ctx, face, ring?)` in unit-circle space; `faceSprite(face, ring, px): HTMLCanvasElement` (cached); `SKINS`, `HAIRS`, `BACKDROPS`; `S.faceScreen(save, tab, who: 1 | 2)`; any `canvas[data-face]` is painted by `paintThumbs`, with an optional `data-ring`.

- Drawing follows the approved preview. When skin and backdrop are the same colour, outline the head in a darker shade.
- Actions: `go:face`, `go:face2`, `face-tab`, `face` (`part:value`), `face-random`. The name box `#name` saves on `input` and tidies itself on `change`.
- The menu button says "Add your name" when blank.
- [x] Write a failing `faces` browser test: name typed with W, A, S, D and P, hair picked, reload keeps both, markup shown as text, each tab photographed at 390×844 and 844×390.
- [x] Implement, build, run it, look at the pictures, commit.

### Task 4: In a match, results and two players

**Files:** Modify `renderer.ts`, `hud.ts`, `screens.ts`, `webrtcQr.ts`, `app.ts`. Test `tests/e2e.mjs`.

- Map tags show face and name for everyone. Leaderboard rows are built once and repainted only when they change; the crown is drawn over its holder's face.
- `EndInfo.faces: { face: string; ring: string; name?: string }[]`: one in solo, two in two-player.
- One screen: blank names are "Player 1" and "Player 2"; the title is `${win.name} wins!`.
- Two phones: `hello` and roster actors gain optional `name` and `face`. Both are cleaned on arrival (names to 20, leaving room for " 2" and critter names). `NET_VERSION` stays 2, since both sides cope without them.
- [x] Write failing browser tests: leaderboard shows the player's name; two-phone names reach both boards, including a hostile one; a friend who sends no name or face still plays; one-screen results name the winner.
- [x] Implement, run `npm test`, `npm run build` and `node tests/e2e.mjs`, look at the pictures, update `README.md`, commit, push.
