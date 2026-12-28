# YumYum: papercraft sounds

**Status:** Approved 28 December 2026.

**Intent:** Make every action feel tactile and satisfying, in the spirit of Paper.io 2, using only original sounds.

**Not included:** Audio copied from Paper.io 2 (it belongs to Voodoo), sound files, music, or new settings.

**Constraints:** Synthesised in code, offline, no effect on match results. The Sound setting silences everything.

## Approaches

| Approach | Trade-off |
|---|---|
| **Original sounds made in code (chosen)** | No files, and sounds react to play. Less realistic than recordings. |
| CC0 recordings | More realistic, but adds files, caching and licence checks. |

## Sounds

| Action | Sound |
|---|---|
| Leaving turf | Soft paper peel |
| Drawing a ribbon | Very quiet paper glide until home |
| Capturing | Paper snap, then soft pops: more and deeper for bigger loops |
| Capturing again within 6 seconds | The pops start one note higher, up to 7 |
| Booping a critter | A tiny voice says "Yum yum!" over a pop; just a quiet pop when it is someone else's |
| Getting booped | Soft crumple and a falling "bwomp" |
| Edge boost | Airy whoosh that rises with speed |
| Crown | Marimba-style chimes |
| Victory | A four-part choir sings "Hallelujah!" to Handel's tune (public domain) |
| Buttons, coins, countdown | Bubble tap, clink, wooden tick |

Every hit has a short thump for punch, and a soft ceiling stops loud moments clipping. Repeated sounds vary slightly in pitch. Pausing silences the glide and whoosh, and resuming does not replay the peel.

## Checks

Unit tests cover the capture notes. `tests/audio.mjs` renders every sound in Chromium and checks that each is audible, ends and does not clip. How they feel needs a person's ears.
