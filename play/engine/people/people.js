// Lifelike people: Microsoft Rocketbox avatars (MIT licence), converted to small GLB files.
// Each avatar keeps its own clothes; movements are shared per body (men, women).
'use strict';
const Humans = (() => {
  // The loader arrives only when the player turns 3D on, so it is made on first use. The character files are packed
  // with meshopt (tools/slim-characters.py); the decoder sits at the end of GLTFLoader.js.
  let loader = null;
  const getLoader = () => { if (!loader) { loader = new THREE.GLTFLoader(); if (typeof MeshoptDecoder !== 'undefined') loader.setMeshoptDecoder(MeshoptDecoder); } return loader; };
  const cache = {}, ready = {}, anims = {}, H = 1.72;
  let manifest = null;
  const MAP = { Idle_A: 'idle', Idle_B: 'idle', Walking_A: 'walk', Running_A: 'walk', Working_A: 'talk', Interact: 'talk', Waving: 'talk', Talk: 'talk', Cheering: 'cheer', Sit_Chair_Idle: 'sit', Sit_Floor_Idle: 'sit', PickUp: 'talk' };
  const get = url => new Promise((ok, no) => getLoader().load(url, ok, undefined, no));
  async function init(base = 'assets/characters/') {
    manifest = await (await fetch(base + 'looks.json')).json(); manifest.base = base; return manifest;
  }
  // Keep the walk in place: the clip moves the hips forward, the game moves the person.
  function inPlace(clip) {
    for (const t of clip.tracks) {
      if (!/position$/.test(t.name) || !/^Bip01\./.test(t.name)) continue;
      const v = t.values, n = v.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], v[i * 3 + k]); hi[k] = Math.max(hi[k], v[i * 3 + k]); }
      const range = [0, 1, 2].map(k => hi[k] - lo[k]), up = range.indexOf(Math.min(...range));
      for (let k = 0; k < 3; k++) if (k !== up) { const f = v[k]; for (let i = 0; i < n; i++) v[i * 3 + k] = f; }
    }
    return clip;
  }
  async function loadAnims(g) {
    if (anims[g]) return anims[g];
    anims[g] = {};
    await Promise.all(['idle', 'walk', 'talk', 'cheer', 'sit'].map(async k => {
      try { const gl = await get(`${manifest.base}moves/${g === 'f' ? 'women' : 'men'}-${k}.glb`); const c = gl.animations[0]; if (c) { c.name = k; anims[g][k] = k === 'walk' ? inPlace(c) : c; } } catch (e) { console.warn('anim', g, k, e); }
    }));
    return anims[g];
  }
  // A model an artist dropped in (a .character file with "model:"). It brings its own movements if it has them,
  // or uses the shared ones when it has the same skeleton as the built-in people (bones named Bip01...).
  function register(id, info) { manifest.avatars[id] = { label: info.label || id, g: info.g === 'f' ? 'f' : 'm', url: info.url, own: true }; }
  const CLIP_NAMES = [['walk', /walk/i], ['idle', /idle|stand|breath/i], ['talk', /talk|speak|gest|wave/i], ['cheer', /cheer|clap|dance|celebr/i], ['sit', /sit/i]];
  function ownClips(gl) {
    const out = {};
    for (const c of gl.animations || []) for (const [k, re] of CLIP_NAMES) if (!out[k] && re.test(c.name)) { out[k] = c; break; }
    if (out.walk) { for (const t of out.walk.tracks) if (/position$/.test(t.name)) { const v = t.values; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } break; } } // walk in place: the game moves the person
    return Object.keys(out).length ? out : null;
  }
  async function load(id) {
    if (!cache[id]) cache[id] = (async () => {
      const a = manifest.avatars[id]; const [gl] = await Promise.all([get(a.url || `${manifest.base}${id}.glb`), loadAnims(a.g)]);
      gl.scene.userData.clips = ownClips(gl);
      const root = gl.scene; root.traverse(o => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; if (o.material.map) { o.material.map.anisotropy = 2; o.material.map.encoding = THREE.LinearEncoding; o.material.needsUpdate = true; } o.material.metalness = 0; o.material.roughness = .85; } });
      const box = new THREE.Box3().setFromObject(root), h = box.max.y - box.min.y || 1; root.userData.k = H / h; root.userData.y0 = -box.min.y; root.userData.g = a.g;
      return (ready[id] = root);
    })();
    try { return await cache[id]; } catch (e) {
      // Offline, or the file failed: forget the failure (so it is tried again later) and stand in a person
      // already loaded, the same body type where possible, so the street and the story still have people.
      delete cache[id]; const g = manifest.avatars[id].g, have = Object.keys(ready);
      const alt = have.find(k => ready[k].userData.g === g) || have[0]; if (alt) return ready[alt]; throw e;
    }
  }
  // A person: same shape as the old drawn people, so the game can use either.
  async function make(id, opts = {}) {
    const a = manifest.avatars[id], src = await load(id), body = THREE.SkeletonUtils.clone(src);
    const wrap = new THREE.Group(), k = src.userData.k * (opts.tall || 1); body.scale.setScalar(k); body.position.y = src.userData.y0 * k; wrap.add(body);
    const g = src.userData.g || a.g, mix = new THREE.AnimationMixer(body), clips = src.userData.clips || anims[g] || {};
    const o = { mesh: wrap, id, g, mix, now: null, act: null,
      play(n, fade = .25, once) { const key = MAP[n] || n; const c = clips[key] || clips.idle; if (!c || (o.now === key && !once)) return; const x = mix.clipAction(c); x.reset(); x.setLoop(once ? THREE.LoopOnce : THREE.LoopRepeat, once ? 1 : Infinity); x.clampWhenFinished = true; if (o.act && o.act !== x) o.act.crossFadeTo(x, fade, false); x.play(); o.act = x; o.now = key; } };
    return o;
  }
  return { init, load, make, register, get manifest() { return manifest; } };
})();
