#!/usr/bin/env node
// Can an artist bring a person rigged in another tool, and does it move like the game's own people? Node only, no installs.
// It takes one of the game's people, rebuilds the skeleton the way each tool makes it (other bone names, arms out in a T,
// bones turned differently, centimetres, looking backwards), and compares where the joints go in every movement.
// Usage: node tools/test-artist-models.js
'use strict';
const path = require('path'), assert = require('assert'), P = path.join(__dirname, '../play'), C = path.join(P, 'assets/characters');
const { THREE, loadGlb } = require('./open-glb.js'), LIZ = require(path.join(P, 'engine/people/fit-moves.js'));
const rest = require(path.join(C, 'moves/rest-pose.json')), V = THREE.Vector3, Q = THREE.Quaternion;
let ok = 0; const t = async (name, f) => { const note = await f(); ok++; console.log('ok', name + (note ? ` (${note})` : '')); };

const LIMB = { shoulder: 'Shoulder', upperarm: 'Arm', forearm: 'ForeArm', hand: 'Hand', thigh: 'UpLeg', shin: 'Leg', foot: 'Foot', toes: 'ToeBase' };
const side = (s, p) => p.split(' ').slice(1).join(' ');
const TOOLS = {
  Mixamo: p => { const m = /^(left|right) (.+)$/.exec(p); if (!m) return 'mixamorig:' + { hips: 'Hips', spine: 'Spine', ribs: 'Spine1', chest: 'Spine2', neck: 'Neck', head: 'Head' }[p]; const S = m[1] === 'left' ? 'Left' : 'Right', f = /^(thumb|index|middle|ring|little) (\d)$/.exec(m[2]); return 'mixamorig:' + S + (f ? 'Hand' + (f[1] === 'little' ? 'Pinky' : f[1][0].toUpperCase() + f[1].slice(1)) + f[2] : LIMB[m[2]]); },
  'Blender Rigify': p => { const m = /^(left|right) (.+)$/.exec(p); if (!m) return 'DEF-' + { hips: 'spine', spine: 'spine.001', ribs: 'spine.002', chest: 'spine.003', neck: 'spine.004', head: 'spine.006' }[p]; const S = m[1] === 'left' ? 'L' : 'R', f = /^(\w+) (\d)$/.exec(m[2]); return 'DEF-' + (f ? (f[1] === 'thumb' ? 'thumb' : 'f_' + (f[1] === 'little' ? 'pinky' : f[1])) + '.0' + f[2] : { upperarm: 'upper_arm', toes: 'toe' }[m[2]] || m[2]) + '.' + S; },
  Unreal: p => { const m = /^(left|right) (.+)$/.exec(p); if (!m) return { hips: 'pelvis', spine: 'spine_01', ribs: 'spine_02', chest: 'spine_03', neck: 'neck_01', head: 'head' }[p]; const S = m[1][0], f = /^(\w+) (\d)$/.exec(m[2]); return (f ? (f[1] === 'little' ? 'pinky' : f[1]) + '_0' + f[2] : { shoulder: 'clavicle', forearm: 'lowerarm', shin: 'calf', toes: 'ball' }[m[2]] || m[2]) + '_' + S; },
  'VRM, Unity and Godot': p => { const m = /^(left|right) (.+)$/.exec(p); if (!m) return { hips: 'Hips', spine: 'Spine', ribs: 'Chest', chest: 'UpperChest', neck: 'Neck', head: 'Head' }[p]; const S = m[1] === 'left' ? 'Left' : 'Right', f = /^(\w+) (\d)$/.exec(m[2]); return S + (f ? f[1][0].toUpperCase() + f[1].slice(1) + (f[1] === 'thumb' ? ['Metacarpal', 'Proximal', 'Distal'] : ['Proximal', 'Intermediate', 'Distal'])[f[2] - 1] : { shoulder: 'Shoulder', upperarm: 'UpperArm', forearm: 'LowerArm', hand: 'Hand', thigh: 'UpperLeg', shin: 'LowerLeg', foot: 'Foot', toes: 'Toes' }[m[2]]); },
};
const PARENT = p => { const m = /^(left|right) (.+)$/.exec(p); if (!m) return { hips: null, spine: 'hips', ribs: 'spine', chest: 'ribs', neck: 'chest', head: 'neck' }[p]; const f = /^(\w+) (\d)$/.exec(m[2]); if (f) return f[2] === '1' ? m[1] + ' hand' : `${m[1]} ${f[1]} ${f[2] - 1}`; const up = { shoulder: 'chest', upperarm: 'shoulder', forearm: 'upperarm', hand: 'forearm', thigh: 'hips', shin: 'thigh', foot: 'shin', toes: 'foot' }[m[2]]; return up === 'chest' || up === 'hips' ? up : `${m[1]} ${up}`; };

// Rebuilds the game's person on another tool's skeleton. units: 1 for metres, 100 for centimetres. Returns { scene }.
async function asMadeIn(nameOf, { units = 1, turned = 0, seed = 1, body = 'm1.glb', dots = true } = {}) {
  const { scene } = await loadGlb(path.join(C, body)), found = LIZ.findBones([...LIZ.walkBones(scene)]), node = p => scene.getObjectByName(found[p]);
  const at = p => node(p).getWorldPosition(new V()), aim = (p, to, dir) => { scene.updateMatrixWorld(true); const q = new Q().setFromUnitVectors(at(to).sub(at(p)).normalize(), dir), w = node(p).getWorldQuaternion(new Q()), up = node(p).parent.getWorldQuaternion(new Q()); node(p).quaternion.copy(up.invert().multiply(q.multiply(w))); scene.updateMatrixWorld(true); };
  for (const [s, x] of [['left', 1], ['right', -1]]) { aim(`${s} upperarm`, `${s} forearm`, new V(x, 0, 0)); aim(`${s} forearm`, `${s} hand`, new V(x, 0, 0)); } // arms out, in a T
  let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, spin = new THREE.Matrix4().makeRotationY(turned), out = new THREE.Group(), made = {};
  for (const p of Object.keys(found).sort((a, b) => depth(a) - depth(b))) {
    const b = new THREE.Bone(), label = nameOf(p); b.name = THREE.PropertyBinding.sanitizeNodeName(label); if (dots) b.userData.name = label;
    const q = new Q().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)), world = new THREE.Matrix4().compose(at(p).applyMatrix4(spin).multiplyScalar(units), q, new V(1, 1, 1)), up = PARENT(p) ? made[PARENT(p)] : out;
    up.add(b); up.updateMatrixWorld(true); up.matrixWorld.clone().invert().multiply(world).decompose(b.position, b.quaternion, b.scale); b.updateMatrixWorld(true); made[p] = b;
  }
  const list = Object.values(made), index = new Map(list.map((b, i) => [b, i])), skel = new THREE.Skeleton(list), meshes = []; scene.traverse(o => o.isSkinnedMesh && meshes.push(o));
  for (const m of meshes) { // the same skin, standing in the T pose, tied to the new bones
    const n = m.geometry.attributes.position.count, pos = new Float32Array(n * 3), si = new Uint16Array(n * 4), v = new V(), g = m.geometry, own = m.skeleton.bones.map(b => { for (let o = b; o; o = o.parent) { const p = Object.keys(found).find(k => found[k] === o.name); if (p) return index.get(made[p]); } return index.get(made.hips); });
    for (let i = 0; i < n; i++) { LIZ.pointOf(THREE, m, i, v).applyMatrix4(spin).multiplyScalar(units).toArray(pos, i * 3); const a = g.attributes.skinIndex; si.set([a.getX(i), a.getY(i), a.getZ(i), a.getW(i)].map(x => own[x]), i * 4); }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.BufferAttribute(pos, 3)); ng.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); ng.setAttribute('skinWeight', g.attributes.skinWeight); ng.setIndex(g.index); if (g.attributes.uv) ng.setAttribute('uv', g.attributes.uv);
    const nm = new THREE.SkinnedMesh(ng, m.material); nm.name = m.name; out.add(nm); nm.bind(skel, new THREE.Matrix4());
  }
  out.updateMatrixWorld(true); return { scene: out };
}
const depth = p => { let n = 0; for (let q = PARENT(p); q; q = PARENT(q)) n++; return n; };
const JOINTS = ['hips', 'chest', 'head', ...['left', 'right'].flatMap(s => ['forearm', 'hand', 'shin', 'foot'].map(b => `${s} ${b}`))];
const SHARED = {}; async function shared(g, move) { const k = g + move; if (!SHARED[k]) { const gl = await loadGlb(path.join(C, 'moves', `${g === 'f' ? 'women' : 'men'}-${move}.glb`)); gl.animations[0].name = move; LIZ.wholeMove(THREE, gl.animations[0], gl.scene); SHARED[k] = { scene: gl.scene, clip: gl.animations[0], rest: rest[g] }; } return SHARED[k]; }

// How far, in centimetres, the joints of the artist's model are from the game's own person doing the same thing.
async function compare(model, { units = 1, turned = 0, body = 'm1.glb', g = 'm' } = {}) {
  let own = (await loadGlb(path.join(C, body))).scene; const of = LIZ.findBones([...LIZ.walkBones(own)]), f = LIZ.findBones([...LIZ.walkBones(model)]); assert.deepStrictEqual(LIZ.missingBones(f), []);
  const bones = Object.fromEntries(Object.entries(f).map(([p, n]) => [p, model.getObjectByName(n)])), back = new THREE.Matrix4().makeRotationY(-LIZ.facing(LIZ.restOf(THREE, model, bones))); let worst = 0, sum = 0, n = 0, where = '';
  for (const move of ['idle', 'walk', 'talk', 'cheer', 'sit']) {
    own = (await loadGlb(path.join(C, body))).scene; const from = await shared(g, move), clip = LIZ.fitMove(THREE, model, bones, from), a = new THREE.AnimationMixer(own), b = new THREE.AnimationMixer(model); a.clipAction(from.clip).play(); b.clipAction(clip).play();
    for (let i = 0; i < 8; i++) { const time = from.clip.duration * (i + .3) / 8; a.setTime(time); b.setTime(time); own.updateMatrixWorld(true); model.updateMatrixWorld(true);
      const A = j => own.getObjectByName(of[j]).getWorldPosition(new V()), B = j => bones[j].getWorldPosition(new V()).multiplyScalar(1 / units).applyMatrix4(back), drift = A('hips').sub(B('hips')).setY(0); // the game moves the person along, so only the pose counts
      for (const j of JOINTS) { const d = A(j).distanceTo(B(j).add(drift)) * 100; sum += d; n++; if (d > worst) { worst = d; where = `${j}, ${move}`; } } }
    a.stopAllAction(); b.stopAllAction();
  }
  return { mean: sum / n, worst, where };
}

module.exports = { asMadeIn, compare, TOOLS, shared };
if (require.main === module) (async () => {
  for (const [tool, nameOf] of Object.entries(TOOLS)) await t(`a person rigged in ${tool} moves like the game's own people`, async () => {
    const o = { units: tool === 'Mixamo' ? 100 : 1, turned: tool === 'Unreal' ? Math.PI : 0 }, { scene } = await asMadeIn(nameOf, o), r = await compare(scene, o);
    assert.ok(r.mean < 4 && r.worst < 14, `joints are ${r.mean.toFixed(1)} cm off on average, ${r.worst.toFixed(1)} cm at worst (${r.where})`); return `${r.mean.toFixed(1)} cm off on average, ${r.worst.toFixed(1)} at most: ${r.where}`;
  });
  await t('a woman works too, and bone names that lost their dots', async () => { const o = { body: 'f1.glb', g: 'f', dots: false }, { scene } = await asMadeIn(TOOLS['Blender Rigify'], o), r = await compare(scene, o); assert.ok(r.mean < 4 && r.worst < 14, JSON.stringify(r)); return `${r.mean.toFixed(1)} cm off on average`; });
  await t('every shared movement keeps both feet on the floor, seated people too', async () => {
    for (const [g, body] of [['m', 'm1.glb'], ['f', 'f1.glb']]) for (const move of ['idle', 'walk', 'talk', 'cheer', 'sit']) {
      const own = (await loadGlb(path.join(C, body))).scene, { clip } = await shared(g, move), a = new THREE.AnimationMixer(own); a.clipAction(clip).play(); a.setTime(clip.duration * .4); own.updateMatrixWorld(true);
      for (const s of ['L', 'R']) { const y = own.getObjectByName(`Bip01_${s}_Toe0`).getWorldPosition(new V()).y; assert.ok(y > -.05, `${g} ${move}: a toe is ${(-y * 100).toFixed(0)} cm under the floor`); }
    }
  });
  await t('height is measured on the skin, in metres or centimetres', async () => { for (const units of [1, 100]) { const { scene } = await asMadeIn(TOOLS.Mixamo, { units }), b = LIZ.measure(THREE, scene); assert.ok(Math.abs((b.max.y - b.min.y) / units - 1.75) < .15, String(b.max.y - b.min.y)); } });
  await t('a skeleton without legs is explained, not guessed', () => { const f = LIZ.findBones(['Hips', 'Spine', 'Head', 'LeftArm'].map(name => ({ name }))); assert.ok(LIZ.missingBones(f).includes('left thigh')); });
  console.log(`\n${ok} tests passed`); process.exit(0);
})().catch(e => { console.error('FAILED:', e.message || e); process.exit(1); });
