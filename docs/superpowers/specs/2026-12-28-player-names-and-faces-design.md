# YumYum: player names and faces

**Status:** Approved 28 December 2026.

## Intent

Players have their own name and a face they build themselves, shown live during a match. The assumed reason is to make a match feel like the player's own and to let friends tell who's who.

**Goals**
- A player can be recognised on the map, the leaderboard and the results.
- Making a face is quick and fun.

**Not included:** photo uploads, accounts, online profiles, and face parts to earn or buy.

**It fails if** faces are unreadable on a phone's leaderboard, a turf can no longer be matched to its owner, or existing saves or ghost codes stop working.

**Constraints:** offline, no runtime dependencies, art drawn in code, and identical match results whatever name or face is used.

## Approaches

| Approach | Trade-off |
|---|---|
| **Build your own face (chosen by the owner)** | Most personal. Most art, and needs its own screen. |
| Ready-made set of 12 characters | Bold and simple, but players can match. |
| Critter portraits | Almost no new art, but a portrait could differ from the critter being played. |

The owner also chose a separate picture over using the critter being played.

## 1. The face maker

![Preview](2026-12-28-player-names-and-faces-preview.png)

- The main menu shows the player's face and name under the critter. Tapping either opens the face maker. The critter's own name stays on its picker.
- It has a large live preview, a name box, and tabs for Face, Eyes, Mouth, Hair and Colours.
- Options: 5 face shapes, 6 eyes, 6 mouths and 8 hairstyles (one is no hair). Colours: 9 skin, 8 hair and 8 background.
- Everything is free from the start. "Surprise me" picks a random face.
- Changes save as they are made. New and existing players start with a random face.
- Skin and background tones that match get a visible edge, so a mint face on mint still stands out.

## 2. Names

- Up to 12 characters, in any language. Extra spaces and invisible characters are removed.
- A blank name falls back to the critter's name, as today.
- If two players have the same name, the second gets " 2".
- Names are always shown as plain text, never as page code.

## 3. In a match

- **Map:** every critter's name tag has a small face beside it. The player now has a tag too.
- **Leaderboard:** a small face replaces the coloured dot. Its ring is the turf colour, so faces still match land. A small crown marks the crown holder.
- **Live:** order, faces and crown follow the match, five times a second as now.
- **Results:** show the player's face. In two-player results, show both faces.
- **Bots:** each bot name always has the same face, worked out from the name. This must not use the match's random numbers, which would change matches and break ghosts.

## 4. Two players and ghosts

- **One screen:** player 2 also has a name and face, set from the two-player screen and remembered. Blank names show as "Player 1" and "Player 2". Results say "Joe wins!".
- **Two phones:** names and faces are swapped on connecting. If one phone has an older version, the match still works, with a critter name and a face worked out from it.
- **Ghosts:** new codes carry the name and face in a new version, `YUM.5`. `YUM.3` and `YUM.4` codes still work, with a face worked out from the name. `YUM.1` and `YUM.2` stay unsupported. A phone that hasn't updated can't read `YUM.5`.

## 5. Saves

- Name and face for both players are new fields with safe defaults, included in backups.
- A face is stored as a short code. An invalid part falls back to the first option.

## Testing

- **Rules:** name clean-up, damaged face codes, old saves, bot faces, and identical matches with different names and faces.
- **Ghosts:** `YUM.3`, `YUM.4` and `YUM.5` codes, including "Zoë" and non-Latin names, and altered codes.
- **Browser:** make a face, reload, play, and check the map, leaderboard and results. Check two-player and phone-sized screens.

## Left to the builder

File structure, final artwork details, exact sizes, and caching faces so matches stay smooth.
