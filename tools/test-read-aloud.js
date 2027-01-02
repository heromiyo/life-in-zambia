#!/usr/bin/env node
// Tests for "Listen": the words, the phone's voice it picks, and the recordings. Usage: node tools/test-read-aloud.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), { lines, PANEL, OUT } = require('./voice/list-lines.js');
const { clean, pickVoice, key } = window.LIZ.ReadAloud, v = (name, lang, localService = true, d = false) => ({ name, lang, localService, default: d });
assert.strictEqual(clean('🚶 Walk with Uncle'), 'Walk with Uncle'); assert.strictEqual(clean('✍️ Sign 👨‍👩‍👧 it'), 'Sign it');
assert.strictEqual(clean('You have K2,850 today.'), 'You have 2,850 kwacha today.'); assert.strictEqual(clean('K10 million for a phone'), '10 million kwacha for a phone');
assert.strictEqual(clean('K5. Then KK left'), '5 kwacha. Then KK left'); assert.strictEqual(clean('In 1,860 kilometres'), 'In 1,860 kilometres');
assert.strictEqual(pickVoice([v('us', 'en-US', true, true), v('za', 'en_ZA'), v('fr', 'fr-FR')]).name, 'za');
assert.strictEqual(pickVoice([v('a', 'en-AU'), v('us', 'en-US', true, true)]).name, 'us', 'the phone\'s own choice when none is from close by');
assert.strictEqual(pickVoice([v('Daniel', 'en-GB'), v('Ava (Premium)', 'en-US')]).name, 'Ava (Premium)', 'the clearer kind of voice first');
assert.strictEqual(pickVoice([v('far', 'en-GB', false), v('fr', 'fr-FR')]), null, 'a voice from the internet is never used');
// the recordings
assert.strictEqual(key('Good  morning.'), key('Good morning.')); assert.notStrictEqual(key('K5'), key('K6'));
// The voice only tells the story: it never says who speaks, and the story is in plain English. The owner asked for both.
const LOCAL = /\b(mwana|iwe|kaili|boi|awe|natotela|zikomo|muli|bwanji|shani|ndifye|bwino|pepani|chitenge|salaula|kantemba|nshima|kaloba)\b/i, TITLE = /\b(Ba|Ka) [A-Z]/, NAMES = /\b(Mulenga|Phiri|Chomba|Chanda|Mutale|Musonda|Mwaka|Mwila|Chileshe|Nosiku)\b/;
for (const l of lines) { assert.ok(!LOCAL.test(l.text) && !TITLE.test(l.text), `plain English, please: "${l.text}" (${l.from})`); assert.ok(!NAMES.test(l.text), `the voice says the name of a made-up person: "${l.text}" (${l.from})`); }
assert.strictEqual(new Set(lines.map(l => l.key)).size, lines.length);
const code = fs.readFileSync(path.join(__dirname, '../play/engine/street/street.js'), 'utf8') + fs.readFileSync(path.join(__dirname, '../play/engine/story/read-aloud.js'), 'utf8'); for (const [, t] of PANEL) assert.ok(code.includes(t), `the game no longer says "${t}": change PANEL in tools/voice/list-lines.js`);
const have = fs.existsSync(path.join(OUT, 'list.txt')) ? fs.readFileSync(path.join(OUT, 'list.txt'), 'utf8').split('\n').filter(Boolean) : [], files = fs.existsSync(OUT) ? fs.readdirSync(OUT).filter(f => f.endsWith('.mp3')) : [];
for (const k of have) for (const e of ['.mp3', '.webm']) assert.ok(fs.statSync(path.join(OUT, k + e)).size > 600, k + e + ' is empty'); const known = new Set(lines.map(l => l.key)); for (const k of have) assert.ok(known.has(k), `${k} is a recording of words the story no longer says: run node tools/voice/list-lines.js --tidy`);
assert.strictEqual(files.length, have.length, 'the list and the folder hold different recordings: run node tools/voice/list-lines.js --tidy');
console.log(`All good: ${have.length} of ${lines.length} lines are recorded; the phone's own voice reads the rest.`);
