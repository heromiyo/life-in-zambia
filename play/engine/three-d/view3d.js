// VIEW3D: puts on the screen what the graphics rules answered (engine/graphics/graphics.js, written in Blood). It decides nothing:
// it reports what has loaded, how long pictures take and where the story is, and draws the state it gets back.
//   'wait'      the calm loading picture lies over everything; the 3D gets ready behind it
//   'flat'      the flat pictures of engine/pictures; the 3D is given back
//   'simple'    3D with the simple people, everywhere
//   'detailed'  3D with the detailed people, everywhere
// Everything that shows a person asks here: the scene, the cards of "Who are you?", the history clips and the picture to share.
// Add ?fit to the address for a small readout. ?fit=light|3d|1..4 forces one; ?people=detailed|simple chooses the people.
'use strict';
(function () {
const LIZ = self.LIZ = self.LIZ || {};
const PARTS = ['engine/three-d/mini.js', 'engine/walk/people.js', 'engine/walk/kit.js', 'engine/three-d/places.js', 'engine/three-d/stage.js'], FINE = ['vendor/meshoptimizer/meshopt-decoder.js', 'engine/three-d/fine.js'];
// What the address asks for, when somebody tries things out.
LIZ.graphicsTest = search => { const q = new URLSearchParams(search), fit = q.get('fit'), people = q.get('people'); return { on: q.has('fit'), choice: fit === '3d' || fit === 'light' ? fit : null, force: /^[1-4]$/.test(fit || '') ? +fit : 0, people: people === 'simple' ? 1 : people === 'detailed' ? 2 : 0, trying: q.has('fit') && !!fit || !!people }; };
// host: the element that holds the flat canvas and the veil. G: the rules, already told what the device is. looks, art: the flat pictures' own.
LIZ.View3D = function ({ host, flat, veil, G, chip = '', loadScript, looks, art, changed = () => {} }) {
  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, test = LIZ.graphicsTest(location.search), nextFrame = () => new Promise(ok => requestAnimationFrame(ok));
  let stage = null, canvas = null, want = '', made = '', gen = 0, paint = 0, place = null, lastRaw = 0, lastDraw = 0, drew = 0, clock = 0, hud = null, share = 0, cards = {}, asked = null, back = null; const waiting = [];
  const size = () => { if (stage) stage.size(innerWidth, innerHeight, Math.min(3, devicePixelRatio || 1)); };
  const unfreeze = () => { if (back) { back.remove(); back = null; } };
  const dropped = why => { unfreeze(); if (why) console.warn('[3d]', why); gen++; made = ''; cards = {}; paint = 0; const c = canvas, g = stage && stage.ren.gl; stage = canvas = null; if (c) c.remove(); try { const l = g && g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); } catch (e) { /* gone already */ } }; // the phone gets its memory back
  const failed = (event, why) => { console.warn('[3d]', why); G.event(event); };

  // ---------- following the rules ----------
  function follow() {
    want = G.shows === 'flat' ? '' : /detailed/.test(G.state) ? 'detailed' : 'simple';
    if (!want) { if (made || canvas) dropped(); }
    else if (made !== want) build(want);
    else if (stage && G.level) { stage.setLevel(G.level); size(); }
    cover(); changed(G);
  }
  // The veil: up until the rules have settled and the picture itself has been drawn twice behind it. Then it fades, once.
  function cover() { const up = G.shows === 'wait' || (G.shows !== 'flat' && paint < 2); veil.classList.toggle('off', !up); host.dataset.shows = up ? 'wait' : G.shows; if (up) { const b = veil.querySelector('i'); if (b) b.style.transform = `scaleX(${Math.max(.04, share)})`; } else while (waiting.length) waiting.shift()(); }
  async function build(kind) {
    const mine = ++gen, here = () => mine === gen; made = kind; share = 0; cards = {}; const detail = kind === 'detailed', step = (a, b) => f => { if (here()) { share = a + (b - a) * f; cover(); } };
    if (stage && !detail) { stage.plain(); stage.setLevel(G.level || 3); size(); if (live()) return; } // the same scene, the same chip: only the people are simple from here on
    else {
      if (canvas) { dropped(); made = kind; gen = mine; }
      const files = [...(LIZ.Stage3D ? [] : PARTS), ...(detail && !LIZ.FinePeople ? FINE : [])], s = step(0, detail ? .25 : .7);
      try { for (let i = 0; i < files.length; i++) { await loadScript(files[i]); if (!here()) return; s((i + 1) / files.length); } } catch (e) { if (here()) failed(detail && LIZ.Stage3D ? 'missing' : 'broken', 'a part could not be loaded'); return; }
      try { canvas = canvasOf(300, 150); canvas.setAttribute('aria-hidden', 'true'); canvas.style.pointerEvents = 'none'; host.appendChild(canvas);
        canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (canvas !== e.target) return; stage = null; failed('lost', 'the graphics chip lost the picture'); });
        stage = LIZ.Stage3D({ canvas, canvasOf, looks, art, level: G.level || 3, fine: detail ? LIZ.fineFiles() : null }); size();
      } catch (e) { return failed('broken', 'this graphics chip refused: ' + e.message); }
      if (detail) { if (!stage.detail) return failed('missing', 'this chip cannot bend the detailed people'); try { await stage.detail.all(undefined, undefined, (a, b) => step(.25, .9)(a / b)); } catch (e) { if (here()) failed('missing', 'the detailed people: ' + e.message); return; } if (!here()) return; }
    }
    // Everybody is photographed once behind the veil. That sends every model, cloth and drawing program to the chip, so nothing stutters later.
    const all = Object.keys(looks).filter(id => !/^(plain|final)/.test(id)), s = step(detail ? .9 : .7, 1);
    for (let i = 0; i < all.length; i++) { await nextFrame(); if (!here() || !stage) return; try { card(all[i]); } catch (e) { return failed('broken', '3D stopped: ' + e.message); } s((i + 1) / all.length); }
    if (here()) G.event('ready');
  }
  // ---------- small pictures ----------
  const CARD = { w: 300, h: 380 };
  function card(id) { if (cards[id]) return cards[id]; const c = canvasOf(CARD.w, CARD.h), g = c.getContext('2d'), b = g.createLinearGradient(0, 0, 0, CARD.h); b.addColorStop(0, '#f2c46a'); b.addColorStop(1, '#c9683a'); g.fillStyle = b; g.fillRect(0, 0, CARD.w, CARD.h); g.drawImage(stage.portrait(id, CARD.w, CARD.h), 0, 0); return (cards[id] = c); }
  const live = () => !!stage && G.shows !== 'flat' && G.shows !== 'wait';

  // drag to look around a little; the flat canvas keeps its own controls
  let dragX = null; flat.addEventListener('pointerdown', e => { dragX = e.clientX; }); addEventListener('pointermove', e => { if (dragX == null || !stage) return; stage.turn((e.clientX - dragX) / innerWidth * 1.6, clock); dragX = e.clientX; }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { dragX = null; }); addEventListener('resize', size);
  const api = { G, start() { G.on(follow); follow(); }, get shows() { return G.shows; }, get on() { return live(); }, get crowd() { return live() ? LIZ.Graphics.LEVELS[G.level].crowd : G.crowd; },
    // every screen refresh, drawn or not: this is what the rules measure
    tick() { const t = performance.now(), raw = t - lastRaw; lastRaw = t; if (test.on) readout(); if (!api.beat || t - api.beat > 200) { api.beat = t; G.event('tick'); } if (!live() || paint < 3) { drew = 0; return; } G.frame(raw, drew, document.visibilityState === 'hidden'); drew = 0; },
    // the same o that the flat picture gets, every time before one is drawn. True: the flat one is not needed.
    // While an event plays over the scene (o.film), the scene holds still behind it, as one photo, and the chip draws only the people of the
    // event. So a clip costs no more than the scene did, on any device. film(): draws it.
    paint(o, dt, film = () => {}) {
      if (o.needed && asked !== gen) { asked = gen; G.event('needed'); } const at = o.scene + o.place + o.year; if (at !== place) { place = at; unfreeze(); G.event('scene'); }
      if (G.shows === 'flat') return false; if (!live()) return true; clock = o.t; const t = performance.now(); drew = t - lastDraw; lastDraw = t;
      if (o.film && back) { film(); return G.shows !== 'flat'; }
      try { api.info = stage.draw(o, Math.min(.1, dt)); if (o.film) { back = canvasOf(canvas.width, canvas.height); back.getContext('2d').drawImage(canvas, 0, 0); back.style.cssText = 'pointer-events:none;filter:brightness(.6)'; host.appendChild(back); film(); } else if (back) unfreeze(); } catch (e) { failed('broken', '3D stopped: ' + e.message); return G.shows !== 'flat'; }
      if (++paint <= 2) cover(); return true; },
    flat(ms) { G.flat(ms); },
    choose(c) { G.choose(c); return G.is3D; },
    // The card of one person, in the style of the scene behind it. Null while that is not settled yet: show an empty card, and ask again in when().
    card(id) { if (G.shows === 'flat') return 'flat'; try { return live() || cards[id] ? card(id) : null; } catch (e) { failed('broken', '3D stopped: ' + e.message); return 'flat'; } },
    when(fn) { if (G.shows === 'flat' || (live() && paint >= 2)) fn(); else waiting.push(fn); },
    still(o, w, h) { if (!live()) return null; try { return stage.still(o, w, h); } catch (e) { failed('broken', '3D stopped: ' + e.message); return null; } },
    // The people of an event, drawn by the 3D. draw(ctx): draws the event once; it is called twice, first only to hear who is in it.
    actors(draw, g, dt, year) { if (!live()) return draw(g); const P = LIZ.Pictures, cast = [], deaf = api.deaf || (api.deaf = canvasOf(2, 2).getContext('2d')); let i = 0, crew = null;
      try { P.actor = (_, id, x, y, h, p = {}) => { cast.push({ look: id, year, ...p }); }; draw(deaf); crew = stage.crew(cast, dt);
        P.actor = (c, id, x, y, h) => { const n = i++; if (!crew || !cast[n]) return; const [sx, sy] = crew.at(n), m = h / 1.78, w = crew.cw / crew.k * m, t = crew.ch / crew.k * m; c.drawImage(crew.sheet, sx, sy, crew.cw, crew.ch, x - w / 2, y - t + crew.foot * m, w, t); }; draw(g);
      } catch (e) { P.actor = null; failed('broken', '3D stopped: ' + e.message); } finally { P.actor = null; } },
    again() { if (live()) stage.again(); } };
  function readout() { if (!hud) { hud = document.createElement('div'); hud.style.cssText = 'position:fixed;left:6px;top:6px;z-index:99;background:#000c;color:#9f9;font:12px/1.5 monospace;padding:6px 9px;border-radius:8px;pointer-events:none;max-width:80vw'; document.body.appendChild(hud); } const r = api.info || {}; if ((readout.n = (readout.n || 0) + 1) % 20) return; hud.textContent = `${G.state} | level ${G.level} | ${G.usual || '..'} ms a picture, bad ones ${G.bad || '..'} | ${canvas ? canvas.width + 'x' + canvas.height : 'flat, ' + G.flatMs.toFixed(1) + ' ms'} | ${r.calls || 0} draws, ${Math.round((r.triangles || 0) / 1000)}k | ${G.why} | ${chip}`; }
  return api;
};
})();
