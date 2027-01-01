#!/usr/bin/env node
// Tests for the cookie-free counts in play/engine/analytics/analytics.js. Node only, no installs:
//   node tools/test-analytics.js
// Proves: with counts off (or badly set up) nothing is sent; with counts on, only an allowed event
// name is sent, as the whole message, to the set endpoint, and the script touches no cookies, no
// browser storage, no clock and no browser details.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const FILE = path.join(__dirname, '../play/engine/analytics/analytics.js');
const SETTINGS = path.join(__dirname, '../play/settings/game-settings.json');
const A = require(FILE);
let ok = 0; const tests = [];
const t = (name, fn) => tests.push([name, fn]);
const on = (endpoint = '/api/count') => ({ analytics: { enabled: true, endpoint } });

// ---------- the counter on its own ----------
t('off when there are no settings', () => {
  const sent = [], c = A.createCounter((...a) => sent.push(a));
  c.configure(null); ['start', 'story-finish', 'share'].forEach(n => c.count(n)); assert.deepStrictEqual(sent, []);
});
t('off when the settings have no analytics key (as the game ships today)', () => {
  const sent = [], c = A.createCounter((...a) => sent.push(a));
  c.configure(JSON.parse(fs.readFileSync(SETTINGS, 'utf8'))); c.count('start'); c.count('share'); assert.deepStrictEqual(sent, []);
});
t('off when enabled is anything but true', () => {
  for (const enabled of [false, 'true', 1, 'yes', null, undefined]) {
    const sent = [], c = A.createCounter((...a) => sent.push(a));
    c.configure({ analytics: { enabled, endpoint: '/api/count' } }); c.count('start'); assert.deepStrictEqual(sent, [], 'enabled: ' + JSON.stringify(enabled));
  }
});
t('off when the endpoint is missing or unsafe', () => {
  for (const endpoint of [undefined, '', 'http://example.com/count', '//evil.example/count', 'javascript:alert(1)', '/count?id=123', 'https://user:pw@example.com/c', 'https://example.com/c?x=1', 'https://example.com/c#x', '/a b']) {
    const sent = [], c = A.createCounter((...a) => sent.push(a));
    c.configure({ analytics: { enabled: true, endpoint } }); c.count('start'); assert.deepStrictEqual(sent, [], 'endpoint: ' + endpoint);
  }
});
t('on: sends exactly the event name to the endpoint, once per page load', () => {
  const sent = [], c = A.createCounter((...a) => sent.push(a));
  assert.strictEqual(c.configure(on()), true);
  c.count('start'); c.count('start'); c.count('story-finish'); c.count('share'); c.count('share');
  assert.deepStrictEqual(sent, [['/api/count', 'start'], ['/api/count', 'story-finish'], ['/api/count', 'share']]);
});
t('on: an https endpoint on another site is allowed when it is plain', () => {
  const sent = [], c = A.createCounter((...a) => sent.push(a));
  c.configure(on('https://counts.lifeinzambia.com/api/count')); c.count('share');
  assert.deepStrictEqual(sent, [['https://counts.lifeinzambia.com/api/count', 'share']]);
});
t('on: names outside the allow-list are dropped', () => {
  const sent = [], c = A.createCounter((...a) => sent.push(a));
  c.configure(on());
  for (const n of ['Start', 'start ', 'start?x', 'page-view', 'start&id=1', '', null, undefined, 42, { toString: () => 'start' }, ['start']]) c.count(n);
  assert.deepStrictEqual(sent, []);
});
t('calls made before the settings load wait, then go only if counts are on', () => {
  const sent = [], c = A.createCounter((...a) => sent.push(a));
  c.count('start'); c.count('start'); c.count('evil'); assert.deepStrictEqual(sent, []);
  c.configure(on()); assert.deepStrictEqual(sent, [['/api/count', 'start']]);
  const sent2 = [], c2 = A.createCounter((...a) => sent2.push(a));
  c2.count('start'); c2.configure({ analytics: { enabled: false, endpoint: '/api/count' } }); c2.count('share'); assert.deepStrictEqual(sent2, []);
});
t('the sender prefers sendBeacon and falls back to a POST with no cookies and no page address', () => {
  const beacons = [], posts = [];
  A.beaconSender({ sendBeacon: (u, b) => (beacons.push([u, b]), true) }, (...a) => (posts.push(a), Promise.resolve()))('/api/count', 'start');
  assert.deepStrictEqual(beacons, [['/api/count', 'start']]); assert.deepStrictEqual(posts, []);
  A.beaconSender({}, (...a) => (posts.push(a), Promise.resolve()))('/api/count', 'share');
  assert.strictEqual(posts.length, 1); const [u, o] = posts[0];
  assert.strictEqual(u, '/api/count'); assert.strictEqual(o.body, 'share'); assert.strictEqual(o.credentials, 'omit'); assert.strictEqual(o.referrerPolicy, 'no-referrer');
  assert.doesNotThrow(() => A.beaconSender({ sendBeacon: () => { throw new Error('x'); } }, () => { throw new Error('y'); })('/api/count', 'start'));
});

// ---------- the real file in a pretend browser that watches what it touches ----------
async function runInPage(settingsText, calls) {
  const touched = [], beacons = [], posts = [], fetched = [];
  const trap = (obj, names, label) => { for (const n of names) Object.defineProperty(obj, n, { get() { touched.push(label + n); return undefined; }, set() { touched.push(label + n + ' (write)'); }, configurable: true }); return obj; };
  const navigator = trap({ sendBeacon: (u, b) => { beacons.push([u, b]); return true; } }, ['userAgent', 'userAgentData', 'language', 'languages', 'platform', 'cookieEnabled', 'geolocation', 'deviceMemory', 'hardwareConcurrency', 'connection', 'vendor'], 'navigator.');
  const document = trap({ currentScript: { src: 'https://lifeinzambia.com/engine/analytics/analytics.js' }, readyState: 'complete' }, ['cookie', 'referrer', 'location', 'domain'], 'document.');
  const fetch = (url, opts) => { fetched.push([url, opts]); if (url.endsWith('game-settings.json')) return Promise.resolve({ ok: settingsText != null, json: async () => JSON.parse(settingsText) }); posts.push([url, opts]); return Promise.resolve({}); };
  const window = trap({ navigator, fetch }, ['localStorage', 'sessionStorage', 'indexedDB', 'caches', 'screen', 'location', 'history', 'performance', 'crypto'], 'window.');
  const ctx = { window, document, navigator, fetch, URL, console, Promise };
  trap(ctx, ['localStorage', 'sessionStorage', 'indexedDB', 'screen', 'location', 'performance', 'crypto', 'Intl'], '');
  Object.defineProperty(ctx, 'Date', { get() { touched.push('Date'); return Date; }, configurable: true });
  ctx.self = ctx; ctx.globalThis = ctx; window.window = window;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(FILE, 'utf8'), ctx, { filename: 'analytics.js' });
  assert.strictEqual(typeof window.LIZ_COUNT, 'function', 'window.LIZ_COUNT exists');
  calls.forEach(n => window.LIZ_COUNT(n));
  for (let i = 0; i < 5; i++) await new Promise(r => setImmediate(r));
  calls.forEach(n => window.LIZ_COUNT(n));
  return { touched, beacons, posts, fetched };
}
const ALL = ['start', 'story-finish', 'share', 'page-view', 'start?user=1'];
t('page: with the settings file as it ships, nothing is sent', async () => {
  const r = await runInPage(fs.readFileSync(SETTINGS, 'utf8'), ALL);
  assert.deepStrictEqual(r.beacons, []); assert.deepStrictEqual(r.posts, []); assert.deepStrictEqual(r.touched, []);
  assert.strictEqual(r.fetched.length, 1); assert.strictEqual(r.fetched[0][0], 'https://lifeinzambia.com/settings/game-settings.json');
});
t('page: with no settings file, nothing is sent', async () => {
  const r = await runInPage(null, ALL);
  assert.deepStrictEqual(r.beacons, []); assert.deepStrictEqual(r.posts, []); assert.deepStrictEqual(r.touched, []);
});
t('page: switched on, only allowed names go out, each once, and nothing else is touched', async () => {
  const s = JSON.parse(fs.readFileSync(SETTINGS, 'utf8')); s.analytics = { enabled: true, endpoint: '/api/count' };
  const r = await runInPage(JSON.stringify(s), ALL);
  assert.deepStrictEqual(r.beacons, [['/api/count', 'start'], ['/api/count', 'story-finish'], ['/api/count', 'share']]);
  for (const [, body] of r.beacons) { assert.strictEqual(typeof body, 'string'); assert.ok(A.ALLOWED.includes(body)); }
  assert.deepStrictEqual(r.posts, []); assert.deepStrictEqual(r.touched, [], 'touched: ' + r.touched.join(', '));
});
t('the file never mentions browser storage, cookies or the clock outside comments', () => {
  const code = fs.readFileSync(FILE, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const w of ['localStorage', 'sessionStorage', 'indexedDB', 'document.cookie', 'userAgent', 'Date', 'performance', 'screen.', 'crypto']) assert.ok(!code.includes(w), 'code mentions ' + w);
});

(async () => {
  for (const [name, fn] of tests) { try { await fn(); ok++; console.log('ok', name); } catch (e) { console.log('FAIL', name, '\n   ', e.message); process.exitCode = 1; } }
  console.log(`\n${ok} of ${tests.length} tests passed.`);
})();
