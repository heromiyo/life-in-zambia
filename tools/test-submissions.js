#!/usr/bin/env node
// Tests for "add your story with your AI": the checks, the queue, the panel, the pull request and privacy.
// Usage: node tools/test-submissions.js       (Node 22, no installs, no network: every link check is a stand-in)
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs'), os = require('os'), path = require('path'), crypto = require('crypto'), { execFileSync } = require('child_process');
const S = require('../server/dev/stand-ins.cjs');

const SITE = 'https://lifeinzambia.com';
const IPS = ['198.51.100.23', '203.0.113.77', '2001:db8::42'];

// Link checks: every https link answers 200 unless the path says otherwise.
function linkStub(calls = []) {
  return async (url, opts = {}) => {
    calls.push({ url: String(url), method: opts.method || 'GET', headers: opts.headers || {}, body: opts.body });
    const u = new URL(url);
    if (u.pathname.includes('missing')) return new Response(null, { status: 404 });
    if (u.pathname.includes('blocked')) return new Response(null, { status: 403 });
    if (u.pathname.includes('to-http')) return new Response(null, { status: 301, headers: { location: 'http://example.org/page' } });
    if (u.pathname.includes('slow')) return new Promise((_, reject) => opts.signal?.addEventListener('abort', () => reject(new Error('aborted'))));
    return new Response(null, { status: 200 });
  };
}
globalThis.fetch = linkStub();

let worker;
async function setup(opts = {}) {
  worker = worker || await S.loadWorker();
  const env = S.makeEnv(opts);
  for (const [k, v] of Object.entries(opts.settings || {})) await env.DB.prepare('INSERT INTO settings (k, v, updated) VALUES (?, ?, ?)').bind(k, JSON.stringify(v), Date.now()).run();
  return env;
}
let rid = 0;
async function rpc(env, body, headers = {}) {
  const res = await worker.fetch(new Request(`${SITE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': IPS[0], ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) }), env, S.ctx);
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}
async function tool(env, name, args) {
  const r = await rpc(env, { jsonrpc: '2.0', id: ++rid, method: 'tools/call', params: { name, arguments: args } });
  assert.equal(r.status, 200); assert.ok(r.body.result, JSON.stringify(r.body));
  return r.body.result;
}

// A scene with a fixed header of 8 lines and a blank line, so the first spoken line is line 10.
const scene = (lines, h = {}) => [
  `chapter: ${h.chapter || 'independence'}`, `title: ${h.title || 'A night at the ground'}`, `place: ${h.place || 'ground'}`, `year: ${h.year || 1964}`,
  `time: ${h.time || '23:45'}`, `crowd: ${h.crowd || '30 celebrating'}`, `cast: ${h.cast || 'elder, neighbour, you'}`, '# a made-up family', '', ...lines, ''].join('\n');
const SRC = (lines, url = 'https://www.legislation.gov.uk/ukpga/1964/65') => [{ url, publisher: 'legislation.gov.uk', lines }];
const GOOD = scene([
  'elder (wave): Come closer, mwana. Hold the paper flag high.',
  'neighbour: It is 24 October 1964. After tonight this country is called Zambia.',
  'elder: A message from the Queen is read, then the papers are handed over. [fact 4]',
  '> crowd cheers',
  'you (cheer): Zambia!',
]);
const GOOD_SOURCES = SRC([11]);

async function submit(env, text, sources, extra = {}) { return tool(env, 'submit_scene', { text, sources, ...extra }); }
async function dump(env) {
  const db = env.DB._db, tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(r => r.name);
  return Object.fromEntries(tables.map(t => [t, db.prepare(`SELECT * FROM ${t}`).all().map(r => ({ ...r }))]));
}
async function panelAct(env, token, id, action, reason) {
  const r = await worker.fetch(new Request(`${SITE}/api/panel/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ id, action, reason }) }), env, S.ctx);
  return { ...(await r.json()), code: r.status }; // code: the HTTP status; status: the story's status
}
const SEATS = names => [
  { id: 'historian-1', role: 'historian', name: names.historian ?? 'Test Historian' }, { id: 'educator-1', role: 'educator', name: names.educator ?? 'Test Educator' },
  { id: 'journalist-1', role: 'journalist', name: names.journalist ?? 'Test Journalist' }, { id: 'maintainer-1', role: 'maintainer', name: names.maintainer ?? 'Test Maintainer' }];
const tok = () => crypto.randomBytes(32).toString('hex');
function panelEnv(names = {}, extra = {}) {
  const t = { historian: tok(), educator: tok(), journalist: tok(), maintainer: tok() };
  return setup({ secrets: { PANEL_TOKEN_HISTORIAN_1: t.historian, PANEL_TOKEN_EDUCATOR_1: t.educator, PANEL_TOKEN_JOURNALIST_1: t.journalist, PANEL_TOKEN_MAINTAINER_1: t.maintainer, ...(extra.secrets || {}) }, settings: { story_panel: SEATS(names), ...(extra.settings || {}) } }).then(env => ({ env, t }));
}

// ---------------- validator ----------------
test('validator: a bad scene gets plain-English problems, a good one "All good"', async () => {
  const env = await setup();
  const bad = await tool(env, 'validate_scene', { text: 'title: x\nplace: stadium\nyear: 1964\ntime: 14:00\ncrowd: 200 dancing\ncast: kaunda, you\n\nkaunda (dance): Tonight we are free!\n> you jumps\n' });
  const p = bad.structuredContent.problems.join('\n');
  for (const want of ['"place: stadium" is not in', 'crowd mood "dancing"', 'too heavy for cheap phones', 'no file content/characters/kaunda.character', '"(dance)" is not a gesture', 'the words say it is night', 'stage direction "you jumps"']) assert.ok(p.includes(want), `missing: ${want}\n${p}`);
  const ok = await tool(env, 'validate_scene', { text: GOOD });
  assert.equal(ok.content[0].text, 'All good.');
});

test('validator: new characters must be made up, use a free role and be in the cast', async () => {
  const env = await setup();
  const text = scene(['mama-mwila: Muli shani?'], { cast: 'mama-mwila, you' });
  const real = await tool(env, 'validate_scene', { text, characters: [{ role: 'mama-mwila', text: 'name: Mama Mwila\nlook: f1' }] });
  assert.ok(real.structuredContent.problems.some(x => x.includes('must be made up')));
  const taken = await tool(env, 'validate_scene', { text, characters: [{ role: 'elder', text: 'name: X\nlook: f1\nmade-up: yes' }] });
  assert.ok(taken.structuredContent.problems.some(x => x.includes('already in the game')));
  const fine = await tool(env, 'validate_scene', { text, characters: [{ role: 'mama-mwila', text: 'name: Mama Mwila\nlook: f1\nmade-up: yes\nabout: made up' }] });
  assert.equal(fine.content[0].text, 'All good.');
  const bigCrowd = await tool(env, 'validate_scene', { text: 'x'.repeat(9000) });
  assert.ok(bigCrowd.structuredContent.problems.some(x => x.includes('Keep it under 8000')));
});

// ---------------- sources ----------------
test('sources: a history line without a source, http links, short links and private hosts are refused', async () => {
  const env = await setup();
  const none = await submit(env, GOOD, []);
  assert.ok(none.isError); assert.ok(none.structuredContent.problems.some(x => x.startsWith('Line 11 states something about history')));
  const http = await submit(env, GOOD, SRC([11], 'http://www.legislation.gov.uk/ukpga/1964/65'));
  assert.ok(http.structuredContent.problems.some(x => x.includes('must start with https://')));
  const short = await submit(env, GOOD, SRC([11], 'https://bit.ly/abc'));
  assert.ok(short.structuredContent.problems.some(x => x.includes('short links')));
  for (const u of ['https://127.0.0.1/x', 'https://localhost/x', 'https://[::1]/x', 'https://intranet.local/x', 'https://user:pw@example.org/x', 'https://example.org:8443/x']) {
    const r = await submit(env, GOOD, SRC([11], u)); assert.ok(r.isError, u);
  }
  const wrongLine = await submit(env, GOOD, SRC([99]));
  assert.ok(wrongLine.structuredContent.problems.some(x => x.includes('line 99 of the scene is not a line someone says')));
  assert.equal((await dump(env)).story_submissions.length, 0, 'nothing is stored when checks fail');
});

test('sources: links are opened; 404, redirects to http and timeouts fail, a site that blocks checks is noted', async () => {
  const env = await setup({ settings: { story_source_timeout_ms: 1000 } });
  const missing = await submit(env, GOOD, SRC([11], 'https://example.org/missing'));
  assert.ok(missing.structuredContent.problems.some(x => x.includes('404')));
  const toHttp = await submit(env, GOOD, SRC([11], 'https://example.org/to-http'));
  assert.ok(toHttp.structuredContent.problems.some(x => x.includes('not https')));
  const slow = await submit(env, GOOD, SRC([11], 'https://example.org/slow'));
  assert.ok(slow.structuredContent.problems.some(x => x.includes('did not answer within 1 seconds')));
  const blocked = await submit(env, GOOD, SRC([11], 'https://example.org/blocked'));
  assert.ok(blocked.structuredContent.ok, JSON.stringify(blocked.structuredContent));
  assert.ok(blocked.structuredContent.notes.some(x => x.includes('blocks automatic checks')));
});

// ---------------- safety ----------------
test('safety: incitement, hate, phone numbers, emails and NRC numbers are refused and nothing is stored', async () => {
  const env = await setup();
  const cases = {
    "Let's burn the market tomorrow.": 'hurt others or damage property',
    'Tonga people are dogs.': 'insults a whole tribe',
    'Call me on 0977 123 456.': 'phone number',
    'Write to ba.mulenga@example.com for more.': 'email address',
    'My NRC is 123456/10/1.': 'NRC number',
  };
  for (const [line, want] of Object.entries(cases)) {
    const r = await submit(env, scene([...GOOD.split('\n').slice(9, 12), `neighbour: ${line}`]), GOOD_SOURCES);
    assert.ok(r.isError, line); assert.ok(r.structuredContent.problems.some(x => x.includes(want)), `${line}: ${r.structuredContent.problems}`);
  }
  assert.equal((await dump(env)).story_submissions.length, 0);
});

test('safety: an accusation against a named politician is held for the panel, not published', async () => {
  const env = await setup();
  const text = scene(['elder: Some people said Hichilema is a thief, but nobody showed proof.', 'neighbour: Others say that is a lie. Read both.'], { chapter: 'termlimits2026', year: 2026, place: 'civic', time: '18:00', crowd: '5 gathering', title: 'Talk at the Civic Centre' });
  const r = await submit(env, text, [{ url: 'https://www.lusakatimes.com/2026/12/22/x', lines: [10] }, { url: 'https://www.maravipost.com/y', lines: [10] }]);
  assert.ok(r.structuredContent.ok, JSON.stringify(r.structuredContent));
  assert.equal(r.structuredContent.status, 'auto_checked');
  assert.ok(r.structuredContent.held_for_panel.some(x => x.includes('next to an accusation')));
  const page = await (await worker.fetch(new Request(`${SITE}/review/${r.structuredContent.id}`), env, S.ctx)).text();
  assert.ok(!page.includes('is a thief'), 'a held story is not shown to the public');
});

test('safety: the admin word list and rule list are used', async () => {
  const env = await setup({ settings: { story_blocked_words: ['chibuku'], story_safety_rules: [{ kind: 'test', action: 'flag', pattern: 'paper flag', reason: 'Test rule: a person reads it.' }] } });
  const banned = await submit(env, scene([...GOOD.split('\n').slice(9, 12), 'neighbour: Bring the chibuku!']), GOOD_SOURCES);
  assert.ok(banned.structuredContent.problems.some(x => x.includes('"chibuku"')));
  const flagged = await submit(env, GOOD, GOOD_SOURCES);
  assert.equal(flagged.structuredContent.status, 'auto_checked');
  assert.ok(flagged.structuredContent.held_for_panel.includes('Test rule: a person reads it.'));
});

// ---------------- duplicates ----------------
test('duplicates: a copy of a game scene or of a queued story is refused; a near copy is held', async () => {
  const env = await setup();
  const game = fs.readFileSync(path.join(S.GAME, 'play/content/chapters/1964-independence-night.scene'), 'utf8');
  const spoken = game.split('\n').map((l, i) => [l.trim(), i + 1]).filter(([l]) => /^(@[a-z0-9-]+\s+)?[a-z][a-z0-9-]*\s*(\([a-z ]+\))?\s*:/i.test(l) && !/^(title|chapter|place|year|time|crowd|cast|props)\s*:/i.test(l)).map(x => x[1]);
  const copy = await submit(env, game, SRC(spoken));
  assert.ok(copy.structuredContent.problems.some(x => x.includes("the same as the game's scene 1964-independence-night.scene")), JSON.stringify(copy.structuredContent));
  const first = await submit(env, GOOD, GOOD_SOURCES); assert.ok(first.structuredContent.ok);
  const again = await submit(env, GOOD.replace('title: A night at the ground', 'title: Another title'), GOOD_SOURCES);
  assert.ok(again.structuredContent.problems.includes('This story is already in the review queue.'));
  const near = await submit(env, GOOD.replace('you (cheer): Zambia!', 'you (cheer): Zambia, one Zambia!'), GOOD_SOURCES);
  assert.equal(near.structuredContent.status, 'auto_checked');
  assert.ok(near.structuredContent.held_for_panel.some(x => x.startsWith(`Very like submission ${first.structuredContent.id}`)));
});

// ---------------- politics ----------------
const POL = { chapter: 'termlimits2026', year: 2026, place: 'civic', time: '18:00', crowd: '8 gathering', title: 'Term limits at the Civic Centre' };
test('politics: a one-sided political story is held for the panel', async () => {
  const env = await setup();
  const r = await submit(env, scene(['elder: Parliament talked about term limits this month. [fact 1]', 'elder: Term limits must go. There is only one right answer.'], POL), []);
  assert.ok(r.structuredContent.ok);
  assert.equal(r.structuredContent.status, 'auto_checked');
  assert.ok(r.structuredContent.held_for_panel.some(x => x.includes('shows only one side')));
});
test('politics: a story that shows both sides opens for public review', async () => {
  const env = await setup();
  const r = await submit(env, scene(['elder: Parliament talked about term limits this month. [fact 1]', 'neighbour: Supporters say a leader needs more time to finish the work.', 'elder: Critics say the two-term limit protects everyone. Read both, then decide.'], POL), [{ url: 'https://www.lusakatimes.com/a', lines: [] }, { url: 'https://www.maravipost.com/b', lines: [] }]);
  assert.ok(r.structuredContent.ok, JSON.stringify(r.structuredContent));
  assert.equal(r.structuredContent.status, 'public_review');
  assert.deepEqual(r.structuredContent.held_for_panel, []);
});

// ---------------- panel ----------------
test('panel: tokens, roles, names and the order of steps are enforced', async () => {
  const { env, t } = await panelEnv({ educator: '' });
  const id = (await submit(env, GOOD, GOOD_SOURCES)).structuredContent.id;
  assert.equal((await panelAct(env, 'x'.repeat(64), id, 'fact_check')).code, 401);
  assert.equal((await panelAct(env, t.educator, id, 'fact_check')).code, 403, 'a seat with no name cannot act');
  assert.equal((await panelAct(env, t.historian, id, 'approve')).code, 409, 'approve needs fact check first');
  assert.equal((await panelAct(env, t.historian, id, 'reject', 'no')).code, 400, 'a reject needs a real reason');
  assert.equal((await panelAct(env, t.historian, id, 'fact_check')).code, 200);
  assert.equal((await panelAct(env, t.journalist, id, 'merged')).code, 403, 'a journalist cannot mark merged');
  const one = await panelAct(env, t.journalist, id, 'approve');
  assert.ok(one.message.includes('historian'), one.message);
  const two = await panelAct(env, t.historian, id, 'approve');
  assert.equal(two.status, 'approved'); assert.ok(two.pullRequest.prepared);
  assert.equal((await panelAct(env, t.historian, id, 'merged')).code, 403, 'only a maintainer marks merged');
  assert.equal((await panelAct(env, t.maintainer, id, 'merged')).status, 'merged');
});

test('panel: political stories need a historian and a journalist; admin-issued tokens are stored hashed', async () => {
  const { env, t } = await panelEnv();
  const queue = await S.loadModule('stories/queue.js'), settings = { story_panel: SEATS({}) };
  const issued = await queue.issuePanelToken(env, settings, 'educator-1');
  const stored = (await dump(env)).panel_tokens[0];
  assert.notEqual(stored.token_hash, issued); assert.equal(stored.token_hash, crypto.createHash('sha256').update(issued).digest('hex'));
  const r = await submit(env, scene(['elder: Parliament talked about term limits this month. [fact 1]', 'neighbour: Supporters say a leader needs more time.', 'elder: Critics say the limit protects everyone.'], POL), [{ url: 'https://www.lusakatimes.com/a' }, { url: 'https://www.maravipost.com/b' }]);
  const id = r.structuredContent.id;
  await panelAct(env, t.historian, id, 'fact_check');
  await panelAct(env, t.historian, id, 'approve');
  const edu = await panelAct(env, issued, id, 'approve');
  assert.equal(edu.status, 'fact_check'); assert.ok(edu.message.includes('journalist'), edu.message);
  assert.equal((await panelAct(env, t.journalist, id, 'approve')).status, 'approved');
  await queue.revokePanelToken(env, 'educator-1');
  assert.equal((await panelAct(env, issued, id, 'reject', 'testing a revoked token')).code, 401);
});

// ---------------- votes ----------------
test('votes: anyone can vote; reports hide a story after the admin threshold; the rate limit stops floods', async () => {
  const env = await setup({ settings: { story_hide_after_problem_reports: 2 }, limits: { vote: 3 } });
  const { id } = (await submit(env, GOOD, GOOD_SOURCES)).structuredContent;
  const post = (body, ip) => worker.fetch(new Request(`${SITE}/review/${id}/vote`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': ip }, body }), env, S.ctx);
  assert.equal((await post('kind=useful', IPS[1])).headers.get('location'), `/review/${id}?done=voted`);
  assert.equal((await post('kind=problem&reason=Not+a+reason', IPS[1])).headers.get('location'), `/review/${id}?done=bad`);
  assert.equal((await post(`kind=problem&reason=${encodeURIComponent('A fact is wrong')}&note=${encodeURIComponent('call 0977 123 456')}`, IPS[1])).headers.get('location'), `/review/${id}?done=reported`);
  assert.equal((await post('kind=useful', IPS[1])).headers.get('location'), `/review/${id}?done=slow`, 'fourth vote in a minute from one address');
  await post(`kind=problem&reason=${encodeURIComponent('A fact is wrong')}`, IPS[2]);
  const d = await dump(env);
  assert.equal(d.story_submissions[0].hidden, 1); assert.equal(d.story_submissions[0].useful, 1); assert.equal(d.story_submissions[0].problems, 2);
  assert.equal(d.story_problem_reports[0].note, null, 'a note with a phone number is dropped');
  const list = await (await worker.fetch(new Request(`${SITE}/review`), env, S.ctx)).text();
  assert.ok(!list.includes(id), 'a hidden story leaves the public list');
});

// ---------------- privacy ----------------
test('privacy: no table has a personal column and no IP address is stored anywhere', async () => {
  const { env, t } = await panelEnv();
  const schema = fs.readFileSync(path.join(S.GAME, 'server/schema.sql'), 'utf8');
  const cols = [...schema.matchAll(/^\s+([a-z_]+)\s+(TEXT|INTEGER)/gm)].map(m => m[1]);
  const personal = cols.filter(c => /(^|_)(ip|ips|email|phone|msisdn|user|username|account|device|agent|cookie|address|nrc|fingerprint_ip)(_|$)/.test(c));
  assert.deepEqual(personal, [], `personal columns: ${personal}`);
  const { id } = (await tool(env, 'submit_scene', { text: GOOD, sources: GOOD_SOURCES })).structuredContent;
  for (const ip of IPS) await worker.fetch(new Request(`${SITE}/review/${id}/vote`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': ip, 'user-agent': 'TestPhone/1.0' }, body: 'kind=useful' }), env, S.ctx);
  await panelAct(env, t.historian, id, 'fact_check'); await panelAct(env, t.historian, id, 'approve'); await panelAct(env, t.educator, id, 'approve');
  const all = JSON.stringify(await dump(env));
  for (const ip of IPS) assert.ok(!all.includes(ip), `IP ${ip} was stored`);
  assert.ok(!all.includes('TestPhone'), 'the user agent was stored');
  for (const secret of Object.values(t)) assert.ok(!all.includes(secret), 'a panel token was stored');
  const row = (await dump(env)).story_submissions[0];
  assert.deepEqual(Object.keys(row).sort(), ['chapter', 'characters', 'checks', 'created', 'file_name', 'fingerprint', 'flags', 'github_issue', 'hidden', 'id', 'place', 'political', 'pr', 'pr_url', 'problems', 'reason', 'scene', 'sources', 'status', 'title', 'updated', 'useful', 'year']);
});

// ---------------- MCP protocol ----------------
test('mcp: protocol errors, notifications, origins, size limit and methods', async () => {
  const env = await setup();
  assert.equal((await rpc(env, '{not json')).body.error.code, -32700);
  assert.equal((await rpc(env, { jsonrpc: '2.0', id: 1, method: 'nope' })).body.error.code, -32601);
  assert.equal((await rpc(env, { jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.equal((await rpc(env, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'rm_rf' } })).body.error.code, -32602);
  assert.equal((await rpc(env, { jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await rpc(env, { jsonrpc: '2.0', id: 1, method: 'ping' }, { origin: 'https://claude.ai' })).status, 200);
  assert.equal((await rpc(env, { jsonrpc: '2.0', id: 1, method: 'ping' }, { 'mcp-protocol-version': '1999-01-01' })).status, 400);
  assert.equal((await rpc(env, JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: { pad: 'x'.repeat(70000) } }))).status, 413);
  const batch = await rpc(env, [{ jsonrpc: '2.0', id: 1, method: 'ping' }, { jsonrpc: '2.0', method: 'notifications/initialized' }]);
  assert.equal(batch.body.length, 1);
  assert.equal((await worker.fetch(new Request(`${SITE}/mcp`), env, S.ctx)).status, 405);
  const init = await rpc(env, { jsonrpc: '2.0', id: 9, method: 'initialize', params: { protocolVersion: '2025-03-26' } });
  assert.equal(init.body.result.protocolVersion, '2025-03-26');
  const list = await rpc(env, { jsonrpc: '2.0', id: 10, method: 'tools/list' });
  assert.deepEqual(list.body.result.tools.map(x => x.name), ['get_story_guide', 'list_eras', 'list_places', 'list_characters', 'get_examples', 'validate_scene', 'submit_scene', 'check_submission']);
});

// ---------------- settings, escaping ----------------
test('settings: the admin checks refuse bad values', async () => {
  const { checkStorySetting, STORY_DEFAULTS } = await S.loadModule('stories/settings.js');
  for (const [k, v] of Object.entries(STORY_DEFAULTS)) assert.equal(checkStorySetting(k, v), null, `default ${k} must pass its own check`);
  assert.ok(checkStorySetting('story_safety_rules', [{ kind: 'x', action: 'reject', pattern: '(', reason: 'r' }]));
  assert.ok(checkStorySetting('story_panel', [{ id: 'boss-1', role: 'president', name: '' }]));
  assert.ok(checkStorySetting('story_panel', [{ id: 'historian-1', role: 'historian', name: '<script>' }]));
  assert.ok(checkStorySetting('story_duplicate_threshold', 5));
  assert.ok(checkStorySetting('story_github_repo', 'not a repo'));
  assert.ok(checkStorySetting('story_mcp_allowed_origins', ['http://insecure.example']));
});

test('pages: everything a writer sends is escaped', async () => {
  const env = await setup();
  const text = scene(['elder: <script>alert(1)</script> "quoted" & more', 'neighbour: It is 24 October 1964. [fact 3]'], { title: 'The <b>night</b> & "us"' });
  const r = await submit(env, text, [{ url: 'https://example.org/page?a=<x>', publisher: '<img src=x onerror=alert(1)>' }]);
  assert.ok(r.structuredContent.ok, JSON.stringify(r.structuredContent));
  const page = await (await worker.fetch(new Request(`${SITE}/review/${r.structuredContent.id}`), env, S.ctx)).text();
  assert.ok(!page.includes('<script>alert') && !page.includes('<img src=x') && !page.includes('<b>night'));
  assert.ok(page.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
  const res = await worker.fetch(new Request(`${SITE}/review/${r.structuredContent.id}`), env, S.ctx);
  assert.ok(res.headers.get('content-security-policy').includes("script-src 'self'"));
});

// ---------------- pull request ----------------
test('pull request: with a token and repo it calls the GitHub API in order and never stores the token', async () => {
  const calls = [], stub = linkStub(calls), repo = 'example-owner/lifeinzambia';
  const chapters = fs.readFileSync(path.join(S.GAME, 'play/content/chapters/chapters.txt'), 'utf8');
  globalThis.fetch = async (url, opts = {}) => {
    const u = new URL(url); if (u.hostname !== 'api.github.com') return stub(url, opts);
    calls.push({ url: String(url), method: opts.method, auth: opts.headers.authorization, body: opts.body ? JSON.parse(opts.body) : null });
    const p = u.pathname.replace(`/repos/${repo}`, '');
    const ok = data => new Response(JSON.stringify(data), { status: 200, headers: { 'content-type': 'application/json' } });
    if (opts.method === 'GET' && p === '/git/ref/heads/main') return ok({ object: { sha: 'abc123' } });
    if (opts.method === 'POST' && p === '/git/refs') return ok({});
    if (opts.method === 'GET' && p.endsWith('/chapters.txt')) return ok({ sha: 'sha-chapters', content: Buffer.from(chapters).toString('base64') });
    if (opts.method === 'PUT') return ok({});
    if (opts.method === 'POST' && p === '/pulls') return ok({ html_url: `https://github.com/${repo}/pull/7`, number: 7 });
    return new Response('{}', { status: 404 });
  };
  try {
    const token = 'ghp_test_not_a_real_token_000000000000';
    const { env, t } = await panelEnv({}, { secrets: { GITHUB_TOKEN: token }, settings: { story_github_repo: repo } });
    const { id } = (await submit(env, GOOD, GOOD_SOURCES, { github_issue: 12 })).structuredContent;
    await panelAct(env, t.historian, id, 'fact_check'); await panelAct(env, t.historian, id, 'approve');
    const done = await panelAct(env, t.educator, id, 'approve');
    assert.equal(done.pullRequest.url, `https://github.com/${repo}/pull/7`);
    const gh = calls.filter(c => c.url.startsWith('https://api.github.com'));
    assert.deepEqual(gh.map(c => `${c.method} ${new URL(c.url).pathname.replace(`/repos/${repo}`, '')}`), [
      'GET /git/ref/heads/main', 'POST /git/refs', 'PUT /contents/play/content/chapters/1964-a-night-at-the-ground.scene', 'GET /contents/play/content/chapters/chapters.txt', 'PUT /contents/play/content/chapters/chapters.txt', 'POST /pulls']);
    assert.ok(gh.every(c => c.auth === `Bearer ${token}`));
    assert.ok(Buffer.from(gh[4].body.content, 'base64').toString().endsWith('1964-a-night-at-the-ground.scene\n'));
    assert.ok(gh[5].body.body.includes('Closes #12') && gh[5].body.body.includes('Test Historian, historian'));
    assert.ok(!JSON.stringify(await dump(env)).includes(token), 'the GitHub token was stored');
  } finally { globalThis.fetch = linkStub(); }
});

test('pull request: without a token the prepared patch applies and the game content still passes check-content', async () => {
  const { env, t } = await panelEnv();
  const characters = [{ role: 'mama-mwila', text: 'name: Mama Mwila\nlook: f1\nmade-up: yes\nabout: A made-up mother.' }];
  const text = scene(['mama-mwila (wave): Hold my hand. It is 24 October 1964.', 'elder: A message from the Queen is read. [fact 4]'], { cast: 'mama-mwila, elder, you', title: "Mama Mwila's flag" });
  const { id } = (await submit(env, text, SRC([10]), { characters })).structuredContent;
  await panelAct(env, t.historian, id, 'fact_check'); await panelAct(env, t.historian, id, 'approve');
  const pr = (await panelAct(env, t.educator, id, 'approve')).pullRequest;
  assert.ok(pr.prepared && pr.reason.includes('No GITHUB_TOKEN'));
  assert.deepEqual(pr.files, ['play/content/chapters/1964-mama-mwilas-flag.scene', 'play/content/characters/mama-mwila.character', 'play/content/chapters/chapters.txt']);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'liz-test-'));
  try {
    const copy = rel => { fs.mkdirSync(path.dirname(path.join(tmp, rel)), { recursive: true }); fs.cpSync(path.join(S.GAME, rel), path.join(tmp, rel), { recursive: true }); };
    ['play/content', 'play/engine/story/story.js', 'play/assets/characters/looks.json', 'tools/check-content.js'].forEach(copy);
    const check = () => { try { return { ok: true, out: execFileSync('node', [path.join(tmp, 'tools/check-content.js')], { encoding: 'utf8' }) }; } catch (e) { return { ok: false, out: String(e.stdout) }; } };
    const before = check();
    fs.writeFileSync(path.join(tmp, 'story.patch'), pr.patch);
    execFileSync('git', ['apply', 'story.patch'], { cwd: tmp, stdio: 'pipe' });
    const after = check();
    if (!before.ok) { console.log('   (skipped the check-content comparison: the live content folder has problems of its own right now)'); return; }
    assert.ok(after.ok, after.out);
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
