// Draws every place, in every era, by day and by night, at phone and laptop sizes, on a stand-in canvas,
// and fails if any picture breaks or uses a number that is not a number. Usage: node tools/test-pictures.js
'use strict';
const LIZ = require('../play/engine/pictures/pictures.js'), P = LIZ.Pictures, fs = require('fs'), path = require('path');
let calls = 0; const grad = { addColorStop() {} };
const g = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === 'measureText' ? () => ({ width: 50 }) : /Gradient/.test(k) ? (...a) => { check(k, a); return grad; } : (...a) => { calls++; check(k, a); }, set: (o, k, v) => { if (typeof v === 'string' && /NaN|undefined/.test(v)) throw new Error(`${String(k)} = ${v}`); o[k] = v; return true; } });
function check(k, a) { for (const v of a) if (typeof v === 'number' && !Number.isFinite(v)) throw new Error(`${String(k)}(${a.join(', ')})`); if ((k === 'arc') && a[2] < 0) throw new Error('arc with a negative radius'); }
const places = new Set(fs.readFileSync(path.join(__dirname, '../play/content/places/places.txt'), 'utf8').split('\n').map(l => /^([a-z]+):/.exec(l)).filter(Boolean).map(m => m[1]));
for (const p of places) if (p !== 'homeroom' && !P.PLACES.includes(p)) { console.error(`No picture for the place "${p}". Draw one in play/engine/pictures/pictures.js.`); process.exit(1); }
let n = 0;
for (const place of places) for (const year of [1961, 1979, 1991, 2026]) for (const hour of [0, 6, 12, 18.5, 23.9]) for (const [w, h, vw, vh] of [[320, 568, 320, 240], [360, 640, 360, 300], [1366, 768, 860, 768]]) for (const t of [0, 3.3]) {
  const people = Object.keys(P.LOOKS).map((look, i) => ({ look, x: i - 6, d: (i % 5) * 2 - 1, pose: ['idle', 'walk', 'talk', 'cheer', 'sit', 'wave', 'dance'][i % 7], face: i % 2 ? 1 : -1, elder: i === 2, talk: i === 1, holds: [null, 'paper', 'flag'][i % 3] }));
  try { P.picture(g, { w, h, vw, vh, t, place, year, hour, people, out: hour > 18, flag: t / 4, stage: true, drums: 1, radio: true, fireworks: true, cheer: true, span: 4, age: t }); n++; } catch (e) { console.error(`${place} ${year} ${hour}:00 at ${w}x${h}: ${e.message}`); process.exit(1); }
}
// an artist's picture: used once it has loaded, at its true size, and never missed if it fails
const imgs = []; global.Image = class { constructor() { this.width = 200; this.height = 100; imgs.push(this); } };
P.art('prop:table', 'table.webp'); P.art('chanda', 'chanda.webp'); const seen = []; g.drawImage = (im, x, y, w, h) => { check('drawImage', [x, y, w, h]); seen.push([im, w, h]); };
const show = () => { seen.length = 0; P.picture(g, { w: 360, h: 640, vw: 360, vh: 300, t: 1, place: 'market', year: 2026, hour: 12, span: 4, people: [{ look: 'chanda', x: -1, d: 0, pose: 'cheer', face: -1 }, { look: 'm1', x: 1, d: 0, pose: 'idle', face: 1 }], things: [{ thing: 'prop:table', tall: .86, x: 0, d: 0 }] }); return seen.length; };
if (show() !== 0) throw new Error('a picture was used before it had loaded'); imgs.forEach(i => i.onload());
if (show() !== 2) throw new Error(`expected the artist's person and table, got ${seen.length}`); const [person, table] = seen[0][0] === imgs[1] ? seen : [seen[1], seen[0]];
if (Math.abs(table[2] / person[2] - .86 / 1.72 / 1.02) > .01) throw new Error('the table is the wrong size beside a person');
console.log(`All good: ${n} pictures of ${places.size} places, ${calls} strokes.`);
