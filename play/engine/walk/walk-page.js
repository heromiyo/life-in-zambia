// THE PAGE around the world you walk in: loading, buttons, words, thumbs and keys.
// It runs in two ways. Inside the game, which opens it in a full-screen frame and lends it the player's choices (window.LIZ_WALK
// in the game's page). Or on its own, from a link: then it reads the choices on this phone but changes nothing that is saved.
'use strict';
(() => {
const $ = id => document.getElementById(id), LIZ = self.LIZ = self.LIZ || {}, esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let game = null; try { if (parent !== self && parent.LIZ_WALK) game = parent.LIZ_WALK; } catch (e) { /* somebody else's page holds the frame: play on our own */ }
// For testing: ?meter shows the speed, ?anyway draws even without a 3D chip, ?level=3 starts light. After a # works too (#meter-anyway).
const ask = new URLSearchParams(location.search + location.hash.replace('#', '&').replace(/-/g, '&')), WORLD = { independence: '1964-independence-night' }[ask.get('m')] || '1964-independence-night';
const PARTS = ['engine/story/story.js', 'engine/walk/people.js', 'engine/walk/kit.js', 'engine/walk/journey.js', 'engine/walk/sound.js', 'engine/walk/walk.js'];
const leave = done => { over(); if (W) W.stop(); if (sound) sound.stop(); if (game) return done ? game.done() : game.leave(); location.href = done ? 'index.html' : './'; };
// How it is drawn is settled by the game's graphics rules, written in Blood (engine/graphics). Inside the game they are the game's own,
// so the walk looks like the scene you came from. On its own, this page asks them itself: somebody who opens a walk wants 3D.
// To try things out: ?people=detailed|simple and ?level=1..4.
let G = game && game.graphics, FINE = false; const DEVICE = self.LIZ_DEVICE || {};
async function graphics() {
  if (G) return; await script('engine/graphics/graphics.js'); let keep = null; try { keep = localStorage; } catch (e) { /* a private window */ }
  try { const r = await fetch('engine/graphics/graphics-rules.wasm'); G = await LIZ.Graphics.load(await r.arrayBuffer(), { store: keep }); } catch (e) { console.warn('[walk] graphics', e); G = LIZ.Graphics.safe(); }
  G.begin({ ...LIZ.Graphics.device(), choice: '3d', force: +ask.get('level') || 0, people: { simple: 1, detailed: 2 }[ask.get('people')] || 0, trying: ask.has('people') }); setInterval(() => { if (!W) G.event('tick'); }, 250);
}
const detailed = () => /detailed/.test(G.state);
let W = null, sound = null, got = 0, cut = () => {}, over = () => {}; const ALL = 16, tick = say => { got++; $('load-bar').style.width = Math.min(100, 6 + got / ALL * 94) + '%'; if (say) $('load-say').textContent = say; };
const script = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { tick(); ok(); }; s.onerror = () => no(new Error('could not load ' + src)); document.head.appendChild(s); });
const text = async f => { const r = await fetch(f); if (!r.ok) throw new Error('could not load ' + f); const t = await r.text(); tick(); return t; };
const sorry = (say, again) => { $('load').classList.remove('gone'); $('load-say').textContent = say; $('load-back').hidden = false; $('load-go').hidden = !again; $('load-go').textContent = 'Try again'; $('load-go').onclick = () => location.reload(); };
$('load-back').onclick = () => leave(false);

// A phone that cannot draw this never downloads the rest.
function context() { const o = { antialias: false, alpha: false, stencil: FINE, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !ask.has('anyway') }; try { return $('view').getContext('webgl2', o) || $('view').getContext('webgl', o); } catch (e) { return null; } }

async function load() {
  await graphics(); FINE = detailed(); const gl = context(); if (!gl) return sorry('This phone plays the story in pictures, and the story is the same.');
  $('load-say').textContent = 'Lighting the lamps';
  const first = Promise.all([script('engine/three-d/mini.js').then(() => script('engine/walk/mini-walk.js')).then(() => { self.THREE = LIZ.Mini; }), script(PARTS[0]), script(PARTS[1])]); const worldText = await text(`content/worlds/${WORLD}.world`); await first; await script(PARTS[2]); tick('People are coming in');
  const { world } = LIZ.parseWorld ? LIZ.parseWorld(worldText) : (await script(PARTS[3]), LIZ.parseWorld(worldText)); const rest = PARTS.slice(4).map(script); rest.push(script(`engine/walk/places/${world.place}.js`)); if (FINE) rest.push(script('vendor/meshoptimizer/meshopt-decoder.js'), script('engine/three-d/fine.js'));
  const [sceneText, people, history, sparks, map] = await Promise.all([text(world.scene), names(), facts(), blood(), picture('assets/walk/signs.webp')]); await Promise.all(rest); tick('The drums begin');
  const scene = LIZ.parseScene(sceneText).scene, chapter = history && (history.chapters || []).find(c => c.id === scene.chapter); let fine = null; if (FINE && LIZ.FinePeople) fine = LIZ.fineFiles(); await start(gl, world, scene, people, (chapter && chapter.moments) || [], sparks, map, fine);
}
const names = async () => { const out = {}; await Promise.all(['elder', 'uncle', 'auntie'].map(async r => { try { out[r] = LIZ.parseCharacter(await text(`content/characters/${r}.character`)).character; } catch (e) { out[r] = { name: r }; } })); return out; };
const facts = async () => { if (game && game.history) return game.history; try { return JSON.parse(await text('content/history/history-chapters.json')); } catch (e) { return null; } };
// The fireworks are moved by the game's Blood program. If it can't run here, the night goes on without them.
const blood = async () => { try { await script('engine/world/world.js'); return await LIZWorld.load(await (await fetch('engine/world/world-sim.wasm')).arrayBuffer()); } catch (e) { console.warn('[walk] no fireworks', e); return null; } };
const picture = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => { tick(); ok(i); }; i.onerror = () => no(new Error('could not load ' + src)); i.src = src; });

async function start(gl, world, scene, people, moments, sparks, image, fine) {
  const map = new THREE.Texture(image); map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.needsUpdate = true;
  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), context: gl, antialias: false, stencil: FINE }); const phone = matchMedia('(pointer:coarse)').matches;
  const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, picks = game ? game.picks : read('liz.choices.v1', []), look = (game && game.look) || (read('liz.onboard.v1', {}) || {}).look || { id: 'm1' };
  const name = r => (r === 'you' ? 'You' : (people[r] || {}).name || r); let near = null, moved = false, talk = null, doneYet = false; sound = LIZ.WalkSound(read('liz.walk.sound', true));
  const pic = t => { const m = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*(.+)$/u.exec(t); return m ? `<i aria-hidden="true">${m[1]}</i><span>${esc(m[2])}</span>` : `<span>${esc(t)}</span>`; };
  const wide = () => matchMedia('(min-width:900px) and (orientation:landscape),(max-height:480px)').matches;
  const ui = {
    name, cut: () => cut(), clock(a, b) { $('clock').innerHTML = `${esc(a)} · <b>${esc(b)}</b>`; },
    say(l, more) { const f = l.fact && moments[l.fact - 1] && moments[l.fact - 1].fact; $('goto').hidden = true; $('words').innerHTML = `<b>${esc(name(l.who))}</b>${esc(l.text)}${f ? `<small>Source: <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.publisher.replace(/\s*\([^)]*\)\s*$/, ''))}</a></small>` : ''}`; $('words').scrollTop = 0; $('foot').innerHTML = more ? '<button id="next">Next</button>' : ''; if (more) $('next').onclick = () => W.next(); $('say').hidden = false; if (more && !phone) $('next').focus({ preventScroll: true }); },
    offer(list) { $('foot').innerHTML = list.map(o => `<button class="pick" data-tag="${esc(o.tag)}">${pic(o.text)}</button>`).join(''); $('foot').querySelectorAll('button').forEach((b, i, all) => b.onclick = () => { all.forEach(x => (x.disabled = true)); W.choose(b.dataset.tag); }); $('say').hidden = false; },
    chose(tag, all) { if (game) game.choose(tag, all); }, quiet() { $('say').hidden = true; $('goto').hidden = true; }, hint() { if (phone || !read('liz.walk.moved', false)) { $('hint').hidden = false; if (!phone) $('hint').querySelector('p').textContent = 'Arrow keys to walk, drag to look'; } },
    rest(who) { near = who; $('say').hidden = true; $('goto').innerHTML = `<i aria-hidden="true">🚶</i><span>Go to ${esc(who)}</span>`; $('goto').hidden = false; },
    moved() { if (!moved) { moved = true; $('hint').hidden = true; try { localStorage.setItem('liz.walk.moved', 'true'); } catch (e) { /* no storage */ } } },
    big(a, b) { const e = $('big'); e.hidden = true; if (!a) return; e.querySelector('b').textContent = a; e.querySelector('span').textContent = b; void e.offsetWidth; e.hidden = false; },
    bubble(t, at) { talk = { at, until: performance.now() + 1800 }; $('bubble').textContent = t; $('bubble').hidden = false; },
    arrow(p, far) { const e = $('arrow'); if (!p || p.seen || far < 4) { e.hidden = true; return; } let x = p.x - innerWidth / 2, y = p.y - innerHeight / 2; if (p.behind) { x = -x; y = Math.abs(y) + 200; } const k = Math.min((innerWidth / 2 - 40) / Math.abs(x || 1), (innerHeight / 2 - 130) / Math.abs(y || 1)); x *= k; y *= k; e.style.left = innerWidth / 2 + x + 'px'; e.style.top = innerHeight / 2 + y + 'px'; e.style.transform = `rotate(${Math.atan2(y, x)}rad)`; e.hidden = false; },
    finish() { doneYet = true; $('goto').hidden = true; $('words').innerHTML = '<b>Zambia, 24 October 1964</b>You were there. Stay with the dancers as long as you like, or go on with your life.'; $('foot').innerHTML = `<button id="on">${game ? 'Go on with the story' : 'Play the whole story'}</button><button id="stay" class="soft">Stay and walk around</button>`; $('on').onclick = () => leave(true); $('stay').onclick = () => { $('say').hidden = true; $('goto').innerHTML = `<span>${game ? 'Go on with the story' : 'Play the whole story'}</span>`; $('goto').hidden = false; }; $('say').hidden = false; },
    cover() { if ($('say').hidden) return { x: 0, y: 0 }; const r = $('say').getBoundingClientRect(); return wide() ? { x: innerWidth - r.left, y: 0 } : { x: 0, y: innerHeight - r.top }; },
  };
  W = LIZ.Walk({ THREE, renderer, width: innerWidth, height: innerHeight, map, world, scene, picks, look, ui, sound, sparks, level: G.level || 1, quality: G.level > 2 ? 2 : 1, dpr: Math.min(2, devicePixelRatio || 1), fine: fine && renderer.two ? fine : null }); self.LIZ_WALKING = W;
  // Everybody is here before you walk in, so nobody changes as you come closer.
  if (W.detail) { $('load-say').textContent = 'People are coming in'; try { await W.detail.all(undefined, undefined, (a, b) => { $('load-bar').style.width = 60 + 40 * a / b + '%'; }); } catch (e) { console.warn('[walk]', e.message); G.event('missing'); } }
  for (let i = 0; W.detail && W.warm(i); i++) await new Promise(ok => requestAnimationFrame(ok));
  const draw = () => W.graphics(G.level || 1, detailed()); draw(); if (!game) G.event('ready'); const off = G.on(() => { if (G.shows === 'flat') draw(); }); cut = () => { if (!/steps down/.test(G.state)) return; const d = $('dark'); d.classList.add('on'); setTimeout(() => { G.event('scene'); draw(); setTimeout(() => d.classList.remove('on'), 120); }, 380); }; over = off;
  $('goto').onclick = () => { if (doneYet) return leave(true); ui.moved(); W.take(); }; $('arrow').onclick = () => W.take(); $('leave').onclick = () => leave(false);
  const mute = () => { $('sound').textContent = sound.on ? '🔊' : '🔇'; $('sound').setAttribute('aria-pressed', sound.on); }; mute(); $('sound').onclick = () => { sound.set(!sound.on); mute(); try { localStorage.setItem('liz.walk.sound', sound.on); } catch (e) { /* no storage */ } };
  $('know').onclick = () => { $('sheet-in').innerHTML = `<h3>What we know</h3><ul>${world.sources.map(s => `<li>${esc(s.text)}<small>${s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener noreferrer">${esc(s.from)}</a>` : esc(s.from)}</small></li>`).join('')}</ul><h3>What we guessed</h3><ul>${world.guesses.map(g => `<li>${esc(g[0].toUpperCase() + g.slice(1))}</li>`).join('')}</ul><p>The people you talk to are made up. The history in their words has a source you can tap.</p>`; $('sheet').hidden = false; $('sheet-x').focus(); }; $('sheet-x').onclick = () => ($('sheet').hidden = true); $('sheet').onclick = e => { if (e.target === $('sheet')) $('sheet').hidden = true; };

  // ---------- thumbs, mouse and keys ----------
  // One thumb: press anywhere and push, and a stick appears under it. A short tap: walk to that spot. A second finger, or the mouse: look around.
  const v = $('view'), fingers = new Map(); let main = null, look2 = null;
  v.addEventListener('pointerdown', e => { sound.start(); v.setPointerCapture(e.pointerId); const f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now(), far: 0 }; fingers.set(e.pointerId, f); if (e.pointerType === 'mouse' || main !== null) look2 = e.pointerId; else main = e.pointerId; });
  v.addEventListener('pointermove', e => { const f = fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y; f.x = e.clientX; f.y = e.clientY; f.far = Math.max(f.far, Math.hypot(f.x - f.x0, f.y - f.y0)); if (e.pointerId === look2 && f.far > 6) W.turn(dx * .0052, dy * .0035); if (e.pointerId === main && f.far > 10) { let x = f.x - f.x0, y = f.y - f.y0; const d = Math.hypot(x, y), R = 52; if (d > R) { x *= R / d; y *= R / d; } W.input.x = x / R; W.input.y = -y / R; const s = $('stick'); s.hidden = false; s.style.left = f.x0 + 'px'; s.style.top = f.y0 + 'px'; s.firstChild.style.transform = `translate(${x}px,${y}px)`; } });
  const up = e => { const f = fingers.get(e.pointerId); if (!f) return; fingers.delete(e.pointerId); if (f.far < 10 && performance.now() - f.t < 400 && e.type === 'pointerup') { if (W.state === 'talk' || W.state === 'show') W.next(); else W.go(e.clientX, e.clientY); } if (e.pointerId === main) { main = null; W.input.x = W.input.y = 0; $('stick').hidden = true; } if (e.pointerId === look2) look2 = null; }; v.addEventListener('pointerup', up); v.addEventListener('pointercancel', up); v.addEventListener('contextmenu', e => e.preventDefault());
  const keys = new Set(), steer = () => { const k = (...a) => (a.some(x => keys.has(x)) ? 1 : 0); W.input.x = k('arrowright', 'd') - k('arrowleft', 'a'); W.input.y = k('arrowup', 'w') - k('arrowdown', 's'); };
  addEventListener('keydown', e => { const k = e.key.toLowerCase(); if (k === 'escape') { if (!$('sheet').hidden) $('sheet').hidden = true; else leave(false); return; } if (/^(arrow|[wasd]$)/.test(k)) { keys.add(k); steer(); sound.start(); e.preventDefault(); } else if (k === 'enter' && e.target === document.body) { W.state === 'walk' ? W.take() : W.next(); } }); addEventListener('keyup', e => { keys.delete(e.key.toLowerCase()); steer(); }); addEventListener('blur', () => { keys.clear(); steer(); });
  addEventListener('resize', () => W.resize(innerWidth, innerHeight)); document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); last = 0; });
  v.addEventListener('webglcontextlost', e => { e.preventDefault(); going = false; G.event('lost'); sorry('The picture stopped. Your story is safe.', true); });

  // ---------- the clock of it all ----------
  let last = 0, going = true; const meter = ask.has('meter') ? document.body.appendChild(Object.assign(document.createElement('pre'), { style: 'position:fixed;left:8px;top:70px;margin:0;font:12px monospace;background:#000a;padding:6px;z-index:9;pointer-events:none' })) : null; let mt = 0, mn = 0, mj = 0, worst = 0;
  const loop = now => { if (!going || W.state === 'gone') return; requestAnimationFrame(loop); if (document.hidden) return; const ms = last ? now - last : 16; last = now; const a = performance.now(); G.frame(ms, ms, false); W.frame(ms / 1000); if (talk) { const p = talk.at(); if (performance.now() > talk.until || !p.seen) { talk = null; $('bubble').hidden = true; } else { $('bubble').style.left = p.x + 'px'; $('bubble').style.top = p.y + 'px'; } }
    if (meter) { mt += ms; mn++; mj += performance.now() - a; worst = Math.max(worst, ms); if (mt > 1000) { const i = renderer.info.render; meter.textContent = `${(mn / mt * 1000).toFixed(0)} pictures a second, slowest ${worst.toFixed(0)} ms\nscript ${(mj / mn).toFixed(1)} ms, ${i.calls} draws, ${(i.triangles / 1000).toFixed(0)}k triangles\nlevel ${W.level}, ${renderer.getPixelRatio()}x, ${G.state}, ${innerWidth}x${innerHeight}`; mt = mn = mj = worst = 0; } } };
  W.frame(.016); $('load-bar').style.width = '100%'; const walkIn = () => { $('load').classList.add('gone'); setTimeout(() => ($('load').hidden = true), 900); W.begin(); G.event('scene'); draw(); requestAnimationFrame(loop); }; if (game) walkIn(); else { $('load-say').textContent = 'Free, and nothing to install.'; $('load-go').hidden = false; $('load-go').onclick = () => { sound.start(); walkIn(); }; $('load-go').focus(); }
}
load().catch(e => { console.error('[walk]', e); sorry('The way in is closed just now. Check your data and try again.', true); });
})();
