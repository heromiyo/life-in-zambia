#!/usr/bin/env node
// Bots that play the whole game, the way a person would: they press only buttons that are on screen and switched on.
// They look for what stops a player: a screen with no way on, a chapter that comes back, time running backwards, a crash.
// The method (seeded runs, play through to the ending, replay a failure from its seed) follows Game-Anything's playtest
// guide (github.com/HKUDS/Game-Anything, MIT); the code is our own.
//
// Usage: node tools/playtest.cjs <node_modules folder with jsdom> [how many players = 4] [first seed = 1] [days of daily life = 3]
// A failure prints its seed. Run the same seed again to see the same player make the same choices.
'use strict';
const path = require('path'), fs = require('fs'), { Worker, isMainThread, workerData, parentPort } = require('worker_threads');
const WEB = path.join(__dirname, '..', 'play'), SPEED = 12; // the clock runs 12 times faster than real life
// Player types, one after another: the first-time road, every chapter, storage blocked, closes the page half way and comes back,
// presses only the big button (a child who doesn't know the cards can be tapped), taps everything twice, comes from a friend's link,
// and turns back: with the Back button on the screen and the phone's own, goes home and comes again, and jumps between the years.
const TYPES = ['first visit', 'all chapters', 'storage blocked', 'leaves and returns', 'big button only', 'taps twice', 'sent by a friend', 'turns back'];

if (isMainThread) {
  const NM = process.argv[2], n = +process.argv[3] || 4, first = +process.argv[4] || 1, days = process.argv[5] == null ? 3 : +process.argv[5];
  if (!NM) { console.log('Tell me where jsdom is: node tools/playtest.cjs <node_modules folder> [players] [first seed] [days]'); process.exit(2); }
  const jobs = Array.from({ length: n }, (_, i) => ({ seed: first + i, type: TYPES[(first + i - 1) % TYPES.length] })), lanes = Math.min(4, require('os').cpus().length);
  let bad = 0, left = jobs.length;
  const run = () => { const j = jobs.shift(); if (!j) return;
    const w = new Worker(__filename, { workerData: { NM, days, ...j } }); let told = false;
    const end = r => { if (told) return; told = true; clearTimeout(t); w.terminate(); console.log(`player ${j.seed} (${j.type}): ${r.problems.length ? 'PROBLEM' : 'ok'} | ${r.chapters} chapters, ${r.choices} choices, ending ${r.ending ? 'reached' : 'NOT reached'}, ${r.presses} presses over ${r.day || 0} days of daily life`); r.problems.forEach(p => console.log('   - ' + p)); if (r.problems.length) bad++; if (!--left) { console.log(bad ? `\n${bad} of ${n} players hit a problem.` : `\nAll ${n} players got from the title to midnight and into daily life.`); process.exit(bad ? 1 : 0); } run(); };
    const t = setTimeout(() => end({ problems: ['took too long: the player never got to the end'], chapters: '?', choices: '?', presses: 0 }), 150000);
    w.on('message', end); w.on('error', e => end({ problems: ['crashed: ' + e.message], chapters: '?', choices: '?', presses: 0 }));
  };
  for (let i = 0; i < lanes; i++) run();
  return;
}

const { NM, seed, type, days } = workerData, { JSDOM, VirtualConsole } = require(path.join(NM, 'jsdom'));
let s = seed * 7919 % 2147483647; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, pick = a => a[Math.floor(rnd() * a.length)];
const real = setTimeout, wait = ms => new Promise(r => real(r, ms / SPEED));
let said = 0, heard = 0; const sent = []; const problems = [], log = [], tell = m => { if (problems.length < 12 && !problems.includes(m)) problems.push(m); };
// the page itself says which pieces it loads, so this list never goes stale
const html0 = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
const files = [...html0.matchAll(/<script src="(engine\/[^"?]+)/g)].map(m => m[1]).filter(f => !/device\.js$/.test(f));

// Opens the game in a page with a stand-in for the 3D picture. `keep` is what the browser had saved.
function openGame(keep, hash = '') {
  const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
  const dom = new JSDOM(html, { runScripts: 'outside-only', virtualConsole: new VirtualConsole(), url: 'https://lifeinzambia.com/' + hash }), w = dom.window, t0 = performance.now();
  w.addEventListener('error', e => tell('error: ' + e.message));
  w.console.error = (...a) => tell('console error: ' + a.map(String).join(' ').slice(0, 220)); w.console.warn = () => {}; w.console.log = () => {};
  Object.defineProperty(w.performance, 'now', { value: () => (performance.now() - t0) * SPEED });
  w.setTimeout = (f, ms = 0, ...a) => real(f, ms / SPEED, ...a); w.requestAnimationFrame = cb => real(() => cb(w.performance.now()), 24);
  w.navigator.sendBeacon = (to, body) => { if (to === '/api/steps') sent.push(String(body)); return true; };
  const r0 = w.Math; r0.random = rnd;
  const ctx = new Proxy({}, { get: (t, k) => /Gradient$|Pattern$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? (t[k] ?? (() => {})) : undefined, set: (t, k, v) => (t[k] = v, true) });
  w.HTMLCanvasElement.prototype.getContext = () => ctx; w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,';
  const read = f => fs.readFileSync(path.join(WEB, String(f).replace(/^https:\/\/lifeinzambia.com\//, '').split('?')[0]));
  w.fetch = async f => { let b; try { b = read(f); } catch (e) { return { ok: false, status: 404, text: async () => '', json: async () => ({}) }; } return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), blob: async () => new Blob([b]), json: async () => JSON.parse(b), text: async () => b.toString('utf8') }; };
  Object.assign(w, { WebAssembly, TextDecoder, matchMedia: () => ({ matches: false, addEventListener() {} }) }); try { w.crypto = require('crypto').webcrypto; } catch (e) { /* already there */ }
  if (type === 'storage blocked') Object.defineProperty(w, 'localStorage', { get() { throw new w.DOMException('blocked', 'SecurityError'); } });
  else for (const [k, v] of Object.entries(keep || {})) w.localStorage.setItem(k, v);
  w.eval(fs.readFileSync(path.join(WEB, 'vendor/three/three.min.js'), 'utf8')); w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
  w.THREE.FileLoader.prototype.load = function (url, ok, _, no) { try { const b = read(url); real(() => ok(this.responseType === 'arraybuffer' ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.toString()), 0); } catch (e) { no && no(e); } };
  w.THREE.ImageLoader.prototype.load = function (url, ok) { const im = w.document.createElement('img'); real(() => ok && ok(im), 0); return im; };
  w.THREE.WebGLRenderer = class { constructor() { this.domElement = w.document.createElement('canvas'); this.shadowMap = {}; } setPixelRatio() {} setSize() {} render() {} setRenderTarget() {} readRenderTargetPixels() {} };
  if (seed % 2) { // every second player listens: what the voice is given must be plain words, and every recording must exist
    const plain = t => { said++; if (process.env.SAY) log.push(t); if (/undefined|NaN|\[object|https?:|\p{Extended_Pictographic}/u.test(t) || t.length > 420) tell('read aloud: ' + t.slice(0, 160)); };
    w.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
    w.speechSynthesis = { cancel() {}, getVoices: () => [{ name: 'Phone', lang: 'en-ZA', localService: true }], speak(u) { plain(u.text); real(() => u.onend && u.onend(), 20); } };
    w.Audio = class { canPlayType() { return seed % 4 === 1 ? 'probably' : ''; } play() { if (!/^data:/.test(this.src)) { said++; heard++; real(() => this.onended && this.onended(), 20); } return Promise.resolve(); } pause() {} };
    w.Blob = Blob; Object.defineProperty(w.document, 'hidden', { get: () => false });
    // some of these players say they would rather read: after that there must be no sound at all
    if (seed % 4 === 3) { let quiet = -1; const poll = () => { const b = w.document.getElementById('st-self'); if (b && quiet < 0) { b.click(); real(() => { quiet = said; }, 60); } else if (quiet >= 0 && said > quiet) return tell('it went on reading aloud after "I\'d rather read"'); real(poll, 40); }; real(poll, 40); }
  } else w.Audio = undefined;
  w.eval(['vendor/three/GLTFLoader.js', 'vendor/three/SkeletonUtils.js', ...files].map(f => fs.readFileSync(path.join(WEB, f), 'utf8')).join('\n;\n'));
  const $ = id => w.document.getElementById(id);
  const on = el => el && !el.disabled && !el.closest('[hidden]'), press = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const until = async (f, ms, what) => { const end = performance.now() + Math.max(ms / SPEED, 1500); for (;;) { const v = f(); if (v) return v; if (performance.now() > end) { if (what) tell(what); return null; } await wait(120); } };
  return { dom, w, $, on, press, until, saved: () => { const o = {}; try { for (let i = 0; i < w.localStorage.length; i++) { const k = w.localStorage.key(i); o[k] = w.localStorage.getItem(k); } } catch (e) { /* blocked */ } return o; } };
}

// What the game counted of this player: steps in the order of the game, and no message with anything in it but the listed words.
function counted() {
  const S = require(path.join(WEB, 'engine/counts/steps.js')), got = [];
  for (const b of sent) { let m; try { m = JSON.parse(b); } catch (e) { tell('counting sent something odd: ' + b.slice(0, 80)); continue; }
    const words = [...(m.s || []), ...(m.x ? [m.x.at] : []), ...(m.u ? [m.u.at] : [])]; if (Object.keys(m).some(k => !['v', 'k', 's', 'p', 'e', 'x', 'u'].includes(k)) || words.some(x => !S.step(x)) || (m.p || []).some(x => !S.TAPS.includes(x)) || (m.e || []).length) tell('counting sent: ' + b.slice(0, 200)); got.push(...(m.s || [])); }
  const where = x => got.indexOf(x), road = ['home', 'play', 'who', 'family', 'house', 'start', 'opening', 'c:chachacha', 'd:chachacha', 'midnight', 'end', 'life'];
  if (/first visit|all chapters|big button|taps twice|storage/.test(type)) for (let i = 0; i < road.length; i++) { if (where(road[i]) < 0) tell('never counted: ' + road[i]); else if (i && where(road[i]) < where(road[i - 1])) tell(`counted out of order: ${road[i]} before ${road[i - 1]}`); }
  if (type !== 'storage blocked' && new Set(got).size !== got.length) tell('a step was counted twice on one phone'); if (process.env.STEPS) console.log(seed, type, got.join(' '));
}
(async () => {
  let chapters = 0, choices = 0, ending = false, presses = 0, lived = 0;
  const done = () => { counted(); process.env.SAY && fs.writeFileSync(process.env.SAY + seed, log.join("\n")) || parentPort.postMessage({ problems, chapters, choices, ending, presses, day: lived }); };
  const text = el => el.textContent.replace(/\s+/g, ' ').trim();
  const mine = { 'liz.choices.v1': '["voted1991"]', 'liz.onboard.v1': JSON.stringify({ step: 'maker', look: { id: 'f1', name: '' }, startMode: 'story' }) }, FROM = '#s=1964.gaveflag'; // a life already begun, and a friend's link
  let g = openGame(type === 'sent by a friend' && seed % 2 ? mine : type === 'all chapters' ? { 'liz.pref.v1': JSON.stringify({ fullStory: true }) } : null, type === 'sent by a friend' ? FROM : ''), { $, on, press, until } = g;
  if (type === 'sent by a friend') { // straight into the shared moment, then the whole story; a life on this phone is not touched
    if (!await until(() => !$('story').closest('[hidden]') && $('st-foot').querySelector('button'), 20000, 'the shared moment never opened')) return done();
    const life = () => { const s = { ...g.saved() }; delete s['liz.read.v1']; delete s['liz.steps.v1']; return JSON.stringify(s); }, before = life(); /* the answer to "read to me?" is not part of a life */ for (let k = 0; k < 80 && !$('gs-all'); k++) { const b = $('st-foot').querySelector('.chz:not([disabled])') || $('st-next'); if (on(b)) press(b); await wait(300); }
    if (!on($('gs-all'))) { tell('the shared moment has no way on'); return done(); } if (life() !== before) tell('the shared moment changed what this phone had saved');
    if (!/Your friend chose|chose the same/.test($('st-in').textContent)) tell('the friend\'s choice is missing'); const ask = [...$('st-in').querySelectorAll('button')].find(b => /Ask a friend/.test(b.textContent));
    if (!ask) tell('no way to send the moment on'); else { press(ask); await wait(100); if (!/wa\.me/.test(($('sh-wa') || {}).href || '')) tell('no WhatsApp button'); press($('s-x')); await wait(100); }
    press($('gs-all')); if (!await until(() => on($('mk-next')), 8000, 'the whole story does not start after a shared moment')) return done();
  } else {
  if (seed % 3 === 0) press($('b-new')); // in a hurry: presses Play before the game is ready, once, and it must start by itself
  else { if (!await until(() => on($('b-new')) && $('loadmsg').textContent === '' && $('b-new').textContent === 'Play now', 20000, 'the title never finished loading')) return done(); press($('b-new')); }
  await until(() => on($('mk-next')), 20000, 'the character screen never came'); }
  const storyUp = () => !$('story').closest('[hidden]') && $('st-foot').querySelector('button:not([disabled])'), words = () => text($('st-title')) + ' / ' + text($('st-in').querySelector('.say') || $('st-in'));
  async function turnsBack() {
    const up = what => until(storyUp, 15000, what), phoneBack = async () => { const was = (g.w.history.state || {}).liz; if (!was) tell("the phone's Back would leave the game here"); g.w.history.back(); await wait(500); if ((g.w.history.state || {}).liz >= was) tell('the page added history by itself after Back: browsers then skip every step of the game'); }, on1 = async () => { const b = $('st-foot').querySelector('.chz:not([disabled])') || $('st-go') || $('st-next'); press(b); await wait(400); }, picks = () => JSON.parse(g.saved()['liz.choices.v1'] || '[]');
    if (!await up('the story never opened')) return false; const first = words(); await on1(); const second = words(); if (first === second) tell('Next did not move on');
    await wait(400); press($('nv-back')); await wait(400); if (words() !== first) tell(`Back shows "${words()}" and not the words before`); await on1(); await phoneBack(); if (words() !== first) tell(`the phone's Back shows "${words()}" and not the words before`);
    // a choice can be made again, and only the last one counts
    for (let k = 0; k < 20 && !$('st-foot').querySelector('.chz'); k++) await on1(); const a = [...$('st-foot').querySelectorAll('.chz')], tags = a.map(b => b.dataset.tag); if (tags.length > 1) { press(a[0]); await wait(400); press($('nv-back')); await wait(400); const b = [...$('st-foot').querySelectorAll('.chz')]; if (b.length !== tags.length) tell('Back after a choice does not offer the choice again'); else { press(b[1]); await wait(400); const got = picks().filter(t => tags.includes(t)); if (got.join() !== tags[1]) tell(`after choosing again the phone remembers ${got.join(' and ') || 'nothing'}, not ${tags[1]}`); } } else tell('the first scene has no choice to try');
    // home and back again, to the same words
    const here = words(); press($('nv-home')); await wait(300); if ($('title').hidden || storyUp()) tell('Home does not show the title'); if (!on($('b-cont'))) { tell('after Home there is no Continue'); return false; } press($('b-cont')); await up('Continue after Home shows nothing'); await wait(600); if (words() !== here) tell(`Continue after Home shows "${words()}", the player left at "${here}"`);
    // choose a year, go home while the years turn, come back, and live the year
    const year = async y => { press($('nv-year')); await wait(200); const b = [...$('s-in').querySelectorAll('[data-c]')].find(x => text(x.querySelector('em')) === String(y)); if (!b) { tell(`${y} is not in the list of years`); return; } press(b); };
    await year(1991); await wait(300); await phoneBack(); await up('Back while the years turn leads nowhere'); await year(1991); if (!await until(() => storyUp() && /1991/.test($('st-when').textContent), 15000, 'choosing 1991 does not open 1991')) return false;
    for (let k = 0; k < 40 && !$('st-go'); k++) await on1(); if (!$('st-go')) { tell('1991 has no end'); return false; } const end = words(), log1 = JSON.parse(g.saved()['liz.save.v2'] || '{}').log; press($('st-go')); await wait(2500);
    await until(storyUp, 15000, 'nothing after 1991'); for (let k = 0; k < 8 && !/1991/.test($('st-when').textContent); k++) { press($('nv-back')); await wait(600); await until(storyUp, 15000); } if (words() !== end) tell(`Back from the next year shows "${words()}", not the last words of 1991 "${end}"`);
    press($('st-more')); await wait(400); press($('nv-back')); await wait(400); await up('Back from the real facts leads nowhere'); if (!on($('st-go')) || words() !== end) tell('Back from the real facts does not return to the story'); if (!log1) tell('no saved life found');
    // the phone's Back from the first year walks out through the opening to the title, and never off the page
    await year(1961); await until(() => storyUp() && /1961/.test($('st-when').textContent), 15000, 'choosing 1961 does not open 1961'); let k = 0; for (; k < 60 && $('title').hidden; k++) { press($('st-title')); await wait(50); await phoneBack(); await until(() => storyUp() || !$('title').hidden, 15000, 'Back shows an empty street'); } if ($('title').hidden) tell(`after ${k} presses of Back the title never came`);
    await wait(300); if (!on($('b-cont'))) { tell('after going back to the title there is no Continue'); return false; } press($('b-cont')); await up('Continue after going back to the title shows nothing'); return true;
  }
  const looks = [...$('mk-opts').querySelectorAll('[data-id]')]; if (looks.length) press(pick(looks)); await wait(300); press($('mk-next'));
  await until(() => on($('lt-go')), 4000, 'the birth lottery never came'); press($('lt-go')); await wait(200);
  const homes = [...$('lt-card').querySelectorAll('.hm')].filter(on); if (homes.length) press(pick(homes)); press($('lt-go')); await until(() => on($('yi-go')), 4000, "the You're in screen never came"); press($('yi-go'));
  if (type === 'turns back' && !await turnsBack()) return done();
  // the story: press whatever moves it on, until the wish at midnight
  const seen = []; let lastYear = 0, lastTitle = '', still = 0, left = type !== 'leaves and returns', sig = '';
  for (let step = 0; step < 6000; step++) {
    if (on($('wish'))) { ending = true; break; }
    if (!left && seen.length >= 1 + seed % 6) { // close the page in the middle of a chapter, open it again, press Continue
      left = true; const keep = g.saved(), at = seen[seen.length - 1]; g.w.close(); g = openGame(keep); ({ $, on, press, until } = g);
      if (!await until(() => on($('b-cont')), 20000, `after closing the page in "${at}", the title offers no Continue`)) return done();
      press($('b-cont')); await until(() => !$('story').closest('[hidden]') && $('st-foot').querySelector('button:not([disabled])'), 15000, `Continue after "${at}" shows nothing to press`);
      const back = text($('st-title')); if (back !== at) tell(`Continue went to "${back}", but the player left in "${at}"`); lastTitle = back; continue;
    }
    const open = !$('story').closest('[hidden]'), title = text($('st-title')), when = text($('st-when'));
    if (open && title !== lastTitle && $('st-in').children.length) {
      const y = Math.max(0, ...(when.match(/\b(19|20)\d\d\b/g) || []).map(Number)); // "2020 to 2024" counts as 2024
       if (seen.includes(title)) tell(`"${title}" came back a second time`); if (y && y < lastYear) tell(`time ran backwards: ${lastYear} to ${y} at "${title}"`);
      if (y) { lastYear = y; seen.push(title); chapters++; } lastTitle = title;
    }
    const btns = open ? [...$('st-foot').querySelectorAll('button')].filter(on) : [], tags = btns.filter(b => b.dataset.tag), go = btns.find(b => b.id === 'st-go' || b.id === 'st-next'), mo = open ? [...$('st-in').querySelectorAll('.mo:not(.done)')].filter(on) : [];
    const now = title + '|' + $('st-in').textContent.length + '|' + btns.map(text).join(); if (now === sig) still++; else { still = 0; sig = now; }
    if (still > 200) { tell(`stuck in "${title}": buttons on screen: ${btns.map(text).join(', ') || 'none'}`); return done(); }
    const only = type === 'big button only', twice = el => { press(el); if (type === 'taps twice') press(el); };
    if (only && still === 30) { const grey = [...$('st-foot').querySelectorAll('button')].filter(b => b.disabled).map(text); if (grey.length || go) tell(`"${title}": the big button does not move on${grey.length ? ` ("${grey.join(', ')}" is grey)` : ''} until a card is tapped, and a player may not know that`); }
    if (only && mo.length && still > 32) press(mo[0]); // noted above; go on, to see the rest
    else if (tags.length) { choices++; twice(pick(tags)); } else if (!only && mo.length && (!go || rnd() < .6)) press(pick(mo)); else if (go && !$('sheet').hidden === false) twice(go); else if (!$('sheet').hidden) press($('s-x'));
    await wait(160);
  }
  if (!ending) { tell('never reached midnight'); return done(); }
  if (type === 'turns back') { // midnight is not a dead end either
    const last = lastTitle; press($('nv-back')); if (await until(() => storyUp() && !$('wish'), 9000, 'Back from the New Year page leads nowhere')) { await until(() => on($('st-go')), 9000, 'Back from the New Year page does not open the last words of the last chapter'); press($('st-go')); await until(() => on($('wish')), 20000, 'after going back from the New Year page, midnight never comes again'); }
  }
  if (seed % 4 === 1 && said < chapters * 2) tell(`the story was read aloud only ${said} times in ${chapters} chapters`);
  $('wish').value = 'Jobs for the youth';
  const live = await until(() => $('st-live') && on($('st-live')) && $('st-live'), 8000, 'after midnight there is no way into daily life'); if (!live) return done();
  press(live); await until(() => on($('hud')), 5000, 'daily life never opened');
  const atHome = async where => { if ($('title').hidden) return; press($('b-cont')); await until(() => on($('hud')), 15000, `Continue after going home from ${where} does not open daily life`); };
  if (type === 'turns back') { const was = $('c-time').textContent + $('w-cash').textContent; g.w.history.back(); await until(() => !$('title').hidden, 4000, "the phone's Back does not lead from daily life to the title"); await atHome('daily life'); if ($('c-time').textContent + $('w-cash').textContent !== was) tell(`daily life changed by going home: ${was} became ${$('c-time').textContent + $('w-cash').textContent}`); }
  // daily life: press anything on screen, and watch for a screen that answers nothing
  const day = () => +(/Day (\d+)/.exec($('c-time').textContent) || [0, 0])[1]; let dead = 0, before = ''; const lastPresses = [];
  for (let k = 0; k < 900 && day() <= days; k++) {
    const sheet = !$('sheet').hidden, area = sheet ? $('sheet') : $('hud');
    const can = [...area.querySelectorAll('button')].filter(b => on(b) && b.getAttribute('aria-disabled') !== 'true' && !/start fresh|erase|reset|new life|graphics|mulenga's story|more years?|the story again/i.test(text(b)));
    if (!can.length) { tell(`daily life, ${$('c-time').textContent}: nothing to press on "${sheet ? text($('s-title')) : 'the street'}"`); break; }
    const b = pick(can), name = text(b).slice(0, 40) || b.getAttribute('aria-label') || b.id; press(b); presses++; lastPresses.push(name); if (lastPresses.length > 6) lastPresses.shift(); await wait(60); await atHome(name);
    if (!$('story').closest('[hidden]') && on($('story'))) { const st = [...$('st-foot').querySelectorAll('button')].filter(on); if (st.length) press(pick(st)); }
    const state = $('c-time').textContent + $('w-cash').textContent + $('needs').innerHTML; dead = state === before ? dead + 1 : 0; before = state; lived = day();
    if (/-\s*K|K\s*-|NaN|undefined/.test($('w-cash').textContent + $('c-time').textContent)) { tell(`the wallet or clock reads "${$('w-cash').textContent} / ${$('c-time').textContent}" after ${lastPresses.join(' > ')}`); break; }
    if (dead === 60 && sheet) { press($('s-x')); await wait(60); } // enough of this sheet: back to the street
    if (dead > 260) { tell(`daily life stopped at ${$('c-time').textContent}: 260 presses changed nothing. Last: ${lastPresses.join(' > ')}`); break; }
  }
  done();
})().catch(e => { tell('the player crashed: ' + (e.stack || e).toString().split('\n').slice(0, 2).join(' ')); parentPort.postMessage({ problems, chapters: '?', choices: '?', presses: 0 }); });
