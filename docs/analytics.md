# Counting players without following them

The game keeps totals, and nothing that is about one person. This page lists everything that is counted, every word that is sent, and who can see it.

| What | Who can see it | Where |
| --- | --- | --- |
| How many phones have played | Everybody: on the end page, and at https://lifeinzambia.com/api/players | `play/engine/counts/players.js`, `worker/index.js` |
| Where players stall, and signs of why | Only the owner, with a password: https://lifeinzambia.com/numbers | `play/engine/counts/steps.js`, `worker/steps.js`, `play/numbers.html` |
| Page views and page speed | Only the owner, in Cloudflare | Cloudflare Web Analytics, switched on in the owner's Cloudflare |

## 1. The public count of players

The bottom of the end page shows how many phones have played, and since which day.

- **When:** once per phone, when somebody starts a life or goes on with one. Opening the page counts nothing.
- **Sent:** one word, `play`, or `friend` when the player came through a shared link.
- **Kept on the server:** two totals and the day the counting began (one Durable Object in this project). No address, no cookie, no device, no times.
- **Kept on the phone:** `liz.counted.v1`, so the phone is not counted twice. A phone that cannot save is not counted.
- **Never counted:** the workers.dev address, previews, crawlers, and browsers that a program drives.
- **Against pushing it up:** at most 12 new players a minute from one place and 600 in all. For that minute the server remembers a scrambled form of the address in working memory, and writes it nowhere.
- **Trouble:** no number shows, and the game goes on. The number is never estimated.

## 2. Where players stall, and why

### What is counted

- **Steps reached**, once per phone: opened the game, finished loading, pressed Play, chose a person, got a family, chose a home, pressed Start playing, saw the first scene, each chapter begun and ended, midnight, the end, daily life, sharing, the picture, the 1964 walk, a friend's moment.
- **Where a visit ended**, with the signs of trouble on it: still loading, loading took over 8 seconds, something broke, the picture was made lighter because the phone was slow, no tap for 30 seconds, voice turned off to read, had just pressed Back or Home, left within 10 seconds, connection lost, opened a link. If the player comes back to the page, that ending is taken back.
- **A few kinds**, each as a total of its own: how they came (friend's link, social site, search, another site, direct), screen size in four classes, connection in five, graphics in three, voice or reading.
- **Taps on links to real services**, by name of the link.
- **Errors in our own files:** the file and the line, never the words of the error.

### What is never sent or kept

- What somebody chose in the story. A chapter is counted as begun and ended, and that is all.
- Names, anything typed, ids, cookies, IP addresses, places, hours, the address of the page they came from.
- Anything that joins two facts about one phone. "3 on a slow line" and "5 from Facebook" are separate totals, so nobody can tell whether they are the same people.

### One message, whole

```json
{"v":1,"k":{"from":"social","size":"phone","net":"3g","look":"simple","sound":"voice"},"s":["home","ready","play"]}
```

`s` are steps, `x` where the visit ended and its signs, `u` takes such an ending back, `p` taps, `e` errors. The server keeps only words on its own list and throws the rest of a message away. Steps close together go in one message, in the background.

### Who is not counted

- Browsers that ask not to be tracked (Do Not Track or Global Privacy Control): nothing is sent at all.
- Crawlers, and browsers that a program drives.
- The owner's own phone, from the moment it opens the page of numbers.
- Data Saver: one short message when the visit ends, instead of a few on the way.
- The test addresses on workers.dev are counted apart. See them at `/numbers?test`.

### On the phone

`liz.steps.v1` holds the list of steps this phone has been counted for, so that each counts once. It is not sent. A phone that cannot save is counted once per visit.

### On the server

One line of totals a day, in a Durable Object of this project ("steps", and "steps-test" for tests). A day is deleted after 120 days. To stop made-up numbers: at most 240 messages a minute from one place, 3,000 in all, and 60,000 a day. Cost: inside Cloudflare's free plan at today's size. A whole game is about 25 messages, and the free plan takes 100,000 requests a day, so it holds for about 4,000 whole games a day. Above that counting stops for the day, and the game goes on.

### The page of numbers, and its password

The page is plain. The numbers behind it come only with the password in the Cloudflare secret `NUMBERS_KEY`, at least 12 characters. While it is not set, nobody can read the numbers, and the game counts all the same. To set or change it: Cloudflare, Workers & Pages, lifeinzambia, Settings, Variables and secrets, Add variable, key `NUMBERS_KEY`, the password as the value, and tick Secret. Without that tick it can be read in Cloudflare, and the next release wipes it. Never write the password into a file of this project.

### How to read it

These are good for seeing where people stop, and not for exact figures: some phones are not counted, somebody can clear their browser and be counted again, and a phone that is switched off in the middle says no goodbye. Counting began when this was published; nothing from before is known.

### Adding something to count

1. A step: add the word to `ROAD` in `steps.js` and in `worker/steps.js`, and plain words for it in `SAY` in `numbers.js`. Then call `count('reach', 'word')` in `street.js`, or `count('mark', 'word')` if the player stays where they are.
2. A link to a real service: add the word to `TAPS` in both files and to `SAY`, and call `self.LIZ_COUNT && LIZ_COUNT('word')` on the tap.
3. Run `node tools/test-steps.js`. It fails if the lists differ. Never add anything a player typed or chose.

## 3. Cloudflare Web Analytics

Cloudflare counts page views and page speed for the site, and adds its small script to the pages by itself. Cloudflare says that it "does not collect or use your visitors' personal data" ([About](https://developers.cloudflare.com/web-analytics/about/), read 1 January 2027). The owner can switch it off in Cloudflare under Web Analytics.

## 4. Tests

```
node tools/test-players.js
node tools/test-steps.js
node tools/playtest.cjs <folder with jsdom>
```

The last one plays whole games and checks that every step is counted, once and in order, and that no message holds anything but the listed words.
