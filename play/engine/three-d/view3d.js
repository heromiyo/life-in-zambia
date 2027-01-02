// VIEW3D: the 3D picture over the flat one. Everybody starts in 3D; engine/three-d/fit.js says how much of it this device gets.
// The flat picture shows until 3D is ready, and comes back at the same line of the story if 3D turns out too much. Both draw the
// same description of the scene, so nothing else in the game knows which one is on.
// Add ?fit to the address for a small readout: level, pictures a second, sharpness and the reason. ?fit=light|3d|1..4 forces one; ?people=detailed|simple chooses the people.
'use strict';
(function () {
const LIZ = self.LIZ = self.LIZ || {}, VERSION = 2 /* 2: the detailed people */, BY_DEFAULT = true /* seen working in Chrome on 2 January 2027; false keeps everybody on the flat pictures */, KEY = 'liz.fit.v1', DETAILED = true /* strong devices start with the detailed people; false keeps the simple ones for everybody */;
const PARTS = ['engine/three-d/mini.js', 'engine/walk/people.js', 'engine/walk/kit.js', 'engine/three-d/places.js', 'engine/three-d/stage.js'], FINE = ['vendor/meshoptimizer/meshopt-decoder.js', 'engine/three-d/fine.js'];
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch (e) { return null; } }, write = v => { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* private window: decide again next time */ } };
// What this device says about itself, asked once, with a tiny canvas that is given back at once.
function ask() {
  const side = Math.min((self.screen || {}).width || innerWidth, (self.screen || {}).height || innerHeight), phone = side < 600;
  const env = { webgl: false, software: false, saveData: !!(self.LIZ_DEVICE && LIZ_DEVICE.saveData), calm: matchMedia('(prefers-reduced-motion: reduce)').matches, slowNet: /(^|-)2g$/.test((navigator.connection || {}).effectiveType || ''), weak: (navigator.deviceMemory || 8) <= 2 || (navigator.hardwareConcurrency || 8) <= (phone ? 4 : 2), chip: '' };
  env.fine = !!(self.LIZ_DEVICE && LIZ_DEVICE.detailed) && !env.weak && !env.saveData; // the detailed people (engine/device/device.js says who may fetch them)
  try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return env; env.webgl = true; env.fine = env.fine && !!g.drawArraysInstanced && g.getParameter(g.MAX_VERTEX_TEXTURE_IMAGE_UNITS) > 0; const d = g.getExtension('WEBGL_debug_renderer_info'); env.chip = String(g.getParameter(d ? d.UNMASKED_RENDERER_WEBGL : g.RENDERER) || ''); env.software = /swiftshader|llvmpipe|softpipe|basic render|software/i.test(env.chip); const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { /* stays flat */ } return env; }
// host: the element that holds the flat canvas. choice(): '3d', 'light' or null. loadScript(src). say(level, why): told when it changes.
LIZ.View3D = function ({ host, flat, choice, loadScript, looks, art, say = () => {} }) {
  const q = new URLSearchParams(location.search), test = q.get('fit'), force = /^[1-4]$/.test(test || '') ? +test : 0, env = ask(), pick = q.get('people'), now = () => Date.now(); if (pick || !DETAILED) env.fine = env.fine && pick === 'detailed'; let stage = null, canvas = null, state = 'off', lastRaw = 0, lastDraw = 0, hud = null, paint = 0, gen = 0;
  const fit = LIZ.Fit({ env, rules: force ? { climb: 1e12, slow: 1e9, rough: 1e9 } : {}, kept: read(), version: VERSION, now: now(), choice: force || test === '3d' ? '3d' : test === 'light' ? 'light' : choice() || (BY_DEFAULT || q.has('fit') ? null : 'light') }); if (force && fit.level) fit.level = force;
  const note = () => { if (fit.save) { if (!test) write(fit.save); fit.save = null; } };
  let told = fit.level; const changed = () => { note(); if (fit.level === told && (fit.fine || !stage || !stage.detail)) return; told = fit.level; if (stage && !fit.fine) stage.plain(); if (stage && fit.level) { stage.setLevel(fit.level); size(); } if (!fit.level) hide(); say(fit.level, fit.why); };
  const size = () => { if (stage) stage.size(innerWidth, innerHeight, Math.min(3, devicePixelRatio || 1)); };
  function hide() { if (canvas) { canvas.style.opacity = 0; const c = canvas; setTimeout(() => { if (c === canvas && !fit.level) drop(); }, 500); } }
  function drop() { gen++; if (!canvas) { state = 'off'; return; } const g = stage && stage.ren.gl; stage = null; canvas.remove(); canvas = null; state = 'off'; try { const l = g && g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { /* gone already */ } } // the phone gets its memory back
  const broke = (why, lasting) => { console.warn('[3d]', why); fit.broke(now(), why, lasting); note(); told = -1; changed(); if (!canvas) state = 'off'; };
  async function start() {
    if (!fit.level || state !== 'off') return; state = 'loading'; const mine = ++gen, late = setTimeout(() => { if (mine === gen && state === 'loading') { gen++; state = 'off'; broke('3D took too long to load', false); } }, LIZ.FIT_RULES.load);
    try { for (const f of [...(LIZ.Stage3D ? [] : PARTS), ...(fit.fine && !LIZ.FinePeople ? FINE : [])]) { await loadScript(f); if (mine !== gen) return; } } catch (e) { clearTimeout(late); if (mine === gen) { state = 'off'; broke('3D could not be loaded', false); } return; }
    clearTimeout(late); if (mine !== gen || !fit.level) { state = 'off'; return; }
    try { canvas = document.createElement('canvas'); canvas.setAttribute('aria-hidden', 'true'); canvas.style.cssText = 'opacity:0;transition:opacity .45s;pointer-events:none'; host.appendChild(canvas);
      canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (canvas !== e.target || state === 'off') return; stage = null; broke('the graphics chip lost the picture', false); });
      stage = LIZ.Stage3D({ canvas, canvasOf: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, looks, art, level: fit.level, fine: fit.fine ? LIZ.fineFiles() : null }); size(); state = 'ready'; paint = 0;
    } catch (e) { broke('this graphics chip refused: ' + e.message); drop(); } }
  // drag to look around a little; the flat canvas keeps its own controls
  let dragX = null; flat.addEventListener('pointerdown', e => { dragX = e.clientX; }); addEventListener('pointermove', e => { if (dragX == null || !stage) return; stage.turn((e.clientX - dragX) / innerWidth * 1.6, clock); dragX = e.clientX; }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { dragX = null; }); addEventListener('resize', size);
  let clock = 0;
  const api = { fit, env, get on() { return state === 'ready' && paint > 1 && fit.level > 0; }, get level() { return fit.level; }, get crowd() { return stage ? stage.crowd : 0; }, start,
    // every screen refresh, drawn or not: this is what the switch measures
    tick() { const t = performance.now(), raw = t - lastRaw; lastRaw = t; if (q.has('fit')) readout(); if (state !== 'ready' || paint < 3) return; fit.frame(now(), raw, drew ? drew : 0, document.visibilityState === 'hidden'); drew = 0; changed(); },
    // the same o that the flat picture gets. Returns true when 3D has drawn it and the flat one need not.
    paint(o, dt) { if (state !== 'ready' || !fit.level) return false; clock = o.t; const t = performance.now(); drew = t - lastDraw; lastDraw = t; const at = o.place + o.year; if (at !== place) { place = at; fit.settle(now()); } try { const r = stage.draw(o, Math.min(.1, dt)); api.info = r; } catch (e) { broke('3D stopped: ' + e.message); return false; } if (++paint === 2) { canvas.style.opacity = 1; fit.settle(now()); } return paint > 16; }, // the flat one goes on underneath until 3D has faded in
    choose(c) { fit.choose(c, now()); told = -1; if (fit.level) start(); changed(); return fit.level; } };
  let drew = 0, place = ''; function readout() { if (!hud) { hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;background:#000c;color:#9f9;font:12px/1.5 monospace;padding:6px 9px;border-radius:8px;pointer-events:none;max-width:80vw'; document.body.appendChild(hud); } const r = api.info || {}; if ((readout.n = (readout.n || 0) + 1) % 20) return; hud.textContent = `level ${fit.level} | ${fit.fps || '..'} a second, bad ${fit.bad || '..'} ms | ${canvas ? canvas.width + 'x' + canvas.height : 'flat'} | ${r.calls || 0} draws, ${Math.round((r.triangles || 0) / 1000)}k | ${fit.fine ? (stage && stage.detail ? stage.detail.shown : 0) + ' in detail' : 'simple people'} | ${fit.why} | ${env.chip}`; }
  return api;
};
})();
