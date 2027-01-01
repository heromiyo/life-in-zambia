// COUNTS: cookie-free totals of three things, and only when the game's owner switches them on.
//
//   window.LIZ_COUNT('start')          someone started a life
//   window.LIZ_COUNT('story-finish')   someone reached midnight at the end of the story
//   window.LIZ_COUNT('share')          someone shared their picture or card
//
// Off unless settings/game-settings.json has   "analytics": { "enabled": true, "endpoint": "/api/count" }
// When off it sends nothing at all. When on, each count is one tiny message whose whole body is the
// event name, for example "start". No ids, no time, no screen size, no page address in the body. It reads
// and writes no browser storage. Each name is counted at most once per page load (remembered in memory only).
// The server that receives it must not keep IP addresses: see docs/analytics.md.
'use strict';
(function (root) {
const ALLOWED = ['start', 'story-finish', 'share'];

// The endpoint must be this site's own path (starting with one "/") or an https address with nothing
// extra in it: no user name, no password, no query, no fragment.
function endpointOk(e) {
  if (typeof e !== 'string' || !e || e.length > 200 || /\s/.test(e)) return false;
  if (e[0] === '/') return e[1] !== '/' && e[1] !== '\\' && !/[?#]/.test(e);
  try { const u = new URL(e); return u.protocol === 'https:' && !u.username && !u.password && !u.search && !u.hash; } catch (err) { return false; }
}
// Returns { endpoint } when counts are switched on and set up properly, otherwise null.
function readConfig(settings) {
  const a = settings && typeof settings === 'object' ? settings.analytics : null;
  if (!a || typeof a !== 'object' || a.enabled !== true || !endpointOk(a.endpoint)) return null;
  return { endpoint: a.endpoint };
}
// The counter itself, with the sending step passed in so it can be tested without a browser.
function createCounter(send) {
  let config; // undefined: settings not read yet; null: off; object: on
  const waiting = [], counted = new Set();
  const go = name => { if (counted.has(name)) return false; counted.add(name); send(config.endpoint, name); return true; };
  return {
    count(name) {
      if (typeof name !== 'string' || !ALLOWED.includes(name) || config === null) return false;
      if (config === undefined) { if (!waiting.includes(name)) waiting.push(name); return false; }
      return go(name);
    },
    configure(settings) {
      config = readConfig(settings);
      const names = waiting.splice(0);
      if (config) names.forEach(go);
      return !!config;
    },
  };
}
// Sends with navigator.sendBeacon when the browser has it; otherwise a plain POST that carries no
// cookies and no page address. Never throws, never retries, never waits for an answer.
function beaconSender(nav, fetchFn) {
  return (endpoint, body) => {
    try {
      if (nav && typeof nav.sendBeacon === 'function' && nav.sendBeacon(endpoint, body)) return;
      if (typeof fetchFn === 'function') {
        const p = fetchFn(endpoint, { method: 'POST', body, keepalive: true, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' } });
        if (p && typeof p.catch === 'function') p.catch(() => {});
      }
    } catch (err) { /* counts never break the game */ }
  };
}

const api = { ALLOWED, endpointOk, readConfig, createCounter, beaconSender };
if (typeof module === 'object' && module.exports) module.exports = api;

// In the browser: define window.LIZ_COUNT at once (calls made before the settings load wait in memory),
// then read the game's own settings file from this site. If anything goes wrong, counts stay off.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const counter = createCounter(beaconSender(window.navigator, typeof window.fetch === 'function' ? window.fetch.bind(window) : null));
  window.LIZ_COUNT = name => counter.count(name);
  let url;
  try { const me = document.currentScript && document.currentScript.src; url = me ? new URL('../../settings/game-settings.json', me).href : 'settings/game-settings.json'; } catch (err) { url = 'settings/game-settings.json'; }
  if (typeof window.fetch === 'function') {
    window.fetch(url, { credentials: 'same-origin', cache: 'no-cache' })
      .then(r => (r && r.ok ? r.json() : null))
      .then(s => counter.configure(s), () => counter.configure(null));
  } else counter.configure(null);
}
})(typeof self !== 'undefined' ? self : globalThis);
