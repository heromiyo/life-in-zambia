// The offline helper (play/service-worker.js) when a new version of the game arrives. Run: node tools/test-offline.js
// 1. It empties only the old copies of the game: the voice somebody already paid data for stays on the phone.
// 2. It is ready at once. It must never wait for a page to load again, because that page waits for the helper: both would stand still and the player sees nothing.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const code = fs.readFileSync(path.join(__dirname, '../play/service-worker.js'), 'utf8'), now = 'liz2-' + /VERSION = '(\w+)'/.exec(code)[1];
async function arrive(stores) {
  const on = {}, gone = [], opened = [], self = { location: { origin: 'https://x.test' }, registration: { scope: 'https://x.test/' }, skipWaiting() {}, addEventListener: (k, f) => { on[k] = f; },
    clients: { claim: async () => {}, matchAll: async () => [{ url: 'https://x.test/#s=1964.gaveflag', navigate: u => { opened.push(u); return new Promise(() => {}); /* as in a real browser: not before the helper is ready */ } }] } };
  vm.runInNewContext(code, { self, caches: { keys: async () => stores, delete: async k => { gone.push(k); return true; } }, URL, Promise, setTimeout, Request: class {}, Response: class {}, fetch() {} });
  let work; on.activate({ waitUntil: p => { work = p; } });
  const ready = await Promise.race([work.then(() => true), new Promise(ok => setTimeout(() => ok(false), 1500))]); return { ready, gone, opened };
}
(async () => {
  const a = await arrive([now, 'liz2-old', 'liz-voice-2']); assert(a.ready, 'the helper stands still'); assert.deepStrictEqual(a.gone, ['liz2-old'], 'only the old game files go, never the voice'); assert.strictEqual(a.opened.length, 0, 'nobody is thrown out of the story by a new version');
  const b = await arrive(['liz-launch', 'liz-voice-2']); assert(b.ready, 'the helper waits for the page, and the page waits for the helper'); assert.deepStrictEqual(b.gone, ['liz-launch']); assert.strictEqual(b.opened.length, 1, 'launch-night copies are opened again, once'); assert(/again=1/.test(b.opened[0]));
  console.log('All good: a new version keeps the voice, never stands still, and leaves the player where they are.'); process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
