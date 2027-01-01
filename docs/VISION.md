# What Life in Zambia is meant to be

Read this before you change how the game works. When a choice isn't covered here, pick what makes the game play better for a Zambian on a cheap phone.

## Who it is for

A child in Shangombo, and the 22 million people of Zambia. Most of them have a small phone, slow data and no laptop.

**The reader test, for every moment:** could a child in Shangombo follow this moment from the picture alone? If not, the picture is not finished.

- **Pictures first.** Every moment is drawn on a light 2D canvas that works on any phone. 3D is a switch for phones that can carry it.
- **A picture on every choice**, so a child can choose before reading the words.
- **One line at a time**, in big letters, with the source one tap away.
- **Languages:** nothing in Lozi, Bemba, Nyanja, Tonga or any other Zambian language is published until a speaker has checked it.
- **Free.** No sign-up, nothing about the player leaves their phone, and game money only.

## The story

- **Zambia's history is the spine:** the title, then Ba Mulenga, then the chapters in order, then midnight.
- **The frame:** Soweto Market, Lusaka, 23:52 on 31 December 2026. Ba Mulenga, a made-up retired teacher, hears you say the year was hard and walks you back through the street's history. It ends at midnight with "What do you want for Zambia in 2027?" and a picture to share.
- **The journey:** chapters from 1961 to 2026, on real dates and in real places. In each one the player is an ordinary Zambian living through it.
- **Sources:** every historical or political claim has a link the player can tap. Only cleared facts go on screen.
- **People:** made-up characters carry the emotion and the dialogue. Real people appear only through sourced facts, quotes and public events. They never get invented words, and they are shown only at a distance or as unnamed figures, with the text naming them.
- **We are not political.** The game tells what happened, gives each side and the government's own position where people disagree, and links the source. It never asks a player to take a side, and the picture a player shares never shows a political choice.
- **Recognition:** every chapter needs at least one "that's my street, that's my mother at the market" moment.
- **Tone:** everyday struggle told with warmth, humour, hope and faith. Power cuts and buying units, mealie meal prices, minibus seats, rent day, relatives asking for help, church, funerals, school fees, payday. No artist's lyrics, music, name or likeness.

## The player

- The player picks a character and rolls a family once. That character appears in every scene, in clothes that fit the time.
- Choices change the player's own life and street: work, home, money, who they help, respect, and neighbours who remember them. They carry into later years.
- Choices never change history. The checker refuses any choice that alters a historical fact.
- Time only moves forward. No chapter or screen loops back on itself, and a test plays thousands of lives and fails on any loop, repeat, step back in time or dead end.
- Between chapters, one or two everyday moments from `play/content/everyday/` are chosen from the ones whose years fit, each at most once in a life. They are marked as made up and claim no history.
- Money, prices, wages, rents, jobs, homes and buildings follow the sourced research for their year: the pound before the kwacha arrived in 1968, no mobile money before it existed in Zambia, and a radio or newspaper where a later year has a phone.

## What the player sees

- **Words and picture match.** When a line says the whole of Lusaka is out tonight, the street is full. When a moment says to watch, dance, ask, queue or vote, the scene does it while the text stays on screen.
- **Respect in mourning.** At a funeral or a national loss people stand still, and nobody cheers.
- **The street stays alive** while a player reads: people walking, a minibus passing, vendors calling. It calms in light graphics and stops when the tab is hidden.
- **Places fit their time.** Until 1980 the street has low brick shops with iron roofs and painted names. Glass shop fronts and minibuses come later. Talk that happens indoors plays inside a home.

## How it is built

Simple enough that a Zambian developer understands it from the folder tree alone.

- **Story** is data only: chapters, lines, who speaks, choices, cast, place, year, time, mood, crowd size and source numbers.
- **Visual** turns what a scene asks for into a picture.
- **Coordination** plays each line in step with the picture, and checks that the scene matches what the line claims.
- **Blood** holds the money, needs and time rules, and the live movement of crowds and fireworks. The rules are whole numbers only and can be replayed from a seed and a list of actions. The live movement never touches the saved life. three.js only draws.
- **Content and engine stay apart.** File names say what they hold, and the checker enforces the names.
- **Saving:** every step saves on the phone. After a reload the player gets Continue or New life.
- **Speed:** a small first load, play without data after the first visit, and light mode on weaker phones. Measure size and time-to-play on every release.

## Contributing

- **Anyone can add, and the door is a pack:** one small folder with a story, a person, a place, a thing, a sound or a language. The game finds packs by itself, so adding one never means editing the game or a shared list. A pack is never code. A phone is enough to make one, on the "Add to the game" page.
- **The checker speaks plain English**, and it's the same one on the phone page, on a computer and in GitHub's checks.
- **Packs cost nothing until they're needed.** A pack that is missing, broken or slow is left out, and the story goes on.
- A chapter, character or place is one plain, readable file. No engine knowledge and no build step are needed, and the checker explains mistakes in plain English.
- An artist can drop in one `.glb` file with a short `.character` file and see it in the game at once. Any standard skeleton works, and every model also has a picture, because most phones play in pictures.
- Planned: sending a story straight from your own AI assistant, with automatic checks, a public page for comments, a fact check and a final decision by a named panel (historian, educator, journalist, maintainer). Votes rank and flag stories, but never decide.
- No personal data: no names, phones, emails or stored IP addresses from contributors inside the game.

## Also planned

- Read-aloud voice, and Zambian languages checked by speakers.
- More village and town life beyond Lusaka.
- More Zambian faces and clothes from Zambian artists.
- Small adverts for local businesses, checked by a person, with prices and limits kept in settings.

## Working rules

- Publish only after the checks and a play-through pass. Never publish a broken build.
- Look for keys and private details before every push.
- Think about security and the player's data cost in every change.
