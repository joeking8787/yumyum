# Paper.io 2 Mechanics and Keys Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add knockout land, an edge speed boost, earned outfits and collectable keys to YumYum.

**Architecture:** Land and boost live inside the deterministic `Engine`, so bots, ghosts and two-phone play share them. Keys live in a separate `KeyHunt` that only reads the engine and has its own random stream, so they never affect a replay. Feats, outfits and key rewards are save data, banked through `applyMatch`.

**Tech Stack:** TypeScript 5.6, Vite 5, Canvas 2D, Node's test runner, Playwright (preinstalled).

**Spec:** `docs/superpowers/specs/2026-12-27-paper-io-mechanics-design.md`

## Global Constraints

- No runtime dependencies, network calls, or image and sound files. Art is drawn in code.
- Engine code uses `dsin`, `dcos`, `datan2`, `dist` and the seeded `Prng` only. Never `Math.sin`, `Math.random` or the clock.
- Nothing cosmetic changes how a critter performs.
- No payments, ads or random chests.
- All tuning numbers go in `src/game/config.ts`, except reward prices and feat targets, which sit in their own tables.
- Player-facing copy says "boop" for a knockout and uses British spelling, like the rest of the game.
- Work on branch `paper-io-mechanics`. Pushing to `main` deploys the live site, so never push or merge there without the owner's go-ahead.

## Review Focus

1. **A save or backup from before this change:** everything carries over, and a player whose best is already 61% owns the percentage outfits. (Task 5)
2. **An old ghost code, whether pasted, scanned or saved:** a clear "older version" message, never a silent failure or a wrong race. (Task 3)
3. **Two critters booping each other in the same tick:** both turfs go neutral, whatever the order. (Task 1)
4. **A key inside a bot's turf when that bot is booped:** the player gets the key. (Task 8)
5. **"Keep going" after winning a key:** the key is banked once, not lost or doubled. (Task 9)

## File Structure

| File | Responsibility |
|---|---|
| `src/game/boost.ts` (new) | Boost timing, as one pure function |
| `src/game/keys.ts` (new) | Where and when keys appear, and who wins them |
| `src/meta/outfits.ts` (new) | Outfit and feat tables, best attempts, unlocking |
| `src/meta/cabinet.ts` (new) | Key rewards, prices, buying, spare keys |
| `src/render/outfits.ts` (new) | Outfit drawings |
| `scripts/balance.mjs` (new) | Compares land rules over simulated matches |
| `tests/boost.test.ts`, `tests/keys.test.ts` (new) | Tests for the two game modules |
| Existing `grid`, `engine`, `webrtcQr`, `replay`, `renderer`, `creatures`, `screens`, `hud`, `save`, `progression`, `unlocks`, `app` | Hooks for the above |

Run one test file with `node tests/run.mjs <name>`, all with `npm test`, and type-check and build with `npm run build`.

---

# Release 1: land and boost

### Task 1: Knockouts win land

**Files:** Modify `src/game/grid.ts`, `src/game/engine.ts`, `src/net/webrtcQr.ts`, `src/app.ts`. Test `tests/core.test.ts`.

**Interfaces:**
- Produces: `Grid.transfer(from: number, to: number): number` (cells moved); `EngineOptions.landRule?: 'all' | 'none'` (default `'all'`); the `kill` event gains `land: number`, the percentage of the arena won.

- [ ] **Step 1: Write the failing tests.** Replace `cutting a trail scores and frees the turf`, and add the rest. `duel` and `path` already exist in the file.

```ts
test('cutting a trail wins all the turf', () => {
  const e = duel(), [a, b] = e.humans(), sum = e.grid.counts[1] + e.grid.counts[2], won = e.pct(2);
  a.x = 0; a.y = -60; a.angle = Math.PI / 2; e.target[1] = a.angle; b.x = -200; b.y = 0; b.trail = path([[600, 0], [-200, 0]]);
  for (let i = 0; i < 20; i++) e.step();
  assert.ok(a.alive && !b.alive); assert.equal(e.grid.counts[2], 0); assert.equal(e.grid.counts[1], sum);
  assert.equal(e.score(a), Math.round(e.pct(1) * 100) + 250);
  assert.ok(Math.abs(e.takeEvents().find((x) => x.t === 'kill').land - won) < 1e-9);
});
test('booping each other in one tick frees both turfs', () => {
  const e = duel(), [a, b] = e.humans();
  a.x = 0; a.y = 0; b.x = 200; b.y = 0;
  a.trail = path([[-600, 0], [200, -100], [200, 100], [0, 0]]); b.trail = path([[600, 0], [0, 100], [0, -100], [200, 0]]);
  e.step();
  assert.ok(!a.alive && !b.alive); assert.deepEqual([a.kills, b.kills], [1, 1]);
  assert.equal(e.grid.counts[1] + e.grid.counts[2], 0);
});
test('hitting your own ribbon gives nobody land', () => {
  const e = duel(), [a, b] = e.humans(), before = e.grid.counts[2];
  b.x = 600; b.y = 0; a.x = 0; a.y = 0; a.angle = 0; e.target[1] = 0;
  a.trail = path([[-600, 0], [8, -60], [8, 60], [-300, 300], [-300, 0], [0, 0]]);
  e.step();
  assert.ok(!a.alive); assert.equal(e.grid.counts[1], 0); assert.equal(e.grid.counts[2], before);
});
test('standing on newly won land closes the loop', () => {
  const e = duel(), [a, b] = e.humans();
  a.x = 510; a.y = 0; a.angle = 0; e.target[1] = 0; a.trail = path([[-410, 0], [510, 0]]);
  b.x = 300; b.y = 200; b.trail = path([[505, 0], [300, 200]]);
  e.step();
  assert.ok(!b.alive); assert.equal(a.trail.length, 0); assert.equal(e.grid.owner(100, 0), 1);
});
```

- [ ] **Step 2: Run** `node tests/run.mjs core`. Expected: the first, second and fourth fail; the third already passes and guards existing behaviour.
- [ ] **Step 3: Implement.** `Grid.transfer` uses `set`, so counts, dirty flags and row stamps stay right. In `resolveCuts`, land goes to `by` only when `by` is non-zero, isn't the victim, and isn't itself in `out`. Pass that to `eliminate(e, by, landTo = 0)`; with no `landTo`, or with `landRule: 'none'`, call `grid.clear` as now. Credit for the knockout is unchanged. `GuestLink` sends `land: 0`.
- [ ] **Step 4: Show it.** In `App.handle`, call `r.flashTurf(ev.by)` when `ev.land > 0`. The player's own message is `Booped! +6.2% land` (one decimal) when `land >= 0.05`, otherwise `Booped! +250`.
- [ ] **Step 5: Run** `npm test && npm run build`. Expected: all pass, including ghost replays.
- [ ] **Step 6: Commit** "Give a booped critter's turf to the winner".

### Task 2: Edge speed boost

**Files:** Create `src/game/boost.ts`, `tests/boost.test.ts`. Modify `config.ts`, `types.ts`, `engine.ts`, `webrtcQr.ts`, `renderer.ts`.

**Interfaces:**
- Produces: `Boost { boost: number; edgeSec: number; offSec: number }`, which `Entity` extends; `stepBoost(b: Boost, onEdge: boolean, dt: number): void`; `Engine.speedOf(e: Entity): number`; `Engine.fullBoostSec: Float64Array`, indexed by entity id like `crownSec`.
- Config: `BOOST_EDGE_PX: 40`, `BOOST_DELAY_SEC: 1`, `BOOST_RAMP_SEC: 2`, `BOOST_FADE_SEC: 2`, `BOOST_GRACE_SEC: 0.25`, `BOOST_MAX: 0.3`.

- [ ] **Step 1: Write the failing tests.**

```ts
const run = (b, edge, sec) => { for (let i = 0; i < Math.round(sec * 60); i++) stepBoost(b, edge, 1 / 60); return b; };
const fresh = () => ({ boost: 0, edgeSec: 0, offSec: 0 });
const near = (a, b) => assert.ok(Math.abs(a - b) < 0.02, `${a} vs ${b}`);
test('waits 1 s, then fills over 2 s', () => {
  const b = fresh(); run(b, true, 0.95); assert.equal(b.boost, 0); run(b, true, 1.05); near(b.boost, 0.5); run(b, true, 1.1); assert.equal(b.boost, 1);
});
test('a short wobble is forgiven, a longer gap restarts the wait', () => {
  let b = run(fresh(), true, 0.9); run(b, false, 0.2); run(b, true, 0.6); near(b.boost, 0.25);
  b = run(fresh(), true, 0.9); run(b, false, 0.4); run(b, true, 0.9); assert.equal(b.boost, 0);
});
test('fades over 2 s, and climbs again at once if the edge is regained', () => {
  const b = run(fresh(), true, 4); run(b, false, 1.25); near(b.boost, 0.5); run(b, true, 0.5); near(b.boost, 0.75); run(b, false, 3); assert.equal(b.boost, 0);
});
test('riding the rim reaches 130% speed; a knockout resets it', () => {
  const e = new Engine({ mode: 'classic', seed: 10, humans: [human], bots: [] }), p = e.entity(1);
  p.x = 1588; p.y = 0; p.angle = Math.PI / 2; let step = 0;
  for (let i = 0; i < 240; i++) { e.steer(1, quantize(Math.atan2(p.y, p.x) + 1.3)); const [x, y] = [p.x, p.y]; e.step(); step = Math.hypot(p.x - x, p.y - y); }
  assert.ok(p.alive); assert.equal(p.boost, 1); near(step, 210 * 1.3 / 60); assert.ok(e.fullBoostSec[1] > 0.8);
  e.eliminate(p, 0); e.revive(1); assert.equal(p.boost, 0);
});
```

Also test that a `HostLink` snapshot with `boost = 1` gives a `GuestLink` `boost === 1`, with the alive and trailing flags intact.

- [ ] **Step 2: Run** `node tests/run.mjs boost`. Expected: fails, module missing.
- [ ] **Step 3: Implement the engine side.** During the 0.25 s grace, `boost` and `edgeSec` hold. Test the edge with `clampToArena` on a copy of the position, using inset `HEAD_RADIUS + BOOST_EDGE_PX`, so both arena shapes and Shrinking Zone work. Use `speedOf` for the normal move and the rim slide. Update boost after moving. `spawn` resets all three fields.
- [ ] **Step 4: Implement the phone link.** Store `Math.round(boost * 63)` in bits 2 to 7 of each actor's flags byte. `GuestLink.step` uses `speedOf` for local movement and for the carried-forward target.
- [ ] **Step 5: Draw it.** Emit sparks behind any critter with `boost > 0`: white below 1/3, `#FFD257` below 2/3, then `#FF7FB0`. Keep to the 300-particle cap. When `calm` is on, draw a steady ring in the same colour instead.
- [ ] **Step 6: Run** `npm test && npm run build`. Expected: all pass. The `100% is reachable by steering alone` test rides the rim, so its hand-written steering may need adjusting for wider turns. Change that steering, not the boost.
- [ ] **Step 7: Commit** "Add a speed boost for riding the arena edge".

### Task 3: Versions for ghosts and phones

**Files:** Modify `src/ghosts/replay.ts`, `src/net/webrtcQr.ts`, `src/render/screens.ts`, `src/app.ts`. Test `tests/ghost.test.ts`, `tests/e2e.mjs`.

**Interfaces:**
- Produces: `GhostChallengeCode.v` is `2`; `isOldChallenge(text: string): boolean`; `NET_VERSION = 2`, sent as `v?: number` on `hello` and `start`.

- [ ] **Step 1: Write the failing tests.** Change `v: 1` to `v: 2` in the existing ghost tests, swap `'YUM.2'` for `'YUM.3'` in the tampering list, and add:

```ts
test('old codes are recognised, not raced', () => {
  const old = 'YUM.1' + long.code.slice(5);
  assert.ok(isOldChallenge(' ' + old)); assert.equal(decodeChallenge(old), null);
  assert.ok(!isOldChallenge(long.code)); assert.ok(!isOldChallenge('hi'));
});
```

- [ ] **Step 2: Run** `node tests/run.mjs ghost`. Expected: fails.
- [ ] **Step 3: Implement ghosts.** Pasting or scanning an old code shows: "This ghost was made in an older version of YumYum, so it can't be raced. Ask your friend for a new one." The scan callback must handle this itself, because returning `false` keeps scanning silently. Old saved ghosts stay listed with the note "Made in an older version" and no Share or Race buttons.
- [ ] **Step 4: Implement phones.** If the host's `hello` or the guest's `start` has a different or missing `v`, drop the peer, return to the Two phones screen and show: "Your phones have different versions of YumYum. Open the game online on both, tap Update if it appears, then try again."
- [ ] **Step 5: Update `tests/e2e.mjs`.** Expect `/^YUM\.2\./`. In the `ghost` flow, paste an old code and assert `#err` contains "older version".
- [ ] **Step 6: Run** `npm test && npm run build && node tests/e2e.mjs`. Expected: every flow prints `ok`.
- [ ] **Step 7: Commit** "Version ghost codes and two-phone play".

### Task 4: Balance check and release 1

**Files:** Create `scripts/balance.mjs`. Modify `README.md`, and `grid.ts` and `engine.ts` only if the check fails.

- [ ] **Step 1: Write the script.** Bundle with esbuild, as `tests/run.mjs` does. For `i` in 0 to 59, run a bot-only Classic match for 120 s with `seed = makeSeed(i % 7, (i + 0.5) / 60)` and `botsForSeed`, once per land rule. Print the leader's average share for each rule, the ratio, and the highest single share.
- [ ] **Step 2: Run** `node scripts/balance.mjs` and record the output in the commit message. Pass: the ratio is at most 1.5.
- [ ] **Step 3: Only if it fails,** add `landRule: 'half'`: the winner gets the half of the cells nearest their head (ties by cell index) and the rest goes neutral. Make it the default, update the Task 1 tests and the spec, rerun, and tell the owner.
- [ ] **Step 4: Update the README rules:** who wins land, when it goes neutral, how the boost works, and that ghost codes changed.
- [ ] **Step 5: Run** `npm test && npm run build && node tests/e2e.mjs <scratch dir>`. Look at the screenshots, and capture one of a boosted critter on the rim at 390×844.
- [ ] **Step 6: Commit, then stop.** Show the owner the result and ask before anything goes live.

---

# Release 2: outfits

### Task 5: Feats and outfit unlocks

**Files:** Create `src/meta/outfits.ts`. Modify `types.ts`, `save.ts`, `progression.ts`, `unlocks.ts`, `app.ts`. Test `tests/meta.test.ts`.

**Interfaces:**
- Consumes: `Engine.fullBoostSec`; the `kill` event's `crown`.
- Produces:
  - `FeatId = 'pct' | 'boops' | 'crownBoops' | 'fullBoostSec' | 'loop'`
  - `OutfitId = 'acorn' | 'flower' | 'explorer' | 'ninja' | 'viking' | 'jester' | 'goggles' | 'antenna' | 'wizard'`
  - `Outfit { id: OutfitId; name: string; how: string; feat?: FeatId; target?: number }` and `OUTFITS: Outfit[]`
  - `recordFeats(s: SaveDataV2, r: MatchResult): void` and `grantOutfits(s: SaveDataV2): string[]`
  - Save fields `feats: Record<FeatId, number>`, `unlocks.outfits: string[]`, `selected.outfit: string` (default `'none'`)
  - `MatchResult` gains `crownBoops: number; fullBoostSec: number`

| id | Name | feat | target |
|---|---|---|---|
| acorn / flower / explorer | Acorn Cap / Flower Crown / Explorer Hat | pct | 10 / 25 / 50 |
| ninja / viking | Ninja Headband / Viking Helmet | boops | 5 / 10 |
| jester | Jester Hat | crownBoops | 1 |
| goggles | Racing Goggles | fullBoostSec | 10 |
| antenna | Star Antenna | loop | 20 |

`wizard` (Wizard Hat) has no feat; Task 9 sells it.

- [ ] **Step 1: Write the failing tests.** Add `crownBoops: 0, fullBoostSec: 0` to the `R` helper.

```ts
test('feats keep the best single match and unlock outfits once', () => {
  const s = defaultSave(); let r = applyMatch(s, R({ pct: 9.9, kills: 4 }), at(1)); assert.deepEqual(s.unlocks.outfits, []);
  applyMatch(s, R({ pct: 3, kills: 4 }), at(1)); assert.equal(s.feats.boops, 4); assert.deepEqual(s.unlocks.outfits, []);
  r = applyMatch(s, R({ pct: 25, kills: 10, crownBoops: 1, fullBoostSec: 10, bestLoop: 20 }), at(1));
  assert.deepEqual([...s.unlocks.outfits].sort(), ['acorn', 'antenna', 'flower', 'goggles', 'jester', 'ninja', 'viking']);
  assert.ok(r.news.includes('New outfit: Viking Helmet'));
  assert.ok(!applyMatch(s, R({ pct: 25, kills: 10 }), at(1)).news.some((n) => n.startsWith('New outfit')));
});
test('only main-menu matches count towards outfits', () => {
  for (const kind of ['ghost', '2p', 'p2p']) { const s = defaultSave(); applyMatch(s, R({ kind, pct: 100, kills: 20 }), at(1)); assert.deepEqual(s.unlocks.outfits, []); }
});
test('a save from before outfits carries over', () => {
  const old = JSON.parse(JSON.stringify(defaultSave())); delete old.feats; delete old.unlocks.outfits; delete old.selected.outfit; old.highScorePct = 61; old.progression.ink = 77;
  const s = migrateSave(old); checkUnlocks(s);
  assert.equal(s.progression.ink, 77); assert.equal(s.selected.outfit, 'none'); assert.deepEqual([...s.unlocks.outfits].sort(), ['acorn', 'explorer', 'flower']);
  old.selected.outfit = 'viking'; assert.equal(migrateSave(old).selected.outfit, 'none');
});
```

- [ ] **Step 2: Run** `node tests/run.mjs meta`. Expected: fails.
- [ ] **Step 3: Implement.** `applyMatch` calls `recordFeats` for solo matches before `checkUnlocks`. `grantOutfits` first raises `feats.pct` to `highScorePct`, and `checkUnlocks` calls it, so existing players get theirs at launch. List all five feats in `defaultSave`, because the save merge drops keys it doesn't know. `migrateSave` resets an outfit the player doesn't own to `'none'`.
- [ ] **Step 4: Feed it.** Add `crownBoops` to `Session`, counted in `App.handle` when `ev.by === s.me && ev.id !== s.me && ev.crown`. `result()` passes it with `eng.fullBoostSec[s.me]`. Both carry through "Keep going".
- [ ] **Step 5: Run** `npm test && npm run build`. Expected: all pass.
- [ ] **Step 6: Commit** "Track single-match feats and unlock outfits".

### Task 6: Draw and wear outfits

**Files:** Create `src/render/outfits.ts`. Modify `creatures.ts`, `renderer.ts`, `app.ts`.

**Interfaces:**
- Consumes: `OutfitId`, `OUTFITS`, `selected.outfit`.
- Produces: `drawOutfit(ctx: CanvasRenderingContext2D, id: OutfitId): void`, drawn in critter units around (0, 0) like `drawCrown`; `Pose.outfit?: OutfitId`; `Renderer.styles` values gain `outfit?: OutfitId`.

- [ ] **Step 1: Draw all nine** in the faceted papercraft style: plum keyline, white paper edge, two or three shades. Use the crown's anchor and stay within 1.1 units above it, or the sprite cache will crop them. The headband and goggles sit lower, above the eyes.
- [ ] **Step 2: Wire them in.** The crown wins over an outfit. Add the outfit to `SpriteCache`'s key, or the old look will stick. Show it on the menu critter and the player's own critter only. A ghost shares entity id 1, so skip outfits when `fade < 1`.
- [ ] **Step 3: Check by eye.** Render a throwaway sheet of every critter wearing every outfit at match size and at menu size. Fix any that hide eyes or float.
- [ ] **Step 4: Run** `npm test && npm run build`. Expected: all pass.
- [ ] **Step 5: Commit** "Draw outfits on critters".

### Task 7: Style tab, and release 2

**Files:** Modify `screens.ts`, `renderer.ts`, `app.ts`, `style.css`, `README.md`. Test `tests/e2e.mjs`.

**Interfaces:**
- Produces: `strokeRibbon(c: CanvasRenderingContext2D, style: TrailStyle, color: string): void`, taken out of `Renderer.ribbon` and stroking the current path; `drawLook(c: CanvasRenderingContext2D, w: number, h: number, look: Look, time: number): void`; `Look { creatureId: string; color: string; pattern: PatternId; trail: TrailStyle; fx: FxShape; outfit?: OutfitId }`.

- [ ] **Step 1: Write the failing browser flow** `outfits`. Seed a save with `highScorePct: 12` and `feats: { boops: 7 }`. Open Stickers, then Style, and assert: `#look` is visible; Acorn Cap can be chosen and `selected.outfit` saves as `acorn`; Viking Helmet is disabled and shows "7 of 10"; the locked Fox ribbon names Fox.
- [ ] **Step 2: Run** `npm run build && node tests/e2e.mjs "" outfits`. Expected: `FAIL outfits`.
- [ ] **Step 3: Implement the preview.** `#look` is redrawn each frame beside the existing `#hero` code: the critter in its outfit on a patch of its turf and pattern, with its ribbon behind and three burst shapes. Keep it visible while the options scroll.
- [ ] **Step 4: Implement the options.** Add an Outfit group first, starting with "None". Locked outfits show `how` and progress ("7 of 10", or "18.2% of 25%" for percentages). Other locked styles are disabled chips naming the critter that brings them, with "???" for a Secret one.
- [ ] **Step 5: Run** `npm test && npm run build && node tests/e2e.mjs <scratch dir>`. Expected: every flow prints `ok`. Check the Style tab at 390×844 and 844×390.
- [ ] **Step 6: Update the README, commit** "Show the full look and locked styles in the Style tab", **then stop** and ask the owner before release.

---

# Release 3: keys

### Task 8: Keys on the map

**Files:** Create `src/game/keys.ts`, `tests/keys.test.ts`. Modify `config.ts`.

**Interfaces:**
- Produces: `KeyHunt` with `constructor(eng: Engine, me: number)`, `readonly spot: Vec2 | null`, `readonly won: number` and `step(): 'appeared' | 'won' | null`. Call `step` once after each `Engine.step`.
- Config: `KEY_FIRST_SEC: 20`, `KEY_FIRST_BLITZ_SEC: 10`, `KEY_NEXT_SEC: 45`, `KEY_MAX: 3`, `KEY_MAX_BLITZ: 1`, `KEY_MIN_DIST: 600`, `KEY_WALL_GAP: 60`.

- [ ] **Step 1: Write the failing tests.** To keep the player alive, hold them circling at home by adding 1 to `angle` as the target each tick.

```ts
test('first key at 20 s, far away and on free ground', () => {
  const { e, k } = start(); until(e, k, 19.9); assert.equal(k.spot, null); until(e, k, 20.1); assert.ok(k.spot);
  const p = e.entity(1); assert.ok(Math.hypot(k.spot.x - p.x, k.spot.y - p.y) >= 590); assert.equal(e.grid.owner(k.spot.x, k.spot.y), 0);
});
test('claiming the ground wins it, and the next comes 45 s later, three at most', () => {
  const { e, k } = start();
  for (let n = 1; n <= 3; n++) { until(e, k, n === 1 ? 20.1 : e.state.elapsedSec + 45.2); assert.ok(k.spot); e.grid.disc(1, k.spot.x, k.spot.y, 30); tick(e, k); assert.equal(k.won, n); assert.equal(k.spot, null); }
  until(e, k, e.state.elapsedSec + 60); assert.equal(k.spot, null);
});
test('a key in a rival turf waits, then comes with that turf', () => {
  const { e, k } = start(2); until(e, k, 20.1); const s = { ...k.spot };
  e.grid.disc(2, s.x, s.y, 30); tick(e, k); assert.deepEqual({ ...k.spot }, s); assert.equal(k.won, 0);
  e.grid.transfer(2, 1); tick(e, k); assert.equal(k.won, 1);
});
test('keys never change the match', () => {
  const play = (withKeys) => { const e = new Engine({ mode: 'classic', seed: 105, humans: [human], bots: botsForSeed(105, 'classic') }), k = new KeyHunt(e, 1); for (let i = 0; i < 3600; i++) { e.step(); if (withKeys) k.step(); } return [...e.grid.counts]; };
  assert.deepEqual(play(true), play(false));
});
```

Also test: Blitz gives one key, at 10 s; a key reached by the shrinking wall gets a new spot inside it; the same seed and steering give the same spots. `start(humans = 1)`, `tick` and `until` are small helpers in this file.

- [ ] **Step 2: Run** `node tests/run.mjs keys`. Expected: fails, module missing.
- [ ] **Step 3: Implement.** Use a private `Prng` seeded from `(eng.opts.seed ^ 0x4b4559) >>> 0`. Each attempt samples 40 points inside `arenaRadius - KEY_WALL_GAP` and at least `KEY_MIN_DIST` from the player, taking the first neutral one, else the first not owned by the player. If none fits, retry a second later. Treat owner 255 at the key as "find a new spot now". Never write to the engine.
- [ ] **Step 4: Run** `npm test`. Expected: all pass.
- [ ] **Step 5: Commit** "Add keys that appear during a match".

### Task 9: Key Cabinet and its rewards

**Files:** Create `src/meta/cabinet.ts`. Modify `types.ts`, `save.ts`, `progression.ts`, `unlocks.ts`, `creatures.ts`, `renderer.ts`, `screens.ts`. Test `tests/meta.test.ts`, `tests/core.test.ts`.

**Interfaces:**
- Consumes: `OUTFITS` (`wizard`), `strokeRibbon`.
- Produces: `Reward { id: string; kind: 'trail' | 'fx' | 'critter' | 'outfit' | 'theme'; name: string; keys: number }`; `REWARDS: Reward[]`; `ownsReward(s, r): boolean`; `buyReward(s: SaveDataV2, id: string): boolean`; `bankKeys(s: SaveDataV2, n: number): number` (returns Ink for spare keys); `progression.keys: number`; `MatchResult.keys: number`.

| id | kind | Name | Keys |
|---|---|---|---|
| comet | trail | Comet ribbon | 3 |
| firework | fx | Firework burst | 4 |
| mouse | critter | Lantern Mouse | 5 |
| wizard | outfit | Wizard Hat | 6 |
| moonlit | theme | Moonlit Garden | 8 |
| phoenix | critter | Phoenix | 14 |

- [ ] **Step 1: Write the failing tests.** Add `keys: 0` to the `R` helper.

```ts
test('keys bank once and buy each reward once', () => {
  const s = defaultSave(), r = R({ keys: 3 }); applyMatch(structuredClone(s), r, at(1)); assert.equal(s.progression.keys, 0);
  applyMatch(s, r, at(1)); assert.equal(s.progression.keys, 3);
  assert.ok(!buyReward(s, 'mouse')); assert.ok(buyReward(s, 'comet')); assert.ok(!buyReward(s, 'comet'));
  assert.equal(s.progression.keys, 0); assert.ok(s.unlocks.trails.includes('comet'));
});
test('the cabinet costs 40 keys, and spares become 25 Ink', () => {
  const s = defaultSave(); s.progression.keys = 42; assert.equal(REWARDS.reduce((n, r) => n + r.keys, 0), 40);
  for (const r of REWARDS) assert.ok(buyReward(s, r.id), r.id);
  assert.equal(s.progression.keys, 0); assert.equal(s.progression.ink, 50);
  const p = applyMatch(s, R({ keys: 2 }), at(1)); assert.deepEqual(p.lines.find((l) => l[0] === 'Spare keys'), ['Spare keys', 50]); assert.equal(s.progression.keys, 0);
});
test('key rewards come only from keys', () => {
  const s = defaultSave(); s.unlocks.unlockedCreatures.push('mouse', 'phoenix'); syncCosmetics(s.unlocks);
  assert.ok(!s.unlocks.trails.includes('comet')); assert.ok(!s.unlocks.victoryFx.includes('firework'));
});
```

In `core.test.ts`, expect 20 critters whose first 18 triangle counts are unchanged.

- [ ] **Step 2: Run** `node tests/run.mjs meta`. Expected: fails.
- [ ] **Step 3: Implement the rules.** Buying the last reward turns leftover keys into Ink. `applyMatch` banks keys for solo matches only. Buying a critter also calls `syncCosmetics`.
- [ ] **Step 4: Add the rewards.** Append `mouse` (Epic, periwinkle) and `phoenix` (Legend, coral) **after** `unicorn`: bots draw from the first 17, so any other position changes every seeded match. Give both `ink: 0`, `how` of "5 keys" or "14 keys", palette colours and existing trails and bursts. Add trail `comet`, burst `firework`, their display names, and theme `moonlit` to `THEMES`, `BIOMES` and the arena swatches in `bookScreen`, which crashes on a theme it doesn't know.
- [ ] **Step 5: Check by eye** at match and menu size, including Wizard Hat on both new critters.
- [ ] **Step 6: Run** `npm test && npm run build`. Expected: all pass.
- [ ] **Step 7: Commit** "Add the Key Cabinet and its six rewards".

### Task 10: Keys in play, and release 3

**Files:** Modify `app.ts`, `renderer.ts`, `hud.ts`, `screens.ts`, `style.css`, `README.md`. Test `tests/e2e.mjs`.

**Interfaces:**
- Consumes: `KeyHunt`, `REWARDS`, `ownsReward`, `buyReward`, `MatchResult.keys`.
- Produces: `Session.keys: KeyHunt | null`; `BookTab` gains `'keys'`; click action `buy-reward`.

- [ ] **Step 1: Write the failing browser flow** `keys`. Seed 4 keys, open Stickers then Keys, and assert: "You have 4 keys"; Comet unlocks and leaves 1; Phoenix is disabled and says "13 more to go"; Comet can then be chosen in Style. Then, with Blitz unlocked, circle at home for 11 s and assert the "A key has appeared!" message, allowing three attempts in case a bot interferes.
- [ ] **Step 2: Run** `npm run build && node tests/e2e.mjs "" keys`. Expected: `FAIL keys`.
- [ ] **Step 3: Connect the match.** Create a `KeyHunt` only for `kind: 'solo'` and keep it through "Keep going". Step it after `eng.step()`. "Appeared" shows the message; "won" plays the coin sound and pops "Key!". `result()` passes `keys: s.keys?.won ?? 0`, and the results screen shows keys won.
- [ ] **Step 4: Draw it.** Pass `spot` to `Renderer.draw` and `Hud.update`. Draw a bobbing gold paper key above turf and below critters, still when `calm` is on. On the minimap use a gold diamond, so it isn't confused with the crown holder's gold dot. Show the match's key count under the score.
- [ ] **Step 5: Build the Keys tab** as sketched in the spec: name, preview, price, then Unlock, "N more to go" or "Yours".
- [ ] **Step 6: Play it.** Drive a real solo match in the browser until a key is won by closing a loop, and confirm it banks and can be spent. Record how it was checked.
- [ ] **Step 7: Run** `npm test && npm run build && node tests/e2e.mjs <scratch dir>`. Expected: every flow prints `ok`. Check the Keys tab and a match with a key at 390×844.
- [ ] **Step 8: Update the README, commit** "Put keys in play and open the Key Cabinet", **then stop** and ask the owner before release.
