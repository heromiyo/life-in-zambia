#!/usr/bin/env node
// Every line the story can say aloud, with the name its recording has. The name comes from the words themselves, so a line
// whose words change loses its recording, and the phone's own voice reads it until it is recorded again.
// Usage: node tools/voice/list-lines.js           what is recorded and what is missing
//        node tools/voice/list-lines.js --json    the lines, for make-voice.py
//        node tools/voice/list-lines.js --tidy    write the list the game reads, and delete recordings nothing uses
'use strict';
const fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '../..'), C = path.join(ROOT, 'play/content'), LIZ = require('../../play/engine/story/story.js');
global.window = global.window || {}; require('../../play/engine/story/read-aloud.js'); const { key, VOICE } = global.window.LIZ.ReadAloud, OUT = path.join(ROOT, 'play', VOICE);
const read = f => fs.readFileSync(path.join(C, f), 'utf8'), names = f => read(f).split('\n').map(s => s.trim()).filter(s => s && s[0] !== '#');
const lines = new Map(), add = (who, text, from) => { text = String(text).replace(/\s+/g, ' ').trim(); if (text && !lines.has(key(who, text))) lines.set(key(who, text), { key: key(who, text), who, text, from }); };
const nameOf = {}; for (const f of fs.readdirSync(path.join(C, 'characters')).filter(f => f.endsWith('.character'))) { const { character } = LIZ.parseCharacter(read('characters/' + f), f); nameOf[f.replace('.character', '')] = character.name; }
// what the story panel itself says; tools/test-read-aloud.js checks that the game still uses these words
const PANEL = [['', 'What do you do?'], ['', 'Or'], ['', 'Meanwhile in Zambia'], ['Ba Mulenga', 'That is the whole story, mwana. You made it to 2027! Now live your own life in Lusaka.'], ['', 'Ask a friend what they would have done'], ['', 'Make my picture'], ['', 'Play the story again']];
PANEL.forEach(([w, t]) => add(w, t, 'the story panel'));
for (const [dir, list] of [['chapters', 'chapters/chapters.txt'], ['everyday', 'everyday/everyday.txt']]) for (const f of names(list)) for (const l of LIZ.parseScene(read(`${dir}/${f}`), f).scene.lines) {
  if (l.choose) l.choose.forEach(o => add('', o.text.replace(/^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u, ''), f)); else add(l.who === 'you' ? 'You' : nameOf[l.who] || l.who, l.text, f);
}
for (const c of JSON.parse(read('history/history-chapters.json')).chapters) { add('', c.you, c.id); for (const m of c.moments) { add('', m.do, c.id); add('', m.story, c.id); add('', m.fact.text, c.id); } }
for (const who of new Set([...lines.values()].map(l => l.who))) if (who && who !== 'You') add('', who + '.', 'the name of who speaks');
module.exports = { lines: [...lines.values()], PANEL, OUT };
if (require.main === module) {
  const have = new Set(fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(f => f.endsWith('.mp3') && fs.existsSync(path.join(OUT, f.replace('.mp3', '.webm')))).map(f => f.slice(0, -4)) : []), all = module.exports.lines, missing = all.filter(l => !have.has(l.key));
  if (process.argv.includes('--json')) { process.stdout.write(JSON.stringify(all)); return; }
  if (process.argv.includes('--tidy')) { for (const k of have) if (!lines.has(k)) { for (const e of ['.mp3', '.webm']) fs.rmSync(path.join(OUT, k + e), { force: true }); have.delete(k); } fs.writeFileSync(path.join(OUT, 'list.txt'), all.filter(l => have.has(l.key)).map(l => l.key).join('\n') + '\n'); }
  console.log(`${all.length - missing.length} of ${all.length} lines are recorded.`); missing.slice(0, 20).forEach(l => console.log(`  not yet: ${l.from}: ${l.who ? l.who + ': ' : ''}${l.text}`));
}
