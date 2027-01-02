#!/usr/bin/env node
// Tests for the moments a player can send to a friend (content/shares.txt, engine/story/shares.js). Usage: node tools/test-shares.js
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), PLAY = path.join(__dirname, '../play'), read = f => fs.readFileSync(path.join(PLAY, f), 'utf8');
const S = require('../play/engine/story/shares.js'), LIZ = require('../play/engine/story/story.js'), list = S.parse(read('content/shares.txt'));
const scenes = read('content/chapters/chapters.txt').split('\n').map(x => x.trim()).filter(x => x && x[0] !== '#').map(f => LIZ.parseScene(read('content/chapters/' + f), f).scene);
const street = read('engine/street/street.js'), off = new Set(/const OFF_PICTURE = new Set\(\[([^\]]+)\]/.exec(street)[1].match(/\w+/g));
assert.ok(list.length >= 6); const pages = new Set();
for (const m of list) {
  const sc = scenes.find(s => s.chapter === m.chapter), tags = sc && sc.lines.flatMap(l => l.choose || []).map(o => o.tag); assert.ok(sc, `${m.chapter} is not a chapter`);
  assert.ok(!off.has(m.chapter), `${m.chapter} can be read as taking a side, so it is never a message`); assert.ok(!pages.has(m.page), m.page + ' twice'); pages.add(m.page);
  assert.deepStrictEqual(Object.keys(m.say).sort(), [...tags].sort(), `${m.chapter}: one message for each choice`); assert.strictEqual(new Set(tags.map(S.short)).size, tags.length);
  assert.ok(m.title.length <= 65, `${m.chapter}: WhatsApp cuts a title this long`);
  for (const [t, say] of Object.entries(m.say)) {
    assert.ok(/\?$/.test(say) && say.length <= 190, `${t}: end in a question, and keep it short`);
    assert.ok(!/president|minister|party|\bPF\b|UPND|MMD|UNIP|vote|election|term|kaunda|chiluba|lungu|hichilema|sata/i.test(say + m.title), `${t}: no politics in a message`);
    assert.deepStrictEqual(S.open(list, `#s=${m.page}.${S.short(t)}`), { m, tag: t }); assert.ok(S.message(m, t).endsWith(`\nhttps://lifeinzambia.com/s/${m.page}#${S.short(t)}`));
  }
  const page = read(`s/${m.page}.html`), pic = path.join(PLAY, `history/pictures/${m.picture}.jpg`); assert.ok(page.includes(`/history/pictures/${m.picture}.jpg`) && page.includes('og:title')); assert.ok(fs.statSync(pic).size < 3e5, 'WhatsApp shows no picture over 300 KB');
}
for (const h of ['', '#', '#s=1899', '#s=1964.<b>', '#s=1964.gaveflag&x=1', '#s=2001.signed', null]) assert.strictEqual(S.open(list, h), null, String(h));
assert.strictEqual(S.open(list, '#s=1964').tag, null); assert.strictEqual(S.open(list, '#s=1964.nobody').tag, null);
assert.strictEqual(S.best(list, new Set(['voted1991', 'signed2001'])), null); assert.strictEqual(S.best(list, new Set(['keptflag1964', 'hug2012'])).tag, 'hug2012'); assert.strictEqual(S.best(list, new Set(['keptflag1964', 'hug2012']), 'independence').tag, 'keptflag1964');
for (const m of S.parse(fs.readFileSync(path.join(__dirname, '../play/content/shares.txt'), 'utf8'))) for (const k in m.say) { const x = S.sms(m, k); assert.ok(x.length <= 160 && /^[\n\x20-\x7e]+$/.test(x) && x.endsWith(S.link(m, k)), 'one plain SMS: ' + k); assert.ok(S.smsLink(m, k).startsWith('sms:?&body=')); }
console.log(`All good: ${list.length} moments to send, each with its page and picture, none about politics.`);
