# YumYum: collectable characters

**Status:** Approved 28 December 2026. Replaces the human faces in [player names and faces](2026-12-28-player-names-and-faces-design.md). Names, and where pictures appear, are unchanged.

## Intent

A player's picture is a cute animal or food character. New characters, and items made for each one, unlock as the player progresses.

**Not included:** playing as these characters on the map. The critter stays a separate choice. Buying characters or items.

**It fails if** a new player's choice feels empty, a picture can't be recognised on a phone's leaderboard, or old saves and ghost codes stop working.

![Preview](2026-12-28-collectable-characters-preview.png)

## Approaches

| Approach | Trade-off |
|---|---|
| **Pictures only (chosen by the owner)** | Critters and matches stay as they are. A picture can differ from the critter. |
| Playable characters too | One identity, but needs body, tail and trail art for each, and overlaps with the critters. |

## Rules

- **A picture** is a character, eyes, mouth, background and up to one item.
- **Characters** unlock by level. Cat, Bunny and Mochi are free. Bear 2, Toast 4, Frog 6, Puppy 8, Onigiri 10, Pig 12, Pancake 15, Penguin 18, Panda 22.
- **Items** belong to one character. The four unlock after 2, 5, 10 and 20 finished matches with that character as the player's picture. Every kind of match counts. In a one-screen match, both players' characters count.
- Eyes, mouths and backgrounds are free.
- Locked choices are shown, with what unlocks them. Unlocks are announced after a match.
- Player 2 on the same screen shares the collection.
- "Surprise me" uses only what is unlocked. Bots can have anything, which shows players what's to come.
- What's unlocked is worked out from the level and match counts, so it can't disagree with them. Match counts are the only new saved field.
- A picture is five characters of base 36, in the same place in ghost codes and phone messages. A picture this save hasn't unlocked falls back to an owned one.
