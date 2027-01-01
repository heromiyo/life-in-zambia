#!/usr/bin/env node
// Starts a new pack for you, with everything to fill in. No installs needed.
//   node tools/new-pack.js story "The canoe to school"      (or: character, place, prop, sound, language)
//   node tools/new-pack.js --from sent.txt                  opens a pack somebody sent as one piece of text
'use strict';
const fs = require('fs'), path = require('path');
const LIZ = require('../play/engine/packs/format.js'), P = LIZ.Packs, DIR = path.join(__dirname, '..', 'play', 'packs'), T = path.join(__dirname, 'pack-templates');
const [what, ...rest] = process.argv.slice(2), stop = m => { console.log(m); process.exit(1); };
function put(id, files) {
  const dir = path.join(DIR, id); if (fs.existsSync(dir)) stop(`play/packs/${id} is already there. Pick another name.`);
  fs.mkdirSync(dir, { recursive: true }); for (const [n, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), t);
  console.log(`Made play/packs/${id} with ${Object.keys(files).join(', ')}.\n\nNext:\n1. Open the files and change the words.\n2. Add a small picture called still.webp (the "Add to the game" page, play/add.html, makes one).\n3. Check it:  node tools/check-packs.js ${id}\n4. See it:    python3 -m http.server 8000 --directory play   then open  http://localhost:8000/?pack=${id}`);
}
if (what === '--from') {
  if (!rest[0] || !fs.existsSync(rest[0])) stop('Say which file to open: node tools/new-pack.js --from sent.txt');
  const b = P.splitBundle(fs.readFileSync(rest[0], 'utf8')); if (b.errors.length) stop(b.errors.join('\n'));
  const id = b.id || P.idFrom(P.parsePack(b.files['pack.txt']).pack.name); if (!P.ID.test(id)) stop('I can\'t make a folder name from this pack. Give it a "name:" in ordinary letters.'); put(id, b.files);
} else {
  if (!Object.prototype.hasOwnProperty.call(P.KINDS, what || '')) stop(`Say what you want to add:\n${Object.entries(P.KINDS).map(([k, v]) => `  node tools/new-pack.js ${k} "Its name"`.padEnd(48) + v.say).join('\n')}`);
  const name = rest.join(' ').trim(), id = P.idFrom(name); if (!P.ID.test(id)) stop(`Give it a name: node tools/new-pack.js ${what} "Its name"`);
  const dir = path.join(T, what), files = Object.fromEntries(fs.readdirSync(dir).map(n => [n, fs.readFileSync(path.join(dir, n), 'utf8').replace(/NAME HERE/g, name)])); if (what === 'language') files['words.txt'] = fs.readFileSync(path.join(DIR, 'words-to-translate.txt'), 'utf8'); put(id, files);
}
