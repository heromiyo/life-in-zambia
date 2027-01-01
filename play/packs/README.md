# Packs: how to add something to Life in Zambia

A pack is one small folder that adds one thing to the game: a story, a person, a place, a thing, a sound or a language. You write plain words in text files. You never touch the game's own code, and the game finds your pack by itself.

Each folder in here is a working example. Copying one and changing the words is the fastest way to start.

## The folder

The folder's name is the pack's id: lowercase words joined by hyphens, like `the-canoe-to-school`.

| File | What it is | Limit |
|---|---|---|
| `pack.txt` | What the pack is and who made it. Every pack has one. | 4 KB |
| `still.webp` | A small picture, about 480 by 800. Every pack has one. The "Add to the game" page makes it for you. | 40 KB |
| the content | One more file, which depends on the kind (below). | |

`pack.txt` starts the same way for every pack:

```
kind: story
name: The canoe to school
about: The river is high, and a girl's homework has to stay dry.
credit: Any name you like, or Anonymous
licence: MIT
```

Add `in-play: no` to keep a pack out of players' games for now. You can still see it with `?pack=its-id`. The examples in this folder are set that way.

MIT is the game's own licence: anyone may use and change your work, and your credit stays with it. You can also choose CC0, CC BY 4.0 or CC BY-SA 4.0.

## A story (`kind: story`)

Put the story in `story.scene`. It reads like a play.

```
title: The canoe to school
place: river-landing
year: 1994
years: 1964-2026
time: 06:40
crowd: 4 quiet
cast: grandma-namasiku, cousin, you
props: dugout-canoe

> cousin walks to you
cousin (wave): Hurry! The river came up while we slept.
choose: 🧺 Carry them on your head -> carried | 🥣 Put them in Grandma's pot -> potted
@carried cousin (laugh): You look like a small, clever tree.
@potted grandma-namasiku (cheer): Dry! And I want that pot back before supper.
```

- **`years:`** is when this could have happened. The game plays it between two history chapters, in a year that fits.
- **`cast:`** is who is there. `you` is the player. Use people from the game, or from a character pack.
- **A line** is `who (gesture): words`. Gestures: talk, wave, point, cheer, laugh, sit, idle, shrug.
- **A stage direction** starts with `>`: `> cousin walks to you`, `> everyone looks at you`, `> crowd cheers`, `> cousin sits`.
- **A choice** gives two or three answers, each with a picture, then `->` and a short word. A line starting with `@word` is only said after that answer.
- **`crowd:`** is a number and a mood: celebrating, gathering, watching, queue, angry, busy, quiet.
- **`tone: mourning`** is for a loss. Nobody cheers in that story.
- Keep it to 16 lines or fewer, and each line under 110 letters.

**Is it about a true day?** Then add `sources.txt`, take out `years:`, and end each line about history with `[fact 1]`, `[fact 2]` and so on. Every fact needs two sources that don't belong to each other.

```
1: What is true, in your own words. | Who says so | https://their-page | Who else says so | https://their-page
```

## A person (`kind: character`)

Everything is in `pack.txt`, and the game draws them:

```
made-up: yes
years: 1964-2026
body: woman
look: f3
skin: dark brown
hair: short
headwrap: purple
top: light blue
skirt: purple
pattern: cream
```

- **skin:** deep brown, dark brown, brown, warm brown, light brown. **hair:** short, afro, bun.
- **Clothes:** top, shirt (under the top), tie, trousers or shorts or skirt, pattern, headwrap, number. **hat:** helmet, cap, hood.
- **Colours:** black, white, grey, red, orange, yellow, green, dark green, blue, light blue, navy, purple, pink, brown, light brown, cream, clay, copper, gold, thatch, sand, water, grass, iron. Or a code like `#c0392b`.
- **look:** the closest built-in person, for players who turn 3D on: m1 to m6, f1 to f4, v1, v2.
- **3D artists:** add `model.glb`, under 10,000 triangles and 1 MB. Any standard skeleton works (Mixamo, Rigify, Unreal, Unity, Godot, VRM), and the game teaches it to walk. Open `?character=your-pack` with 3D on, press **Save its picture**, and add that as `picture.webp`, because most phones play in pictures.

## A place or a thing (`kind: place`, `kind: prop`)

Draw it in `drawing.txt`, one shape on each line. Later lines sit in front.

```
hut    clay            at -1.7,0.8  size 1.5x1.35
water  water           at 0,0       size 14x0.55
sign   "SCHOOL" black  at 1.5,0.75  size 1x0.25
line   brown from -1,0 to -1,1.4 wide 0.1
```

- **`at left,up`** is where the shape's bottom middle stands. `0,0` is the ground in the middle. `1` is as tall as a person.
- **Shapes:** box, roof, round, line, tree, hut, water, grass, window, sign, canoe.
- People stand below 0, in front of a place. Keep water and walls above 0.
- A place also needs `near:` in `pack.txt`, the built-in place it is most like: home, market, rank, bank, unza, hospital, mall, ground, church, civic, library, airport, music, techhub, farm, school, kapiri.
- A thing can have `where:` (beside, behind or front, next to the people) and `years:` for when it was in use.
- **3D artists:** a thing can have `model.glb`, under 4,000 triangles and 300 KB. Open `?prop=your-pack` with 3D on to save its picture as `picture.webp`. With a picture, leave out the drawing and add `height:` in metres.

## A sound (`kind: sound`)

Add `sound.mp3`, under 150 KB (about 10 to 25 seconds). In `pack.txt`:

```
where: river-landing, home
years: 1961-2026
caption: Water and frogs
```

Players see the caption and tap it to listen. Nothing is downloaded until they tap. Use your own recording, and no songs, radio or TV.

## A language (`kind: language`)

Add `words.txt`, with the game's English on the left and your language on the right. `node tools/new-pack.js language "Ichibemba"` gives you every line to fill in, and a half-finished pack is welcome.

```
Play now =
Next: {} =
```

`{}` is a number the game fills in, so keep it. In `pack.txt`, add `code:`, `own-name:` and `checked-by-speaker: no`. Players only see a language after a second speaker has read it and that line says `yes`.

## The rules in short

- **People are made up.** Real people appear only through facts with sources, and are never given words they didn't say.
- **No sides.** The game never tells anyone what to think, or to vote, sign or share for anybody.
- **Fit for a child.** No insults about any tribe, faith or group. Hard things are told gently.
- **Nobody's private details.** No phone numbers, addresses, ID numbers, or pictures of people who haven't agreed.
- **Your own work.** No copied text, song words, brands, or red cross signs (the emblem is protected by law).
- **Words, pictures, sounds and models only.** A pack never has code in it.

## Check it and see it

```
node tools/new-pack.js story "The canoe to school"     starts a pack for you
node tools/check-packs.js the-canoe-to-school          says what to fix, in plain English
python3 -m http.server 8000 --directory play           then open http://localhost:8000/?pack=the-canoe-to-school
```

No computer? Open the game's "Add to the game" page on your phone. It asks you questions, shows the picture as you type, and checks it for you.

## Sending a pack as a message

A pack made of words can travel as one piece of text, so it can be pasted into a chat, an email or a GitHub form:

```
=== pack id: the-canoe-to-school ===
=== pack.txt ===
kind: story
...
=== story.scene ===
title: The canoe to school
...
```

`node tools/new-pack.js --from message.txt` turns it back into a folder.
