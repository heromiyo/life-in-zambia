// How many phones have played: one public number, shown at the bottom of the end page.
// When somebody starts playing for the first time on a phone, the game sends one word ("play", or "friend" when they came
// through a link somebody shared) to this site's own /api/players, and remembers on the phone that it has been counted.
// Nothing about the player is sent. worker/index.js says what is kept: two totals and the day the counting began.
// Any trouble (no connection, a full counter, an old browser) means no number on the screen, and the game goes on.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {}, AT = '/api/players', KEY = 'liz.counted.v1';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Only the real site counts. The test address, a copy on a computer and a browser that a program drives never do.
const counts = (host, nav) => /^(www\.)?lifeinzambia\.com$/.test(host) && !(nav && nav.webdriver);
const good = n => n && Number.isInteger(n.players) && n.players > 0 && /^\d{4}-\d\d-\d\d$/.test(n.since || '');
function words(n) {
  if (!good(n)) return ''; const [y, m, d] = n.since.split('-').map(Number);
  return `${n.players.toLocaleString('en')} ${n.players === 1 ? 'player' : 'players'} so far, since ${d} ${MONTHS[m - 1]} ${y}. One per phone.`;
}
const ask = async (get, how) => { const stop = typeof AbortController === 'function' ? new AbortController() : null, t = setTimeout(() => stop && stop.abort(), 5000); try { const r = await get(AT, { credentials: 'omit', cache: 'no-store', ...how, ...(stop ? { signal: stop.signal } : {}) }); return r.ok ? await r.json() : null; } catch (e) { return null; } finally { clearTimeout(t); } };
// env: { host, nav, fetch, store: { get, set, keeps } }
async function add(env, friend) {
  if (!counts(env.host, env.nav) || !env.store.keeps() || env.store.get(KEY)) return false; // a phone that can't remember is not counted, or it would be counted every time
  const n = await ask(env.fetch, { method: 'POST', body: friend ? 'friend' : 'play' }); if (!good(n)) return false; // not counted now: the next start tries again
  env.store.set(KEY, n.since); return true;
}
const line = async env => words(await ask(env.fetch, {}));
LIZ.Players = { KEY, counts, words, add, line };
if (typeof module === 'object' && module.exports) module.exports = LIZ.Players;
})(typeof self !== 'undefined' ? self : globalThis);
