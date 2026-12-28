# YumYum: Paper.io 2 mechanics and keys

**Status:** Approved 27 December 2026.

## Intent

Recreate the Paper.io 2 mechanics the owner asked for: a speed boost for uninterrupted travel, knockouts that win land, and avatars and cosmetics to earn. Keys then add a reason to take risks during a match.

**Goals**
- Matches have more momentum and bigger swings.
- Players always have a visible next thing to earn.

**Not included**
- The RPG tournament, special abilities and money on the map. These are on hold.
- Payments, ads and random chests.
- Keys or outfits that change how a critter performs.

**It fails if** one bot routinely runs away with the match, the boost feels uncontrollable on a phone, or existing progress is lost.

**Constraints:** offline, no runtime dependencies, art drawn in code, and identical results whenever a match is replayed from the same seed and steering.

## Approaches

| Approach | Trade-off |
|---|---|
| **Add to the existing modes (chosen)** | Every mode benefits. Old ghost codes stop working once. |
| Separate "Paper" mode | Old codes keep working, but the game splits in two and current modes miss out. |

For keys:

| Approach | Trade-off |
|---|---|
| **Choose from a Key Cabinet (chosen)** | Players see every reward and price and save up for a favourite. Less surprise. |
| Three keys open a mystery chest | More surprise, but adds duplicates and luck, and conflicts with "no random chests". |

## Research

- Paper.io 2's release notes describe speed that builds along the map edge, a boosted launch from it, and sparks that change colour. No numbers are published.
- Sources conflict on a loser's land and lean towards it going neutral. The owner chose to give it to the winner; section 1 says how much.
- Paper.io 2 ties many skins to single-match feats. Its notes also mention bonus chests that unlock characters.
- No source was found for map keys in Paper.io 2. Section 4 is an original design.

## 1. Knockouts win land

- Cutting a ribbon or winning a head-on bump gives the winner the half of the loser's turf nearest to them. The other half goes neutral.
- Turf goes neutral after a self-hit, an exact head-on tie or a knockout by the shrinking wall.
- Turf also goes neutral if the winner is knocked out in the same tick. Collect all of a tick's knockouts before moving any land, so order never matters.
- If the winner is standing on land they just won, their open loop closes in that same tick.
- The won turf flashes in the winner's colour. The player's message shows the gain: "Booped! +6.2% land".
- The 250-point bonus stays. Applies to humans and bots in every mode.

**Balance check:** run the same 60 seeded bot-only Classic matches for 120 seconds, across all leagues, with the old and new rules. If the leader's average share rises by more than half, transfer only the half of the turf nearest the winner and tell the owner.

**Result:** giving all the land raised the leader's average share from 13.5% to 33.3% (2.46 times), so the half rule applies. It gives 18.3% (1.35 times). Rerun with `node scripts/balance.mjs`.

## 2. Edge speed boost

- "On the edge" means within 70 px of the closest a head can get to the wall. Leaving for under 0.5 s doesn't count as an interruption.
- After 0.4 s on the edge, boost climbs from 0 to full over 1.2 s. Full boost is 40% above the mode's speed.
- Off the edge, boost fades from full to 0 over 2 s. Returning before it reaches 0 resumes climbing at once.
- A knockout resets it. Turning, or closing a loop, does not.
- Turning rate is unchanged, so turns are about 40% wider at full boost.
- Riding the edge inside your own turf counts. Bots follow the same rule but don't seek out the edge.
- In Shrinking Zone, the edge is the current wall.
- Sparks go from blue to yellow to pink, starting as soon as you touch the edge, and "Edge boost!" pops up. With reduced motion on, show a steady glow instead.

## 3. Outfits and the Style tab

Outfits are headwear that fits any critter. The crown replaces an outfit while it is held.

| Outfit | Feat, in one match from the main menu |
|---|---|
| Acorn Cap | Finish with 10% of the map |
| Flower Crown | Finish with 25% |
| Explorer Hat | Finish with 50% |
| Ninja Headband | Boop 5 critters |
| Viking Helmet | Boop 10 critters |
| Jester Hat | Boop the crown holder |
| Racing Goggles | Spend 10 seconds at full boost |
| Star Antenna | Claim 20% in one loop |

- "Finish" uses the percentage on the results screen, including after a knockout.
- The Style tab gains a large live preview of the current look.
- Locked outfits show their feat and best attempt ("7 of 10"). Locked colours, patterns, ribbons and bursts show which critter brings them.
- Outfits are local for now: a friend on another phone sees the critter without its outfit.

## 4. Keys

**Finding them**
- Keys appear only in solo matches started from the main menu.
- The first appears 20 s in. Another appears 45 s after each one is won, up to three per match. Blitz has one, 10 s in.
- A key lands at least 600 px from the player and outside their turf, on neutral ground where possible. If no spot qualifies, try again each second.
- A message says "A key has appeared!" and a gold dot marks it on the minimap.

**Winning them**
- **Claim the ground a key sits on and it's yours.** Touching it isn't enough: close a loop around it.
- If a bot claims that ground first, the key stays there. Take that turf or knock out the bot to win it.
- Bots don't seek or collect keys.
- If the shrinking wall reaches a key, it moves to a new spot.
- Won keys are kept after a knockout and banked with the match's other rewards.

**Spending them**

A new Keys tab in the Sticker Book holds the Key Cabinet. Everything is visible from the start.

    Sticker Book    Critters  Style  Arenas  Badges  [Keys]
    You have 4 keys

    Comet ribbon       3 keys   [Unlock]
    Firework burst     4 keys   [Unlock]
    Lantern Mouse      5 keys   1 more to go
    Wizard Hat         6 keys   2 more to go
    Moonlit Garden     8 keys   4 more to go
    Phoenix           14 keys  10 more to go

- These are one ribbon, one burst, two critters, one outfit and one arena, available only with keys.
- Together they cost 40 keys, or 20 to 40 matches at one or two keys each.
- Once all six are owned, each new key becomes 25 Ink.

## 5. Map size and players

Added at the owner's request, because some games last too long.

- The main menu has two buttons under the modes: **Map** (Small, Medium, Large) and **Players** (Auto, 4, 7, 10, 13, counting the player). Tap to step through. Both are remembered.
- Small is half the old width and Medium three quarters, so they hold about a quarter and a half of the ground. Large is the original map. Giant Arena keeps its own size.
- **New default: Medium and Auto.** Auto follows the league as before, with fewer critters on smaller maps so they aren't crowded.
- Chosen numbers keep the league's mix of easy and hard bots.
- Shrinking Zone ends sooner on smaller maps, because the wall has less ground to cross.
- Turf and full-clear rewards are 60% on Small and 80% on Medium. Boops pay the same everywhere.
- The first key distance scales with the map.
- Two-player and two-phone matches use the same choices.
- Ghost codes carry both, and move to version 4. Version 3 codes still work, because the rules didn't change.

## Effects on existing features

- **Saves:** new fields have safe defaults, so current progress carries over. Test with a save made before this change.
- **Ghosts:** challenge codes move to version 2. Old codes get a clear "made in an older version of YumYum" message. Old saved ghosts stay listed but can't be raced. Keys are kept out of the shared match simulation, so they need no further code change.
- **Two phones:** boost is sent to the second phone so movement stays smooth. If the phones run different versions, ask both players to update.

## Testing

- **Rules:** each knockout case, boost timings, feats, key placement and winning, prices, and old saves.
- **Replays:** ghosts must still match their original run, including runs with boost and won land.
- **Browser:** play a solo match, earn and wear an outfit, win and spend a key, and check phone-sized screens.

## Release order

1. Land and boost together, because both affect ghosts.
2. Outfits and the Style tab.
3. Keys and the Key Cabinet.

Each release can be played before the next begins.

## Left to the builder

File structure, exact artwork, sounds and spark details. All numbers here are starting points and should be easy to change in one place.
