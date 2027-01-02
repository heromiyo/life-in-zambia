// GRAPHICS: the one place the whole game asks how to draw. The decisions are not here. They are a state machine written in Blood
// (graphics-rules/graphics.blood), compiled to graphics-rules.wasm. This file only carries messages: what the device says, how long
// pictures take, what has loaded, where the story goes and what the player chose go in; what to show comes out.
//   G.shows  'wait' (the calm loading picture), 'flat', 'simple' (3D, simple people) or 'detailed' (3D, detailed people)
//   G.level  1 to 4: how sharp and how many people; 0 for the flat pictures
// Every screen uses these two and none has an opinion of its own. Until the rules are here the answer is 'wait'; if they cannot
// run at all it is 'flat', which every phone can draw.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {}, SHOWS = ['wait', 'flat', 'simple', 'detailed'], STATES = ['measuring', 'flat', 'loading simple 3D', 'simple 3D', 'simple 3D, steps down at the next scene', 'loading detailed 3D', 'detailed 3D', 'detailed 3D, steps down at the next scene'];
const EVENTS = { ready: 1, missing: 2, broken: 3, lost: 4, needed: 5, tick: 6, scene: 7 }, CHOICES = { '3d': 2, light: 1 };
const WHY = ['', 'the player chose', 'no 3D on this device', 'no graphics chip: 3D would be drawn by the processor', 'Data Saver is on', 'the connection is very slow', 'the phone asks for less movement', '3D was too much for this device not long ago', 'everybody starts in 3D', 'what worked here before', 'everything has loaded', 'it took too long to load', 'the detailed people could not be loaded', '3D stopped or was refused', 'too slow', 'stepped down with a new scene', 'the graphics chip lost the picture', 'hardly moving any more'];
const FACTS = ['webgl', 'software', 'saveData', 'calm', 'net', 'memory', 'cores', 'side', 'apple', 'bones', 'choice', 'kept', 'age', 'fails', 'plainAge', 'room', 'soft', 'now', 'force', 'people'];
const KEY = 'liz.graphics.v1', VERSION = 1, MINUTE = 6e4;

// ---------- what the last visit left on this device ----------
function memory(store) {
  const read = () => { try { const v = JSON.parse(store.getItem(KEY)); return v && v.v === VERSION ? v : null; } catch (e) { return null; } };
  return { read, write(v) { try { store.setItem(KEY, JSON.stringify({ v: VERSION, ...v })); store.removeItem('liz.fit.v1'); } catch (e) { /* a private window: decide again next time */ } } };
}

// ---------- the machine ----------
// bytes: graphics-rules.wasm. clock(): ms, from any start. store: localStorage or something like it.
async function load(bytes, { clock = () => performance.now(), store = null, wall = () => Date.now() } = {}) {
  const mod = await WebAssembly.compile(bytes); let e, s, n, f, nf;
  const boot = () => { e = new WebAssembly.Instance(mod, {}).exports; if (e.__wasm_call_ctors) e.__wasm_call_ctors(); n = e.graphics_len(); nf = e.graphics_facts(); s = e.blood_alloc(n * 4, 16) >>> 0; f = e.blood_alloc(nf * 4, 16) >>> 0; };
  boot(); const kept = store && memory(store), told = new Set(), log = []; let t0 = 0, was = '', dead = false, plainAt = 0, M;
  const now = () => Math.round(clock() - t0), P = {};
  const look = () => { P.state = e.graphics_state(s, n); P.shows = SHOWS[e.graphics_shows(s, n)]; P.level = e.graphics_level(s, n); P.why = WHY[e.graphics_why(s, n)]; P.crowd = e.graphics_crowd(s, n); };
  const flatFor = why => { dead = true; Object.assign(P, { state: 1, shows: 'flat', level: 0, why, crowd: 12 }); };
  // A mistake inside the rules must never stop the story: from then on, the flat pictures.
  const ask = fn => { if (dead) return 0; try { const r = fn(); const before = was; look(); was = P.state + ' ' + P.level; if (was !== before) { log.push({ at: now(), state: STATES[P.state], shows: P.shows, level: P.level, why: P.why }); if (log.length > 60) log.shift(); keep(); told.forEach(k => k(M)); } else keep(); return r; } catch (err) { console.warn('[graphics]', err && err.message); flatFor('the rules stopped'); told.forEach(k => k(M)); return -1; } };
  const keep = () => { const level = e.graphics_memory(s, n, 0); if (level < 0 || !kept || M.trying) return; const plain = e.graphics_memory(s, n, 2); if (plain && !plainAt) plainAt = wall(); kept.write({ level, at: wall(), fails: e.graphics_memory(s, n, 1), plain: plain ? plainAt : 0, room: e.graphics_memory(s, n, 3), soft: e.graphics_memory(s, n, 4) }); };
  return (M = {
    get shows() { return P.shows || 'wait'; }, get level() { return P.level || 0; }, get why() { return P.why || ''; }, get state() { return STATES[P.state || 0]; }, get crowd() { return P.crowd; }, get is3D() { return P.shows !== 'flat'; }, log, trying: false,
    get usual() { return dead ? 0 : e.graphics_usual(s, n); }, get bad() { return dead ? 0 : e.graphics_bad(s, n); }, get flatMs() { return dead ? 0 : e.graphics_cost(s, n) / 16; },
    // facts: see FACTS above; what is left out is not known. choice: '3d', 'light' or null.
    begin(facts) {
      const k = kept ? kept.read() : null, min = at => (at && wall() >= at ? Math.min(1e6, Math.round((wall() - at) / MINUTE)) : -1); t0 = clock(); M.trying = !!(facts.force || facts.trying); plainAt = k && k.plain || 0;
      const q = { memory: -1, cores: -1, side: 1000, kept: -1, age: -1, plainAge: -1, ...facts, choice: CHOICES[facts.choice] || 0, now: 0 }; if (k && !M.trying) Object.assign(q, { kept: k.level, age: min(k.at), fails: k.fails, plainAge: k.plain ? min(k.plain) : -1, room: k.room, soft: k.soft });
      return ask(() => { const a = new Int32Array(e.memory.buffer, f, nf); FACTS.forEach((name, i) => { a[i] = q[name] === true ? 1 : Math.floor(+q[name] || 0); }); return e.graphics_begin(s, n, f, nf); }); },
    event(name) { return ask(() => e.graphics_event(s, n, EVENTS[name], now())); },
    frame(raw, drawn, hidden) { return ask(() => e.graphics_frame(s, n, now(), Math.round(raw), Math.round(drawn), hidden ? 1 : 0)); },
    flat(ms) { return ask(() => e.graphics_flat(s, n, now(), Math.round(ms * 16))); },
    choose(c) { return ask(() => e.graphics_choose(s, n, CHOICES[c] || 0, now())); },
    allowed: (a, b) => e.graphics_allowed(a, b) === 1,
    on(fn) { told.add(fn); return () => told.delete(fn); } });
}
// When the rules cannot be loaded or run: the flat pictures, from the first one to the last.
const safe = (why = 'the rules could not be loaded') => ({ shows: 'flat', level: 0, why, state: 'flat', crowd: 12, is3D: false, log: [], usual: 0, bad: 0, flatMs: 0, trying: false, begin: () => 0, event: () => 0, frame: () => 0, flat: () => 0, choose: () => -1, allowed: () => false, on: () => () => {} });

// ---------- what the browser says about this device, asked once ----------
// With a tiny canvas that is given back at once. Nothing is stored and nothing is sent.
function device(win = root) {
  const nav = win.navigator || {}, conn = nav.connection || {}, scr = win.screen || {}, media = q => { try { return win.matchMedia(q).matches; } catch (e) { return false; } }, line = /(\d)g$/.exec(conn.effectiveType || '');
  const d = { webgl: false, software: false, saveData: conn.saveData === true || media('(prefers-reduced-data: reduce)'), calm: media('(prefers-reduced-motion: reduce)'), net: line ? +line[1] : 0, memory: typeof nav.deviceMemory === 'number' ? Math.floor(nav.deviceMemory) : -1, cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : -1, side: Math.min(scr.width || win.innerWidth, scr.height || win.innerHeight), apple: /iPhone|iPad|Macintosh/.test(nav.userAgent || ''), bones: false, chip: '' };
  try { const c = win.document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return d; d.webgl = true; d.bones = !!g.drawArraysInstanced && g.getParameter(g.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0; const i = g.getExtension('WEBGL_debug_renderer_info'); d.chip = String(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); d.software = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(d.chip); const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { /* stays flat */ }
  return d;
}
// What a level means for the drawing. px: how sharp (share of the screen's own points, never above max), crowd: people behind the speakers.
const LEVELS = [null,
  { px: .7, max: .75, crowd: 5, seats: .25, far: 0 },
  { px: .8, max: 1, fineMax: 1, crowd: 9, seats: .5, far: 1 },
  { px: 1, max: 1.5, fineMax: 1.25, crowd: 14, seats: .8, far: 2 },
  { px: 1, max: 2, fineMax: 1.6, crowd: 22, seats: 1, far: 2 }];
LIZ.Graphics = { load, safe, device, LEVELS, STATES, SHOWS, EVENTS, FACTS, KEY };
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
