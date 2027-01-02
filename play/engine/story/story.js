// STORY: reads the plain text files in content/ and checks them.
// This file knows words, not pictures. It runs in the browser and in Node (tools/check-content.js uses it).
//
// A scene file (content/chapters/*.scene) reads like a play script:
//
//   title: Lusaka, 31 December 2026
//   place: market          <- one of the ids in content/places/places.txt
//   year: 2026
//   time: 23:52
//   crowd: 30 celebrating  <- how many people, and what they are doing
//   cast: elder, you       <- characters from content/characters/, plus "you" (the player)
//   tone: mourning         <- only for a loss: nobody cheers or dances in this scene
//
//   > elder walks to you                        <- a stage direction: someone moves
//   elder (wave): Good morning! How are you?     <- a line: who, (gesture), words
//   elder: Princess Mary read the message. [fact 4]   <- [fact N] links moment N of the chapter in history-chapters.json
//   choose: Go with uncle -> went | Stay home -> stayed   <- the player picks; the game remembers the choice for later scenes
//   @went uncle: You came!                      <- a line that only plays if the player chose "went" (here or in an earlier scene)
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};

// ---------- the words a writer can use ----------
const MOODS = {
  celebrating: 'dancing and cheering, facing all ways',
  gathering: 'standing in groups, talking, turning to whoever speaks',
  watching: 'standing still and watching the speaker',
  queue: 'standing in a line',
  angry: 'shouting and waving, facing the speaker',
  busy: 'walking past on their own business',
  quiet: 'a few people, speaking softly',
};
const GESTURES = { talk: 'talks with the hands', wave: 'waves', point: 'points', cheer: 'cheers', laugh: 'laughs', sit: 'sits', idle: 'stands still', shrug: 'shrugs' };
const ACTIONS = { walks: 'walks to someone', turns: 'turns to someone', looks: 'everyone nearby looks at someone', cheers: 'cheers', waves: 'waves', points: 'points', laughs: 'laughs', sits: 'sits down', dances: 'dances', hushes: 'goes quiet and watches', rises: 'a flag goes up the pole (flag rises)', plays: 'drums or a radio play (drums play)' };
// Things a scene can put on the street with "props:". Each one is drawn by the visual piece.
const PROPS = { flagpole: 'a flagpole; "> flag rises" raises the flag', stage: 'a raised stage with small, unnamed figures far away', drums: 'a row of drums; "> drums play" makes them shake', radio: 'a radio on a table that people gather round', stall: 'a market stall with goods' };
const HEADER = ['title', 'chapter', 'place', 'year', 'years', 'time', 'crowd', 'cast', 'props', 'tone'];
// The feeling of a scene, when it is not an ordinary day. "tone: mourning" keeps everyone still: nobody cheers or throws their arms up, whatever the player taps.
const TONES = { mourning: 'a funeral or a national loss: people stand still, and nobody cheers or dances' };
const NAME_RULES = {
  scene: /^(\d{4})-[a-z0-9]+(-[a-z0-9]+)*\.scene$/,
  character: /^[a-z]+(-[a-z]+)*\.character$/,
  prop: /^[a-z0-9]+(-[a-z0-9]+)*\.prop$/,
};

// Words in a line that promise something the picture has to show.
const CLAIMS = [
  { re: /\b(whole of lusaka|whole street|everyone is out|thousands|crowds?|packed|stadium is full|full stadium|so many people)\b/i, crowd: 20, say: 'a big crowd' },
  { re: /\b(queue|line of people)\b/i, crowd: 6, say: 'a queue' },
  { re: /\b(tonight|midnight|night|dark)\b/i, night: true, say: 'night time' },
];
function claimsOf(text) {
  const c = { crowd: 0, night: false, why: [] };
  for (const k of CLAIMS) if (k.re.test(text)) { if (k.crowd) c.crowd = Math.max(c.crowd, k.crowd); if (k.night) c.night = true; c.why.push(k.say); }
  return c;
}
const isNight = time => { if (!time) return false; const h = +time.split(':')[0]; return h >= 19 || h < 5; };
const hourOf = time => { const [h, m] = (time || '12:00').split(':').map(Number); return h + m / 60; };

// ---------- readers ----------
const lines = text => String(text).replace(/\r/g, '').split('\n');

function parseScene(text, file = 'scene') {
  const errors = [], sc = { file, title: '', lines: [], after: [], cast: [], props: [], crowd: { size: 0, mood: 'quiet' } };
  let script = false, pending = [];
  lines(text).forEach((raw, i) => {
    const at = `${file}, line ${i + 1}`; let t = raw.trim();
    if (!t || t.startsWith('#')) return;
    const o = /^@([a-z0-9-]+)\s+(.+)$/i.exec(t), only = o ? o[1].toLowerCase() : null; if (o) t = o[2].trim();
    if (t.startsWith('>')) { script = true; const a = parseAction(t.slice(1).trim(), at); if (a.error) errors.push(a.error); else { a.only = only; pending.push(a); } return; }
    if (/^choose\s*:/i.test(t)) {
      script = true; const opts = t.replace(/^choose\s*:/i, '').split('|').map(x => x.trim()).filter(Boolean).map(x => { const m = /^(.+?)\s*->\s*([a-z0-9-]+)$/i.exec(x); return m ? { text: m[1].trim(), tag: m[2].toLowerCase() } : { text: x, tag: null }; });
      if (opts.length < 2 || opts.some(x => !x.tag)) errors.push(`${at}: write a choice as "choose: Go with uncle -> went | Stay home -> stayed", with two or more options, each with "->" and a short word to remember it by.`);
      sc.lines.push({ choose: opts, before: pending, only, at }); pending = []; return;
    }
    const m = /^([a-z][a-z0-9-]*)\s*(?:\(([a-z ]+)\))?\s*:\s*(.+)$/i.exec(t);
    if (!m) return errors.push(`${at}: I can't read this line. Write a line as "name: words", for example "elder: How are you?", or a stage direction starting with ">".`);
    const key = m[1].toLowerCase(), val = m[3].trim();
    if (!script && !m[2] && HEADER.includes(key)) {
      if (key === 'cast') sc.cast = val.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      else if (key === 'props') sc.props = val.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      else if (key === 'crowd') { const c = /^(\d+)(?:\s+([a-z]+))?$/i.exec(val); if (!c) errors.push(`${at}: crowd needs a number and a mood, for example "crowd: 30 celebrating".`); else sc.crowd = { size: +c[1], mood: (c[2] || 'quiet').toLowerCase() }; }
      else if (key === 'year') sc.year = +val;
      else if (key === 'years') { const y = /^(\d{4})\s*-\s*(\d{4})$/.exec(val); if (!y || +y[1] > +y[2]) errors.push(`${at}: write years as "years: 1961-1967", the first and last year this moment could happen.`); else sc.years = [+y[1], +y[2]]; }
      else if (key === 'time') { const h = /^(\d{1,2}):(\d{2})$/.exec(val); if (!h || +h[1] > 23 || +h[2] > 59) errors.push(`${at}: time needs to look like 23:52.`); else sc.time = val.padStart(5, '0'); }
      else sc[key] = val;
      return;
    }
    script = true;
    let words = val, fact = null, see = null; const v = /\s*\[see ([a-z0-9]+)\]\s*$/i.exec(words); if (v) { see = v[1].toLowerCase(); words = words.slice(0, v.index).trim(); } // the event itself plays on the picture at this line
    const f = /\s*\[fact (\d+)\]\s*$/i.exec(words); if (f) { fact = +f[1]; words = words.slice(0, f.index).trim(); }
    sc.lines.push({ who: key, gesture: (m[2] || 'talk').trim().toLowerCase(), text: words, fact, see, before: pending, only, at });
    pending = [];
  });
  sc.after = pending;
  return { scene: sc, errors };
}
// "> elder walks to you", "> crowd cheers", "> everyone looks at elder", "> you turn to elder"
function parseAction(t, at) {
  const w = t.toLowerCase().replace(/[.!]$/, '').split(/\s+/);
  const verb = w[1] ? w[1].replace(/s$/, '') + 's' : '';
  if (!w[1] || !ACTIONS[verb]) return { error: `${at}: I don't know the stage direction "${t}". Start with who, then one of: ${Object.keys(ACTIONS).join(', ')}. For example "> elder walks to you".` };
  const rest = w.slice(2).filter(x => !['to', 'at', 'the', 'towards'].includes(x));
  if (['walks', 'turns', 'looks'].includes(verb) && !rest[0]) return { error: `${at}: "${t}" needs someone to go to, for example "> elder ${verb} to you".` };
  return { who: w[0], verb, target: rest[0] || null, at };
}
function parseCharacter(text, file = 'character') {
  const errors = [], c = { role: file.replace(/^.*\//, '').replace(/\.character$/, ''), name: '', look: '', madeUp: false, about: '', model: '', picture: '', body: '', licence: '', credit: '', era: '', file };
  lines(text).forEach((raw, i) => {
    const t = raw.trim(); if (!t || t.startsWith('#')) return;
    const m = /^([a-z-]+)\s*:\s*(.+)$/i.exec(t);
    if (!m) return errors.push(`${file}, line ${i + 1}: write each detail as "key: value", for example "name: Mr Mulenga".`);
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (k === 'name') c.name = v; else if (k === 'look') c.look = v; else if (k === 'made-up') c.madeUp = /^(yes|true)$/i.test(v); else if (k === 'about') c.about = v;
    else if (['model', 'picture', 'body', 'licence', 'credit', 'era'].includes(k)) c[k] = v;
    else errors.push(`${file}, line ${i + 1}: I don't know "${k}". A character has name, look (or model), made-up, about, and for a new 3D model: picture, body, licence, credit, era.`);
  });
  if (!c.name) errors.push(`${file}: add a name, for example "name: Mr Mulenga".`);
  if (!c.look && !c.model) errors.push(`${file}: add a look, for example "look: m3" (the looks are listed in assets/characters/looks.json), or your own 3D model with "model: assets/characters/contrib/your-file.glb".`);
  if (c.model) {
    if (!/^assets\/characters\/contrib\/[a-z0-9]+(-[a-z0-9]+)*\.glb$/.test(c.model)) errors.push(`${file}: put your model in assets/characters/contrib/ with a lowercase name joined by hyphens, for example "model: assets/characters/contrib/mama-chanda.glb".`);
    if (!/^(CC0|CC BY 4\.0|CC BY-SA 4\.0|MIT)$/i.test(c.licence)) errors.push(`${file}: add the licence your model is shared under: "licence: CC0", "licence: CC BY 4.0", "licence: CC BY-SA 4.0" or "licence: MIT".`);
    if (!c.credit) errors.push(`${file}: add who made the model, for example "credit: Natasha Mwale".`);
    if (c.picture && !/^assets\/characters\/contrib\/[a-z0-9]+(-[a-z0-9]+)*\.(webp|png)$/.test(c.picture)) errors.push(`${file}: put the picture next to the model, for example "picture: assets/characters/contrib/mama-chanda.webp". Phones without 3D show it.`);
    if (c.body && !/^(man|woman)$/i.test(c.body)) errors.push(`${file}: "body:" is "man" or "woman". It picks the shared movements if your model has none of its own.`);
  }
  return { character: c, errors };
}
// content/props/*.prop: a thing an artist made for the street, such as a brazier or a market table.
//   name: Mbaula            model: assets/props/mbaula.glb     height: 0.42 (metres; the game scales it to this)
//   picture: assets/props/mbaula.webp (the same thing seen from the front, for the phones that play in pictures)
//   where: beside | behind | front     era: 1964-2026          licence: CC0     credit: Your name     about: what it is
const WHERE = { beside: 'next to the people', behind: 'behind the people, by the building', front: 'between the people and the road' };
function parseProp(text, file = 'prop') {
  const errors = [], p = { id: file.replace(/^.*\//, '').replace(/\.prop$/, ''), name: '', model: '', picture: '', height: 0, where: 'beside', from: 0, to: 9999, licence: '', credit: '', about: '', file };
  lines(text).forEach((raw, i) => {
    const t = raw.trim(); if (!t || t.startsWith('#')) return;
    const m = /^([a-z-]+)\s*:\s*(.+)$/i.exec(t), at = `${file}, line ${i + 1}`;
    if (!m) return errors.push(`${at}: write each detail as "key: value", for example "name: Mbaula".`);
    const k = m[1].toLowerCase(), v = m[2].trim();
    if (['name', 'model', 'picture', 'licence', 'credit', 'about'].includes(k)) p[k] = v;
    else if (k === 'height') { p.height = parseFloat(v); if (!(p.height >= .05 && p.height <= 12)) errors.push(`${at}: height is in metres, from 0.05 to 12. A market table is about 0.95.`); }
    else if (k === 'where') { p.where = v.toLowerCase(); if (!WHERE[p.where]) errors.push(`${at}: "where:" is one of: ${Object.keys(WHERE).join(', ')}.`); }
    else if (k === 'era') { const e = /^(\d{4})-(\d{4})$/.exec(v); if (!e) errors.push(`${at}: write the years it was in use as "era: 1964-2026".`); else { p.from = +e[1]; p.to = +e[2]; } }
    else errors.push(`${at}: I don't know "${k}". A prop has name, model, picture, height, where, era, licence, credit and about.`);
  });
  if (!p.name) errors.push(`${file}: add a name, for example "name: Mbaula".`);
  if (!/^assets\/props\/[a-z0-9]+(-[a-z0-9]+)*\.glb$/.test(p.model)) errors.push(`${file}: put your model in assets/props/ with a lowercase name joined by hyphens, for example "model: assets/props/mbaula.glb".`);
  if (p.picture && !/^assets\/props\/[a-z0-9]+(-[a-z0-9]+)*\.(webp|png)$/.test(p.picture)) errors.push(`${file}: put the picture next to the model, for example "picture: assets/props/mbaula.webp". Phones without 3D show it.`);
  if (!p.height) errors.push(`${file}: add how tall it is in metres, for example "height: 0.42".`);
  if (!/^(CC0|CC BY 4\.0|CC BY-SA 4\.0|MIT)$/i.test(p.licence)) errors.push(`${file}: add the licence your model is shared under: "licence: CC0", "licence: CC BY 4.0", "licence: CC BY-SA 4.0" or "licence: MIT".`);
  if (!p.credit) errors.push(`${file}: add who made the model, for example "credit: Natasha Mwale".`);
  return { prop: p, errors };
}
// content/places/places.txt: "market: Soweto Market | spot 1"
function parsePlaces(text, file = 'places.txt') {
  const errors = [], places = {};
  lines(text).forEach((raw, i) => {
    const t = raw.trim(); if (!t || t.startsWith('#')) return;
    const m = /^([a-z][a-z0-9-]*)\s*:\s*([^|]+)\|\s*(spot (\d+)|station|room)\s*$/i.exec(t);
    if (!m) return errors.push(`${file}, line ${i + 1}: write a place as "id: Name | spot 3", for example "market: Soweto Market | spot 1".`);
    places[m[1]] = { id: m[1], name: m[2].trim(), spot: m[4] != null ? +m[4] : -1, room: /^room$/i.test(m[3]) };
  });
  return { places, errors };
}
// content/eras/eras.txt: "1950-1990: m3, m5, f1, f4 | suits, office dresses, overalls"
function parseEras(text, file = 'eras.txt') {
  const errors = [], eras = [];
  lines(text).forEach((raw, i) => {
    const t = raw.trim(); if (!t || t.startsWith('#')) return;
    const m = /^(\d{4})-(\d{4})\s*:\s*([^|]+)(?:\|(.*))?$/.exec(t);
    if (!m) return errors.push(`${file}, line ${i + 1}: write an era as "1950-1990: m3, f1 | what people wear".`);
    eras.push({ from: +m[1], to: +m[2], looks: m[3].split(',').map(s => s.trim()).filter(Boolean), note: (m[4] || '').trim() });
  });
  return { eras, errors };
}
// content/eras/money-and-news.txt: "1950-1967: pounds, shillings and pence | the radio and the newspaper"
function parseMoney(text, file = 'money-and-news.txt') {
  const errors = [], eras = [];
  lines(text).forEach((raw, i) => {
    const t = raw.trim(); if (!t || t.startsWith('#')) return;
    const m = /^(\d{4})-(\d{4})\s*:\s*([^|]+)\|\s*(.+)$/.exec(t);
    if (!m) return errors.push(`${file}, line ${i + 1}: write an era as "1968-2012: kwacha and ngwee | the radio and the newspaper".`);
    eras.push({ from: +m[1], to: +m[2], money: m[3].trim(), news: m[4].trim() });
  });
  return { eras, errors };
}
// Life between two chapters: an everyday moment whose years fit the gap, and the year it happens in.
// Time only moves forward: the year is never before the chapter just played or after the next one, and never before "after".
// A moment already lived is never offered again. Returns null when nothing fits, and the story simply goes on.
// The year is always later than the last thing the player lived, and a new place comes before the same room again.
function pickEveryday(list, { from, to, after = from, seen = [], avoid = null, rng = Math.random }) {
  const lo = Math.max(from, after) + 1, all = list.filter(s => s.years && !seen.includes(s.file) && Math.max(s.years[0], lo) <= Math.min(s.years[1], to));
  if (lo > to || !all.length) return null;
  const elsewhere = all.filter(s => s.place !== avoid), fits = elsewhere.length ? elsewhere : all;
  const s = fits[Math.min(fits.length - 1, Math.floor(rng() * fits.length))], a = Math.max(s.years[0], lo), b = Math.min(s.years[1], to);
  // somewhere between the two chapters, and not the chapter's own year when there is room
  const years = []; for (let y = a; y <= b; y++) years.push(y); const inside = years.filter(y => y > from && y < to), pool = inside.length ? inside : years;
  return { scene: s, year: pool[Math.min(pool.length - 1, Math.floor(rng() * pool.length))] };
}
const looksFor = (eras, year) => (eras.find(e => year >= e.from && year <= e.to) || eras[eras.length - 1] || { looks: [] }).looks;

// ---------- the checker ----------
// Every message says what is wrong, where, and how to fix it, in plain English.
function checkScene(sc, ctx = {}) {
  const { characters = {}, places = {}, looks = [], chapters = null } = ctx, e = [], f = sc.file;
  if (!sc.title) e.push(`${f}: add a title, for example "title: Lusaka, 31 December 2026".`);
  if (!places[sc.place]) e.push(`${f}: "place: ${sc.place || ''}" is not in content/places/places.txt. Use one of: ${Object.keys(places).join(', ')}.`);
  if (!(sc.year >= 1900 && sc.year <= 2100)) e.push(`${f}: add the year, for example "year: 1964".`);
  if (!sc.time) e.push(`${f}: add the time of day, for example "time: 23:52".`);
  if (!MOODS[sc.crowd.mood]) e.push(`${f}: the crowd mood "${sc.crowd.mood}" is not one I know. Use one of: ${Object.keys(MOODS).join(', ')}.`);
  if (sc.tone && !TONES[sc.tone]) e.push(`${f}: the tone "${sc.tone}" is not one I know. Use one of: ${Object.keys(TONES).join(', ')}, or leave the line out.`);
  if (sc.tone === 'mourning') {
    if (sc.crowd.mood === 'celebrating') e.push(`${f}: a scene in mourning cannot have a celebrating crowd. Use "crowd: ${sc.crowd.size} watching" or "quiet".`);
    for (const a of [...sc.lines.flatMap(l => l.before), ...sc.after]) if (['cheers', 'dances', 'laughs'].includes(a.verb)) e.push(`${a.at}: nobody ${a.verb === 'dances' ? 'dances' : a.verb} in a scene in mourning. Take the stage direction out, or take out "tone: mourning".`);
  }
  if (sc.crowd.size > 60) e.push(`${f}: a crowd of ${sc.crowd.size} is too heavy for cheap phones. Use 60 or fewer.`);
  const ch = chapters && sc.chapter ? chapters[sc.chapter] : null;
  if (chapters && sc.chapter && sc.chapter !== 'opening' && !ch) e.push(`${f}: "chapter: ${sc.chapter}" is not a chapter id in content/history/history-chapters.json.`);
  if (!sc.cast.length) e.push(`${f}: add who is in the scene, for example "cast: elder, you".`);
  for (const r of sc.cast) {
    if (r === 'you') continue;
    const c = characters[r];
    if (!c) e.push(`${f}: "${r}" is in the cast, but there is no file content/characters/${r}.character. Make one with a name and a look.`);
    else if (!c.model && looks.length && !looks.includes(c.look)) e.push(`content/characters/${r}.character: the look "${c.look}" is not in assets/characters/looks.json. Use one of: ${looks.join(', ')}.`);
  }
  const tags = new Set([...(ctx.tags || []), ...sc.lines.filter(l => l.choose).flatMap(l => l.choose.map(o => o.tag))]);
  for (const l of [...sc.lines, ...sc.lines.flatMap(x => x.before), ...sc.after]) if (l.only && !tags.has(l.only)) e.push(`${l.at}: "@${l.only}" is not a choice the player can make in this scene or an earlier one. Add it to a "choose:" line.`);
  for (const l of sc.lines.filter(x => x.choose)) { if (l.choose.some(o => o.text.length > 60)) e.push(`${l.at}: keep each choice under 60 letters so it fits on a button.`); if (l.choose.length > 3) e.push(`${l.at}: give at most 3 choices, so they fit on a phone.`); }
  if (!sc.lines.length) e.push(`${f}: the scene has no lines yet. Add at least one, for example "elder: Good morning! How are you?"`);
  for (const pr of sc.props) {
    const own = (ctx.props || {})[pr];
    if (!PROPS[pr] && !own) e.push(`${f}: "${pr}" is not a prop I know. Use one of: ${[...Object.keys(PROPS), ...Object.keys(ctx.props || {})].join(', ')}. To bring your own, make content/props/${pr}.prop.`);
    else if (own && (sc.year < own.from || sc.year > own.to)) e.push(`${f}: "${pr}" was in use from ${own.from} to ${own.to}, but this scene is in ${sc.year}. Take it out, or correct "era:" in content/props/${pr}.prop.`);
  }
  if (sc.props.length > 6) e.push(`${f}: ${sc.props.length} props is a lot for a cheap phone. Use 6 or fewer.`);
  const known = new Set([...sc.cast, 'crowd', 'everyone', ...(sc.props.includes('flagpole') ? ['flag'] : []), ...(sc.props.includes('drums') ? ['drums'] : []), ...(sc.props.includes('radio') ? ['radio'] : [])]);
  for (const a of [...sc.lines.flatMap(l => l.before), ...sc.after]) {
    if (!known.has(a.who)) e.push(`${a.at}: "${a.who}" moves but is not in the cast line. Add them to "cast:", or use "crowd" or "everyone".`);
    if (a.target && !known.has(a.target)) e.push(`${a.at}: "${a.target}" is not in the cast line, so nobody can go to them.`);
  }
  for (const l of sc.lines.filter(x => !x.choose)) {
    if (!sc.cast.includes(l.who)) e.push(`${l.at}: "${l.who}" speaks but is not in the cast line. Add them to "cast:".`);
    if (!GESTURES[l.gesture]) e.push(`${l.at}: "(${l.gesture})" is not a gesture I know. Use one of: ${Object.keys(GESTURES).join(', ')}.`);
    if (l.text.length > 200) e.push(`${l.at}: this line has ${l.text.length} letters. Keep each line under 200 so it fits on a phone. Split it into two lines.`);
    if (l.fact != null && chapters && (!ch || !ch.moments[l.fact - 1])) e.push(`${l.at}: [fact ${l.fact}] points to a moment this chapter does not have. The chapter has ${ch ? ch.moments.length : 0} moments.`);
    if (l.see && LIZ.Moments && !LIZ.Moments.has(l.see)) e.push(`${l.at}: [see ${l.see}] is not an event I can show. Use one of: ${LIZ.Moments.ids().join(', ')}.`);
    if (l.see && l.fact == null) e.push(`${l.at}: an event shown on the picture needs its source on the same line, for example "[fact 1] [see ${l.see}]".`);
    const c = claimsOf(l.text);
    if (c.crowd && sc.crowd.size < c.crowd) e.push(`${l.at}: the words promise ${c.why.filter(w => w !== 'night time').join(' and ')}, but "crowd:" is ${sc.crowd.size}. Set "crowd: ${c.crowd} ${sc.crowd.mood === 'quiet' ? 'gathering' : sc.crowd.mood}" or more, or change the words.`);
    if (c.night && !isNight(sc.time)) e.push(`${l.at}: the words say it is night, but "time:" is ${sc.time}. Set a time after 19:00, or change the words.`);
  }
  return e;
}
// Folder and file names: lowercase words joined by hyphens, scenes start with their year, every scene is listed.
function checkNames({ sceneFiles = [], listed = [], characterFiles = [] }) {
  const e = [];
  for (const n of sceneFiles) {
    const m = NAME_RULES.scene.exec(n);
    if (!m) e.push(`content/chapters/${n}: name scene files as the year, then words joined by hyphens, all lowercase. For example "1964-independence-night.scene".`);
    if (!listed.includes(n)) e.push(`content/chapters/${n}: add this file name to content/chapters/chapters.txt so the game loads it.`);
  }
  for (const n of listed) if (!sceneFiles.includes(n)) e.push(`content/chapters/chapters.txt lists "${n}", but there is no such file in content/chapters/.`);
  for (const n of characterFiles) if (!NAME_RULES.character.test(n)) e.push(`content/characters/${n}: name character files by role, lowercase words joined by hyphens, for example "ba-mulenga.character".`);
  return e;
}

Object.assign(LIZ, { MOODS, TONES, GESTURES, ACTIONS, PROPS, WHERE, NAME_RULES, claimsOf, isNight, hourOf, parseScene, parseAction, parseCharacter, parseProp, parsePlaces, parseEras, parseMoney, pickEveryday, looksFor, checkScene, checkNames });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
