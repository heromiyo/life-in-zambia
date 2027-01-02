# Life in Zambia

**The story of Zambia, from Cha-cha-cha in 1961 to New Year 2027, as a free game you can play on a phone.**

**[Play it at lifeinzambia.com](https://lifeinzambia.com)**. There is nothing to install and no sign-up.

[![Independence night in the game: the new flag goes up over a full stadium while people cheer and drums wait](play/history/pictures/1964-independence.jpg)](https://lifeinzambia.com)

You pick who you are and which family you're born into. Then Mr Mulenga, a retired teacher on your street, walks you through the days that made the country: independence night, the first kwacha, the mealie meal queues, the vote of 1991, the national team in 2012. In each one you are an ordinary Zambian living through it. In between, everyday life goes on: rent, work, school fees and the minibus.

We make it for a child in Shangombo with a small phone and slow data, and for the 22 million people of Zambia.

- **3D is on by default.** Laptops and strong phones get detailed people, and cheaper phones get simple ones that use little data. A phone that can't keep up gets the same story in flat pictures, and you can switch 3D off yourself.
- **A calm voice can read it to you.** It asks once if you'd rather read. A first play of ten chapters uses about 1.4 MB for the voice, and all 21 chapters use 3.2 MB.

## What we promise

- **Every fact has a source.** Tap it and see where it was published. Only facts backed by two sources reach the screen.
- **We are not political.** Where people disagree, the game shows each side with its source, and it never asks you to pick one.
- **Made-up people tell the story.** Real people appear only through sourced facts, never with invented words.
- **Nothing about you leaves your phone.** No sign-up, no tracking, and only pretend money.

## Help tell the story

You don't need to code. Pick what fits you:

| You are | What you can do | Start here |
|---|---|---|
| Someone with a story and a phone | Make it in the game, see it drawn and play it | [Add to the game](https://lifeinzambia.com/add.html) |
| Someone who would rather just tell it | Fill in the "Add your story" form, and a volunteer helps | [Open the form](../../issues/new/choose) |
| A teacher, historian or reader | Report a wrong fact, or add a better source | [Open the form](../../issues/new/choose) |
| A writer | Make a pack: one small folder of plain text | [play/packs](play/packs/README.md) |
| A speaker of Bemba, Nyanja, Tonga, Lozi or another language | Check or translate lines | [CONTRIBUTING.md](CONTRIBUTING.md#languages) |
| A 3D artist | Make a Zambian character | [docs/add-your-3d-model.md](docs/add-your-3d-model.md) |
| A coder | Fix a bug or make it faster | [CONTRIBUTING.md](CONTRIBUTING.md#for-coders) |

Please read the [content rules](docs/content-rules.md) and the [code of conduct](CODE_OF_CONDUCT.md) first. They are short.

Anyone can fork this repository and send a pull request. Only Francis, who started the game, can accept one.

## Run it on your computer

You need Git and Python 3. There is nothing to build.

```sh
git clone https://github.com/heromiyo/life-in-zambia.git
cd life-in-zambia/play
python3 -m http.server 8000
```

Then open http://localhost:8000. To try a scene you wrote, open http://localhost:8000/?scene=content/chapters/your-file.scene, press New life and pick a look.

The full download is about 30 MB, and 21 MB of that is the recorded voice. On slow or costly data, leave the voice out and download about 8 MB. The game still plays, and your computer's own voice reads the story if it has one:

```sh
git clone --depth 1 --filter=blob:none --no-checkout https://github.com/heromiyo/life-in-zambia.git
cd life-in-zambia
git sparse-checkout set --no-cone '/*' '!/play/assets/voice/'
git checkout
```

## Check your changes

These need [Node](https://nodejs.org) 18 or newer and no other installs. GitHub runs them on every pull request.

```sh
node tools/check-content.js      # every scene, character, place and era file, in plain English
node tools/test-content.js       # the story reader, the checker and crowd placement
node tools/test-story-road.js    # plays thousands of lives: no loop, no repeat, no dead end
node tools/test-pictures.js      # every place can be drawn
node tools/test-read-aloud.js    # the story read aloud
node tools/test-moments.js       # the moving pictures of each event
node tools/test-offline.js       # the game without a connection, and updates
node tools/test-graphics.js      # one graphics style on every screen, and the way down
node tools/test-stage.js         # every chapter drawn in 3D
node tools/test-walk.js          # the place you can walk in
node tools/test-players.js       # the public count of players
node tools/test-shares.js        # the moments a player can send to a friend
node tools/test-artist-models.js # 3D models and the movements they learn
node tools/check-packs.js        # every pack, in plain English
node tools/test-packs.js         # the pack reader and checker
node tools/check-lessons.js      # teacher lesson guides
node tools/test-submissions.js   # the story review system
node tools/test-steps.js         # the totals of where players stop
node tools/test-services.js      # the real homes and businesses in daily life
node tools/make-pages.js --check # the plain history pages match the game's facts
```

## Where things are

```
play/                     the whole game, as the browser loads it
  content/                what writers and historians edit
    chapters/             one .scene file for each chapter
    everyday/             small made-up moments between chapters
    characters/           one .character file for each made-up person
    places/  eras/        where and when a scene can happen
    lessons/              one guide for each chapter, for teachers
    history/              the cleared facts, with their sources
    worlds/               who stands where in a place you can walk in
    photos/               free photos, with credits
  packs/                  one folder for each thing people add, with examples
  add.html                the "Add to the game" page
  history/  questions/    plain pages made by tools/make-pages.js
  engine/                 the code: story, pictures, street, coordination, packs, lessons, 3D, walk
  assets/                 characters, street models, the recorded voice, fonts and icons
  settings/               game settings such as prices, rent and pay
rules/                    money, time and needs, written in Blood, with tests
graphics-rules/           how the game is drawn on each device, written in Blood, with tests
worker/                   the live game's small server: totals of play, and the lists of real homes and businesses
server/                   adverts and story review (not switched on)
research/                 every fact, its sources, and whether it is cleared to show
tools/                    checkers, tests and build scripts
docs/                     the vision, the content rules and the guides
```

Folders and files are lowercase words joined by hyphens. Scene files start with their year, like `1964-independence-night.scene`. Story text never goes in the engine, and code never goes in the content.

More detail: [docs/VISION.md](docs/VISION.md) for what the game is meant to be, and [docs/how-it-works.md](docs/how-it-works.md) for how the code fits together.

## One file is missing

`play/engine/world/world-sim.wasm` moves the crowds and fireworks in the 3D view. Its source, `sim/world.blood`, is not in this repository yet, so you can run that file but you can't rebuild or change it. We're looking for the source and will add it when we find it.

## Found a mistake?

- **A wrong or unfair fact:** use the [form](../../issues/new/choose). History comes before new features.
- **A security problem:** please don't open an issue. Follow [SECURITY.md](SECURITY.md).

## This is a game

The families and characters are made up, and the history comes from public sources. [LEGAL.md](LEGAL.md) says so in full.

## Licence

Our code, stories and art are under the [MIT licence](LICENSE): use them, change them and share them, and keep the licence note. Photos, 3D models, fonts and libraries made by other people keep their own licences, listed in [CREDITS.md](CREDITS.md).
