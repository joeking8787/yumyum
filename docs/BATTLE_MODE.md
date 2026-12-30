# Enhancement: Battle mode

Status: agreed by the owner on 2026-12-30 (own ribbon safe, a Use button, no drift)
Size: one or two coding sessions, about 600 to 900 lines of TypeScript with tests.
Checked against main at 7d9fff4.

## Goal
A fifth menu mode, **Battle**: a 90-second match for 4 critters on a smaller field. Snack parcels drop on the map, you carry one powerup and fire it with a Use button, and the last 30 seconds turn up the pressure with a Final Lap and then Sudden Death. Everything else plays like YumYum: draw a ribbon, loop home, claim what's inside.

## Depends on the Dec 29 hotfix
Merge the hotfix PR (`/mnt/project-files/yumyum/yumyum-hotfix.patch`: own ribbon safe for people, knock-out causes on the end screen, Avatar button) **before** starting this. This brief builds on its `{ by, how }` knock-out record and its "people can't be knocked out by their own ribbon" rule. Do not fold the hotfix into this branch: it is a separate fix the live game needs now.

## What the player does
- On the menu she picks **Battle** (opens at Slate League, like Blitz). Map size works as usual. The Players chip shows "4" and can't be changed.
- The match starts with her and 3 bots. A 1:30 clock counts down.
- From 8 seconds in, a snack parcel drops somewhere on the map every 6 to 10 seconds, with at most 3 on the map. She drives over one to pick it up. Its icon fills the Use button.
- She taps Use (or presses Space or E) to fire it. She can only carry one: driving over another parcel while holding one leaves it on the map.
- Crossing her own ribbon is always safe in Battle. Another critter crossing her ribbon, bumping heads while she's outside her turf and smaller, losing her last turf: those still knock her out.
- When knocked out, she comes back after 3 seconds on a fresh patch, as long as it isn't Sudden Death. Her held powerup is lost.
- **Final Lap** at 0:30: a "Final lap!" banner, the clock turns gold, a soft tick plays each second, and parcels now land only away from the leader.
- **Sudden Death** at 0:15: a "No more comebacks!" banner, the clock turns red. Anyone knocked out now is out for the match. If only one critter is left, it wins at once.
- At 0:00 the biggest turf wins. The results screen shows 1st to 4th with each critter's turf %, boops and what knocked them out.

## Rules
| Rule | Value (first guess, tune with `scripts/balance.mjs`) |
| --- | --- |
| Match length | 90 s |
| Field | 4 critters: the player and 3 bots from the league's usual mix, as `botsForSeed(seed, 'battle', 4, size)` gives |
| Own ribbon | Safe for **every** critter in Battle, bots too (Battle has no ghost codes, so the bot rule kept for YUM.5 replays doesn't apply) |
| Turf on a knock-out | YumYum's usual winning land: the booper keeps the nearest 50%, the rest is freed |
| Respawn | 3 s for people and bots until Sudden Death; none after |
| Parcels | First at 8 s, then every 6 to 10 s, max 3 on the map, at least 3 cells from the wall and 120 px from any critter, pickup when a head is within 28 px |
| Final Lap placement | Not on the leader's turf and at least 260 px (scaled with the map) from the leader |
| Held slot | 1 powerup; a new parcel can't be picked up while holding one |
| Win | 100% clear at any time; last one standing in Sudden Death; else most turf at 0:00, then most boops, then lower id |
| Keys | None in Battle this slice |
| Rewards | Ink and XP as other modes, by turf %, boops and a win |

### Powerups
| Name (papercraft) | From the Turf Rush brief | Effect | Lasts |
| --- | --- | --- | --- |
| Bubble | Phase Shield | Her ribbon can't be crossed and she can't lose a head bump. She can still cut others. A soft paper bubble ring around her | 3 s |
| Zoomy Snack | Overdrive (without the turf steal) | 45% faster, stacking with edge boost up to 1.8x base speed | 3.5 s |
| Jam Splat | Oil Slick | Drops 3 jam blobs (32 px) behind her, 40 px apart. A rival that touches one has its steering frozen for 0.5 s and moves 30% slower for 1.5 s. The dropper is immune to her own jam | Blobs last 8 s |

Each parcel is one of the three, chosen evenly by the powerup random stream.

### Bots
Bots pick up parcels when one is within 300 px and they are inside their turf or have a short ribbon. They fire Bubble when a rival is within 150 px of their ribbon, Zoomy Snack when they are outside with a ribbon longer than their cap and heading home, and Jam Splat when a rival is within 250 px behind them. Easy bots wait a random 0.5 to 1.5 s before firing.

## Mobile and desktop controls
- **Use button:** round, 88 px, bottom-right, 20 px plus the safe-area inset from the edges. Empty: a dim dashed paper outline. Holding: the powerup's icon with a gentle bob. Pressed: a squash and a pop sound.
- Steering is unchanged (floating joystick or drag). A touch that starts on the Use button never starts the joystick, and a joystick touch that slides over the button never fires it.
- Desktop: Space or E fires. The button is also clickable with the mouse.
- A press is applied on the next 10 Hz steering sample (every 6 ticks), the same clock as steering. That keeps a future Battle ghost code (YUM.6) possible without changing the engine again.
- Battle is not offered in Two players, one screen or Airplane mode in this slice, so the split-screen layout doesn't need a second button.

## Fits the game
- Reuses the engine, grid, capture, cuts, spawns, bots, edge boost, clock, HUD board and results screen.
- Powerups change the simulation, so they live **inside** the engine (unlike keys, which only watch it). They use their own random stream seeded from `seed ^ 0x42415454`, and nothing they do runs in other modes. Classic, Blitz, Giant Arena, Shrinking Zone and Crown Hunt must stay bit-identical, which the existing ghost tests check.
- All new maths uses `dsin`, `dcos`, `datan2` and `dist` from `prng.ts`, never `Math.sin` or `Math.pow`.
- Names, icons and sounds are papercraft: paper parcels with a ribbon bow, a bubble of tissue paper, a jam blob with a shine. Sounds are built from the synth helpers in `audio/sfx.ts` (thump, tone, paper, pop), no new recordings.

## Files
1. `src/game/types.ts`: add `'battle'` to `GameModeId`; add `held`, `bubbleSec`, `zoomSec`, `jamFrozenSec`, `jamSlowSec` to `Entity`.
2. `src/game/config.ts`: a `BATTLE_*` block with every number in the tables above.
3. `src/game/powerups.ts`, new: parcel spawner, pickup, the three effects, jam blobs, Final Lap placement. Pure engine-side, deterministic.
4. `src/game/engine.ts`: `MODES.battle` (`limit: 90`, `league: 'slate'`, Classic radius and speed); `use(id)` that queues a press; effects in `speedOf` and steering; Bubble in `resolveCuts`; own ribbon safe for all in Battle; respawn rules and Sudden Death; last-one-standing win; placing with tie-breaks; new events (`parcel`, `pickup`, `use`, `finalLap`, `suddenDeath`).
5. `src/game/ai.ts`: bot pickup and firing rules, using only the engine's random numbers.
6. `src/ghosts/replay.ts`: `decodeChallenge` rejects `mode === 'battle'`. `encodeChallenge` is never called for Battle.
7. `src/app.ts`: start Battle with 4 players and `humanRespawn` until Sudden Death; no KeyHunt; feed Use presses on the sample tick; hide "Share as a ghost" and "Keep going" on Battle results; Ink and XP as usual.
8. `src/input/controls.ts`: Space and E as Use; ignore pointers that start on the Use button.
9. `src/render/hud.ts` and `src/style.css`: the Use button, Final Lap and Sudden Death banners, gold and red clock.
10. `src/render/renderer.ts`: parcels, jam blobs, bubble ring, Zoomy Snack speed lines.
11. `src/render/screens.ts`: menu Players chip fixed at 4 for Battle; results with places 1st to 4th.
12. `src/audio/sfx.ts`: pickup, bubble, zoom, jam, Final Lap and Sudden Death sounds.
13. `README.md`: a Battle entry under "Rules the spec left open".
14. `scripts/balance.mjs`: a Battle run.
15. Tests: `tests/battle.test.ts` (new), plus `tests/e2e.mjs` and `tests/audio.mjs` additions.

## Saving
Shape unchanged, version 2. `unlocks.modes` gains `'battle'` through the existing league rule in `meta/unlocks.ts`. Battle matches count towards games played, total boops, high scores, quests and Ink like other modes. No new settings.

## Out of scope
Drift physics, nitro and throttle. Perks and loadouts. EMP, Magnet Drone and Overdrive's turf steal. Elimination-only scoring. Tournament or cups. Interior obstacles, ice, boost lanes and jump pads. Battle ghost codes (YUM.6). Battle in Two players, one screen and Airplane mode. Keys in Battle. New art files or recordings.

## Done means
- [ ] Battle appears on the menu, locked until Slate League with the same note as other locked modes, and opens when the league is reached.
- [ ] A Battle match has exactly 4 critters and a 1:30 clock, on Small, Medium or Large maps.
- [ ] Parcels appear on the schedule above, never more than 3, and a critter holding a powerup can't take another.
- [ ] Each powerup does what its row says, for its time, and shows clearly on screen.
- [ ] The Use button is visible and tappable at 320, 360 and 430 px wide, in portrait and landscape, and never starts the joystick. Space and E work on desktop.
- [ ] Crossing your own ribbon never knocks anyone out in Battle.
- [ ] Final Lap at 0:30 and Sudden Death at 0:15 show their banners and sounds; no one respawns after 0:15; the last one standing wins at once.
- [ ] Results show 1st to 4th with turf %, boops and the knock-out cause, and no ghost share or Keep going.
- [ ] Other modes and existing YUM.3 to YUM.5 ghost codes replay exactly as before. A code naming `battle` is rejected.
- [ ] Works offline; 60 fps on a mid-range phone with 4 critters, 3 parcels and 9 jam blobs.

## Tests
- Unit (`tests/battle.test.ts`): parcel times and spots are the same for the same seed; at most 3; spawn gaps; Final Lap spots avoid the leader; pickup radius and one-held rule; Bubble blocks a cut and a head bump; Zoomy Snack speed and stacking cap; Jam freezes and slows a rival but not its dropper; own ribbon safe for bots and people in Battle only; Sudden Death stops respawns; last one standing wins; time-up placing and both tie-breaks; a Use press lands on the next sample tick; `decodeChallenge` rejects Battle.
- Regression: all existing tests pass, including the ghost replay tests, with no changes to their expected values.
- Balance (`scripts/balance.mjs`): 300 bot-only Battle matches per map size. Targets: no one powerup is the winner's last-used powerup in more than 60% of matches; the leader at Final Lap wins between 45% and 75% of matches, so comebacks happen but turf still matters.
- Browser (`tests/e2e.mjs`): open Battle, check the Use button at 320 and 360 px, pick up a parcel with a scripted match, fire it with Space, and reach the results screen. Screenshots: `battle-hud`, `battle-hud-small`, `battle-results`.
- Audio (`tests/audio.mjs`): the six new sounds render and stay within the existing level checks.

## Build prompt for a coding session
> Repo: joeking8787/yumyum. First check that the Dec 29 hotfix (own ribbon safe for people, knock-out causes, Avatar button) is merged into main. If it isn't, stop and say so.
> Read `docs/BATTLE_MODE.md` (copy this file there in your branch) and `README.md`. Branch from main as `claude/battle-mode`. Build Battle mode exactly as the brief says, keeping other modes bit-identical and using only the deterministic maths in `src/game/prng.ts` inside the engine.
> Run `npm ci && npm test && npm run build`, then `node tests/e2e.mjs`, `node tests/audio.mjs` and `node scripts/balance.mjs`. "capture is fast enough" is a timing test that can fail on a busy machine; rerun it alone before treating it as real. Look at the `battle-hud` and `battle-hud-small` screenshots and check the Use button fits and doesn't cover the minimap or board.
> Open one PR into main with a Before/After description and the balance numbers. Don't merge it: the owner merges.
