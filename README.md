# YumYum

An offline territory game in pastel papercraft. Steer a critter out of its turf, draw a ribbon, loop home, and everything inside is yours.

TypeScript, Vite and Canvas 2D. No runtime dependencies, no backend, and no image or sound files apart from the app icons.

    npm install
    npm run dev       # play while editing
    npm run build     # type-check and build to dist/
    npm run preview   # serve dist/ with offline support
    npm test          # core, saves, ghosts and QR tests
    node tests/e2e.mjs        # plays the build in Chromium (needs Playwright)
    node scripts/balance.mjs  # simulates matches to check that winning land stays fair
    node scripts/icons.mjs    # redraws the app icons (needs Playwright)

Every push to `main` is tested, built and deployed to GitHub Pages by `.github/workflows/deploy.yml`.

To put it on a phone, open the site once, then choose Add to Home Screen. After that it needs no network. The camera, offline mode and two-phone play all require HTTPS.

## Rules the spec left open

- **Swallowed home:** a critter whose last turf is taken is knocked out, and whoever closed the loop gets the credit. Otherwise nobody could reach 100%.
- **Winning land:** boop a critter and you keep the half of its turf nearest you. The rest is freed. Nobody gains land from a self-hit, an exact tie, the shrinking wall, or two critters booping each other at once.
- **Edge boost:** ride the arena's edge for a second and you start to speed up, to 30% faster after three. Leave the edge and it fades over two seconds.
- **Last one standing:** in Shrinking Zone, one critter can own the whole arena before the clock runs out. That counts as a full clear.
- **Outfits:** headwear earned by a feat in one match from the main menu. It changes nothing but looks, and a friend on another phone sees the critter without it. The crown replaces it while worn.
- **Names and faces:** tap your face on the menu to change either. A blank name uses the critter's, and namesakes in a two-player match get a " 2". Bots keep the same face every match. Neither changes how a match plays.
- **Keep going:** a solo match allows two comebacks. Your best percentage counts, but the run no longer counts as zero-death and can't be shared as a ghost.
- **Winning a match:** a 100% clear, or first place when a timed mode ends.
- **Two players:** Classic lasts 3 minutes. A knocked-out player returns after 3 seconds, and if both are out together the match ends.
- **Rim cells:** heads stop 12 px from the wall, so cells beyond that are filled in when you enclose everything next to them.
- **Steering:** read ten times a second as one byte, live as well as in replays. That is what makes ghosts replay exactly.
- **Ghost codes:** the league is the last digit of the seed, so a code rebuilds the same bots. Codes starting `YUM.2` came before faces and still race. Codes starting `YUM.1` came before winning land and the edge boost, and can't be raced.
