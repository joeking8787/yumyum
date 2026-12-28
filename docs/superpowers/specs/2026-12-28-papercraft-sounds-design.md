# YumYum: papercraft sounds

**Status:** Approved 28 December 2026.

**Intent:** Make every action feel tactile and satisfying, in the spirit of Paper.io 2, using original sounds and the owner's home-made voice recordings.

**Not included:** Audio copied from Paper.io 2 (it belongs to Voodoo), music, or new settings.

**Constraints:** Everything but the voices is synthesised in code. Works offline, no effect on match results. The Sound setting silences everything.

## Approaches

| Approach | Trade-off |
|---|---|
| **Original sounds made in code (chosen for everything but voices)** | No files, and sounds react to play. Less realistic than recordings. |
| Recordings (the owner's own, chosen for "Yum yum!", "Hallelujah!" and "Hey!") | More realistic, but adds files, caching. |

## Sounds

| Action | Sound |
|---|---|
| Leaving turf | Soft paper peel |
| Drawing a ribbon | Very quiet paper glide until home |
| Capturing | Paper snap, then soft pops: more and deeper for bigger loops |
| Capturing again within 6 seconds | The pops start one note higher, up to 7 |
| Booping a critter | A recorded voice says "Yum yum!" over a pop; just a quiet pop when it is someone else's |
| Getting booped | Soft crumple and a falling "bwomp" |
| Edge boost | A rising kick, then an airy whoosh that rises with speed |
| Crown | A recorded "Hey!" |
| Victory | A 7-second recorded "Hallelujah!" song that fades out if a new match starts |
| A voice that hasn't loaded | Marimba-style chimes |
| Buttons, coins, countdown | Bubble tap, clink, wooden tick |

Every hit except "Hey!" has a short thump for punch, and a soft ceiling stops loud moments clipping. Repeated sounds vary slightly in pitch. Pausing silences the glide and whoosh, and resuming does not replay the peel.

## Checks

Unit tests cover the capture notes. `tests/audio.mjs` renders every sound in Chromium and checks that each is audible, ends and does not clip. How they feel needs a person's ears.
