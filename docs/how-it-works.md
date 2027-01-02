# How the code fits together

For coders. The story pieces are in `play/engine/story` (reads and checks the plain text files), `play/engine/visual` and `play/engine/pictures` (draw a scene), and `play/engine/coordination` (plays the lines and keeps the picture matching the words). `play/engine/street` holds the screens, the phone and the game loop.

## Rules: test and build

```sh
cd rules
blood test
blood build --target wasm32-unknown-unknown --emit cdylib --release -o ../play/engine/life/life-rules.wasm
```

The graphics rules in `graphics-rules/` are a second small program: which pictures a device gets, when that may change, and nothing else. They are built with Blood 0.0.30:

```sh
cd graphics-rules
sh build.sh                      # blood test, then play/engine/graphics/graphics-rules.wasm
node ../tools/test-graphics.js   # the same rules in the page
```

Economy numbers (rent, prices, pay, family bonus, daily rewards) are settings in `play/settings/game-settings.json`. An admin changes them in the portal; none are fixed in the code.

## How state works

- **Money and needs belong to the rules.** A life starts from a seed. Every action the player takes is added to a log of `[op, a, b]` steps, and the Blood rules in `play/engine/life/life-rules.wasm` decide what each step does. Replaying the same seed and log through the same rules always gives the same life, so a server can check any claim by replaying it. The page never changes money itself.
- **Screens belong to one UI store.** `ui` in `play/engine/street/street.js` holds the screen (title, maker, lot, yin, story, game), the lottery step, the story chapter and route, the open sheet and the phone. `setUI()` changes it and `renderScreens()` shows the one right screen, so Back, reload and Continue land in the right place.
- **What is saved on the device.** The keys are `liz.save.v2` (seed, look, settings, action log), `liz.onboard.v1` (where you are in onboarding or the story), `liz.pref.v1` (light graphics, the one-time family roll, whether the full story is open), `liz.storyday`, `liz.seen` and `liz.choices.v1` (the choices you made in scenes). They go to the first storage that works: localStorage, then IndexedDB. When the page runs inside a Claude preview, the save goes to that preview's private storage. If nothing works, the game still plays and the title says progress can't be saved.
- **Versions and migration.** Each saved key carries its version in its name (`.v2`, `.v1`), and the save itself records `v`. A new format will get a new key with a step that reads the old key once and rebuilds it by replaying its log; that step isn't needed yet, since only one format exists. A save the game can't read is never trusted, and the player is told to start a new life.
- **Continue, New life and Start fresh.** When a save exists, the title offers Continue (back to exactly where you were) and New life. Start fresh (testing) clears the save, the onboarding step, the family roll and story progress on this device.
- **Scale.** The game is static files (HTML, JS, WASM, models, photos) served from Cloudflare's edge, so any number of players costs the same as one. No player data is stored on a server. The live game runs one small server, `worker/`. It keeps totals of play, and [analytics.md](analytics.md) says exactly what is sent. It also fetches two public lists, homes and businesses, for the real things in daily life. The page of numbers opens only with a password, `NUMBERS_KEY`, which is set as a secret in Cloudflare and never written in a file. The game runs without it. Only the free adverts touch the database (Cloudflare D1), through `server/worker.js`, with rate limits and an AI check before an advert goes live.
