#!/usr/bin/env node
// A local walk-through of "add your story with your AI": the same calls ChatGPT or Claude would make,
// run against the real worker code in plain Node with stand-ins for Cloudflare (server/dev/stand-ins.cjs).
// Usage: node tools/mcp-demo.cjs        (no installs, no network, nothing leaves this machine)
'use strict';
const S = require('../server/dev/stand-ins.cjs');
const crypto = require('crypto'), fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process');

const SITE = 'https://lifeinzambia.com';
const step = (n, t) => console.log(`\n\x1b[1m== Step ${n}: ${t}\x1b[0m`);
const indent = (s, n = 400) => String(s).split('\n').slice(0, n).map(l => '   ' + l).join('\n');

const GOOD_SCENE = `# Our family at the stadium, 24 October 1964. A made-up family. Facts come from the chapter "independence".
chapter: independence
title: Mama Mwila's paper flag
place: ground
year: 1964
time: 23:50
crowd: 40 celebrating
cast: mama-mwila, kabwe, you

mama-mwila (wave): Hold my hand, Kabwe. We walked all the way from Matero for this.
kabwe: Why did everyone go quiet?
mama-mwila: A message from the Queen is being read. Then the papers of independence are handed over. [fact 4]
> crowd cheers
kabwe (cheer): Is it midnight yet?
mama-mwila (point): Almost. From 24 October 1964 this country is the Republic of Zambia. Remember it.
choose: Wave your paper flag -> waved | Climb on Kabwe's shoulders -> climbed
@waved kabwe (laugh): Your flag is bigger than mine!
@climbed kabwe (laugh): Ow! You are heavy, but now you can see the pole.
`;
const CHARACTERS = [
  { role: 'mama-mwila', text: 'name: Mama Mwila\nlook: f1\nmade-up: yes\nabout: A made-up Lusaka mother who sewed her own paper flag for independence night.' },
  { role: 'kabwe', text: 'name: Kabwe\nlook: m1\nmade-up: yes\nabout: Her made-up nephew, eleven years old in 1964.' },
];
const BAD_SCENE = `title: Big day
place: stadium
year: 1964
time: 14:00
crowd: 200 dancing
cast: kaunda, you

kaunda (dance): Tonight we are free!
you: Thousands are here.
> you jumps
`;

(async () => {
  const worker = await S.loadWorker();
  // Panel tokens as Worker secrets (PANEL_TOKEN_<SEAT ID>). Random for this run and never printed.
  const tokens = { historian: crypto.randomBytes(32).toString('hex'), educator: crypto.randomBytes(32).toString('hex') };
  const env = S.makeEnv({ secrets: { PANEL_TOKEN_HISTORIAN_1: tokens.historian, PANEL_TOKEN_EDUCATOR_1: tokens.educator } });
  const history = JSON.parse(fs.readFileSync(path.join(S.GAME, 'play/content/history/history-chapters.json'), 'utf8'));
  const fact3 = history.chapters.find(c => c.id === 'independence').moments[2].fact; // Zambia Independence Act 1964

  // This demo runs offline, so the source link check gets a stand-in answer instead of opening the web.
  globalThis.fetch = async (url, opts = {}) => {
    console.log(`   (offline demo) link check ${opts.method || 'GET'} ${url} -> 200`);
    return new Response(null, { status: 200 });
  };

  let rpcId = 0;
  const mcp = async (method, params) => {
    const res = await worker.fetch(new Request(`${SITE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', 'mcp-protocol-version': '2025-06-18', 'cf-connecting-ip': '198.51.100.7' }, body: JSON.stringify({ jsonrpc: '2.0', id: ++rpcId, method, ...(params ? { params } : {}) }) }), env, S.ctx);
    const body = await res.json(); if (body.error) throw new Error(`${method}: ${body.error.message}`);
    return body.result;
  };
  const tool = async (name, args = {}) => { const r = await mcp('tools/call', { name, arguments: args }); return r; };

  step(1, 'initialize (the AI app connects to the story server)');
  const init = await mcp('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'demo-assistant', version: '1.0' } });
  console.log(indent(`server: ${init.serverInfo.title} ${init.serverInfo.version}, protocol ${init.protocolVersion}\ninstructions: ${init.instructions}`));
  await worker.fetch(new Request(`${SITE}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) }), env, S.ctx);

  step(2, 'tools/list (what the AI can do)');
  const { tools } = await mcp('tools/list');
  console.log(indent(tools.map(t => `${t.name.padEnd(17)} ${t.title}`).join('\n')));

  step(3, 'get_story_guide (the AI reads the rules and the format first)');
  const guide = (await tool('get_story_guide')).content[0].text;
  console.log(indent(guide.split('\n').filter(l => l.trim()).slice(0, 14).join('\n')));
  console.log(`   ... (${guide.length} characters in all)`);

  step(4, 'list_eras with chapter "independence" (the facts the AI can link with [fact N])');
  const ch = await tool('list_eras', { chapter: 'independence' });
  console.log(indent(ch.content[0].text.split('\n').slice(0, 9).join('\n')));

  step(5, 'validate_scene with a bad first draft');
  const bad = await tool('validate_scene', { text: BAD_SCENE });
  console.log(indent(bad.content[0].text));

  step(6, 'validate_scene with the fixed scene: a made-up family at the 1964 independence celebrations');
  console.log(indent(GOOD_SCENE.trimEnd()));
  const sources = [{ url: fact3.url, publisher: fact3.publisher, lines: [15] }];
  console.log(`   sources: ${JSON.stringify(sources)}`);
  const good = await tool('validate_scene', { text: GOOD_SCENE, characters: CHARACTERS, sources });
  console.log(indent(good.content[0].text));

  step(7, 'submit_scene (the person said "send it")');
  const sub = await tool('submit_scene', { text: GOOD_SCENE, characters: CHARACTERS, sources });
  console.log(indent(sub.content[0].text));
  if (!sub.structuredContent?.ok) throw new Error('the good scene was not accepted');
  const { id, link } = sub.structuredContent;

  step(8, 'two readers vote "useful" on the public review page (no sign-in, nothing stored about them)');
  for (const ip of ['203.0.113.10', '203.0.113.11']) {
    const r = await worker.fetch(new Request(`${link}/vote`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', 'cf-connecting-ip': ip }, body: 'kind=useful' }), env, S.ctx);
    console.log(`   vote -> ${r.status} ${r.headers.get('location')}`);
  }
  const page = await (await worker.fetch(new Request(link), env, S.ctx)).text();
  console.log(`   page ${link}: "${(page.match(/Useful: this should be in the game \((\d+)\)/) || [])[0]}"`);

  step(9, 'the review panel: fact check, then two approvals (historian + educator)');
  const seats = [{ id: 'historian-1', role: 'historian', name: 'Demo Historian' }, { id: 'educator-1', role: 'educator', name: 'Demo Educator' }, { id: 'journalist-1', role: 'journalist', name: '' }, { id: 'maintainer-1', role: 'maintainer', name: '' }];
  console.log('   (the owner fills the seat names in the admin portal; this demo writes the setting directly, with made-up names)');
  await env.DB.prepare('INSERT INTO settings (k, v, updated) VALUES (?, ?, ?)').bind('story_panel', JSON.stringify(seats), Date.now()).run();
  const panel = async (who, action, reason) => {
    const r = await worker.fetch(new Request(`${SITE}/api/panel/action`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tokens[who]}` }, body: JSON.stringify({ id, action, reason }) }), env, S.ctx);
    const b = await r.json(); console.log(`   ${who} ${action} -> ${r.status} ${b.message}`); return b;
  };
  await panel('historian', 'fact_check');
  await panel('historian', 'approve');
  const done = await panel('educator', 'approve');

  step(10, 'the prepared pull request (no GITHUB_TOKEN is set, so nothing is sent)');
  const pr = done.pullRequest;
  console.log(indent(`reason: ${pr.reason}\nbranch: ${pr.branch}\ntitle:  ${pr.title}\nfiles:  ${pr.files.join(', ')}\n\nbody:\n${pr.body}\n\npatch:\n${pr.patch}`));
  // Check the patch applies to the game's real chapters.txt, in a temporary folder.
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'liz-pr-'));
  try {
    fs.mkdirSync(path.join(tmp, 'play/content/chapters'), { recursive: true });
    fs.copyFileSync(path.join(S.GAME, 'play/content/chapters/chapters.txt'), path.join(tmp, 'play/content/chapters/chapters.txt'));
    fs.writeFileSync(path.join(tmp, 'story.patch'), pr.patch);
    execFileSync('git', ['apply', '--check', 'story.patch'], { cwd: tmp, stdio: 'pipe' });
    console.log('   git apply --check: the patch applies cleanly to the current chapters.txt');
  } catch (e) { console.log(`   git apply --check could not confirm the patch: ${String(e.stderr || e.message).trim().slice(0, 200)}`); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }

  step(11, 'check_submission (the person follows it from their AI app)');
  console.log(indent((await tool('check_submission', { id })).content[0].text));

  const stored = JSON.stringify(['story_submissions', 'story_problem_reports', 'story_signoffs', 'panel_tokens', 'audit'].map(t => env.DB._db.prepare(`SELECT * FROM ${t}`).all()));
  console.log(`\nPrivacy check: the voters' and the AI app's addresses appear in the database ${['198.51.100.7', '203.0.113.10', '203.0.113.11'].some(ip => stored.includes(ip)) ? 'SOMEWHERE (this is a bug)' : 'nowhere'}.`);
  console.log('Done. Nothing was deployed, no account was created, and GitHub was not called.');
})().catch(e => { console.error('\nThe demo stopped:', e); process.exit(1); });
