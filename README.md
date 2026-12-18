# BOUNCER

Minimal mobile arcade game. Draw one line to bounce the ball upward.

## Run locally

Serve this folder with any static HTTP server and open `index.html` (for example, `python3 -m http.server 8765`). No build step is required.

## Progress and cosmetics

The first visit starts a three step tutorial: draw, tilt, bounce again. It continues directly into Infinite. Settings offers a replay option.

Infinite awards one shard every three scoring bounces, with additional collectible shards. From the fifth bounce without 40 units of cumulative camera rise, points and bounce shards pause and the combo resets. Climbing the remaining distance resumes scoring.

Swipe horizontally through Shop and Achievements, or scroll vertically through long map and city lists. Buying a skin requires pressing and releasing on its BUY button. Buying a sports ball also unlocks its matching line. Ball and line equipment are independent and cosmetic styles do not change physics.

`bounce_world_progress` in local storage keeps the existing World Tour fields and adds `shards`, `unlockedBallSkins`, `unlockedLineSkins`, `equippedBallSkin`, and `equippedLineSkin`. Missing fields are initialized safely for older saves. Tutorial completion uses `bouncer_tutorial_completed`.

The previous `bounce_ball_skin` color choice is migrated into the free Classic Color ball skins. Existing trail colors remain saved under `bounce_trail_skin`.

## Browser playtest

With Node.js, Playwright and Google Chrome available, run `node tests/playtest.cjs`. Set `PLAYWRIGHT_PATH` to the absolute path of the Playwright package if it is installed outside the project. Set `CHROME_CHANNEL=chromium` to use Playwright's installed Chromium.

The test serves local files inside an isolated browser context. It checks tutorial input, purchases, scrolling, retries, stage artwork, portal exits and score recovery. It does not use a player's saved game.
