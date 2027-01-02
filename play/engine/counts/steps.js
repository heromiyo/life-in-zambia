// WHERE PLAYERS STALL, AND WHY: how far into the game phones get, and what was going on where they stopped.
//
//   LIZ.Steps.reach('start')     a step of the game was reached. Each step is counted once per phone.
//   LIZ.Steps.at('home')         the player is at this step again. Nothing is counted.
//   LIZ.Steps.sign('back')       something happened that may be why somebody stops
//   LIZ.Steps.tap('homes-go')    a link to a real service was opened (window.LIZ_COUNT does the same)
//
// Only totals exist: worker/steps.js adds one to a few numbers and forgets the message. Never sent: a name, an id, anything
// typed, what somebody chose in the story, the address of a page, a place, a time. docs/analytics.md lists every word.
// Nothing is sent when the browser asks not to be tracked, from any address but the game's own, or when a program drives the
// browser. With Data Saver on, one short message goes at the end instead of a few on the way. Trouble here never reaches the game.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {}, AT = '/api/steps', KEY = 'liz.steps.v1', OFF = 'liz.uncounted.v1';
// The road from opening the page to the end. Chapters stand in between as "c:<id>" when they begin and "d:<id>" when they are done.
const ROAD = ['home', 'ready', 'play', 'who', 'family', 'house', 'start', 'opening', 'midnight', 'end', 'life', 'share', 'picture', 'walk', 'walk-end', 'friend', 'friend-end', 'continue', 'skip'];
const SIGNS = ['loading', 'slow', 'error', 'graphics', 'wait', 'reading', 'back', 'quick', 'offline', 'link'];
const TAPS = ['homes-open', 'homes-go', 'homes-all', 'homes-list', 'business-open', 'business-chat', 'business-page', 'business-all', 'sms-go', 'mesa-go'];
const CHAPTER = /^[cd]:[a-z][a-z0-9]{2,23}$/, FAULT = /^[a-z0-9-]{1,24}\.(js|html):\d{1,5}$/;
const step = s => typeof s === 'string' && (ROAD.includes(s) || CHAPTER.test(s));
const SOCIAL = /(^|\.)(facebook|fb|instagram|t|x|twitter|tiktok|whatsapp|wa|linkedin|lnkd|youtube|youtu|threads|telegram|reddit|messenger)\.(com|co|me|in|be|net|org)$/, SEARCH = /(^|\.)(google|bing|duckduckgo|yahoo|ecosia|yandex|baidu|brave)\.[a-z.]+$|(^|\.)(chatgpt|perplexity|claude)\.(com|ai)$/;
// The kind of road that brought the player, never the address they came from.
function from(ref, host, hash, app) {
  if (/^#s=\d/.test(hash || '')) return 'friend'; let h = ''; try { h = ref ? new URL(ref).hostname : ''; } catch (e) { /* an odd address says nothing */ }
  if (/^android-app:\/\/(com\.facebook|com\.twitter|com\.instagram|com\.whatsapp|com\.zhiliaoapp|org\.telegram|com\.linkedin)/.test(ref || '')) return 'social'; if (/^android-app:\/\/com\.google/.test(ref || '')) return 'search';
  if (!h) return /FBAN|FBAV|Instagram|musical_ly|TikTok|Twitter|LinkedInApp/i.test(app || '') ? 'social' : 'direct'; if (h.replace(/^www\./, '') === String(host).replace(/^www\./, '')) return 'ourpages';
  return SEARCH.test(h) ? 'search' : SOCIAL.test(h) ? 'social' : 'site';
}
const size = w => (w < 360 ? 'small' : w < 600 ? 'phone' : w < 1000 ? 'tablet' : 'wide');
const net = c => (c && c.saveData ? 'saver' : c && /2g|slow/.test(c.effectiveType || '') ? '2g' : c && c.effectiveType === '3g' ? '3g' : c && c.effectiveType ? '4g' : 'unknown');
const site = host => (/^(www\.)?lifeinzambia\.com$/.test(host) ? 'real' : /(^|[.-])lifeinzambia\.example\.workers\.dev$/.test(host) ? 'test' : '');
const private_ = nav => !!nav && (nav.globalPrivacyControl === true || nav.doNotTrack === '1' || nav.doNotTrack === 'yes');

// env: { host, nav, kind: {from, size, net}, now(), send(body), keep: {get, set}, look(), dropped(), sound(), later(fn, ms), cancel(t), online() }
function create(env) {
  const counts = !!site(env.host) && !private_(env.nav) && !(env.nav && env.nav.webdriver), saver = env.kind.net === 'saver', born = env.now();
  let done = new Set(), at = 'home', since = born, touched = born, ready = null, signs = new Set(), queue = { s: [], p: [], e: [] }, left = null, timer = 0, backAt = -1e9, linkAt = -1e9, off = !counts; const log = [], tapped = new Set(), faults = new Set();
  try { const k = JSON.parse(env.keep.get(KEY) || '[]'); if (Array.isArray(k)) done = new Set(k.filter(step)); if (env.keep.get(OFF)) off = true; } catch (e) { /* a phone that keeps nothing is counted once per visit */ }
  const heard = env.sound(); // voice or reading, as the visit began
  const kind = () => ({ ...env.kind, look: env.look() || 'none', sound: env.sound() || 'none' });
  const empty = () => !queue.s.length && !queue.p.length && !queue.e.length;
  function flush(extra) {
    env.cancel(timer); timer = 0; if (off || (empty() && !extra) || !env.online()) return false;
    const body = { v: 1, k: kind() }; for (const q in queue) if (queue[q].length) body[q] = queue[q]; Object.assign(body, extra); queue = { s: [], p: [], e: [] };
    try { env.send(JSON.stringify(body)); } catch (e) { /* counting never breaks the game */ } return true;
  }
  const soon = () => { if (!off && !saver && !timer) timer = env.later(() => { timer = 0; flush(); }, 4000); }; // a few steps close together go in one message
  const o = {
    log, get at() { return at; }, get on() { return !off; },
    at_(name) { if (!step(name)) return; if (name !== at) { at = name; since = env.now(); } },
    reach(name) {
      if (!step(name)) return false; o.at_(name); if (name === 'ready') { ready = env.now(); if (ready - born > 8000) signs.add('slow'); } log.push(name);
      if (done.has(name)) return false; done.add(name); queue.s.push(name); try { env.keep.set(KEY, JSON.stringify([...done])); } catch (e) { /* counted again next time, no harm */ } soon(); return true;
    },
    mark(name) { const was = at, t = since; o.reach(name); at = was; since = t; }, // counted, and the player is still where they were
    sign(name) { if (!SIGNS.includes(name)) return; if (name === 'back') backAt = env.now(); else if (name === 'link') linkAt = env.now(); else signs.add(name); },
    tap(name) { if (!TAPS.includes(name) || tapped.has(name)) return; tapped.add(name); queue.p.push(name); soon(); },
    fault(where) { signs.add('error'); if (!FAULT.test(where || '') || faults.has(where) || faults.size > 4) return; faults.add(where); queue.e.push(where); soon(); },
    touch() { touched = env.now(); },
    // The page goes out of sight: this may be the end of the visit. If the player comes back, it is taken back.
    leave() {
      if (left) return; const t = env.now(), w = new Set(signs); if (ready === null) w.add('loading'); if (t - born < 1e4) w.add('quick'); if (t - Math.max(touched, since) > 3e4) w.add('wait'); if (t - backAt < 15e3) w.add('back'); if (t - linkAt < 5e3) w.add('link'); if (env.dropped()) w.add('graphics'); if (heard === 'voice' && env.sound() === 'reading') w.add('reading');
      left = { at, w: [...w], t }; left.sent = flush({ x: { at, w: left.w } });
    },
    back() { if (!left) return; const was = left; left = null; touched = env.now(); if (was.sent) flush({ u: { at: was.at, w: was.w } }); },
    again() { if (!empty()) soon(); },
  };
  return o;
}
const api = { AT, KEY, OFF, ROAD, SIGNS, TAPS, CHAPTER, FAULT, step, from, size, net, site, create };
if (typeof module === 'object' && module.exports) { module.exports = api; return; }

// ---------- in the browser ----------
LIZ.Steps = Object.assign({ reach() {}, mark() {}, sign() {}, tap() {}, at() {}, log: [] }, api);
try {
  const nav = root.navigator, doc = root.document, store = { get: k => root.localStorage.getItem(k), set: (k, v) => root.localStorage.setItem(k, v) };
  const send = body => { if (nav.sendBeacon && nav.sendBeacon(AT, body)) return; if (root.fetch) root.fetch(AT, { method: 'POST', body, keepalive: true, credentials: 'omit', cache: 'no-store' }).catch(() => {}); };
  const S = create({ host: root.location.hostname, nav, keep: store, send, now: () => root.performance.now(), later: (f, ms) => setTimeout(f, ms), cancel: t => clearTimeout(t), online: () => nav.onLine !== false,
    kind: { from: from(doc.referrer, root.location.hostname, root.location.hash, nav.userAgent), size: size(Math.min(root.innerWidth || 0, (root.screen && root.screen.width) || 1e4)), net: net(nav.connection) },
    look: () => { const G = LIZ.Steps.graphics; return G ? { flat: 'flat', simple: 'simple', detailed: 'detailed' }[G.shows] : ''; },
    dropped: () => { const l = (LIZ.Steps.graphics && LIZ.Steps.graphics.log) || [], drawn = l.filter(x => x.shows !== 'wait'); return drawn.some((x, i) => i && x.level < drawn[i - 1].level); }, // the picture had to be made lighter
    sound: () => { try { const v = store.get('liz.read.v1'); return v === '0' ? 'reading' : 'voice'; } catch (e) { return ''; } } });
  Object.assign(LIZ.Steps, { reach: n => S.reach(n), at: n => S.at_(n), mark: n => S.mark(n), sign: n => S.sign(n), tap: n => S.tap(n), fault: w => S.fault(w), log: S.log, get on() { return S.on; } }); root.LIZ_COUNT = n => S.tap(n);
  for (const t of ['pointerdown', 'keydown']) root.addEventListener(t, () => S.touch(), { capture: true, passive: true });
  root.addEventListener('scroll', () => S.touch(), { capture: true, passive: true });
  root.addEventListener('click', e => { const a = e.target && e.target.closest && e.target.closest('a[href]'); if (a) S.sign('link'); }, true);
  root.addEventListener('popstate', () => S.sign('back')); root.addEventListener('offline', () => S.sign('offline')); root.addEventListener('online', () => S.again());
  doc.addEventListener('visibilitychange', () => (doc.visibilityState === 'hidden' ? S.leave() : S.back())); root.addEventListener('pagehide', () => S.leave()); root.addEventListener('pageshow', e => { if (e.persisted) S.back(); });
  // Only our own file and line is kept of an error, never its words. Errors from a browser's add-ons are not ours.
  const ours = (src, line) => { try { const u = new URL(src, root.location.href); if (u.origin === root.location.origin) S.fault((u.pathname.split('/').pop() || 'index.html') + ':' + (line | 0)); } catch (e) { /* nothing to say */ } };
  root.addEventListener('error', e => { if (e.filename) ours(e.filename, e.lineno); });
  root.addEventListener('unhandledrejection', e => { const m = /(https?:\/\/[^\s)]+?):(\d+):\d+/.exec((e.reason && e.reason.stack) || ''); if (m) ours(m[1], m[2]); });
  if (doc.body && doc.body.dataset.count !== 'quiet') S.reach('home');
} catch (e) { /* counting never breaks the game */ }
})(typeof self !== 'undefined' ? self : globalThis);
