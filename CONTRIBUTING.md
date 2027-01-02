# Contributing to Life in Zambia

Zambia's story belongs to everyone who lived it. Writers, teachers, historians, speakers of every Zambian language, 3D artists and coders are all welcome. Most contributions are one plain text file, and you don't need to know the engine.

## Pick your way in

- **I only have a phone.** Open [Add to the game](https://lifeinzambia.com/add.html). It asks a few questions, draws the picture as you type, tells you what to fix, and lets you play it. At the end it opens a form here with your words filled in. You need a free GitHub account to send the form. Without one, save your work as a file and ask someone with an account to send it.
- **My grandmother has a story.** Use the same page. Write it the way she tells it, with made-up names. Or open the [Add your story](../../issues/new/choose) form, and a volunteer turns your words into a scene with you.
- **A fact is wrong, or I have a better source.** Open the [Report a wrong fact](../../issues/new/choose) form. These come first.
- **I use ChatGPT, Claude or another AI.** On [the same page](https://lifeinzambia.com/add.html), press **Copy the guide for my AI**, paste it to your AI and tell it the story. Paste its answer back to see it and check it.
- **I speak a Zambian language.** Choose the language there and translate one line at a time. Read [Languages](#languages).
- **I make 3D characters or things.** Read [3D characters](#3d-characters).
- **I work with files.** Read [Make a pack](#make-a-pack).
- **I code.** Read [For coders](#for-coders).

## The rules in one minute

The full list is in [docs/content-rules.md](docs/content-rules.md).

- **A source for every fact.** A date, a number, an event or anything about a real person needs a published source that a reader can open. A fact goes on screen once two independent sources agree. Family memories don't need a source, but they can't contradict the record.
- **Each side, fairly.** Where people disagree, show each view with its source, and the government's own position where there is one. The game never says who is right.
- **No campaigning.** Nothing that asks people to vote, sign, join or share for a party, a politician or a law.
- **No invented words for real people.** They appear only through sourced facts. Made-up people do the talking.
- **Made-up names for private people.** No phone numbers, addresses, ID numbers, or photos of people who haven't agreed.
- **Your own words and work.** No copied articles, no song lyrics, and no pictures you aren't free to share.
- **Fit for a child.** Hard history is told honestly and gently.

## How a contribution gets in

1. You open a form, or you fork this repository and open a pull request. Anyone can do either, and you don't need to ask first.
2. The checks run by themselves and say in plain English what to fix.
3. A maintainer reads it. For now that's Francis Miyoba, who started the game. Anything about history is checked against its sources. Anything political needs a second reader.
4. Only Francis can accept a change into the game. It goes in, or you get a reason and can try again.

By sending a contribution you agree to share it under this project's [MIT licence](LICENSE), and you confirm it's yours to share. A pack or a 3D model may use CC0, CC BY 4.0 or CC BY-SA 4.0 instead, if it says which. Everything on GitHub is public, including your username, so choose one you're happy for people to see.

## Make a pack

A pack is one small folder that adds one thing: a story, a person, a place, a thing, a sound or a language. You write plain words in text files. You never touch the game's code, and the game finds your pack by itself.

**[The one-page guide](play/packs/README.md)** shows every kind, and each folder in `play/packs/` is a working example to copy.

```
node tools/new-pack.js story "My story"
node tools/check-packs.js my-story
python3 -m http.server 8000 --directory play
```

Open http://localhost:8000/?pack=my-story to play it. Then open a pull request from your fork with your folder, and GitHub runs the same checker. Here is [who reads it and who says yes](docs/how-packs-arrive-and-get-reviewed.md).

If somebody sent a pack as a message, save it as a text file and run `node tools/new-pack.js --from message.txt`.

## Write a chapter scene

For a new everyday story, make a pack instead: it's easier. This part is for the big history chapters.


A scene is a short play script in `play/content/chapters/`. Copy one that exists and change it.

```
chapter: independence          the chapter id from play/content/history/history-chapters.json
title: Independence night
place: ground                  a place id from play/content/places/places.txt
year: 1964
time: 23:40
crowd: 40 celebrating          how many people, and what they are doing
cast: elder, uncle, you        characters from play/content/characters/, and "you" (the player)

> uncle walks to you                           a stage direction: someone moves
elder (point): Look at this crowd. The stadium is full.
elder: Princess Mary reads a message from the Queen. [fact 4]
choose: Cheer -> cheered1964 | Keep quiet -> quiet1964
@cheered1964 uncle (laugh): Your voice is gone already!
```

- **Lines:** `who (gesture): words`. Gestures: talk, wave, point, cheer, laugh, sit, idle, shrug.
- **Plain English:** write the words in simple English, with no greetings or words from Zambian languages, and let people say "uncle" or "my friend", not a made-up name: a voice reads every line aloud. Names that are the history itself (kwacha, Kuomboka, Chipolopolo, places, real people) stay. A Zambian language comes in as a language pack.
- **Stage directions:** `> who walks to someone`, `> who turns to someone`, `> everyone looks at someone`, `> crowd cheers`, `> who waves`, `> who sits`.
- **Facts:** every line that states history ends with `[fact N]`, the moment number in that chapter. Say nothing the fact doesn't support. To show the event itself on the picture, add `[see name]` after it; the events are drawn in `play/engine/pictures/moments.js`.
- **Choices:** `choose: option -> tag | option -> tag` (2 or 3). A line starting with `@tag` plays only if the player chose it, in this scene or any earlier one. Choices change the player's own life, never history.
- **Crowd moods:** celebrating, gathering, watching, queue, angry, busy, quiet.
- **The picture must match the words.** If a line says crowd or packed, set a crowd of 20 or more. If it says night, set a time after 19:00. The checker tells you if not, and the game checks again on screen.

## Moments play out on screen

Each chapter's moment cards (in `play/content/history/history-chapters.json`) start with a verb, and the scene acts it out while the text stays up: Watch, See, Look, Stand (the crowd goes quiet and watches, then cheers), Dance, Cheer, Sing, Join, Chant (the crowd dances), Ask, Hear, Learn, Find, Meet, Count, Listen (your guide talks to you), Read, Check (you read), Queue, Wait, Line (people form a queue), Vote, Walk, Go, Visit, Buy, Pay, Ride (you walk). Start a new moment with one of these verbs and it works with no code.

## Props

`tone: mourning` is for a funeral or a national loss: people stand still, and nobody cheers or dances in that scene, whatever the player taps.

`props: flagpole, stage, drums, radio, stall` puts things in the scene. Artists' own things work the same way: `props: mbaula, market-table` (each is a file in `play/content/props/`). Stage directions can use them: `> flag rises`, `> drums play`, `> radio plays`, `> crowd hushes`, `> crowd dances`.

## Add a character

Make `play/content/characters/your-role.character`:

```
name: Auntie Mwila
look: f1
made-up: yes
about: A shop clerk in 1961 who later runs the church choir.
```

The looks are listed in `play/assets/characters/looks.json`. Real people are never characters.

## Try it, check it, send it

1. Add your file name to `play/content/chapters/chapters.txt`.
2. Run `node tools/check-content.js`. Every problem comes with the file, the line and how to fix it.
3. Try it in the game: run a local server in `play/` and open `?scene=content/chapters/your-file.scene`.
4. Open a pull request from your fork. GitHub runs the same checks.

## Languages

Nothing in Lozi, Bemba, Nyanja, Tonga or any other Zambian language goes in until someone who speaks it has checked it.

- To translate, use [Add to the game](https://lifeinzambia.com/add.html) or make a language pack. Half finished is welcome. Players see a language only after a second speaker has read every line.
- To check someone else's lines, open an issue that says which language you speak and where you learned it.
- To correct a word, say what it should be and how you'd use it at home.
- Town and village speech can differ. Tell us which one yours is.

## 3D characters

The game needs people who look Zambian, in clothes that fit their time. You need Blender or any tool that saves a `.glb`.

- **Start here:** [docs/add-your-3d-model.md](docs/add-your-3d-model.md), about 5 minutes. Any standard skeleton works, and the game teaches your person to walk.
- **Full measurements and clothing by era:** [docs/character-pack-spec.md](docs/character-pack-spec.md).
- **Only work that may be shared as a file.** Many sites let you use a character or a movement in a finished game but not pass the file on, and this repository passes it on. So please don't send ready-made characters or movements from Mixamo, MetaHuman or a paid asset store. Your own body on a Mixamo skeleton, without its movements, is fine.
- **Made-up people only.** No real person's face.

## Names and folders

- Folders and files: lowercase words joined by hyphens.
- Scene files start with their year: `1991-the-hour-has-come.scene`.
- Character files are named by role: `elder.character`.
- Engine code lives in `play/engine/<piece>/<piece>.js`. Story text never goes in engine code.

## For coders

- Start with [docs/how-it-works.md](docs/how-it-works.md). Each engine file has a comment at the top saying what it does and does not do.
- The game has to work on a cheap Android phone with slow data. Keep the first load small, test at 360 pixels wide, and say in your pull request how you tested.
- No sign-up, no tracking, and no calls to other sites while playing.
- The source of `play/engine/world/world-sim.wasm` is missing for now, as the README says. Please don't send a changed copy of that file.
- After changing a chapter or a lesson, run `node tools/make-pages.js` to remake the plain history pages.
- Money, time and needs belong to the Blood rules in `rules/`. The page never changes money itself. Run `cd rules && blood test` if you change them. How the game is drawn on each device belongs to `graphics-rules/`: no other file decides it. Run `cd graphics-rules && sh build.sh` if you change that.
- Packs are read, loaded and checked in `play/engine/packs/`. A pack never holds code. `node tools/test-packs.js` runs their tests.
- For anything big, open an issue first so nobody wastes a weekend. [docs/VISION.md](docs/VISION.md) says what we're aiming for.
- Using an AI to write code is fine. Read it, run it and understand it before you send it, and say so in the pull request. AI agents read [AGENTS.md](AGENTS.md) first.
