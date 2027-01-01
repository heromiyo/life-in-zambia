// PACKS, part 1: the format. A pack is one small folder in play/packs/ that adds one thing to the game.
// This file reads packs and draws their pictures. It runs in the game, on the "Add to the game" page and in Node.
//
//   play/packs/the-canoe-to-school/      the folder name is the pack's id: lowercase words joined by hyphens
//     pack.txt                           what it is, one "key: value" on each line
//     still.webp                         a small picture, for phones that show nothing else
//     story.scene                        the content; each kind has its own file (see KINDS)
//
// Packs are data only: words, colours, shapes, pictures, sounds and models. Nothing in a pack is ever run as code.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
const P = LIZ.Packs = LIZ.Packs || {};

// ---------- the kinds of pack, and the files each one may have ----------
const KINDS = {
  story: { say: 'a moment in the story', needs: ['story.scene'], may: ['sources.txt'] },
  character: { say: 'a made-up person', needs: [], may: ['model.glb', 'picture.webp'] },
  place: { say: 'somewhere a story can happen', needs: ['drawing.txt'], may: [] },
  prop: { say: 'a thing that stands in a scene', needs: [], may: ['drawing.txt', 'picture.webp', 'model.glb'] },
  sound: { say: 'a short sound a player can tap to hear', needs: ['sound.mp3'], may: [] },
  language: { say: 'the game\'s words in another language', needs: ['words.txt'], may: [] },
};
const ALWAYS = ['pack.txt', 'still.webp', 'still.jpg'];
// The most each file may weigh, in KB. The reason is always the same: a cheap phone on a paid bundle.
const MAX_KB = { 'pack.txt': 4, 'story.scene': 8, 'sources.txt': 8, 'drawing.txt': 8, 'words.txt': 120, 'still.webp': 40, 'still.jpg': 40, 'picture.webp': 60, 'sound.mp3': 150, 'model.glb': 1024 };
const LICENCES = ['MIT', 'CC0', 'CC BY 4.0', 'CC BY-SA 4.0'];
const ID = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
const KEYS = {
  all: ['kind', 'name', 'about', 'credit', 'licence', 'in-play'], // in-play: no keeps a pack out of players' games; ?pack=its-id still shows it
  story: [],
  character: ['made-up', 'body', 'look', 'years', 'skin', 'hair', 'headwrap', 'hat', 'top', 'shirt', 'tie', 'trousers', 'shorts', 'skirt', 'pattern', 'number', 'elder'],
  place: ['near'], prop: ['height', 'where', 'years'],
  sound: ['where', 'years', 'caption'],
  language: ['code', 'own-name', 'checked-by-speaker'],
};

// ---------- colours ----------
const COLOURS = { black: '#15130f', white: '#f6f4ee', grey: '#8b8b86', red: '#c0392b', orange: '#ef7d00', yellow: '#f2c230', green: '#2f8a4a', 'dark green': '#1c4a2c', blue: '#1f62b5', 'light blue': '#8ac6e8', navy: '#25314f', purple: '#7a3f9a', pink: '#e58aa8', brown: '#6b4526', 'light brown': '#b98a5a', cream: '#efe7d6', clay: '#b5713f', copper: '#b87333', gold: '#d9a520', thatch: '#b99a55', sand: '#d9b98a', water: '#3f86a8', grass: '#5f9a3a', iron: '#8a8d8a' };
const SKINS = { 'deep brown': '#3f261a', 'dark brown': '#4f3020', brown: '#5a3825', 'warm brown': '#6b4329', 'light brown': '#7d5236' };
const colour = (v, set = COLOURS) => { const s = String(v || '').trim().toLowerCase(); return /^#[0-9a-f]{6}$/.test(s) ? s : Object.prototype.hasOwnProperty.call(set, s) ? set[s] : null; };

// ---------- readers ----------
const rows = text => String(text).replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n').map((raw, i) => [raw.trim(), i + 1]).filter(([t]) => t && !t.startsWith('#'));
const parseYears = v => { const m = /^(\d{4})(?:\s*-\s*(\d{4}))?$/.exec(String(v || '').trim()); return m && +m[1] <= +(m[2] || m[1]) ? [+m[1], +(m[2] || m[1])] : null; };
const yes = v => /^(yes|true)$/i.test(v || '');

// pack.txt: "key: value" lines. Which keys a pack may use depends on its kind.
function parsePack(text, id = 'pack') {
  const errors = [], p = { id }, at = n => `${id}/pack.txt, line ${n}`;
  for (const [t, n] of rows(text)) {
    const m = /^([a-z-]+)\s*:\s*(.*)$/i.exec(t);
    if (!m) { errors.push(`${at(n)}: I can't read "${t.slice(0, 40)}". Write each detail as "key: value", for example "name: The canoe to school".`); continue; }
    const k = m[1].toLowerCase(); if (Object.prototype.hasOwnProperty.call(p, k) && k !== 'id') errors.push(`${at(n)}: "${k}" is there twice. Keep one.`);
    if (k === 'id' || k === '__proto__') { errors.push(`${at(n)}: take out "${k}". The pack's id is its folder name.`); continue; }
    p[k] = m[2].trim();
  }
  if (!Object.prototype.hasOwnProperty.call(KINDS, p.kind || '')) { errors.push(`${id}/pack.txt: say what the pack adds, for example "kind: story". It can be: ${Object.keys(KINDS).join(', ')}.`); return { pack: p, errors }; }
  const ok = [...KEYS.all, ...KEYS[p.kind]];
  for (const k of Object.keys(p)) if (k !== 'id' && !ok.includes(k)) errors.push(`${id}/pack.txt: ${/^[aeiou]/.test(p.kind) ? 'an' : 'a'} ${p.kind} pack has no "${k}". It can have: ${ok.join(', ')}.`);
  return { pack: p, errors };
}

// A made-up person, drawn from a few words: "skin: dark brown", "top: red", "skirt: green", "headwrap: yellow".
const HATS = { helmet: 'helmet', cap: 'cap', hood: 'hood' }, HAIR = { short: '', afro: 'afro', bun: 'bun' };
function parseLook(p) {
  const errors = [], f = `${p.id}/pack.txt`, L = {}, need = (k, set) => { const c = colour(p[k], set); if (!c) errors.push(`${f}: "${k}: ${p[k] || ''}" is not a colour I know. Use ${Object.keys(set || COLOURS).join(', ')}, or a code like #c0392b.`); return c || '#8b8b86'; };
  L.skin = need('skin', SKINS); L.top = need('top'); L.in = p.shirt ? need('shirt') : L.top;
  if (/^woman$/i.test(p.body || '')) L.f = 1; else if (!/^man$/i.test(p.body || '')) errors.push(`${f}: add "body: man" or "body: woman". It picks how the person moves.`);
  if (p.skirt) { L.skirt = need('skirt'); L.leg = L.skin; } else if (p.shorts) { L.shorts = true; L.leg = need('shorts'); } else L.leg = need('trousers');
  for (const [k, to] of [['headwrap', 'wrap'], ['tie', 'tie'], ['pattern', 'print']]) if (p[k]) L[to] = need(k);
  if (p.hair) { if (HAIR[p.hair.toLowerCase()] == null) errors.push(`${f}: "hair: ${p.hair}" is not one I can draw. Use ${Object.keys(HAIR).join(', ')}.`); else if (HAIR[p.hair.toLowerCase()]) L.hair = HAIR[p.hair.toLowerCase()]; }
  if (p.hat) { if (!HATS[p.hat.toLowerCase()]) errors.push(`${f}: "hat: ${p.hat}" is not one I can draw. Use ${Object.keys(HATS).join(', ')}, or leave it out.`); else L.hat = HATS[p.hat.toLowerCase()]; }
  if (p.number) { if (!/^\d{1,2}$/.test(p.number)) errors.push(`${f}: "number:" is one or two digits, as on a football shirt.`); else L.num = p.number; }
  return { look: L, errors };
}

// drawing.txt: one shape on each line, drawn in order, so later lines sit in front.
//   box clay at -2,0 size 2x1.2           left,up of its bottom middle, then wide x tall. 1 is as tall as a person. 0,0 is the ground in the middle.
//   sign "SCHOOL" white at 0,1.5 size 2x0.4
//   line brown from -1,0 to -1,1.4 wide 0.1
const SHAPES = { box: 'a rectangle', roof: 'a triangle', round: 'a circle or an oval', line: 'a straight line', tree: 'a tree', hut: 'a round house with a thatched roof', water: 'water that moves', grass: 'grass or reeds that sway', window: 'a window, lit at night', sign: 'painted words', canoe: 'a dugout canoe' };
const num = '(-?\\d*\\.?\\d+)', SHAPE = new RegExp(`^(${Object.keys(SHAPES).join('|')})\\s+(?:"([^"]*)"\\s+)?(#[0-9a-f]{6}|[a-z ]+?)\\s+at\\s+${num}\\s*,\\s*${num}\\s+size\\s+${num}\\s*x\\s*${num}$`, 'i'), LINE = new RegExp(`^line\\s+(#[0-9a-f]{6}|[a-z ]+?)\\s+from\\s+${num}\\s*,\\s*${num}\\s+to\\s+${num}\\s*,\\s*${num}\\s+wide\\s+${num}$`, 'i');
function parseDrawing(text, file = 'drawing.txt') {
  const errors = [], shapes = [];
  for (const [t, n] of rows(text)) {
    const at = `${file}, line ${n}`, l = LINE.exec(t), m = l ? null : SHAPE.exec(t);
    if (!l && (!m || m[1].toLowerCase() === 'line')) { errors.push(`${at}: I can't draw "${t.slice(0, 50)}". Write "box clay at 0,0 size 2x1.2", or "line brown from 0,0 to 0,1 wide 0.1". The shapes are: ${Object.keys(SHAPES).join(', ')}.`); continue; }
    const c = colour(l ? l[1] : m[3]); if (!c) { errors.push(`${at}: "${(l ? l[1] : m[3]).trim()}" is not a colour I know. Use ${Object.keys(COLOURS).join(', ')}, or a code like #c0392b.`); continue; }
    const v = (l ? l.slice(2) : m.slice(4)).map(Number);
    if (v.some((x, i) => !Number.isFinite(x) || Math.abs(x) > (!l && i > 1 ? 16 : 8))) { errors.push(`${at}: keep "at" between -8 and 8, and sizes at 16 or less, so it stays on a phone screen.`); continue; }
    if (l) { shapes.push({ shape: 'line', c, x: v[0], up: v[1], x2: v[2], up2: v[3], w: Math.abs(v[4]) }); continue; }
    const shape = m[1].toLowerCase(), words = m[2];
    if (!(v[2] > 0 && v[3] > 0)) { errors.push(`${at}: the size needs two numbers above 0, for example "size 2x1.2".`); continue; }
    if (shape === 'sign' && !(words || '').trim()) { errors.push(`${at}: a sign needs its words in quotes, for example sign "SCHOOL" white at 0,1.5 size 2x0.4.`); continue; }
    if (words && shape !== 'sign') { errors.push(`${at}: only a sign has words. Take out "${words}".`); continue; }
    if (words && words.length > 24) { errors.push(`${at}: keep a sign under 24 letters, so it can be read on a small phone.`); continue; }
    shapes.push({ shape, c, x: v[0], up: v[1], w: v[2], h: v[3], words });
  }
  if (!shapes.length && !errors.length) errors.push(`${file}: there is nothing to draw yet. Add a line like "box clay at 0,0 size 2x1.2".`);
  if (shapes.length > 80) errors.push(`${file}: ${shapes.length} shapes is too many for a cheap phone. Use 80 or fewer.`);
  return { shapes: shapes.slice(0, 80), errors };
}

// sources.txt: "1: what is true | who says so | https://... | who else says so | https://..."
// The number is the N in [fact N] in the story.
function parseSources(text, file = 'sources.txt') {
  const errors = [], facts = [];
  for (const [t, n] of rows(text)) {
    const at = `${file}, line ${n}`, m = /^(\d{1,2})\s*:\s*(.+)$/.exec(t), b = m ? m[2].split('|').map(s => s.trim()) : [];
    if (!m || b.length < 3) { errors.push(`${at}: write a source as "1: What is true | Who says so | https://their-page | Who else says so | https://their-page".`); continue; }
    if (+m[1] !== facts.length + 1) errors.push(`${at}: number the facts in order. This one should be ${facts.length + 1}.`);
    const from = []; for (let i = 1; i + 1 < b.length; i += 2) from.push({ publisher: b[i], url: b[i + 1] });
    if ((b.length - 1) % 2) errors.push(`${at}: each source is a name and then a link, with "|" between them. One of them is missing.`);
    for (const s of from) { let u = null; try { u = new URL(s.url); } catch (e) {} if (!u || u.protocol !== 'https:' || u.username || !u.hostname.includes('.')) { errors.push(`${at}: "${s.url.slice(0, 60)}" is not a page a reader can open. A link starts with https://`); s.url = ''; } else s.host = u.hostname.replace(/^(www|m|amp)\./, ''); }
    facts.push({ text: b[0], from: from.filter(s => s.url) });
  }
  return { facts, errors };
}
// The shape the game's own facts have, so a pack's sources show the same way.
const asMoment = f => ({ fact: { text: f.text, publisher: (f.from[0] || {}).publisher || '', url: (f.from[0] || {}).url || '', more: f.from.slice(1).map(s => ({ publisher: s.publisher, url: s.url })) } });

// words.txt: "English words = the same in your language". {} stands for a number: "Next: {} = Chikonkapo: {}".
function parseWords(text, file = 'words.txt') {
  const errors = [], words = new Map(); let todo = 0;
  for (const [t, n] of rows(text)) {
    const i = t.indexOf(' ='), en = i < 0 ? '' : t.slice(0, i).trim(), to = i < 0 ? '' : t.slice(i + 2).trim(), count = s => s.split('{}').length - 1;
    if (!en) { errors.push(`${file}, line ${n}: write "English words = your words", with a space before the "=".`); continue; }
    if (words.has(en)) { errors.push(`${file}, line ${n}: "${en.slice(0, 40)}" is there twice. Keep one.`); continue; }
    if (!to) { todo++; continue; }
    if (count(en) !== count(to)) errors.push(`${file}, line ${n}: "${en.slice(0, 40)}" has ${count(en)} {} and your words have ${count(to)}. Each {} is a number the game fills in, so keep them all.`);
    words.set(en, to);
  }
  return { words, todo, errors };
}

// ---------- a whole pack as one piece of text ----------
// For people without GitHub: the same files one after another, so a pack can be copied, sent and pasted.
//   === pack.txt ===  then the file, then  === story.scene ===  and so on. Only text files travel this way.
const TEXT_FILES = ['pack.txt', 'story.scene', 'sources.txt', 'drawing.txt', 'words.txt'];
function splitBundle(text) {
  const files = {}, errors = []; let name = null, id = '';
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const head = /^\s*={3}\s*(?:pack id:\s*)?(.+?)\s*={3}\s*$/i.exec(raw);
    if (head && /pack id:/i.test(raw)) { id = head[1].trim().toLowerCase(); continue; }
    if (head) { name = head[1].toLowerCase(); if (!TEXT_FILES.includes(name)) { errors.push(`"=== ${name.slice(0, 30)} ===" is not a file a pack can have. Use: ${TEXT_FILES.join(', ')}.`); name = null; } else files[name] = ''; continue; }
    if (name) files[name] += raw + '\n';
  }
  for (const k of Object.keys(files)) files[k] = files[k].trim() + '\n';
  if (!files['pack.txt']) errors.push('There is no "=== pack.txt ===" part. Start with it, and put the "kind:" and "name:" lines under it.');
  return { id: ID.test(id) ? id : '', files, errors };
}
const joinBundle = (id, files) => `=== pack id: ${id} ===\n` + TEXT_FILES.filter(f => files[f]).map(f => `=== ${f} ===\n${files[f].trim()}\n`).join('\n');
const idFrom = name => String(name || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f'\u2019]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '').split('-').slice(0, 7).join('-').slice(0, 40).replace(/-+$/, '');

// ---------- drawing ----------
// The smallest box that holds a drawing, in people: [left, bottom, right, top].
function bounds(shapes) {
  const b = [1e9, 1e9, -1e9, -1e9]; for (const s of shapes) { const e = (s.w || 0) / 2, x = s.shape === 'line' ? [s.x, s.x2] : [s.x - e, s.x + e], y = s.shape === 'line' ? [s.up, s.up2] : [s.up, s.up + s.h]; b[0] = Math.min(b[0], ...x); b[1] = Math.min(b[1], ...y); b[2] = Math.max(b[2], ...x); b[3] = Math.max(b[3], ...y); }
  return b;
}
// A drawn thing as a little picture of its own, so the game treats it like an artist's picture. make(w, h) gives a canvas.
function asPicture(shapes, make) {
  const [l, b, r, t] = bounds(shapes), pad = .06, U = Math.min(260 / (r - l + pad * 2), 260 / (t - b + pad * 2)), c = make(Math.ceil((r - l + pad * 2) * U), Math.ceil((t - b + pad * 2) * U));
  paint(c.getContext('2d'), shapes, (pad - l) * U, c.height + (b - pad) * U, U); return { canvas: c, tall: (t - b + pad * 2) * PERSON };
}
const PERSON = 1.72; // metres: how tall "1" is in a drawing

// Draws shapes with (x, y) as the ground in the middle and U as the height of one person, in pixels.
function paint(g, shapes, x, y, U, { t = 0, night = false } = {}) {
  const poly = (c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const stroke = (c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const oval = (c, cx, cy, rx, ry) => { g.fillStyle = c; g.beginPath(); g.ellipse(cx, cy, Math.max(.1, rx), Math.max(.1, ry), 0, 0, Math.PI * 2); g.fill(); };
  for (const s of shapes) {
    const cx = x + s.x * U, by = y - s.up * U, w = (s.w || 0) * U, h = (s.h || 0) * U;
    if (s.shape === 'line') stroke(s.c, Math.max(1, s.w * U), cx, by, x + s.x2 * U, y - s.up2 * U);
    else if (s.shape === 'box') { g.fillStyle = s.c; g.fillRect(cx - w / 2, by - h, w, h); }
    else if (s.shape === 'roof') poly(s.c, cx - w / 2, by, cx + w / 2, by, cx, by - h);
    else if (s.shape === 'round') oval(s.c, cx, by - h / 2, w / 2, h / 2);
    else if (s.shape === 'window') { g.fillStyle = '#f7f1e0'; g.fillRect(cx - w / 2 - 1.5, by - h - 1.5, w + 3, h + 3); g.fillStyle = night ? '#ffcf78' : s.c; g.fillRect(cx - w / 2, by - h, w, h); }
    else if (s.shape === 'tree') { stroke('#5a3c25', w * .1, cx, by, cx + w * .02, by - h * .6); oval(s.c, cx - w * .24, by - h * .62, w * .27, h * .2); oval(s.c, cx + w * .24, by - h * .64, w * .27, h * .2); oval(s.c, cx, by - h * .8, w * .33, h * .22); }
    else if (s.shape === 'hut') { g.fillStyle = s.c; g.fillRect(cx - w * .38, by - h * .5, w * .76, h * .5); g.fillStyle = '#3a2717'; g.fillRect(cx - w * .09, by - h * .4, w * .18, h * .4); poly('#b99a55', cx - w / 2, by - h * .44, cx + w / 2, by - h * .44, cx, by - h); stroke('rgba(70,45,15,.35)', 1, cx - w * .25, by - h * .46, cx, by - h); stroke('rgba(70,45,15,.35)', 1, cx + w * .25, by - h * .46, cx, by - h); }
    else if (s.shape === 'water') { g.fillStyle = s.c; g.fillRect(cx - w / 2, by - h, w, h); for (let i = 0; i < 9; i++) { const f = (i * .37 + t * .03 * (i % 2 ? 1 : -1)) % 1, px = cx - w / 2 + w * (f < 0 ? f + 1 : f), py = by - h * ((i + .5) / 9); stroke('rgba(255,255,255,.35)', 1.5, px, py, Math.min(cx + w / 2, px + w * .07), py); } }
    else if (s.shape === 'grass') { const n = Math.min(40, Math.max(4, Math.round(s.w * 7))); for (let i = 0; i < n; i++) { const px = cx - w / 2 + w * (i + .5) / n; stroke(s.c, Math.max(1, U * .035), px, by, px + Math.sin(t * 1.4 + i) * h * .08 + (i % 3 - 1) * h * .1, by - h * (.65 + (i * 7 % 5) * .07)); } }
    else if (s.shape === 'canoe') { const b = Math.sin(t * 1.3) * h * .06; g.fillStyle = s.c; g.beginPath(); g.moveTo(cx - w / 2, by - h + b); g.quadraticCurveTo(cx - w * .36, by + b, cx - w * .2, by + b); g.lineTo(cx + w * .2, by + b); g.quadraticCurveTo(cx + w * .36, by + b, cx + w / 2, by - h + b); g.quadraticCurveTo(cx, by - h * .5 + b, cx - w / 2, by - h + b); g.fill(); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = Math.max(1, h * .1); g.beginPath(); g.moveTo(cx - w / 2, by - h + b); g.quadraticCurveTo(cx, by - h * .5 + b, cx + w / 2, by - h + b); g.stroke(); }
    else if (s.shape === 'sign') { g.fillStyle = s.c; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = h * .8; g.font = `800 ${z}px sans-serif`; const m = g.measureText(s.words).width; if (m > w) { z *= w / m; g.font = `800 ${z}px sans-serif`; } g.fillText(s.words, cx, by - h / 2); g.textBaseline = 'alphabetic'; }
  }
}

Object.assign(P, { KINDS, ALWAYS, MAX_KB, LICENCES, ID, KEYS, COLOURS, SKINS, SHAPES, TEXT_FILES, colour, parsePack, parseLook, parseDrawing, parseSources, parseWords, parseYears, asMoment, splitBundle, joinBundle, idFrom, paint, bounds, asPicture, yes });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
