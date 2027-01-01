// Draws the small still picture of a pack from the pack itself, for packs that arrived as words only.
// Usage: node tools/make-pack-stills.cjs <folder that has @napi-rs/canvas in node_modules> <pack id> [more ids]
// Anyone without this can use play/add.html instead: it makes the same picture in the browser.
'use strict';
const fs = require('fs'), path = require('path'), [nm, ...ids] = process.argv.slice(2), { createCanvas } = require(path.join(path.resolve(nm), 'node_modules/@napi-rs/canvas'));
const E = '../play/engine/', LIZ = require(E + 'packs/format.js'); for (const f of ['story/story.js', 'pictures/pictures.js', 'packs/still.js']) Object.assign(LIZ, require(E + f));
const DIR = path.join(__dirname, '../play/packs'), { places } = LIZ.parsePlaces(fs.readFileSync(path.join(__dirname, '../play/content/places/places.txt'), 'utf8')), CH = path.join(__dirname, '../play/content/characters');
const filesOf = id => Object.fromEntries(fs.readdirSync(path.join(DIR, id)).filter(n => LIZ.Packs.TEXT_FILES.includes(n)).map(n => [n, fs.readFileSync(path.join(DIR, id, n), 'utf8')]));
const looks = Object.fromEntries(fs.readdirSync(CH).filter(f => f.endsWith('.character')).map(f => [f.replace('.character', ''), LIZ.parseCharacter(fs.readFileSync(path.join(CH, f), 'utf8'), f).character.look]));
const others = Object.fromEntries(fs.readdirSync(DIR, { withFileTypes: true }).filter(e => e.isDirectory()).map(e => [e.name, filesOf(e.name)]));
for (const id of ids) { const c = createCanvas(360, 600); LIZ.Packs.still(c.getContext('2d'), 360, 600, { id, files: filesOf(id) }, { looks, places, others, canvas: createCanvas }); const b = c.toBuffer('image/webp', 72); fs.writeFileSync(path.join(DIR, id, 'still.webp'), b); console.log(`play/packs/${id}/still.webp`, Math.ceil(b.length / 1024) + ' KB'); }
