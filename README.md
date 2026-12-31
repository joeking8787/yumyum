# YumYum

An offline territory game in pastel papercraft. Steer a critter out of its turf, draw a ribbon, loop home, and everything inside is yours.

TypeScript, Vite and Canvas 2D. No runtime dependencies, no backend, and no image or sound files apart from the app icons and three home-made voice recordings ([credits](src/audio/voices/CREDITS.md)).

    npm install
    npm run dev       # play while editing
    npm run build     # type-check and build to dist/
    npm run preview   # serve dist/ with offline support
    npm test          # core, saves, ghosts and QR tests
    node tests/e2e.mjs        # plays the build in Chromium (needs Playwright)
    node tests/audio.mjs      # renders every sound and checks levels (needs Playwright)
    node scripts/balance.mjs  # simulates matches to check that winning land stays fair
    node scripts/icons.mjs    # redraws the app icons (needs Playwright)

Every push to `main` is tested, built and deployed to GitHub Pages by `.github/workflows/deploy.yml`.

To put it on a phone, open the site once, then choose Add to Home Screen. After that it needs no network. When a new version is out, a banner appears on the menu, or tap Force update in Settings to check for one and switch to it at once. The camera, offline mode and two-phone play all require HTTPS.

## Rules the spec left open

- **Swallowed home:** a critter whose last turf is taken is knocked out, and whoever closed the loop gets the credit. Otherwise nobody could reach 100%.
- **Own ribbon:** a person can cross their own ribbon without harm, so riding the edge and swinging back over it is safe. Bots still lose to their own ribbon, which keeps their play and old ghost codes the same.
- **Knock-outs:** the end screen says what happened: who crossed your ribbon, who you bumped heads with, who took your last turf, or the wall. When your ribbon is crossed off screen, the camera glides over to show where.
- **Winning land:** boop a critter and you keep the half of its turf nearest you. The rest is freed. Nobody gains land from a self-hit, an exact tie, the shrinking wall, or two critters booping each other at once.
- **Edge boost:** ride the arena's edge and you start to speed up in under half a second, to 40% faster after 1.6. Leave the edge and it fades over two seconds.
- **Last one standing:** in Shrinking Zone, one critter can own the whole arena before the clock runs out. That counts as a full clear.
- **Outfits:** headwear earned by a feat in one match from the main menu. It changes nothing but looks, and a friend on another phone sees the critter without it. The crown replaces it while worn.
- **Names and pictures:** tap Avatar on the menu, or your picture under the critter, to change either. A blank name uses the critter's, and namesakes in a two-player match get a " 2". Bots keep the same picture every match. Neither changes how a match plays.
- **Characters:** pictures are animals and food, separate from the critter on the map. Twelve unlock by level, and each has four items earned by finishing 2, 5, 10 and 20 matches with it as your picture. The list, levels and match counts are in `src/meta/characters.ts`; the art is in `src/render/faces.ts`. Ghost codes store a character's position, so add new ones at the end.
- **Keys:** a gold key appears 20 seconds into a match from the main menu, and again 45 seconds after each one is won, up to three. Blitz has one, at 10 seconds. Close a loop around it, or boop whoever holds that ground. They stay yours after a knock-out. Six rewards in the Sticker Book cost 40 keys in total, and after that each spare key is worth 25 Ink.
- **Battle:** 90 seconds, you and three bots. Snack parcels drop from 8 seconds in. Drive over one to carry it, then fire it with the Use button, Space or E. Bubble guards your ribbon and wins even head bumps for 3 seconds, Zoomy Snack makes you 45% faster for 3.5, and Jam Splat leaves three blobs that jam whoever touches them. A critter already stuck can't be jammed again until it wears off.
- **Battle knock-outs:** your own ribbon is safe for everyone, bots too. A knocked-out critter is back after 3 seconds, until Sudden Death at 0:15. From then nobody returns, not even someone already waiting, and the last one standing wins at once. Otherwise the biggest turf wins, then the most boops. Turf pays Ink on your best score, at the end or at any knock-out. Battle can't be shared as a ghost, and has no keys or Keep going. The numbers are the `BATTLE_` lines in `src/game/config.ts`.
- **Keep going:** a solo match allows two comebacks. Your best percentage counts, but the run no longer counts as zero-death and can't be shared as a ghost.
- **Map and players:** Small, Medium and Large are 50%, 75% and 100% of each mode's width. Giant Arena has its own size. Smaller maps pay less for turf and clears. Auto picks the number of players from the league and the map.
- **Winning a match:** a 100% clear, or first place when a timed mode ends.
- **Two players:** Classic lasts 3 minutes. A knocked-out player returns after 3 seconds, and if both are out together the match ends.
- **Rim cells:** heads stop 12 px from the wall, so cells beyond that are filled in when you enclose everything next to them.
- **Steering:** read ten times a second as one byte, live as well as in replays. That is what makes ghosts replay exactly.
- **Ghost codes:** the league is the last digit of the seed, so a code rebuilds the same bots. Current codes start `YUM.5` and carry the map size, number of players, and the player's name and picture. `YUM.4` codes still work without a picture. `YUM.3` codes do too, and use the full-size map. `YUM.1` and `YUM.2` came before the current rules, and can't be raced.
