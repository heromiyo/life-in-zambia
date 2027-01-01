#!/usr/bin/env node
// Lists every English line a player can read, ready for a translator to fill in. No installs needed.
//   node tools/list-words.js                       writes play/packs/words-to-translate.txt (every new language pack starts from it)
//   node tools/list-words.js play/packs/my-pack    adds lines that are new in the game to that pack, and keeps what is already translated
// Facts and their sources are left out: they stay in the words they were checked in.
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..'), PLAY = path.join(ROOT, 'play'), C = path.join(PLAY, 'content'), read = f => fs.readFileSync(f, 'utf8');
const LIZ = require('../play/engine/story/story.js'), P = require('../play/engine/packs/format.js').Packs;
const noPicture = s => s.replace(/^\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*\s*/u, '').trim(), plain = s => s.replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
const parts = [], part = (title, list) => parts.push([title, list]);
// the buttons and headings: the page's own words, then the ones the game writes while you play
const page = read(path.join(PLAY, 'index.html')).replace(/<(script|style)[\s\S]*?<\/\1>/g, '').split('<body>')[1] || '';
part('Buttons and headings', [...page.matchAll(/>([^<>]+)</g)].map(m => plain(m[1])).filter(s => /[A-Za-z]{2}/.test(s)).concat(['New life', 'Loading…', 'Next', 'Show me', 'Skip to today', 'Live it', 'Timeline', 'To midnight', 'Next: {}', 'On to {}', 'Life goes on', '{} · Life goes on', 'Happy New Year {}!', 'Make my picture', 'Keep living in Lusaka', 'Play it again', 'You', 'Your family', 'Roll again', 'Add to the game', 'A story, a person, a place, a sound or your language', 'Graphics', 'Pictures are faster on small phones', 'Start a new life', 'Your current life on this phone is replaced']));
part('People', fs.readdirSync(path.join(C, 'characters')).filter(f => f.endsWith('.character')).sort().map(f => LIZ.parseCharacter(read(path.join(C, 'characters', f)), f).character.name));
const scene = (title, text) => { const s = LIZ.parseScene(text).scene; part(`${title}: ${s.title}`, [s.title, ...s.lines.flatMap(l => (l.choose ? l.choose.map(o => noPicture(o.text)) : [l.text]))]); };
const listed = d => read(path.join(C, d)).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#')), history = JSON.parse(read(path.join(C, 'history/history-chapters.json'))).chapters;
for (const f of listed('chapters/chapters.txt')) { const t = read(path.join(C, 'chapters', f)); scene(f.slice(0, 4), t); const c = history.find(x => x.id === LIZ.parseScene(t).scene.chapter); if (c) part(`${c.year}, things to do`, [c.title, c.you, ...c.moments.flatMap(m => [m.do, m.story])]); }
for (const f of listed('everyday/everyday.txt')) scene('Everyday ' + f.slice(0, 4), read(path.join(C, 'everyday', f)));
const PK = path.join(PLAY, 'packs'); for (const d of fs.existsSync(PK) ? fs.readdirSync(PK).sort() : []) { const f = path.join(PK, d, 'story.scene'), p = path.join(PK, d, 'pack.txt'); if (fs.existsSync(f)) scene('Added story', read(f)); else if (fs.existsSync(p)) { const k = P.parsePack(read(p), d).pack; if (k.kind === 'character') part('Added person', [k.name]); } }

const target = process.argv[2], out = target ? path.join(ROOT, path.relative(ROOT, path.resolve(target)), 'words.txt') : path.join(PLAY, 'packs/words-to-translate.txt');
const have = target && fs.existsSync(out) ? P.parseWords(read(out)).words : new Map(), seen = new Set(), L = ['# Write your language after each "=". Leave a line empty if you are not sure; players see English there.', '# {} is a number the game fills in. Keep every {}.'];
for (const [title, list] of parts) { const fresh = list.filter(s => s && !s.includes(' =') && !seen.has(s) && seen.add(s)); if (fresh.length) L.push('', '# ' + title, ...fresh.map(s => `${s} = ${have.get(s) || ''}`.trimEnd())); }
const gone = [...have.keys()].filter(k => !seen.has(k)); if (gone.length) L.push('', '# No longer found in the game (kept in case they come back)', ...gone.map(k => `${k} = ${have.get(k)}`));
fs.writeFileSync(out, L.join('\n') + '\n'); console.log(`${path.relative(ROOT, out)}: ${seen.size} lines to translate${target ? `, ${[...have.keys()].filter(k => seen.has(k)).length} done` : ''}.`);
