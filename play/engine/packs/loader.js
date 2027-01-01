// PACKS, part 3: plugs packs into the running game.
// At the start it reads one small list (packs/packs.json). A pack's own files are fetched only when the story needs them.
// Rule for everything here: a pack that is missing, slow, broken or wrong is left out, and the game carries on without it.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {}, P = LIZ.Packs;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const DRAFT = 'liz.draft.v1'; // a pack being tried out, written by add.html. It stays on this phone.
const WAIT = 7000;
let env = null, list = [], byId = {}, draft = null;
const ready = {}, left = P.problems = []; // what was left out, and why: shown by ?pack=, never to players

const soon = p => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('took too long')), WAIT))]);
async function read(id, name, kind = 'text') {
  if (!P.ID.test(id)) throw new Error(`"${id}" is not a pack id`);
  if (draft && draft.id === id) { if (draft.files[name] == null) throw new Error(`${id} has no ${name}`); return draft.files[name]; }
  const r = await soon(fetch(`packs/${id}/${name}`)), max = (P.MAX_KB[name] || 4) * 1024;
  if (!r.ok || /text\/html/.test((r.headers && r.headers.get && r.headers.get('content-type')) || '')) throw new Error(`${id} has no ${name}`);
  const b = await soon(r.arrayBuffer()); if (b.byteLength > max) throw new Error(`${id}/${name} is too big`);
  return kind === 'bytes' ? new Uint8Array(b) : new TextDecoder().decode(b);
}
const stop = errors => { if (errors.length) throw new Error(errors.join('\n')); };
// Each pack is got ready once. A failure is remembered as a problem, and tried again next time.
const once = (id, make) => ready[id] || (ready[id] = make().catch(e => { delete ready[id]; left.push(`${id}: ${e.message}`); console.warn('[packs] left out', id, e.message); throw e; }));
async function info(id, kind) { const { pack, errors } = P.parsePack(await read(id, 'pack.txt'), id); stop(errors); if (pack.kind !== kind) throw new Error(`${id} is ${pack.kind}, not ${kind}`); return pack; }

// ---------- characters: drawn people, or an artist's own 3D model ----------
function addLook(id, look) { env.pic.LOOKS[id] = look; }
const character = id => once(id, async () => {
  const p = await info(id, 'character'), { look, errors } = P.parseLook(p); stop(errors); addLook(id, look);
  const c = { role: id, name: p.name, about: p.about, madeUp: true, body: p.body, model: '', look: id, pack: id };
  if (!env.flat()) { // in 3D: the model if it is there and safe, otherwise the closest built-in person
    c.look = env.looks().includes(p.look) ? p.look : look.f ? 'f1' : 'm1';
    try { const url = await safeModel(id); if (url) c.model = url; } catch (e) { left.push(`${id}: ${e.message}`); }
  } else if (!byId[id] || byId[id].art) env.pic.art(id, `packs/${id}/picture.webp`); // an artist's own picture of their person; the drawn one shows until it has loaded
  return (env.CONTENT.characters[id] = c);
});
async function safeModel(id) {
  let b; try { b = await read(id, 'model.glb', 'bytes'); } catch (e) { return null; } // most packs have no model, and that is fine
  if (!P.glbFacts) await env.loadScript('engine/packs/check.js');
  const g = P.glbFacts(b); if (g.error) throw new Error(g.error);
  return URL.createObjectURL(new Blob([b], { type: 'model/gltf-binary' }));
}

// ---------- places and props: drawings made of a few shapes ----------
const place = id => once(id, async () => {
  const p = await info(id, 'place'), { shapes, errors } = P.parseDrawing(await read(id, 'drawing.txt')); stop(errors);
  const near = env.CONTENT.places[p.near] || env.CONTENT.places.market;
  env.pic.PLACE_ART[id] = (g, U, c, y, o) => P.paint(g, shapes, c, y, U, { t: o.t, night: o.night });
  return (env.CONTENT.places[id] = { id, name: p.name, spot: near.spot, room: false });
});
// Things become ordinary props of the game (content/props), so the stage places a pack's thing like any other.
const prop = id => once(id, async () => {
  const p = await info(id, 'prop'), y = P.parseYears(p.years) || [0, 9999], t = { id, name: p.name, height: parseFloat(p.height) || 0, where: LIZ.WHERE[p.where] ? p.where : 'beside', from: y[0], to: y[1], model: '', pack: id };
  let words = null; try { words = await read(id, 'drawing.txt'); } catch (e) {} // an artist's thing may come with a picture instead
  if (words != null) { const { shapes, errors } = P.parseDrawing(words); stop(errors); const a = P.asPicture(shapes, canvas); env.pic.art('prop:' + id, a.canvas); t.drawn = a.canvas; t.height = a.tall; }
  else { if (!(t.height > 0)) throw new Error(`${id} has no height`); env.pic.art('prop:' + id, `packs/${id}/picture.webp`); }
  if (!env.flat()) try { t.model = (await safeModel(id)) || ''; if (t.model && parseFloat(p.height) > 0) t.height = parseFloat(p.height); } catch (e) { left.push(`${id}: ${e.message}`); }
  return (env.CONTENT.props[id] = t);
});
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
// In 3D, a thing that has no model yet stands in the street as its own picture.
async function board(id) {
  const { THREE } = env.G, p = env.CONTENT.props[id], map = p.drawn ? new THREE.CanvasTexture(p.drawn) : await new Promise((ok, no) => new THREE.TextureLoader().load(`packs/${id}/picture.webp`, ok, undefined, no));
  const g = new THREE.Group(), s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true })); s.scale.set(p.height * (map.image.width / map.image.height || 1), p.height, 1); s.position.y = p.height / 2; g.add(s); return g;
}

// ---------- stories ----------
// Gets a story and everything it uses ready, checks it the way the game checks its own, and returns a scene to play.
const story = id => once(id, async () => {
  const p = await info(id, 'story'), file = `packs/${id}/story.scene`, { scene, errors } = LIZ.parseScene(await read(id, 'story.scene'), file); stop(errors);
  let facts = []; if (/\[fact \d+\]/i.test(scene.lines.map(l => (l.fact != null ? '[fact 1]' : '')).join(''))) { const s = P.parseSources(await read(id, 'sources.txt')); stop(s.errors); facts = s.facts.map(P.asMoment); }
  const C = env.CONTENT;
  await Promise.all([...scene.cast.filter(r => r !== 'you' && !C.characters[r]).map(character), ...(C.places[scene.place] ? [] : [place(scene.place)]), ...scene.props.filter(x => !LIZ.PROPS[x] && !C.props[x]).map(prop)]);
  stop(LIZ.checkScene({ ...scene, chapter: facts.length ? 'its-sources' : undefined }, { characters: C.characters, places: C.places, looks: [...env.looks(), ...Object.keys(env.pic.LOOKS)], chapters: { 'its-sources': { moments: facts } }, props: C.props, tags: C.tags || [] }));
  // The pack's own choices get the pack's name in front, so they can never switch on a line somewhere else.
  const own = new Set(scene.lines.filter(l => l.choose).flatMap(l => l.choose.map(o => o.tag))), tag = t => (own.has(t) ? `${id}:${t}` : t);
  for (const l of scene.lines) { if (l.choose) for (const o of l.choose) o.tag = tag(o.tag); if (l.only) l.only = tag(l.only); for (const b of l.before) if (b.only) b.only = tag(b.only); }
  if (facts.length) { scene.facts = facts; scene.years = [scene.year, scene.year]; }
  scene.pack = id; scene.by = p.credit; return scene;
});
// What the story panel says above a pack's story, and who wrote it.
const note = sc => (sc && sc.pack && sc.by ? `<p class="note">${sc.facts ? 'A true day, told by made-up people. Tap a source to read more. ' : ''}Added by ${esc(sc.by)}.</p>` : '');

// ---------- sounds: nothing is downloaded until the player taps ----------
let audio = null;
function hear(sc) {
  const head = document.querySelector('#story header'); if (!head) return; const old = head.querySelector('.hear'); if (old) old.remove(); if (audio) { audio.pause(); audio = null; }
  const s = list.find(x => x.kind === 'sound' && x.where.includes(sc.place) && sc.year >= x.years[0] && sc.year <= x.years[1]); if (!s) return;
  const b = document.createElement('button'); b.className = 'hear'; b.type = 'button'; b.textContent = '🔈 ' + s.caption; b.setAttribute('aria-pressed', 'false'); head.appendChild(b);
  const off = () => { if (audio) audio.pause(); audio = null; b.textContent = '🔈 ' + s.caption; b.setAttribute('aria-pressed', 'false'); };
  b.onclick = () => { if (audio) return off(); audio = new Audio(`packs/${s.id}/sound.mp3`); audio.volume = .8; audio.onended = off; audio.onerror = () => { off(); b.textContent = '🔇 ' + s.caption; }; b.textContent = '🔊 ' + s.caption; b.setAttribute('aria-pressed', 'true'); const r = audio.play(); if (r && r.catch) r.catch(off); };
}

// ---------- languages: swaps the words on the screen, and only the words ----------
// It changes the text inside the page's own elements. A translation can never add a link, a button or any code.
let watching = null;
async function speak(id) {
  const p = await info(id, 'language'), { words } = P.parseWords(await read(id, 'words.txt')); if (!words.size) throw new Error(`${id} has no words yet`);
  const put = new WeakMap(), say = s => { const k = s.trim(); if (!k) return null; let to = words.get(k); if (to == null && /\d/.test(k)) { const n = []; const m = words.get(k.replace(/\d+(?:[.,:]\d+)*/g, x => (n.push(x), '{}'))); if (m) { let i = 0; to = m.replace(/\{\}/g, () => n[i++]); } } return to == null ? null : s.replace(k, () => to); };
  const turn = n => {
    if (n.nodeType === 3) { if (put.get(n) === n.nodeValue || (n.parentNode && /^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.nodeName))) return; const to = say(n.nodeValue); if (to != null) { put.set(n, to); n.nodeValue = to; } return; }
    if (n.nodeType !== 1) return; for (const a of ['aria-label', 'placeholder', 'alt']) if (n.hasAttribute(a)) { const to = say(n.getAttribute(a)); if (to != null && to !== n.getAttribute(a)) n.setAttribute(a, to); }
    n.childNodes.forEach(turn);
  };
  turn(document.body); if (watching) watching.disconnect();
  watching = new MutationObserver(all => { for (const m of all) { if (m.type === 'characterData') turn(m.target); else m.addedNodes.forEach(turn); } }); watching.observe(document.body, { childList: true, subtree: true, characterData: true });
  if (p.code) document.documentElement.lang = p.code;
}
// The rows packs add to the game's More menu.
function menu() {
  const langs = list.filter(x => x.kind === 'language' && x.ready), now = env.lang.get();
  return (langs.length ? `<button class="act" data-lang=""><span>English<small>The game's own words</small></span><em>${now ? '' : '✓'}</em></button>` + langs.map(x => `<button class="act" data-lang="${esc(x.id)}"><span>${esc(x.own)}<small>Added by ${esc(x.credit)}</small></span><em>${now === x.id ? '✓' : ''}</em></button>`).join('') : '')
    + '<a class="act" href="add.html"><span>Add to the game<small>A story, a person, a place, a sound or your language</small></span><em>＋</em></a>';
}
if (typeof document !== 'undefined') document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-lang]'); if (!b || !env) return; env.lang.set(b.dataset.lang || null); location.reload(); });

// ---------- trying one pack: ?pack=its-id, or ?pack=draft for the one being written in add.html ----------
async function tryOut(id) {
  if (id === 'draft') { const d = P.splitBundle(localStorage.getItem(DRAFT) || ''); draft = { id: d.id || 'my-pack', files: d.files }; id = draft.id; stop(d.errors); }
  const { pack } = P.parsePack(await read(id, 'pack.txt'), id), demo = (lines, cast = 'elder, you', at = 'market', more = '') => { const { scene, errors } = LIZ.parseScene(`title: ${pack.name}\nplace: ${at}\nyear: ${(P.parseYears(pack.years) || [2026])[0]}\ntime: 15:00\ncrowd: 6 quiet\ncast: ${cast}\n${more}\n${lines}`, id); stop(errors); return scene; };
  if (pack.kind === 'story') return story(id);
  if (pack.kind === 'character') { await character(id); return demo(`> ${id} walks to you\nelder (wave): Come closer, mwana. Who is this?\n${id} (talk): I am ${pack.name}.\n${id} (wave): Put me in a story.\n${id} (cheer): I can cheer too!`, `${id}, elder, you`); }
  if (pack.kind === 'place') { await place(id); return demo(`elder (point): ${pack.name}. Look around.\nyou: I know a place like this.`, 'elder, you', id); }
  if (pack.kind === 'prop') { await prop(id); return demo(`elder (point): ${pack.name}. There, beside us.\nyou: I see it.`, 'elder, you', 'market', `props: ${id}`); }
  if (pack.kind === 'sound') { const w = (pack.where || 'home').split(',')[0].trim(); if (!env.CONTENT.places[w]) await place(w); if (!byId[id]) list.unshift({ id, kind: 'sound', where: [w], years: [1900, 2100], caption: pack.caption || pack.name }); return demo('elder (talk): Tap the speaker to listen.\nyou: I hear it.', 'elder, you', w); }
  if (pack.kind === 'language') { await speak(id); return null; }
  return null;
}

// ---------- start ----------
// e: what the game lends: { CONTENT, pic, G, flat(), looks(), loadScript(), lang: { get, set } }
function start(e) {
  env = e; const want = new URLSearchParams(location.search).get('pack');
  const index = (async () => {
    const r = await soon(fetch('packs/packs.json')); if (!r.ok) return; const all = (await soon(r.json())).packs; if (!Array.isArray(all)) return;
    list = all.filter(x => x && P.ID.test(x.id || '') && P.KINDS[x.kind] && (!/story|sound/.test(x.kind) || (Array.isArray(x.years) && x.years.length === 2))); byId = Object.fromEntries(list.map(x => [x.id, x]));
    // "in-play: no" waits outside the game: players never meet it, and ?pack= still shows it
    if (!want) list = list.filter(x => !x.off);
    // a story waits here as one line, and is fetched when its years come round
    for (const x of list) if (x.kind === 'story') env.CONTENT.everyday.push({ file: 'packs/' + x.id, pack: x.id, years: x.years });
    // drawn people join the crowd in the years they belong to, up to four in each era
    if (env.flat()) for (const x of list) if (x.kind === 'character' && x.years) { const { look, errors } = P.parseLook({ id: x.id, ...x.drawn }); if (errors.length) continue; addLook(x.id, look); for (const era of env.CONTENT.eras) if (x.years[0] <= era.from && (x.years[1] >= era.to || x.years[1] >= 2026) && era.looks.filter(l => byId[l]).length < 4) era.looks.push(x.id); }
    const lang = env.lang.get(); if (lang && !want && byId[lang] && byId[lang].ready) await speak(lang);
  })().catch(err => console.warn('[packs] playing without packs:', err.message));
  if (!want) return Promise.resolve(null);
  return index.then(() => tryOut(want)).catch(err => { left.push(err.message); P.trialError = err.message; return null; });
}

Object.assign(P, { start, story, board, character, thing: prop, hear, note, menu, speak, DRAFT, get list() { return list; } });
})(typeof self !== 'undefined' ? self : globalThis);
