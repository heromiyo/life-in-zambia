// FIT MOVES: teaches the game's shared movements (stand, walk, talk, cheer, sit) to any person an artist brings.
// An artist can rig in Mixamo, Blender's Rigify, Unreal, Unity, Godot or VRM. Each names its bones differently, so this
// file first finds which bone is which, then turns each shared movement into one that fits the new body's own proportions.
// It runs once, when the model loads; after that the movement plays like any other, at no extra cost to the phone.
//
// The idea of one list of bone names per tool comes from Humanoit (github.com/azakhary/humanoit, MIT, (c) 2026 Avetis
// Zakharyan and Humanoit contributors). The code here is the game's own; nothing of Humanoit's characters is used.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};

// ---------- which bone is which ----------
// The body parts a person needs to stand and walk, and the ones that make them look better.
const SIDES = ['left', 'right'];
const NEEDED = ['hips', 'spine', 'head', ...SIDES.flatMap(s => ['upperarm', 'forearm', 'hand', 'thigh', 'shin', 'foot'].map(b => s + ' ' + b))];
const FINGERS = ['thumb', 'index', 'middle', 'ring', 'little'];
// What the tools call each part, once "left", "right", spaces, dots and prefixes are taken out.
const NAMES = {
  hips: /^(hips?|pelvis)$/, spine: /^(spine|spine0*1?|abdomen|torso)$/, chest: /^(chest|spine0*[2-5]|spine00[1-3]|upperchest)$/, neck: /^(neck|neck0*1|spine00[4])$/, head: /^(head|spine006)$/,
  shoulder: /^(shoulder|clavicle|collar)$/, upperarm: /^(upperarm|uparm|arm|arm(stretch|upper))$/, forearm: /^(forearm|lowerarm|lowarm|elbow|armlower)$/, hand: /^(hand|wrist)$/,
  thigh: /^(thigh|upperleg|upleg|legupper)$/, shin: /^(shin|calf|lowerleg|lowleg|knee|leglower)$/, foot: /^(foot|ankle)$/, toes: /^(toes?|toebase|ball|toe0)$/,
};
function readBone(name) {
  let n = String(name).replace(/^.*[:|]/, '').replace(/^mixamorig\d*_?/i, '').replace(/^(DEF|ORG|CC_Base|Bip\d*|J_Bip_[CLR]?|Armature)[-_ ]+/i, m => (/J_Bip_L/i.test(m) ? 'Left' : /J_Bip_R/i.test(m) ? 'Right' : ''));
  let side = null;
  const take = (re, s) => { if (!side && re.test(n)) { side = s; n = n.replace(re, ''); } };
  take(/^left/i, 'left'); take(/^right/i, 'right'); take(/^[lL][_. -]/, 'left'); take(/^[rR][_. -]/, 'right'); take(/[_. -](left|l)(?=$|[_. -]?\d*$)/i, 'left'); take(/[_. -](right|r)(?=$|[_. -]?\d*$)/i, 'right');
  take(/(?<=[a-z0-9])L(?=\d*$)/, 'left'); take(/(?<=[a-z0-9])R(?=\d*$)/, 'right'); // "thigh.L" arrives as "thighL" when a tool drops the dot
  return { side, part: n.toLowerCase().replace(/[^a-z0-9]/g, '') };
}
// bones: [{ name, label }], parents first. label is the name as the artist's tool wrote it, when the loader changed it. Returns { part: bone name }, for example { 'left hand': 'mixamorigLeftHand' }.
function findBones(bones) {
  const out = {}, put = (k, n) => { if (!(k in out)) out[k] = n; }, all = bones.map(b => ({ ...b, ...readBone(b.label || b.name) }));
  const hasUpLeg = all.some(b => b.side && /^(upleg|upperleg|thigh)$/.test(b.part)), chest = [];
  for (const b of all) {
    if (/twist|roll|end$|nub|ik|pole|target|helper|share|metacarpal/.test(b.part) && !/thumbmetacarpal/.test(b.part)) continue;
    const digit = /^(?:hand|f)?(thumb|index|middle|ring|pinky|little)(?:finger)?(proximal|intermediate|distal|metacarpal|0*[123])$/.exec(b.part);
    if (digit && b.side) { const f = digit[1] === 'pinky' ? 'little' : digit[1], w = digit[2], k = f === 'thumb' ? { metacarpal: 1, proximal: 2, intermediate: 2, distal: 3 }[w] : { proximal: 1, intermediate: 2, distal: 3 }[w]; put(`${b.side} ${f} ${k || +w.slice(-1)}`, b.name); continue; }
    const biped = /^finger([0-4])([12]?)$/.exec(b.part); // Microsoft Rocketbox and 3ds Max Biped
    if (biped && b.side) { put(`${b.side} ${FINGERS[+biped[1]]} ${biped[2] ? +biped[2] + 1 : 1}`, b.name); continue; }
    if (b.side) { // "Leg" is the shin in Mixamo, where the thigh is "UpLeg"; elsewhere it is the thigh
      if (b.part === 'leg') { put(`${b.side} ${hasUpLeg ? 'shin' : 'thigh'}`, b.name); continue; }
      for (const k of ['shoulder', 'upperarm', 'forearm', 'hand', 'thigh', 'shin', 'foot', 'toes']) if (NAMES[k].test(b.part)) { put(`${b.side} ${k}`, b.name); break; }
    } else {
      if (NAMES.hips.test(b.part)) put('hips', b.name); else if (NAMES.head.test(b.part)) put('head', b.name); else if (NAMES.neck.test(b.part)) put('neck', b.name);
      else if (/^(spine|chest|upperchest|abdomen|torso)/.test(b.part) && b.part !== 'spine005') chest.push(b.name); // Rigify's spine.005 is part of the neck
    }
  }
  // Rigify has no hips: its "spine" is the hip bone, and the next one up is the back
  if (!out.hips && chest.length > 2) out.hips = chest.shift();
  if (chest.length) { out.spine = chest[0]; if (chest.length > 1) out.chest = chest[chest.length - 1]; if (chest.length > 2) out.ribs = chest[Math.floor((chest.length - 1) / 2)]; }
  return out;
}
const missingBones = found => NEEDED.filter(k => !found[k]);

// ---------- fitting a movement ----------
// For each limb, the part its bone points at. The two rest poses differ (one stands in a T, one in an A), so the bone is
// first turned to point the way the game's own person points, and the movement is added on top.
const POINTS_AT = {};
for (const s of SIDES) { Object.assign(POINTS_AT, { [`${s} upperarm`]: `${s} forearm`, [`${s} forearm`]: `${s} hand`, [`${s} thigh`]: `${s} shin`, [`${s} shin`]: `${s} foot` }); for (const f of FINGERS) for (const k of [1, 2]) POINTS_AT[`${s} ${f} ${k}`] = `${s} ${f} ${k + 1}`; }
const LIKE = part => { const m = /^(left|right) (hand|thumb|index|middle|ring|little)( 3)?/.exec(part); if (!m) return null; return m[2] === 'hand' ? `${m[1]} forearm` : m[3] ? `${m[1]} ${m[2]} 2` : `${m[1]} hand`; };

// The pose a body is made in: where each part is and how it is turned, in the world.
function restOf(THREE, body, bones) {
  const rest = {}; body.updateMatrixWorld(true);
  for (const [part, node] of Object.entries(bones)) { const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); node.matrixWorld.decompose(p, q, s); rest[part] = { p: p.toArray(), q: q.toArray() }; }
  return rest;
}
// Which way a body looks, as a turn around the up axis: 0 is toward +z, the way the game's people look.
function facing(rest) { const l = rest['left thigh'].p, r = rest['right thigh'].p, x = l[0] - r[0], z = l[2] - r[2]; return Math.atan2(-z, x); }

// body: the artist's model (a THREE scene). from: { scene, clip, rest } of the shared movement and the pose of the person it was made on.
// Returns a THREE.AnimationClip for the artist's model. `bones` is { part: node } for the model.
function fitMove(THREE, body, bones, from, fps = 20) {
  const V = THREE.Vector3, Q = THREE.Quaternion, src = {}, rest = restOf(THREE, body, bones), SR = from.rest;
  from.scene.traverse(o => { src[o.name] = o; });
  const names = findBones([...walkBones(from.scene)]), parts = Object.keys(bones).filter(k => SR[k] && names[k]);
  const turn = new Q().setFromAxisAngle(new V(0, 1, 0), facing(rest) - facing(SR)), back = turn.clone().invert(); // both looking the same way
  // how each bone of the model must be turned first, so that its rest pose points like the game's person's
  const align = {};
  const alignOf = part => { if (align[part]) return align[part]; const to = POINTS_AT[part], q = new Q();
    if (to && rest[to] && SR[to]) { const a = new V().fromArray(rest[to].p).sub(new V().fromArray(rest[part].p)).normalize(), b = new V().fromArray(SR[to].p).sub(new V().fromArray(SR[part].p)).normalize().applyQuaternion(turn); q.setFromUnitVectors(a, b); }
    else { const like = LIKE(part); if (like && rest[like]) q.copy(alignOf(like)); }
    return (align[part] = q); };
  for (const k of parts) alignOf(k);
  // the next part along, for the limbs and up the back
  const back3 = ['hips', 'spine', 'ribs', 'chest', 'neck', 'head'].filter(k => parts.includes(k)), next = { ...POINTS_AT }; back3.forEach((k, i) => { if (back3[i + 1]) next[k] = back3[i + 1]; });
  const posOf = (k, v) => v.setFromMatrixPosition(src[names[k]].matrixWorld), d0 = new V(), d1 = new V(), fix = new Q();
  // tall and short people: hips rise and sink in proportion to the leg
  const leg = r => r.hips.p[1] - Math.min(r['left foot'].p[1], r['right foot'].p[1]), size = leg(rest) / leg(SR);
  const order = []; body.traverse(o => { const k = parts.find(x => bones[x] === o); if (k) order.push(k); });
  const mix = new THREE.AnimationMixer(from.scene), act = mix.clipAction(from.clip); act.play();
  const n = Math.max(2, Math.round(from.clip.duration * fps) + 1), times = new Float32Array(n), turns = Object.fromEntries(order.map(k => [k, new Float32Array(n * 4)])), hips = new Float32Array(n * 3);
  // bob (and some other tools) put a helper bone at each joint that turns half as far, to keep elbows and knees round
  const halves = order.map(k => [k, bones[k].parent && bones[k].parent.children.find(c => c.isBone && c.name === bones[k].name + '_half')]).filter(x => x[1]);
  const halfTurns = new Map(halves.map(([, h]) => [h, { q: new Float32Array(n * 4), p: new Float32Array(n * 3) }])), restTurn = new Map(halves.map(([k]) => [k, bones[k].quaternion.clone()]));
  const keep = new Map(); body.traverse(o => keep.set(o, [o.position.clone(), o.quaternion.clone()]));
  const p = new V(), q = new Q(), s = new V(), want = new Q(), up = new Q();
  for (let i = 0; i < n; i++) {
    const t = Math.min(from.clip.duration * i / (n - 1), from.clip.duration - 1e-4); times[i] = from.clip.duration * i / (n - 1); mix.setTime(t); from.scene.updateMatrixWorld(true);
    for (const k of order) {
      const node = bones[k]; src[names[k]].matrixWorld.decompose(p, q, s);
      // the turn this part has made since its rest pose, seen from the model's side, on top of the model's own rest pose
      const made = q.multiply(new Q().fromArray(SR[k].q).invert()), to = next[k];
      // the shared movements also slide some bones (the hips sink under the back when sitting): point each part where it really goes
      if (to && SR[to] && names[to]) { d0.fromArray(SR[to].p).sub(s.fromArray(SR[k].p)).normalize().applyQuaternion(made); posOf(to, d1).sub(p).normalize(); made.premultiply(fix.setFromUnitVectors(d0, d1)); }
      want.copy(turn).multiply(made).multiply(back).multiply(align[k]).multiply(new Q().fromArray(rest[k].q));
      if (k === 'hips') { const at = new V().fromArray(rest.hips.p).add(p.clone().sub(new V().fromArray(SR.hips.p)).multiplyScalar(size).applyQuaternion(turn)); node.position.copy(node.parent.worldToLocal(at)); node.position.toArray(hips, i * 3); }
      node.parent.updateWorldMatrix(true, false); node.parent.matrixWorld.decompose(p, up, s);
      node.quaternion.copy(up.invert().multiply(want)).normalize(); node.quaternion.toArray(turns[k], i * 4); node.updateMatrixWorld(true);
    }
    for (const [k, h] of halves) { const t = halfTurns.get(h); restTurn.get(k).clone().slerp(bones[k].quaternion, .5).toArray(t.q, i * 4); bones[k].position.toArray(t.p, i * 3); }
  }
  act.stop(); mix.uncacheRoot(from.scene); for (const [o, [a, b]] of keep) { o.position.copy(a); o.quaternion.copy(b); } body.updateMatrixWorld(true);
  const tracks = order.map(k => { const v = turns[k]; for (let i = 4; i < v.length; i += 4) if (v[i] * v[i - 4] + v[i + 1] * v[i - 3] + v[i + 2] * v[i - 2] + v[i + 3] * v[i - 1] < 0) for (let j = 0; j < 4; j++) v[i + j] *= -1; return new THREE.QuaternionKeyframeTrack(bones[k].name + '.quaternion', times, v); });
  tracks.push(new THREE.VectorKeyframeTrack(bones.hips.name + '.position', times, hips));
  for (const [h, t] of halfTurns) tracks.push(new THREE.QuaternionKeyframeTrack(h.name + '.quaternion', times, t.q), new THREE.VectorKeyframeTrack(h.name + '.position', times, t.p));
  return new THREE.AnimationClip(from.clip.name, from.clip.duration, tracks);
}
// A movement file leaves out a bone that never moves in it. The player then keeps that bone as the last movement left it, which
// tipped seated women 19 degrees and put their feet through the floor. This writes those bones down, as the file itself holds them.
function wholeMove(THREE, clip, scene) {
  // Only the body parts every person has: three.js turns the whole body when a movement names a bone that is not there.
  const has = new Set(clip.tracks.map(t => t.name)), parts = new Set(Object.values(findBones([...walkBones(scene)])));
  scene.traverse(o => { if (parts.has(o.name) && !has.has(o.name + '.quaternion')) clip.tracks.push(new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', [0], o.quaternion.toArray())); });
  return clip;
}
function* walkBones(o) { yield { name: o.name, label: (o.userData && o.userData.name) || o.name }; for (const c of o.children) yield* walkBones(c); }

// Where point i of a mesh is in the world, with the skeleton as it stands now. Packed files store positions and weights as
// whole numbers, so both are turned back into real ones here.
const WHOLE = { Int8Array: 127, Uint8Array: 255, Int16Array: 32767, Uint16Array: 65535 };
function pointOf(THREE, mesh, i, out) {
  const g = mesh.geometry.attributes, at = g.position, arr = at.array || at.data.array, div = at.normalized ? WHOLE[arr.constructor.name] || 1 : 1;
  out.set(at.getX(i) / div, at.getY(i) / div, at.getZ(i) / div);
  if (!mesh.isSkinnedMesh) return out.applyMatrix4(mesh.matrixWorld);
  const si = g.skinIndex, sw = g.skinWeight, w = [sw.getX(i), sw.getY(i), sw.getZ(i), sw.getW(i)], b = [si.getX(i), si.getY(i), si.getZ(i), si.getW(i)], total = w[0] + w[1] + w[2] + w[3] || 1;
  const p = out.clone().applyMatrix4(mesh.bindMatrix), v = new THREE.Vector3(), m = new THREE.Matrix4(); out.set(0, 0, 0);
  for (let k = 0; k < 4; k++) if (w[k]) out.addScaledVector(v.copy(p).applyMatrix4(m.multiplyMatrices(mesh.skeleton.bones[b[k]].matrixWorld, mesh.skeleton.boneInverses[b[k]])), w[k] / total);
  return out.applyMatrix4(m.copy(mesh.bindMatrixInverse)).applyMatrix4(mesh.matrixWorld);
}
// The size of a person as drawn, measured on the skin itself: some tools save centimetres, or hide a scale on the skeleton.
function measure(THREE, body) {
  const box = new THREE.Box3(), v = new THREE.Vector3(); body.updateMatrixWorld(true);
  body.traverse(o => { if (!o.isMesh) return; const n = o.geometry.attributes.position.count, step = Math.max(1, Math.floor(n / 1500)); for (let i = 0; i < n; i += step) box.expandByPoint(pointOf(THREE, o, i, v)); });
  return box;
}

Object.assign(LIZ, { findBones, missingBones, restOf, facing, fitMove, wholeMove, measure, pointOf, walkBones, BONES_NEEDED: NEEDED });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
