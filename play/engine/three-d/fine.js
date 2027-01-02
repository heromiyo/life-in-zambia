// FINE: the detailed people, for devices that can carry them. Microsoft Rocketbox characters (MIT licence, play/assets/characters)
// with real faces, cloth and recorded movements. engine/three-d/fit.js decides who gets them; everybody else keeps the simple
// people of engine/walk/people.js, and so does a person whose model has not arrived yet, so nobody ever waits for a download.
// It takes the same list of people as the simple drawing does: where they stand, what they do, how they feel.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {}, TAU = Math.PI * 2, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// ---------- who is who ----------
// skin: how much the skin of the model is turned towards the one the same person has in the pictures. cloth: shirt and trousers
// coloured anew (a football shirt in Zambia's orange, not a made-up club's). lum: how light the cloth of the model is.
// old: who stands in before 1985, when nobody wore a hood. wears: what is added on top.
const WHO = {
  m1: { lum: 0.33, g: 'm', skin: [1.06, 1, .98] }, m2: { lum: 0.2, g: 'm', skin: [.82, .76, .74], old: 'v2' }, m3: { lum: 0.14, g: 'm', skin: [.62, .58, .58] }, m4: { lum: 0.5, g: 'm', skin: [.56, .5, .5], top: '#ef7d00', bottom: '#198a00' }, m5: { lum: 0.3, g: 'm', skin: [1, 1, 1] }, m6: { lum: 0.5, g: 'm', skin: [1, 1, 1], old: 'm3' },
  f1: { lum: 0.13, g: 'f', skin: [.72, .68, .68] }, f2: { lum: 0.8, g: 'f', skin: [.8, .76, .76], old: 'f1' }, f3: { lum: 0.22, g: 'f', skin: [.55, .48, .47], wears: ['wrap', 'scarf'] }, f4: { lum: 0.85, g: 'f', skin: [.58, .5, .48] }, v1: { lum: 0.38, g: 'f', skin: [.56, .48, .46], old: 'f3' }, v2: { lum: 0.08, g: 'm', skin: [.52, .42, .4] } };
const CLIPS = { idle: 'idle', stand: 'idle', walk: 'walk', talk: 'talk', sell: 'talk', cheer: 'cheer', laugh: 'cheer', sit: 'sit' }; // the other acts (a flag waved, a dance, hands together) are bent on top of standing still, by engine/walk/people.js

// ---------- small sums with turns ----------
const qmul = (o, i, a, j, b, k) => { const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3]; o[i] = ax * bw + aw * bx + ay * bz - az * by; o[i + 1] = ay * bw + aw * by + az * bx - ax * bz; o[i + 2] = az * bw + aw * bz + ax * by - ay * bx; o[i + 3] = aw * bw - ax * bx - ay * by - az * bz; };
const qrot = (o, i, q, j, x, y, z) => { const a = q[j], b = q[j + 1], c = q[j + 2], w = q[j + 3], tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); o[i] = x + w * tx + b * tz - c * ty; o[i + 1] = y + w * ty + c * tx - a * tz; o[i + 2] = z + w * tz + a * ty - b * tx; };
const mix4 = (o, i, a, j, b, k, f) => { const s = a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3] < 0 ? -1 : 1; let x = a[j] + (b[k] * s - a[j]) * f, y = a[j + 1] + (b[k + 1] * s - a[j + 1]) * f, z = a[j + 2] + (b[k + 2] * s - a[j + 2]) * f, w = a[j + 3] + (b[k + 3] * s - a[j + 3]) * f; const l = 1 / (Math.sqrt(x * x + y * y + z * z + w * w) || 1); o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l; };
const about = (axis, a) => { const s = Math.sin(a / 2), q = [0, 0, 0, Math.cos(a / 2)]; q[axis] = s; return q; }, times = (a, b) => { const o = [0, 0, 0, 1]; qmul(o, 0, a, 0, b, 0); return o; }, same = [0, 0, 0, 1];

// ---------- opening a .glb file ----------
const KIND = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, WHOLE = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }, NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
function openGlb(buf, meshopt) {
  const v = new DataView(buf), n = v.getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, n))), bin = new Uint8Array(buf, 28 + n), made = [];
  const view = i => { if (made[i]) return made[i]; const b = g.bufferViews[i], e = b.extensions && b.extensions.EXT_meshopt_compression; if (!e) return (made[i] = { a: bin.slice(b.byteOffset || 0, (b.byteOffset || 0) + b.byteLength), stride: b.byteStride }); const out = new Uint8Array(e.count * e.byteStride); meshopt.decodeGltfBuffer(out, e.count, e.byteStride, bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength), e.mode, e.filter); return (made[i] = { a: out, stride: e.byteStride }); };
  // real: whole numbers turned back into the real ones
  const read = (i, real = true) => { const q = g.accessors[i], A = KIND[q.componentType], m = NUM[q.type], w = view(q.bufferView), size = A.BYTES_PER_ELEMENT, step = w.stride || m * size, out = new (real ? Float32Array : A)(q.count * m), d = real && q.normalized ? WHOLE[q.componentType] : 1, src = new A(w.a.buffer, w.a.byteOffset + (q.byteOffset || 0), Math.floor((w.a.byteLength - (q.byteOffset || 0)) / size)), s = step / size; for (let k = 0; k < q.count; k++) for (let c = 0; c < m; c++) out[k * m + c] = src[k * s + c] / d; return out; };
  return { g, read, view };
}
// The bones, parents first, with how they stand at rest.
function bonesOf({ g }) { const order = [], up = []; const go = (i, p) => { const at = order.length; order.push(i); up.push(p); for (const c of g.nodes[i].children || []) go(c, at); }; for (const r of g.scenes[g.scene || 0].nodes) go(r, -1); const n = order.length, T = new Float32Array(n * 3), R = new Float32Array(n * 4), names = order.map(i => g.nodes[i].name || ''), at = {}; order.forEach((i, k) => { at[i] = k; T.set(g.nodes[i].translation || [0, 0, 0], k * 3); R.set(g.nodes[i].rotation || same, k * 4); }); return { n, up, T, R, names, at, find: Object.fromEntries(names.map((q, k) => [q, k])) }; }
// A movement: for every bone that turns, its turns over time; the hips also move.
function clipOf(file, name) {
  const B = bonesOf(file), a = file.g.animations[0], turn = {}, times_ = {}; let hips = null, long = 0; const time = i => times_[i] || (times_[i] = file.read(i));
  for (const c of a.channels) { const s = a.samplers[c.sampler], bone = file.g.nodes[c.target.node].name; if (c.target.path === 'rotation') turn[bone] = { t: time(s.input), v: file.read(s.output) }; else if (c.target.path === 'translation' && bone === 'Bip01') hips = { t: time(s.input), v: file.read(s.output).slice() }; long = Math.max(long, file.g.accessors[s.input].max[0]); }
  if (hips && name === 'walk') { const v = hips.v; for (let i = 0; i < v.length; i += 3) { v[i] = v[0]; v[i + 2] = v[2]; } } // walking on the spot: the game moves the person
  // written out at 24 pictures a second, so that bending somebody later is only looking up and mixing
  const names = B.names.filter(q => /^Bip01/.test(q) && !FACE.test(q)), nb = names.length, count = Math.max(1, Math.round(long * 24)) + 1, all = new Float32Array(count * nb * 4), high = new Float32Array(count);
  names.forEach((q, j) => { const t = turn[q], k = B.find[q] * 4; let a = 0; for (let i = 0; i < count; i++) { const o = (i * nb + j) * 4; if (!t) { for (let c = 0; c < 4; c++) all[o + c] = B.R[k + c]; continue; } const x = i / (count - 1) * long, T = t.t; while (a < T.length - 1 && T[a + 1] <= x) a++; const b = Math.min(T.length - 1, a + 1), f = b > a ? clamp((x - T[a]) / (T[b] - T[a])) : 0; mix4(all, o, t.v, a * 4, t.v, b * 4, f); if (i && all[o] * all[o - nb * 4] + all[o + 1] * all[o - nb * 4 + 1] + all[o + 2] * all[o - nb * 4 + 2] + all[o + 3] * all[o - nb * 4 + 3] < 0) for (let c = 0; c < 4; c++) all[o + c] *= -1; } });
  for (let i = 0; i < count; i++) { const [a, b, f] = hips ? where(hips.t, i / (count - 1) * long) : [0, 0, 0]; high[i] = hips ? hips.v[a * 3 + 1] + (hips.v[b * 3 + 1] - hips.v[a * 3 + 1]) * f : B.T[B.find.Bip01 * 3 + 1]; }
  return { long, names, nb, count, all, high };
}
const where = (t, x) => { let a = 0, b = t.length - 1; if (x <= t[0]) return [0, 0, 0]; if (x >= t[b]) return [b, b, 0]; while (b - a > 1) { const m = (a + b) >> 1; t[m] <= x ? (a = m) : (b = m); } return [a, b, (x - t[a]) / (t[b] - t[a])]; };

// ---------- one model, ready to bend ----------
const SHOWN = 1.72, FACE = /Eye|Jaw|Lip|Mouth|Tongue|Masseter|Caninus|Nose|Cheek|brow|lip$/;
function Model(file, id) {
  const B = bonesOf(file), g = file.g, skin = g.skins[0], J = skin.joints.map(j => B.at[j]), inv = file.read(skin.inverseBindMatrices), prims = [], me = { id, B, J, inv, prims, n: J.length };
  // how the body stands in its file: needed to see what is a leg, where the head is, and which hand is which
  const P = new Float32Array(B.n * 3), Q = new Float32Array(B.n * 4); stand(B, B.T, B.R, P, Q); const M = new Float32Array(J.length * 12); matrices(me, P, Q, M, 1, 0, 0);
  const mesh = g.meshes[0]; let lo = 1e9, hi = -1e9;
  for (const q of mesh.primitives) { const A = q.attributes, mat = g.materials[q.material], tex = mat.pbrMetallicRoughness.baseColorTexture, pos = file.read(A.POSITION), uv = file.read(A.TEXCOORD_0), f = (tex.extensions || {}).KHR_texture_transform; if (f) { const [ox, oy] = f.offset || [0, 0], [sx, sy] = f.scale || [1, 1]; for (let i = 0; i < uv.length; i += 2) { uv[i] = uv[i] * sx + ox; uv[i + 1] = uv[i + 1] * sy + oy; } }
    const nr = file.read(A.NORMAL), nb = new Int8Array(nr.length); for (let i = 0; i < nb.length; i++) nb[i] = Math.round(clamp(nr[i], -1, 1) * 127); const joint = file.read(A.JOINTS_0, false), weight = file.read(A.WEIGHTS_0, false), index = file.read(q.indices, false), im = g.images[g.textures[tex.index].source], n = pos.length / 3, up = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { at(M, joint, weight, pos, i, up, i * 3); lo = Math.min(lo, up[i * 3 + 1]); if (!/hat|helmet/.test(mat.name)) hi = Math.max(hi, up[i * 3 + 1]); }
    prims.push({ part: mat.name.replace(/^.*_/, ''), cut: mat.alphaMode === 'MASK', pos, normal: nb, uv, joint: joint instanceof Uint8Array ? joint : Uint8Array.from(joint), weight, index, up, image: { mime: im.mimeType, bytes: file.view(im.bufferView).a } }); }
  me.k = SHOWN / (hi - lo); me.lo = lo; me.P = P; me.Q = Q; me.M = M; const f = B.find, x = q => P[f['Bip01 ' + q] * 3];
  me.side = x('L UpperArm') > 0 ? { '+': 'L', '-': 'R' } : { '+': 'R', '-': 'L' }; // the simple people count their arms from left to right as we see them from behind
  const waist = (P[f['Bip01 Pelvis'] * 3 + 1] + P[f['Bip01 L Thigh'] * 3 + 1]) / 2; for (const p of prims) { const n = p.pos.length / 3; p.leg = new Uint8Array(n); for (let i = 0; i < n; i++) { const y = p.up[i * 3 + 1], hand = Math.abs(p.up[i * 3]) > .3; p.leg[i] = hand ? 0 : Math.round(clamp((waist + .03 - y) / .04) * 255); } }
  me.maps = {}; const under = (i, h) => i >= 0 && (i === h || under(B.up[i], h)); me.headJ = J.map((b, j) => (under(b, f['Bip01 Head']) ? j : -1)).filter(j => j >= 0); me.hipsAt = f.Bip01; return me;
}
function at(M, joint, weight, pos, i, out, o) { let x = 0, y = 0, z = 0; const a = pos[i * 3], b = pos[i * 3 + 1], c = pos[i * 3 + 2], full = weight instanceof Uint8Array ? 255 : weight instanceof Uint16Array ? 65535 : 1; for (let k = 0; k < 4; k++) { const w = weight[i * 4 + k] / full; if (!w) continue; const m = joint[i * 4 + k] * 12; x += w * (M[m] * a + M[m + 1] * b + M[m + 2] * c + M[m + 3]); y += w * (M[m + 4] * a + M[m + 5] * b + M[m + 6] * c + M[m + 7]); z += w * (M[m + 8] * a + M[m + 9] * b + M[m + 10] * c + M[m + 11]); } out[o] = x; out[o + 1] = y; out[o + 2] = z; }
// from each bone to its parent, to where everything is
function stand(B, T, R, P, Q) { for (let i = 0; i < B.n; i++) { const u = B.up[i]; if (u < 0) { P[i * 3] = T[i * 3]; P[i * 3 + 1] = T[i * 3 + 1]; P[i * 3 + 2] = T[i * 3 + 2]; for (let k = 0; k < 4; k++) Q[i * 4 + k] = R[i * 4 + k]; continue; } qrot(P, i * 3, Q, u * 4, T[i * 3], T[i * 3 + 1], T[i * 3 + 2]); P[i * 3] += P[u * 3]; P[i * 3 + 1] += P[u * 3 + 1]; P[i * 3 + 2] += P[u * 3 + 2]; qmul(Q, i * 4, Q, u * 4, R, i * 4); } }
// what the graphics chip needs: for every bone, three rows that carry a point of the resting body to where it is now
function matrices(me, P, Q, out, k, lo, off) { const I = me.inv; for (let j = 0, o = off; j < me.J.length; j++) { const b = me.J[j], q = b * 4, x = Q[q], y = Q[q + 1], z = Q[q + 2], w = Q[q + 3], c = j * 16;
  for (let i = 0; i < 3; i++, o += 4) { let a, e, f; if (i === 0) { a = 1 - 2 * (y * y + z * z); e = 2 * (x * y - z * w); f = 2 * (x * z + y * w); } else if (i === 1) { a = 2 * (x * y + z * w); e = 1 - 2 * (x * x + z * z); f = 2 * (y * z - x * w); } else { a = 2 * (x * z - y * w); e = 2 * (y * z + x * w); f = 1 - 2 * (x * x + y * y); }
    a *= k; e *= k; f *= k; out[o] = a * I[c] + e * I[c + 1] + f * I[c + 2]; out[o + 1] = a * I[c + 4] + e * I[c + 5] + f * I[c + 6]; out[o + 2] = a * I[c + 8] + e * I[c + 9] + f * I[c + 10]; out[o + 3] = a * I[c + 12] + e * I[c + 13] + f * I[c + 14] + (P[b * 3 + i] - (i === 1 ? lo : 0)) * k; } } }

// ---------- how somebody stands, just now ----------
// Two layers: a recorded movement (standing, walking, talking, cheering, sitting), and on top of it the game's own bends
// (the fourteen numbers of engine/walk/people.js), the turn of the head, the mouth and the mood.
function Pose(me) { const B = me.B, n = B.n, R = new Float32Array(n * 4), F = new Float32Array(n * 4), T = B.T.slice(), P = new Float32Array(n * 3), Q = new Float32Array(n * 4), D = new Float32Array(n * 4), P2 = new Float32Array(n * 3), v = new Float32Array(3), hip = me.hipsAt * 3; R.set(B.R); let map = null, f = 1, last = null, hy = T[hip + 1], hyFrom = hy;
  const f0 = B.find, S = me.side, bone = (s, q) => f0[`Bip01 ${S[s]} ${q}`], id = { spine: f0['Bip01 Spine1'], neck: f0['Bip01 Neck'], head: f0['Bip01 Head'], jaw: f0['Bip01 MJaw'], legA: bone('-', 'Thigh'), legB: bone('+', 'Thigh'), shinA: bone('-', 'Calf'), shinB: bone('+', 'Calf'), armA: bone('-', 'UpperArm'), armB: bone('+', 'UpperArm'), foreA: bone('-', 'Forearm'), foreB: bone('+', 'Forearm'), handA: bone('-', 'Hand'), handB: bone('+', 'Hand') };
  const face = {}; B.names.forEach((q, i) => { if (/MouthCorner/.test(q)) face[i] = 'corner'; else if (/InnerEyebrow|MiddleEyebrow/.test(q)) face[i] = 'brow'; else if (/BlinkTop/.test(q)) face[i] = 'lid'; else if (/Cheek/.test(q)) face[i] = 'cheek'; });
  return { P: P2, Q, id,
    // clip: a movement. time: how far in it. o: the fourteen numbers, or null. q: { yaw, nod, mouth, sad, glad, blink }
    set(clip, time, dt, o, q) {
      if (clip !== last) { if (last) { F.set(R); hyFrom = hy; f = 0; } last = clip; map = me.maps[clip.id] || (me.maps[clip.id] = clip.names.map(n => (B.find[n] === undefined ? -1 : B.find[n]))); } f = Math.min(1, f + dt / .38); const e = f * f * (3 - 2 * f), x = clip.long ? ((time % clip.long) + clip.long) % clip.long / clip.long * (clip.count - 1) : 0, a0 = Math.floor(x), k0 = x - a0, b0 = Math.min(clip.count - 1, a0 + 1), A = clip.all, oa = a0 * clip.nb * 4, ob = b0 * clip.nb * 4;
      for (let j = 0; j < map.length; j++) { const i = map[j]; if (i < 0) continue; mix4(R, i * 4, A, oa + j * 4, A, ob + j * 4, k0); if (f < 1) mix4(R, i * 4, F, i * 4, R, i * 4, e); }
      hy = (clip.high[a0] + (clip.high[b0] - clip.high[a0]) * k0) * B.T[hip + 1] / clip.tall; if (f < 1) hy = hyFrom + (hy - hyFrom) * e; T[hip + 1] = hy;
      stand(B, T, R, P, Q);
      // the bends, each around its own joint
      const X = o || Z14, lean = about(0, X[10]), twist = about(1, X[11]), back = times(lean, twist), bend = { [id.spine]: back, [id.neck]: times(about(1, q.yaw * .45), about(0, (X[12] + q.nod) * .4)), [id.head]: times(about(1, q.yaw * .55), about(0, (X[12] + q.nod) * .6)), [id.jaw]: about(0, q.mouth * .24),
        [id.legA]: about(0, -X[0]), [id.legB]: about(0, -X[1]), [id.shinA]: about(0, X[2]), [id.shinB]: about(0, X[3]), [id.armA]: times(about(2, -X[6]), about(0, -X[4])), [id.armB]: times(about(2, X[7]), about(0, -X[5])), [id.foreA]: about(0, -X[8]), [id.foreB]: about(0, -X[9]) };
      for (let i = 0; i < n; i++) { const u = B.up[i], b = bend[i], d = i * 4, p = i * 3; if (u < 0) { D.set(same, d); P2[p] = P[p]; P2[p + 1] = P[p + 1]; P2[p + 2] = P[p + 2]; } else { qrot(v, 0, D, u * 4, P[p] - P[u * 3], P[p + 1] - P[u * 3 + 1], P[p + 2] - P[u * 3 + 2]); P2[p] = P2[u * 3] + v[0]; P2[p + 1] = P2[u * 3 + 1] + v[1]; P2[p + 2] = P2[u * 3 + 2] + v[2]; if (b) qmul(D, d, D, u * 4, b, 0); else { D[d] = D[u * 4]; D[d + 1] = D[u * 4 + 1]; D[d + 2] = D[u * 4 + 2]; D[d + 3] = D[u * 4 + 3]; } }
        const w = face[i]; if (w) { const s = Math.sign(P[p] - P[id.head * 3]) || 0, m = w === 'corner' ? [s * .003 * q.glad, .0055 * q.glad - .006 * q.sad, 0] : w === 'brow' ? [0, .0045 * q.sad + .002 * q.glad, 0] : w === 'lid' ? [0, -.0085 * q.blink, .002 * q.blink] : [0, .003 * q.glad, .001 * q.glad]; qrot(v, 0, D, u * 4, m[0], m[1], m[2]); P2[p] += v[0]; P2[p + 1] += v[1]; P2[p + 2] += v[2]; } }
      for (let i = 0; i < n; i++) { const d = i * 4; qmul(Q, d, D, d, Q, d); }
    } };
}
const Z14 = new Float32Array(14);

// ---------- what they wear and carry on top ----------
// Small shapes, made here and tied to one or two bones, in the same resting pose as the model.
function extras(me, name) {
  const pos = [], normal = [], col = [], joint = [], weight = [], index = [], rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }, f = me.B.find, J = q => me.J.indexOf(f['Bip01 ' + q]), P = q => [0, 1, 2].map(i => me.P[f['Bip01 ' + q] * 3 + i]);
  // the shapes are thought of in the standing pose; the file has its own way up, so points go back through the resting bones
  const back = (x, y, z, turn) => { const j = J('Pelvis') * 12, M = me.M, d = [x, y, z].map((v, i) => turn ? v : v - M[j + i * 4 + 3]); return [0, 1, 2].map(c => M[j + c] * d[0] + M[j + 4 + c] * d[1] + M[j + 8 + c] * d[2]); };
  const vert = (p, n, c, slot, js, ws) => { pos.push(...back(...p)); const l = Math.hypot(...n) || 1; normal.push(...back(...n.map(v => v / l), true).map(v => Math.round(clamp(v, -1, 1) * 127))); col.push(...rgb(c), slot); joint.push(...js, ...Array(4 - js.length).fill(0)); weight.push(...ws.map(v => Math.round(v * 255)), ...Array(4 - ws.length).fill(0)); return pos.length / 3 - 1; };
  // rings: [y, x, z, rx, rz]; bones(x, y): which bones carry it
  const tube = (rings, seg, c, slot, bones, lean = [0, 0]) => { const rows = rings.map((r, i) => { const a = rings[Math.max(0, i - 1)], z = rings[Math.min(rings.length - 1, i + 1)], up = z[0] - a[0], out = (z[3] + z[4] - a[3] - a[4]) / 2, s = rings[rings.length - 1][0] > rings[0][0] ? 1 : -1, row = []; for (let k = 0; k <= seg; k++) { const t = k / seg * TAU, x = r[1] + Math.sin(t) * r[3], zz = r[2] + Math.cos(t) * r[4] + lean[1] * (Math.cos(t) * r[4]), y = r[0] + Math.cos(t) * r[4] * lean[0]; row.push(vert([x, y, zz], [Math.sin(t) * up * s, -out * s, Math.cos(t) * up * s], c, slot, ...bones(x, r[0]))); } return row; }); const up = rings[rings.length - 1][0] > rings[0][0]; for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) { const a = rows[i][k], b = rows[i][k + 1], d = rows[i + 1][k], e = rows[i + 1][k + 1]; up ? index.push(a, b, e, a, e, d) : index.push(a, e, b, a, d, e); } };
  const quad = (a, b, c, d, color, js) => { const u = [0, 1, 2].map(i => b[i] - a[i]), v = [0, 1, 2].map(i => d[i] - a[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const s of [1, -1]) { const q = [a, b, c, d].map(p => vert(p, n.map(w => w * s), color, 0, [js], [1])); s > 0 ? index.push(q[0], q[1], q[2], q[0], q[2], q[3]) : index.push(q[0], q[2], q[1], q[0], q[3], q[2]); } };
  if (name === 'hat' || name === 'scarf') { // around the head as this model has it
    const head = J('Head'), on = () => [[head], [1]], skull = me.prims.find(p => p.part === 'head'), eye = P('REye')[1]; let x0 = 9, x1 = -9, z0 = 9, z1 = -9, top = -9; for (let i = 0; i < skull.up.length; i += 3) { const y = skull.up[i + 1]; top = Math.max(top, y); if (y > eye + .03 && y < eye + .07) { x0 = Math.min(x0, skull.up[i]); x1 = Math.max(x1, skull.up[i]); z0 = Math.min(z0, skull.up[i + 2]); z1 = Math.max(z1, skull.up[i + 2]); } }
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2, rx = (x1 - x0) / 2, rz = (z1 - z0) / 2, y = eye + .045;
    if (name === 'hat') { const c = '#6b543c', tip = [-.1, 0]; tube([[y + .004, x, z, rx * 1.03, rz * 1.03], [y - .002, x, z, rx * 1.62, rz * 1.5], [y + .006, x, z, rx * 1.64, rz * 1.52], [y + .012, x, z, rx * 1.1, rz * 1.09]], 22, c, 0, on, tip); tube([[y + .008, x, z, rx * 1.1, rz * 1.09], [y + .034, x, z, rx * 1.09, rz * 1.08]], 22, '#2b2019', 0, on, tip); tube([[y + .03, x, z, rx * 1.085, rz * 1.075], [top + .012, x, z, rx * .99, rz * .99], [top + .035, x, z, rx * .86, rz * .88], [top + .03, x, z, rx * .5, rz * .55], [top + .022, x, z, .002, .002]], 22, c, 0, on, tip); }
    else { const r = 1.07; tube([[y - .012, x, z - .004, rx * r, rz * r], [y + .02, x, z - .004, rx * (r + .035), rz * (r + .03)], [(y + top) / 2 + .02, x, z - .008, rx * (r + .02), rz * (r + .02)], [top + .008, x, z - .012, rx * .78, rz * .8], [top + .03, x, z - .012, rx * .36, rz * .4], [top + .034, x, z - .012, .002, .002]], 20, '#ffffff', 2, on, [.28, 0]); tube([[y - .03, x, z - rz * 1.12, .012, .012], [y - .005, x, z - rz * 1.2, .038, .03], [y + .03, x, z - rz * 1.18, .034, .026], [y + .045, x, z - rz * 1.1, .01, .01]], 10, '#e6e6e6', 2, on); } }
  if (name === 'baby') { // tied on the back with a cloth, the way mothers carry
    const s = P('Spine2'), y = s[1], z = s[2] - .17, j = J('Spine2'), on = () => [[j], [1]]; tube([[y - .24, 0, z + .07, .1, .07], [y - .14, 0, z, .135, .115], [y, 0, z, .13, .11], [y + .1, 0, z + .03, .1, .07]], 16, '#ffffff', 1, on); tube([[y + .1, 0, z + .02, .03, .03], [y + .13, 0, z, .062, .066], [y + .18, 0, z - .005, .076, .08], [y + .23, 0, z - .005, .062, .066], [y + .255, 0, z, .01, .01]], 14, '#4d2f1f', 0, on); tube([[y + .17, 0, z - .014, .078, .078], [y + .225, 0, z - .012, .07, .072], [y + .262, 0, z - .005, .012, .012]], 14, '#17110d', 0, on); }
  if (name === 'wrap') { // a printed cloth tied at the waist, down to the ankle
    const L = P('L Thigh'), R = P('R Thigh'), K = P('L Calf')[1], foot = P('L Foot')[1], hip = L[1], waist = P('Spine')[1] + .02, x = (L[0] + R[0]) / 2, z = (L[2] + R[2]) / 2, half = Math.abs(L[0] - R[0]) / 2, pel = J('Pelvis'), lt = J('L Thigh'), rt = J('R Thigh'), lc = J('L Calf'), rc = J('R Calf'), sgn = Math.sign(L[0] - x);
    const on = (px, y) => { const t = clamp((hip + .02 - y) / .14), wide = clamp(.5 + sgn * (px - x) / (half * 2.4)), q = clamp((K + .1 - y) / .34) * .7, s = .22 + .56 * wide; return t < 1 ? [[pel, lt, rt], [1 - t, t * s, t * (1 - s)]] : [[lt, rt, lc, rc], [s * (1 - q), (1 - s) * (1 - q), s * q, (1 - s) * q]]; }, rows = [], w = half + .118;
    for (let i = 0; i <= 12; i++) { const t = i / 12, y = waist + .03 + (foot + .07 - waist - .03) * t, b = t < .25 ? .86 + t * .68 : 1.03 - (t - .25) * .1; rows.push([y, x, z - .014, w * b, (.136 + .03 * Math.min(1, t * 3)) * (1 + .1 * t)]); } rows.reverse(); tube(rows, 26, '#ffffff', 1, on); tube([[waist + .018, x, z - .012, w * .88, .141], [waist + .048, x, z - .012, w * .86, .136]], 26, '#d8d8d8', 2, on); }
  if (name === 'flag' || name === 'paper' || name === 'cane') { // in the hand the simple people use too, so a scene looks the same
    const s = me.side['+'] + ' ', h = J(s + 'Hand'), a = P(s + 'Hand'), b = P(s + 'Finger2'), dir = b.map((v, i) => v - a[i]), l = Math.hypot(...dir), d = dir.map(v => v / l), g = a.map((v, i) => v + d[i] * l * .95), k = 1 / me.k, up = [0, 1, 0], side = [d[1] * 0 - d[2] * 1, 0, d[0] * 1 - d[1] * 0], m = Math.hypot(...side), e = side.map(v => v / m), palm = [d[1] * e[2] - d[2] * e[1], d[2] * e[0] - d[0] * e[2], d[0] * e[1] - d[1] * e[0]], at3 = (u, v, w) => g.map((q, i) => q + (d[i] * u + e[i] * v + palm[i] * w) * k);
    const bar = (u0, u1, r, c) => { for (const [x, y] of [[e, palm], [palm, e]]) { const p = (u, q) => g.map((v, i) => v + (d[i] * u + x[i] * r * q) * k); quad(p(u0, -1), p(u0, 1), p(u1, 1), p(u1, -1), c, h); } };
    if (name === 'flag') { bar(-.14, .44, .006, '#8a6238'); const B = (x0, x1, y0, y1, c, o = 0) => { const q = (x, y) => at3(.43 - y * .19, x * .29, o + Math.sin(x * 5) * .012 * 1); quad(q(x0, y0), q(x1, y0), q(x1, y1), q(x0, y1), c, h); }; for (let i = 0; i < 4; i++) B(i * .16, i * .16 + .16, 0, 1, '#1c7a35'); B(.64, 1, 0, .4, '#1c7a35'); B(.64, .76, .4, 1, '#d3281c'); B(.76, .88, .4, 1, '#141210'); B(.88, 1, .4, 1, '#ef7d00'); for (const o of [.0025, -.0025]) { const q = (x, y) => at3(.43 - y * .19, x * .29, o + Math.sin(x * 5) * .012); quad(q(.68, .1), q(.82, .17), q(.82, .3), q(.7, .2), '#ef7d00', h); quad(q(.96, .1), q(.82, .17), q(.82, .3), q(.94, .2), '#ef7d00', h); } }
    if (name === 'paper') quad(at3(-.02, -.1, .03), at3(-.02, .1, .03), at3(.26, .1, .03), at3(.26, -.1, .03), '#f3eede', h);
    if (name === 'cane') { bar(-.04, .84, .011, '#5b3a22'); } }
  return { pos: new Float32Array(pos), normal: new Int8Array(normal), col: new Uint8Array(col), joint: new Uint8Array(joint), weight: new Uint8Array(weight), index: new Uint16Array(index) };
}

// ---------- the drawing programs ----------
const ROWS = 48, WIDE = 240; // one row of bones for each person, three points for each bone
const BEND = `attribute vec4 joint, weight, iA, iR; uniform highp sampler2D uBones;
vec4 row(float j, float r){ return texture2D(uBones, vec2((j * 3. + r + .5) / ${WIDE}., (iR.x + .5) / ${ROWS}.)); }
void bend(out vec3 p, out vec3 n){ vec4 a = vec4(0.), b = vec4(0.), c = vec4(0.);
  for (int i = 0; i < 4; i++) { float w = i == 0 ? weight.x : i == 1 ? weight.y : i == 2 ? weight.z : weight.w, j = i == 0 ? joint.x : i == 1 ? joint.y : i == 2 ? joint.z : joint.w; if (w > 0.) { a += row(j, 0.) * w; b += row(j, 1.) * w; c += row(j, 2.) * w; } }
  float t = 1. / max(.001, weight.x + weight.y + weight.z + weight.w); vec4 q = vec4(position, 1.); p = vec3(dot(a, q), dot(b, q), dot(c, q)) * t; n = vec3(dot(a.xyz, normal), dot(b.xyz, normal), dot(c.xyz, normal));
  float s = sin(iA.w), k = cos(iA.w); p *= iR.y; p.xz = vec2(k * p.x + s * p.z, k * p.z - s * p.x); n.xz = vec2(k * n.x + s * n.z, k * n.z - s * n.x); p += iA.xyz; n = normalize(n); }
`;
const SKIN_V = () => BEND + `attribute float leg; attribute vec4 iT, iB; varying vec2 vUv; varying vec3 vW, vN; varying vec4 vDye; varying float vFog, vWarm, vHide; uniform float uFogFar, uBody;
void main(){ vec3 p, n; bend(p, n); vUv = uv; vW = p; vN = n; vDye = uBody > .5 ? mix(iT, iB, leg) : vec4(0.); vWarm = iR.z; vHide = iR.w * step(.5, leg) * uBody * step(.21, position.z); vFog = smoothstep(uFogFar * .25, uFogFar, distance(cameraPosition, p)) * .85; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const SKIN_F = () => LIZ.WALK_LIGHT + `uniform vec3 cameraPosition; uniform sampler2D map; uniform vec3 uSkin; uniform float uCut, uLum; varying vec2 vUv; varying vec3 vW, vN; varying vec4 vDye; varying float vFog, vWarm, vHide;
void main(){ if (vHide > .5) discard; /* under the wrap */ vec4 t = texture2D(map, vUv); if (uCut > .5 && t.a < .45) discard; vec3 c = t.rgb, n = normalize(vN), V = normalize(cameraPosition - vW); if (!gl_FrontFacing) n = -n;
  float m = smoothstep(.16, .3, (c.r - c.b) / max(c.r, .02)) * smoothstep(-.02, .02, c.r - c.g) * smoothstep(-.03, .02, c.g - c.b), l = dot(c, vec3(.3, .59, .11)); if (uCut > .5) m = 0.;
  c = mix(c, vDye.rgb * clamp(.62 + .38 * l / uLum, .5, 1.25), vDye.a * (1. - m)); c *= mix(vec3(1.), uSkin, m); c = c * 1.14 + .012;
  vec3 H = normalize(V + uMoonDir); float rim = pow(1. - max(dot(n, V), 0.), 3.), shine = pow(max(dot(n, H), 0.), 22.);
  c = c * litBy(vW, n, vWarm) * (.9 + .1 * n.y) + rim * (uMoon * .1 + uFlood * ringMask(vW) * .12) + shine * uMoon * mix(.03, .075, m);
  gl_FragColor = vec4(mix(tone(c), uFog, vFog), 1.); }`;
const WEAR_V = () => BEND + `attribute vec4 aCol; attribute vec4 iT, iB; varying vec3 vC, vP, vW, vN, vAt; varying float vPat, vFog, vWarm; uniform float uFogFar;
void main(){ vec3 p, n; bend(p, n); vW = p; vN = n; vec4 c = aCol; vC = c.rgb / 255. * (c.a > 1.5 ? iB.rgb : c.a > .5 ? iT.rgb : vec3(1.)); vP = iB.rgb; vPat = c.a > .5 && c.a < 1.5 ? iT.w : 0.; vAt = position; vWarm = iR.z; vFog = smoothstep(uFogFar * .25, uFogFar, distance(cameraPosition, p)) * .85; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
const WEAR_F = () => LIZ.WALK_LIGHT + `varying vec3 vC, vP, vW, vN, vAt; varying float vPat, vFog, vWarm;
void main(){ vec3 c = vC, n = normalize(vN); if (!gl_FrontFacing) n = -n;
  if (vPat > .5) { vec2 q = vec2(atan(vAt.x, -vAt.y) * .175, vAt.z) * (vPat < 1.5 ? 17.3 : vPat < 2.5 ? 14.6 : 11.9); float m;
    if (vPat < 1.5) { vec2 f = fract(q + vec2(step(1., mod(q.y, 2.)) * .5, 0.)) - .5; float r = length(f); m = smoothstep(.36, .32, r) - smoothstep(.24, .2, r) + smoothstep(.11, .08, r); }
    else if (vPat < 2.5) { vec2 f = abs(fract(q) - .5); float r = f.x + f.y; m = smoothstep(.42, .39, r) - smoothstep(.27, .24, r) + smoothstep(.12, .09, r); }
    else { float z = abs(fract(q.x) - .5) * .9, r = abs(fract(q.y + z) - .5); m = smoothstep(.34, .37, r) + smoothstep(.16, .13, r) * .0; }
    c = mix(c, vP, clamp(m, 0., 1.)); }
  c = c * litBy(vW, n, vWarm) * (.9 + .1 * n.y); gl_FragColor = vec4(mix(tone(c), uFog, vFog), 1.); }`;
// The shadow: the same body, pressed flat on the ground away from the light. Where two shadows meet it gets no darker (stencil).
const SHADE_V = `uniform vec3 uMoonDir; varying float vD; void main(){ vec3 p, n; bend(p, n); float g = iA.y < .2 ? max(0., iA.y) : iA.y, h = max(0., p.y - g); p.xz -= uMoonDir.xz / max(.3, uMoonDir.y) * h; p.y = g + .03; vD = h; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z -= .0006 * gl_Position.w; }`;
const SHADE_F = `precision highp float; varying float vD; uniform float uShade; void main(){ gl_FragColor = vec4(.05, .02, .06, uShade * (1. - .35 * smoothstep(0., 2., vD))); }`;

// ---------- everybody detailed in a place ----------
// open(url): gives the bytes. picture(bytes, mime): gives something the chip can draw from. ready(): the decoder of the packed files.
function FinePeople(T, U, { open, picture, decoder, shadows = true }) {
  const group = new T.Group(), models = {}, clips = {}, bones = new Float32Array(WIDE * ROWS * 4), tex = new T.DataTexture(bones, WIDE, ROWS), me = { group, models, clips, missing: {}, shown: 0 }, tmp = new Float32Array(14), own = { ...U, uBones: { value: tex } }; let row = 0; tex.needsUpdate = true;
  const shadeMat = new T.ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, once: true, vertexShader: BEND + SHADE_V, fragmentShader: SHADE_F });
  const FIELDS = ['iA', 'iR', 'iT', 'iB'];
  function batch(make) { const a = {}, b = { n: 0, cap: 0, a, meshes: make(), put(...v) { if (b.n >= b.cap) { b.cap = b.cap * 2 + 4; for (const f of FIELDS) { const arr = new Float32Array(b.cap * 4); if (a[f]) arr.set(a[f].array); a[f] = new T.InstancedBufferAttribute(arr, 4); a[f].setUsage(T.DynamicDrawUsage); for (const m of b.meshes) m.geometry.setAttribute(f, a[f]); } } const i = b.n++ * 4; FIELDS.forEach((f, k) => a[f].array.set(v[k], i)); } }; b.meshes.forEach(m => group.add(m)); return b; }
  const flush = b => { for (const m of b.meshes) { m.geometry.instanceCount = b.n; m.visible = b.n > 0; } if (b.n) for (const f of FIELDS) { b.a[f].updateRange.count = b.n * 4; b.a[f].needsUpdate = true; } b.n = 0; };
  const geo = (o, index, more) => { const g = new T.InstancedBufferGeometry(); g.setAttribute('position', new T.BufferAttribute(o.pos, 3)); g.setAttribute('normal', new T.BufferAttribute(o.normal, 3, true)); g.setAttribute('joint', new T.BufferAttribute(o.joint, 4)); g.setAttribute('weight', new T.BufferAttribute(o.weight, 4, true)); for (const [k, v, n, z] of more) g.setAttribute(k, new T.BufferAttribute(v, n, z)); g.setIndex(new T.BufferAttribute(index, 1)); g.instanceCount = 0; return g; };
  const both = (g, mat) => { const m = new T.Mesh(g, mat), list = [m]; if (shadows) { const s = new T.Mesh(g, shadeMat); s.renderOrder = 1; list.push(s); } return list; };
  async function clip(g, name) { const key = g + name; if (!clips[key]) { clips[key] = { wait: true }; try { const c = clipOf(openGlb(await open(`moves/${g === 'f' ? 'women' : 'men'}-${name}.glb`), await decoder()), name); c.tall = g === 'f' ? .919 : .895; c.id = key; clips[key] = c; } catch (e) { delete clips[key]; throw e; } } return clips[key]; }
  async function model(id) { const w = WHO[id], file = openGlb(await open(id + '.glb'), await decoder()), m = Model(file, id), pics = await Promise.all(m.prims.map(p => picture(p.image.bytes, p.image.mime)));
    m.batch = batch(() => m.prims.flatMap((p, i) => { const t = new T.Texture(pics[i]); t.flipY = false; t.wrapS = t.wrapT = T.RepeatWrapping; t.aniso = 4; t.needsUpdate = true; delete p.image; const mat = new T.ShaderMaterial({ side: p.cut ? T.DoubleSide : T.FrontSide, vertexShader: SKIN_V(), fragmentShader: SKIN_F(), uniforms: { ...own, map: { value: t }, uSkin: { value: new T.Vector3(...w.skin) }, uCut: { value: p.cut ? 1 : 0 }, uBody: { value: p.part === 'body' ? 1 : 0 }, uLum: { value: w.lum } } }); return both(geo(p, p.index, [['uv', p.uv, 2], ['leg', p.leg, 1, true]]), mat); })); m.extra = {}; return m; }
  const wearMat = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: own, vertexShader: WEAR_V(), fragmentShader: WEAR_F() }); let line = Promise.resolve(); const asked = {};
  // Asks for somebody's model. One at a time, so that the story on the screen never has to wait for them.
  me.want = (id, acts = ['idle', 'walk', 'talk']) => { const w = WHO[id]; if (!w) return; for (const a of acts) { const k = w.g + a; if (!asked[k] && !(me.missing[k] > 2)) { asked[k] = 1; line = line.then(() => clip(w.g, a)).catch(() => { me.missing[k] = (me.missing[k] || 0) + 1; setTimeout(() => { asked[k] = 0; }, 8000); }); } } if (asked[id] || me.missing[id] > 2) return; asked[id] = 1; line = line.then(() => model(id)).then(m => { models[id] = m; }).catch(e => { me.missing[id] = (me.missing[id] || 0) + 1; me.why = e.message; setTimeout(() => { asked[id] = 0; }, 8000); }); };
  me.idle = () => line;
  const hex = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  // list: the people of engine/walk/people.js. p.as: { id, wears: [], top, bottom, cloth, print, pattern, strong } says who they are here. Marks the ones it draws (p.fine).
  me.has = ids => ids.every(id => models[id] && clips[WHO[id].g + 'idle'] && !clips[WHO[id].g + 'idle'].wait && clips[WHO[id].g + 'walk'] && !clips[WHO[id].g + 'walk'].wait);
  me.draw = (dt, t, cam, list, far = 60) => {
    row = 0; const cx = cam.position.x, cz = cam.position.z;
    // everybody in a scene changes at the same moment, once all their models are here: no mixed crowd, one change and not twelve
    let all = true; for (const p of list) if (p.as && p.show && !models[p.as.id]) { me.want(p.as.id); if (!me.missing[p.as.id]) all = false; }
    for (const p of list) { p.fine = false; const w = p.as; if (!w || !p.show || !all || row >= ROWS) continue; const d = Math.hypot(p.x - cx, p.z - cz); if (d > far) continue; const m = models[w.id], g = WHO[w.id].g, moving = p.speed > .15 || p.act === 'walk', act = moving ? 'walk' : p.act; let name = CLIPS[act] || 'idle'; if (!m || !clips[g + 'idle'] || clips[g + 'idle'].wait) { me.want(w.id); continue; }
      let c = clips[g + name]; if (!c || c.wait) { me.want(w.id, [name]); if (name === 'sit' || name === 'walk') continue; c = clips[g + 'idle']; }
      let q = p.pose3; if (!q || q.of !== m) { q = p.pose3 = Pose(m); q.of = m; q.cur = new Float32Array(14); q.at = p.phase * 3; q.yaw = 0; } p.fine = true;
      const bends = !CLIPS[act] && LIZ.WALK_ACTS[act] ? (LIZ.WALK_ACTS[act](tmp, t, p.phase), tmp) : Z14, e = p.fast ? 1 : 1 - Math.exp(-dt * 8); for (let i = 0; i < 14; i++) q.cur[i] += (bends[i] - q.cur[i]) * e; q.yaw += (clamp(p.look || 0, -.9, .9) - q.yaw) * (1 - Math.exp(-dt * 6)); q.at += dt * (moving ? Math.max(.75, p.speed / 1.3) : act === 'cheer' ? 1.1 : 1);
      const beat = (t * .27 + p.phase) % 1, blink = beat < .035 ? 1 - Math.abs(beat / .0175 - 1) : 0, joy = act === 'cheer' || act === 'laugh' || act === 'dance' || act === 'wave' || act === 'flag' ? 1 : .45; q.set(c, q.at, dt, q.cur, { yaw: q.yaw, nod: p.nod || 0, mouth: p.mouth || 0, sad: p.sad || 0, glad: joy * (1 - Math.min(1, (p.sad || 0) * 2)), blink });
      const s = p.tall; matrices(m, q.P, q.Q, bones, m.k, m.lo, row * WIDE * 4); if (w.child) { const h = q.id.head * 3, c = 1.3; for (const j of m.headJ) for (let i = 0; i < 3; i++) { const o = row * WIDE * 4 + j * 12 + i * 4, mid = (q.P[h + i] - (i === 1 ? m.lo : 0)) * m.k; bones[o] *= c; bones[o + 1] *= c; bones[o + 2] *= c; bones[o + 3] = mid + (bones[o + 3] - mid) * c; } } // a child has a larger head for its body
      const wears = w.wears || [], wrap = wears.includes('wrap'), A = [p.x, p.y + q.cur[13] * s, p.z, p.yaw], R = [row, s, p.warm || 0, wrap ? 1 : 0];
      m.batch.put(A, R, w.top ? [...hex(w.top), w.strong ?? .9] : [0, 0, 0, 0], w.bottom ? [...hex(w.bottom), w.strong ?? .9] : [0, 0, 0, 0]);
      for (const x of wears) { if (!m.extra[x]) { const o = extras(m, x); m.extra[x] = batch(() => both(geo(o, o.index, [['aCol', o.col, 4]]), wearMat)); } m.extra[x].put(A, R, [...hex(w.cloth || '#1f7a4a'), w.pattern || 0], hex(w.print || '#e8a020').concat(0)); }
      row++; }
    for (const id in models) { flush(models[id].batch); for (const x in models[id].extra) flush(models[id].extra[x]); } if (row) { tex.part = row; tex.needsUpdate = true; } return (me.shown = row); };
  return me;
}
// In the browser: where the files are and how a picture is opened.
const files = (base = 'assets/characters/') => { let deco = null; return { open: async f => { const r = await fetch(base + f); if (!r.ok) throw new Error(f + ' ' + r.status); return r.arrayBuffer(); },
  picture: async (bytes, mime) => { const blob = new Blob([bytes], { type: mime }); if (self.createImageBitmap) return createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); const im = new Image(), u = URL.createObjectURL(blob); await new Promise((ok, no) => { im.onload = ok; im.onerror = no; im.src = u; }); return im; },
  decoder: () => deco || (deco = MeshoptDecoder.ready.then(() => MeshoptDecoder)) }; };
// Who somebody in a world you walk in is, in detail. kind: as in engine/walk/people.js. Masked dancers, dancers in skins, drummers
// and the guards in their uniform stay as that file draws them: no model wears what they wore.
const WALKERS = { elder: p => ({ id: 'm3', wears: ['hat', 'cane'], top: '#574a3c', bottom: '#4a4036', strong: .75 }), uncle: () => ({ id: 'm5' }), auntie: p => ({ id: 'f3', wears: ['wrap', 'scarf', 'baby'], cloth: '#25314f', print: '#f6e2b0', pattern: 2 }),
  youm: (p, own) => ({ id: own, wears: ['flag'] }), youf: (p, own) => ({ id: own, wears: ['flag', ...(own === 'f3' ? ['wrap', 'scarf'] : [])] }), youm0: (p, own) => ({ id: own }), youf0: (p, own) => ({ id: own, wears: own === 'f3' ? ['wrap', 'scarf'] : [] }),
  man: (p, own, n) => ({ id: ['m3', 'm1', 'v2'][n % 3], top: p.top, bottom: p.bottom, strong: .8 }), suit: (p, own, n) => ({ id: n % 2 ? 'm3' : 'v2', wears: ['hat'], top: p.top, bottom: p.bottom, strong: .8 }), flagman: (p, own, n) => ({ id: ['m1', 'v2', 'm3'][n % 3], wears: ['flag'], top: p.top, bottom: p.bottom, strong: .8 }),
  woman: (p, own, n) => (n % 3 ? { id: 'f3', wears: ['wrap', 'scarf'], top: p.top, strong: .5, cloth: p.bottom, print: p.print, pattern: p.pattern } : { id: 'f1', top: p.top, bottom: p.top, strong: .5 }), wrap: p => ({ id: 'f3', wears: ['wrap', 'scarf'], top: p.top, strong: .7, cloth: p.bottom, print: p.print, pattern: p.pattern }),
  mother: p => ({ id: 'f3', wears: ['wrap', 'scarf', 'baby'], top: p.top, strong: .7, cloth: p.bottom, print: p.print, pattern: p.pattern }), boy: p => ({ id: 'm1', wears: ['flag'], top: p.top, bottom: p.bottom, strong: .8, child: 1 }), girl: p => ({ id: 'f3', wears: ['wrap'], top: p.top, strong: .7, cloth: p.bottom, print: p.print, pattern: p.pattern, child: 1 }) };
const walker = (p, own, n) => (WALKERS[p.kind] ? WALKERS[p.kind](p, WHO[own] ? own : /^youf/.test(p.kind) ? 'f1' : 'm1', n) : null);
Object.assign(LIZ, { FinePeople, fineWalker: walker, fineFiles: files, FINE_WHO: WHO, FineParts: { extras, openGlb, clipOf, Model, Pose, matrices, at, WHO, CLIPS, SHOWN } });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
