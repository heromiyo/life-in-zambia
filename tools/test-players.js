#!/usr/bin/env node
// Tests for the count of players: the game's half (play/engine/counts/players.js) and the server's (worker/index.js).
// Usage: node tools/test-players.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path'), P = require('../play/engine/counts/players.js');
const clock = Date.now(); Date.now = () => clock; // the whole test happens inside one minute
(async () => {
  // ---------- the server, with a pretend store ----------
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'players-')), file = path.join(dir, 'index.js'); fs.cpSync(path.join(__dirname, '../worker'), dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); // so Node reads them as modules
  const { default: worker, Players } = await import('file://' + file), kept = new Map();
  const storage = { get: async ks => new Map(ks.filter(k => kept.has(k)).map(k => [k, kept.get(k)])), put: async o => Object.entries(o).forEach(([k, v]) => kept.set(k, v)) };
  const counter = new Players({ storage }), env = { PLAYERS: { idFromName: n => n, get: () => ({ fetch: (u, o) => counter.fetch(new Request(u, o)) }) }, ASSETS: { fetch: async () => new Response('a file', { status: 404 }) } };
  const call = (o = {}) => worker.fetch(new Request(`https://${o.host || 'lifeinzambia.com'}${o.path || '/api/players'}`, { method: o.method || 'POST', body: o.method === 'GET' ? undefined : o.body || 'play', headers: { Origin: o.origin || `https://${o.host || 'lifeinzambia.com'}`, 'User-Agent': o.agent == null ? 'Mozilla/5.0 (Linux; Android 11) Chrome/120' : o.agent, 'CF-Connecting-IP': o.ip || '203.0.113.7' } }), env);
  const now = async () => (await call({ method: 'GET' })).json();
  assert.deepStrictEqual(await now(), { players: 0, friends: 0, since: null }, 'nobody yet');
  for (const o of [{ host: 'lifeinzambia.example.workers.dev' }, { origin: 'https://elsewhere.example' }, { agent: '' }, { agent: 'Googlebot/2.1' }, { agent: 'Mozilla/5.0 HeadlessChrome/120' }, { body: 'hello' }]) assert.strictEqual((await call(o)).status, 403, JSON.stringify(o));
  assert.deepStrictEqual(await (await call({ body: 'check' })).json(), { wouldCount: true, why: null }); assert.strictEqual((await (await call({ body: 'check', host: 'x.workers.dev' })).json()).wouldCount, false);
  assert.strictEqual((await call({ method: 'PUT' })).status, 405); assert.strictEqual(await (await call({ path: '/nothing' })).text(), 'a file', 'every other address is a file');
  assert.strictEqual((await now()).players, 0, 'none of those counted');
  const one = await (await call()).json(); assert.strictEqual(one.players, 1); assert.match(one.since, /^\d{4}-\d\d-\d\d$/);
  await call({ body: 'friend', ip: '203.0.113.8' }); assert.deepStrictEqual([(await now()).players, (await now()).friends], [2, 1]);
  let full = 0; for (let i = 0; i < 40; i++) if ((await call()).status === 429) full++; assert.strictEqual(full, 29, 'one place adds at most 12 a minute'); assert.strictEqual((await now()).players, 13);
  await Promise.all(Array.from({ length: 50 }, (_, i) => call({ ip: '198.51.100.' + i }))); assert.ok((await now()).players >= 14);
  assert.deepStrictEqual([...kept.keys()].sort(), ['friends', 'players', 'since'], 'only the totals and the day are kept'); assert.ok(![...kept.values()].some(v => /203\.0|198\.51/.test(v)), 'no address is kept');
  env.PLAYERS.get = () => { throw new Error('down'); }; assert.strictEqual((await call({ method: 'GET' })).status, 503, 'trouble is an error, never a made-up number');

  // ---------- the game ----------
  const phone = (o = {}) => { const mem = {}, sent = []; return { mem, sent, host: 'lifeinzambia.com', nav: {}, store: { keeps: () => true, get: k => mem[k], set: (k, v) => (mem[k] = v) }, fetch: async (u, h) => { sent.push([u, h.method || 'GET', h.body]); if (o.down) throw new Error('no connection'); return { ok: !o.full, json: async () => ({ players: 1234, friends: 2, since: '2027-01-02' }) }; }, ...o }; };
  let p = phone(); assert.ok(await P.add(p)); assert.ok(!(await P.add(p))); assert.deepStrictEqual(p.sent, [['/api/players', 'POST', 'play']], 'once per phone, one word'); assert.deepStrictEqual(Object.keys(p.mem), [P.KEY]);
  p = phone(); await P.add(p, true); assert.strictEqual(p.sent[0][2], 'friend');
  for (const o of [{ host: 'lifeinzambia.example.workers.dev' }, { host: 'localhost' }, { nav: { webdriver: true } }, { store: { keeps: () => false, get: () => null, set() {} } }]) { p = phone(o); assert.ok(!(await P.add(p))); assert.strictEqual(p.sent.length, 0, 'not counted: ' + JSON.stringify(o)); }
  for (const o of [{ down: true }, { full: true }]) { p = phone(o); assert.ok(!(await P.add(p))); assert.deepStrictEqual(p.mem, {}, 'tries again next time'); assert.strictEqual(await P.line(p), '', 'no number, no words'); }
  assert.strictEqual(await P.line(phone()), '1,234 players so far, since 2 January 2027. One per phone.'); assert.strictEqual(P.words({ players: 1, since: '2027-01-02' }), '1 player so far, since 2 January 2027. One per phone.');
  assert.strictEqual(P.words({ players: 0, since: null }), ''); assert.strictEqual(P.words(null), '');
  console.log('All good: each phone is counted once, only on the real site, and nothing about it is kept.');
})().catch(e => { console.error(e); process.exit(1); });
