# Enhancement: Battle on the main screen, and gentler bot respawns

Status: draft for the owner, 2026-12-31. Defaults are marked **(default)**.
Size: one coding session, about 250 to 400 lines of TypeScript with tests.
Checked against main at 6f471dc (Battle merged in PR #3 on 2026-12-30).

## Goal
1. Battle can be picked from the main menu from the very first launch, without scrolling to find it.
2. Knocked-out bots stop popping straight back. Arrivals follow Paper.io 2's rules: a fresh bot takes the empty place, one at a time, and only somewhere well away from every turf, every ribbon and the player.

## What happens today (main at 6f471dc)
| Thing | Now | Where |
| --- | --- | --- |
| Battle on the menu | Sixth and last chip in a sideways-scrolling row, locked until Slate League (400 trophies) | `MODES.battle.league`, `menuScreen` in `src/render/screens.ts` |
| Bot rest after a knock-out | 2 to 4 s (random), 3 s in Battle, each bot on its own timer, so several can come back at once | `eliminate()` in `src/game/engine.ts` |
| Who comes back | The same bot, same name and look | `spawn()` |
| Where it comes back | Best of 60 random spots: centre and 8 points 90 px out unowned, as far as possible from the nearest critter, at least 480 px times map scale from a person (240 px on a Small map, about one second of travel) | `spawn()`, `MIN_BOT_SPAWN_DIST_FROM_PLAYER` |
| Ribbons | Not checked: a bot can land right beside the player's open ribbon | `spawn()` |
| Start size and shield | 90 px disc, 1.2 s shield | `SPAWN_BASE_RADIUS`, `SPAWN_SHIELD_SEC` |

Live site, 2026-12-31: a fresh browser showed only five mode chips and no Battle chip, though main has Battle. The Pages deploy runs `npm test` before building, so the Battle deploy may have failed, or the browser had an old cached copy. The coding session checks this first.

## Paper.io 2's rules (what we copy)
| Paper.io 2 rule | Source |
| --- | --- |
| A knocked-out bot is gone and its land disappears. A new bot is spawned in its place, and new bots keep arriving through the round. | Game Developer article |
| New bots never spawn inside your territory. | Game Developer article |
| The map is kept at a set number of bots (15). | Reconstruction config |
| A new bot starts on a small circle (radius 30, about a third of a second of travel at its speed of 90 per second). | Reconstruction config |
| A spawn spot must be outside all land, at least 3 start radii (90) from any land edge, and at least 30 + 60 x m from any trail, where m slides from 3 down to 1 as the player's share grows from 0% to 100%. | Reconstruction `getSpawnPosition` |
| Each round it tries three kinds of spot: one 12 to 16 start radii from the player, one in the middle third, one near the rim or anywhere. If no spot passes, nobody spawns that round. | Reconstruction `spawnBot` |
| A limited spawn mode lets one bot arrive, then waits 3 to 6 s (3000 ms x (1 + random)) before the next. | Reconstruction `spawnBot`, `spawnTimeout` |
| The player does not come back in a normal round: you start over. | Game Developer article |

The reconstruction is a community rebuild of the web game's code, not an official document. Its numbers come from the original game's config. It has the limited spawn mode switched off by default, so the 3 to 6 s door is a rule the game has, not proof that every version uses it.

## Mapping to YumYum
Paper.io 2 distances are turned into seconds of travel at its speed (90 per second), then into YumYum pixels at Classic speed (210 px per second). One Paper.io 2 unit is about 2.33 YumYum px. In Blitz, multiply every distance by 275 / 210 (about 1.31) so the gaps stay the same in seconds.

### Respawn rules (rules version 2)
| # | Rule | YumYum value | From |
| --- | --- | --- | --- |
| R1 | Rest. A knocked-out bot's place stays empty for at least this long. | 5 s **(default)**, was 2 to 4 s (3 s in Battle) | YumYum floor for a young player. Paper.io 2's map takes about 3 times longer to cross, so the same door feels slower there. |
| R2 | Arrival door. One bot arrives at a time across the whole map. After any bot arrives, the next can't arrive for a random 3 to 6 s. | 3 to 6 s | Paper.io 2 limited spawn |
| R3 | A newcomer, not a comeback. The place is filled by a fresh bot: a new name, critter and colour not in use, kills and score at 0. | Every mode except Battle **(default)**. Battle keeps its same 4 critters because its results list them 1st to 4th. | Paper.io 2 |
| R4 | Clear of turf. No owned cell within this distance of the spot's centre. | 210 px (the 90 px disc plus a 120 px empty ring) | 3 start radii, 1 s of travel |
| R5 | Clear of ribbons. Every point of every ribbon at least this far away. | 70 + 140 x m px, m = 3 - 2 x (the largest person's turf share, 0 to 1): 490 px at 0%, 350 px at 50%, 210 px at 100% | 30 + 60 x m, same slide |
| R6 | Clear of people. At least this far from every person's head. | 840 px (4 s of travel), but never more than 0.75 x the current arena radius (600 px on a Small Classic map) | Paper.io 2's nearest deliberate spawn, 12 start radii |
| R7 | Left out: Paper.io 2's spawn near the player. | Not used **(default)** | That rule pulls a bot towards you every round, which is the "too soon" feeling. |
| R8 | No spot found. The bot waits for the next door. | Up to 60 tries per door, as now | Paper.io 2 skips the round |
| R9 | Battle safety net. If a Battle bot misses 3 doors in a row, it uses today's spot search so Battle gets back to 4. | 3 doors | YumYum |
| R10 | Unchanged: start disc 90 px (0.43 s of travel, close to Paper.io 2's 0.33 s), 1.2 s shield, bot count, the opening spawns at 0:00, the booper keeping 50% of the land, a person's own respawn (3 s in Battle, Keep going in Classic), and Sudden Death stopping all comebacks. | | |

What she should notice: a bot she boops stays gone for at least 5 s and usually 6 to 10 s, comes back as someone new, and never appears within 4 seconds' travel of her or beside her open ribbon.

### Battle on the main screen
| # | Change | Value |
| --- | --- | --- |
| M1 | Battle opens from the first launch. Existing saves get it the next time the game opens, because `checkUnlocks` runs at start. | `MODES.battle.league = 'paper'` |
| M2 | Battle is the second chip, after Classic, so it shows without scrolling at 320 px wide. | A `MENU_ORDER` list in `screens.ts`. `MODES` keeps its key order. |
| M3 | Blurb unchanged: "90 seconds of sneaky snacks." | |

At Paper League, Battle's 3 bots are all Easy ones (`botsForSeed` with the Paper mix), which suits a first try.

## Fits the game
- Bot respawn changes the simulation, so ghost codes YUM.3 to YUM.5 would replay differently. Add `respawn?: 1 | 2` to `EngineOptions`, default 2. `GhostPlayer` passes 1 for codes of version 3, 4 and 5, which keeps today's code path bit for bit. `encodeChallenge` writes version 6, and `decodeChallenge` accepts 6 with the same fields as 5.
- All new choices use the engine's `rng`, and all maths uses `dist`, `dcos`, `dsin` from `prng.ts`.
- New names come from the unused names in `BOT_NAMES`, new critters from the same pool of 17, new colours from the unused `PALETTE` colours, then shades, as the constructor does.
- Kill feed, board and results use the name at the moment of each event, so a newcomer never takes credit for the old bot's boops.
- Airplane mode and the network game use rules version 2. Bot count and timings don't need any new data on the wire beyond the new name, critter and colour, which a guest needs when a newcomer arrives.

## Files
1. `src/game/config.ts`: `RESPAWN_REST_SEC: 5`, `RESPAWN_DOOR_MIN_SEC: 3`, `RESPAWN_DOOR_MAX_SEC: 6`, `RESPAWN_TURF_GAP_PX: 210`, `RESPAWN_RIBBON_BASE_PX: 70`, `RESPAWN_RIBBON_STEP_PX: 140`, `RESPAWN_PERSON_GAP_PX: 840`, `RESPAWN_PERSON_GAP_MAX_R: 0.75`, `RESPAWN_BATTLE_FALLBACK_DOORS: 3`.
2. `src/game/engine.ts`: `respawn` option; door timer; rest; the spot rules R4 to R6 in `spawn()` when rules version 2; newcomer identity (R3) outside Battle; Battle fallback (R9); a `spawn` event carrying `fresh: true` for a newcomer.
3. `src/ghosts/replay.ts`: version 6 codes; `GhostPlayer` passes `respawn: 1` for versions 3 to 5.
4. `src/net/webrtcQr.ts`: send a newcomer's name, critter and colour to the guest.
5. `src/render/screens.ts`: `MENU_ORDER` with Battle second.
6. `src/game/engine.ts` `MODES.battle.league`: `'paper'`.
7. `src/app.ts`: a small "New friend: Pickle" style note in the kill feed when a newcomer arrives (optional, cosmetic).
8. `scripts/balance.mjs`: report the time from knock-out to arrival and the arrival distance from the player, per map size.
9. `README.md`: a short entry under "Rules the spec left open".
10. Tests: `tests/respawn.test.ts` (new), plus additions to `tests/battle.test.ts`, `tests/e2e.mjs`.

## Out of scope
Changing what happens to a knocked-out bot's land. Changing bot counts or bot skill. A person's own respawn. Paper.io 2's spawn near the player. Bot levels that rise as the player grows. Any new art, sounds or recordings. A separate big Battle button (see Decisions).

## Done means
- [ ] On a brand-new save the menu shows Battle as the second chip, unlocked, and Play starts a Battle.
- [ ] An older save at Paper League sees Battle unlocked after a reload.
- [ ] In every mode, no bot arrives less than 5 s after its knock-out, and no two bots arrive less than 3 s apart (opening spawns excepted).
- [ ] Every arrival in rules version 2 is at least 210 px from any turf, at least the R5 distance from every ribbon point, and at least the R6 distance from every person.
- [ ] Outside Battle, a newcomer has a name, critter and colour that no other critter on the map has.
- [ ] Battle always ends with 4 entries in its results, and still gets back to 4 critters before Sudden Death when there's room.
- [ ] Existing YUM.3 to YUM.5 ghost codes replay exactly as before; new codes are YUM.6 and replay exactly.
- [ ] 60 fps on a mid-range phone; the spot search stays under 1 ms per door.

## Tests
- Unit (`tests/respawn.test.ts`): rest and door timings with a fixed seed; at most one arrival per door; R4, R5 and R6 hold on every arrival over 200 seeded bot-only matches per mode and map size; R5's distance at 0%, 50% and 100% share; R6's cap on a Small map; a newcomer's name, critter and colour are unused; Battle keeps its 4 critters and uses the fallback after 3 doors; rules version 1 gives the same results as main today.
- Regression: all existing tests pass, including the ghost replay tests, with no changes to their expected values.
- Balance (`scripts/balance.mjs`), 300 matches per map size: report median and 10th-percentile seconds from knock-out to arrival (targets: median 6 to 10 s, 10th percentile at least 5 s) and median arrival distance from the player. Rerun the Battle targets from BATTLE_MODE.md (leader at Final Lap wins 45% to 75%).
- Browser (`tests/e2e.mjs`): new save shows Battle second and unlocked at 320 and 430 px; screenshot `menu-battle`.

## Decisions for the owner
1. Rest after a knock-out: 5 s (default), or longer?
2. Battle on the menu: second chip in the mode row (default), or a big Battle button next to Play?
3. Newcomers outside Battle (default), or keep the same bot coming back with today's name?

## Build prompt for a coding session
> Repo: joeking8787/yumyum. First check the live site at its GitHub Pages address: if the menu has no Battle chip, look at the latest "Deploy to GitHub Pages" run on main and report why it failed before anything else.
> Check out the branch `claude/battle-menu-respawn`, which holds this spec as `docs/BATTLE_MENU_RESPAWN.md`, and bring it up to date with main. Read the spec, `docs/BATTLE_MODE.md` and `README.md`. Build the spec exactly on that branch, keeping YUM.3 to YUM.5 ghost codes bit-identical through `respawn: 1`, and using only the engine's `rng` and the maths in `src/game/prng.ts` inside the engine.
> Run `npm ci && npm test && npm run build`, then `node tests/e2e.mjs` and `node scripts/balance.mjs`. "capture is fast enough" is a timing test that can fail on a busy machine; rerun it alone before treating it as real. Look at the `menu-battle` screenshot at 320 px.
> Open one PR into main with a Before/After description and the balance numbers (median and 10th-percentile seconds to arrival, per map size). Don't merge it: the owner merges.

## Sources
- Game Developer, "Paper.io 2: A Natural Difficulty Curve": https://www.gamedeveloper.com/design/paper-io-2-a-natural-difficulty-curve
- Community reconstruction of the Paper.io 2 web game (engine and default config): https://github.com/mnaoumov/paperio2
- Pocket Gamer, Paper.io 2 tips (trail and territory rules): https://www.pocketgamer.com/paper-io/paper-io-2-cheats-and-tips-everything-you-need-to-know-to-win
- YumYum main at 6f471dc: https://github.com/joeking8787/yumyum
