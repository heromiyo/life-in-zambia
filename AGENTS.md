# For AI agents

Before you change anything in this repository, read these, in this order:

1. [docs/VISION.md](docs/VISION.md): what the game is and the rules it keeps.
2. [CONTRIBUTING.md](CONTRIBUTING.md): the folder layout, naming rules, file formats and the checks to run.
3. [play/packs/README.md](play/packs/README.md): how to add a story, person, place, thing, sound or language without touching the engine.
4. [docs/content-rules.md](docs/content-rules.md): what may be said about history and living people.
5. [research/blood/blood-guide.md](research/blood/blood-guide.md): how the Blood rules and the live simulation are written and built. Only needed for work in `rules/` or `graphics-rules/`.

Rules that always hold:

- Only facts marked cleared in `research/` (two sources) may appear as history. Never invent a source, a quote, a date or a number.
- Politics shows each side with its source, and never asks the player to take one. Never invent words for a real person.
- The game keeps totals only: how many phones play, how far they get and where it is slow. Every word it may send is listed in [docs/analytics.md](docs/analytics.md). Never add a name, an id, anything typed or what somebody chose in the story. No sign-up, no personal data, pretend money only.
- Story text lives in `play/content/`, never in engine code. Engine code lives in `play/engine/`, never in content.
- Settings such as prices, rent and pay are in `play/settings/`, not numbers in code.
- Don't add a photo, model, sound or font unless its licence allows sharing, and add it to `CREDITS.md`.
- Never put keys, private messages or personal details in a file or a commit message.
- Run the checks listed in the README, and the rules tests (`cd rules && blood test`, or `cd graphics-rules && sh build.sh`) if you changed the rules, before you propose a change.
- A person reads and understands every change before it is merged. Say in the pull request which parts an AI wrote.
