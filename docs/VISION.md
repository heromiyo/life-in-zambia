# What Life in Zambia is meant to be

Read this before you change how the game works. When a choice isn't covered here, pick what makes the game play better for a Zambian on a cheap phone.

## Who it is for

A child in Shangombo, and the 22 million people of Zambia. Most of them have a small phone, slow data and no laptop.

**The reader test, for every moment:** could a child in Shangombo follow this moment from the picture alone? If not, the picture is not finished.

- **Pictures first.** Every moment is drawn on a light 2D canvas that works on any phone. 3D is for phones that can carry it.
- **A picture on every choice**, so a child can choose before reading the words.
- **One line at a time**, in big letters, with the source one tap away.
- **Plain English:** the story and the choices use no greetings or words from Zambian languages, because a voice reads them aloud. What belongs to history keeps its name, like kwacha, Kuomboka and Chipolopolo. `node tools/test-read-aloud.js` checks it.
- **Languages** come as language packs. Nothing in Lozi, Bemba, Nyanja, Tonga or any other Zambian language is published until a speaker has checked it.
- **Free.** No sign-up, and game money only. The life stays on the player's own phone. The site keeps totals of play, never who or what they chose.

## The story

- **Zambia's history is the spine:** the title, then Mr Mulenga, then the chapters in order, then midnight.
- **The frame:** Soweto Market, Lusaka, 23:52 on 31 December 2026. Mr Mulenga, a made-up retired teacher, hears you say the year was hard and walks you back through the street's history. It ends at midnight with "What do you want for Zambia in 2027?" and a picture to share.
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

## Small phones, slow data

Most players pay for every megabyte. The first visit stays under 400 KB and under 30 requests, and the big 3D library loads only for an artist who tries a model. The story's text travels in one file, `play/content/all.json`, which `tools/stamp-service-worker.cjs` writes: never edit it by hand.

## The story remembers you

Later years bring up what the player chose earlier, and midnight shows the road they took. Votes, parties and term limits stay off that list. Made-up characters do the remembering, and both answers are greeted the same way.

## Listen

For a child who reads slowly, or not yet, a calm computer voice reads the words and the choices aloud in English.

- **On by default, and asked once:** "Read to me" or "I'd rather read". It starts with the player's first tap and never before. Phones with Data Saver on start with reading.
- **Small data:** a first play of ten chapters is about 1.4 MB of voice, and all 21 chapters are 3.2 MB. A phone that needs MP3 uses about 2 MB and 4.4 MB. There is one small file for each line. Only the line being read and the next three are fetched, and nothing twice. The story never waits for the voice.
- **Words and voice always match.** A recording's name comes from its words, so a changed line is never read wrongly. Until it is recorded again, the phone's own voice reads it. Record it with `tools/voice/make-voice.py`; `node tools/voice/list-lines.js` says what is missing.
- **It only tells the story.** It never says who speaks, because the name stands on the screen above the words. Lines call a made-up person "uncle" or "our friend", not by name.
- **Names that are the history itself** are said the way `tools/voice/say.txt` writes them. No speaker has checked that list yet, so corrections are very welcome.
- A machine voice never reads a Zambian language: those wait for people who speak them.

## Everything moves, and history is seen happening

- **The street is alive:** people walk in, turn to whoever speaks, talk with their hands and dance. In mourning they only stand and breathe.
- **The event itself** plays as a short moving picture when the story reaches it, like the flag at midnight in 1964. It is drawn in `play/engine/pictures/moments.js`. In a scene file, `[see flag1964]` at the end of a line names it, and that line must carry its source.
- **Only what the sources say.** Real people are small figures with no face, no voice and no invented act. Court rulings, votes and term limits are shown evenly.
- **Small phones first.** A slow phone shows fewer people before it moves more slowly. The phone's own "reduce motion" setting switches the movement off.

## 3D, with a way down

- The game's own 3D (`play/engine/three-d/`) draws the same scene as the flat pictures, so a new chapter needs nothing extra. It is about 50 KB.
- **On by default for everybody** whose device can carry it. Data Saver, a very slow connection and "reduce motion" start flat. The player's own choice always wins.
- **Detailed people on strong devices.** A laptop, a desktop, a big tablet or a strong phone gets the twelve detailed characters in `play/assets/characters` (`play/engine/three-d/fine.js`, about 200 KB each). Weak phones, slow lines and Data Saver keep the simple people and never download a model. Before 1985 nobody wears a hood or a pilot's cap. Add `?people=detailed` or `?people=simple` to try each.
- Add `?fit=1` to `?fit=4` to the address to hold one level. `?fit=light` is flat.

## One machine decides how it is drawn

One small program decides the graphics for every screen: a state machine written in Blood, in `graphics-rules/graphics.blood`. `play/engine/graphics/graphics.js` only carries messages in and answers out. No other file decides.

- **Settled before the first picture.** Until then there is one calm loading picture. Everything the style needs is loaded behind it.
- **Then it stays.** A device that is too slow steps down at the next scene, never while somebody looks, and never up again in the same visit. Only a lost graphics chip, a picture that hardly moves, or the player's own button changes it at once.
- **One screen, one style.** The cards, the people in the history clips and the picture to share are drawn the way the scene is drawn.
- **If the rules can't run, everything is flat,** so every phone can play.
- **Tests:** `cd graphics-rules && sh build.sh` tests and builds the rules (Blood 0.0.30). `node tools/test-graphics.js` plays whole devices through them, and fails if one screen ever mixes two styles.

## Walk in yourself

- The first place is Independence Stadium on the night of 23 October 1964 (`play/walk.html`). A button under the first words of that chapter opens it. It needs a phone that can draw 3D.
- The words stay in the scene file. A `.world` file in `play/content/worlds/` only says who stands where, and lists the sources and the guesses. The player can read both.
- There are no accounts, no other players, no chat and nothing to buy.

## Going back, and going home

- **Every page of the story** has Back, Home and Years at the top. Every other screen has a way home.
- **Back is one step:** the words before these. The phone's and the browser's own Back do the same, and leave the game only from the title.
- **A choice can be made again.** The new one takes the place of the old one, so later years remember one answer and never two.
- **Nothing is lost and nothing is paid twice.** Continue opens the words the player left. Only "Start a new life" replaces a life, and it asks first.
- **Choosing a year** shows which ones were lived. After midnight the story can be opened again at any year.
- The code is `goBack`, `stepBack`, `goHome`, `toChapter` and `claim` in `play/engine/street/street.js`. The player "turns back" in `tools/playtest.cjs` tries it all.

## Sending a moment to a friend

- A player can send one moment of their own life. The words are in `play/content/shares.txt`, and the player reads the message before sending it themselves. The game sees no contacts and sends nothing.
- The link holds the year and the choice, and nothing about anybody. The friend lands in that moment, chooses, and can play on from 1961.
- Never a condition for playing on, never pressure, and never a message about elections, parties or term limits.

## The count of players, and where they stop

- The end page shows how many phones have played since 2 January 2027. The number is true or absent.
- The site also counts how many phones reach each step of the game, and signs of trouble where a visit ends, like slow loading. That shows what to fix.
- **Totals only, because children play.** No name, id, cookie, address or place, and never what somebody chose. Browsers that ask not to be tracked are left out.
- Every word that can be sent is in [analytics.md](analytics.md). If counting is blocked or broken, the game plays the same.

## Real things in daily life

- Daily life has a few real things: homes to rent from PropertyLink, and businesses from Mesa that answer on WhatsApp. Both are made by Zambrite, the company of the game's maker.
- **Real things always wear the same cream sign with the word REAL.** Nothing pretend ever wears it.
- **They are for adults and open outside the game,** from a page that says so. Game money never buys anything real.
- **Nothing about the player goes along.** The game's own server asks for the lists (`worker/real.js`), and keeps nothing about who asked.
- **Nothing is made up.** An empty list says it is empty.
- A player can send a moment by SMS from their own phone. They pick who gets it and press send themselves.
- `LIVE` in `play/engine/services/services.js` switches it all off.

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

- Zambian languages, checked by speakers.
- More village and town life beyond Lusaka.
- More Zambian faces and clothes from Zambian artists.
- Small adverts for local businesses, checked by a person, with prices and limits kept in settings.

## Working rules

- Publish only after the checks and a play-through pass. Never publish a broken build.
- Look for keys and private details before every push.
- Think about security and the player's data cost in every change.
