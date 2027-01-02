// PEOPLE for the world you walk in. Nothing is downloaded: a person is built here from rounded shapes, in the clothes of the
// year, and one small program on the graphics chip bends the arms and legs of everybody at once. That is why a cheap phone
// can show a full ground. This file knows bodies, clothes and movements. It does not know the story.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};

// ---------- building a body ----------
// Every corner of the body knows its PART (which joint moves it) and its SLOT (which of the person's own colours it takes).
const PART = { hips: 0, chest: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, shinL: 8, legR: 9, shinR: 10, mouth: 11, skirt: 12 };
const SLOT = { fixed: 0, skin: 1, top: 2, bottom: 3, accent: 4 };
const rgb = h => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const pack = h => parseInt(h.slice(1), 16);
const HAIR = '#15100c', SHOE = '#1b1613', WHITE = '#f3efe4';

function Body() { const P = [], N = [], C = [], I = [], X = []; let n = 0;
  const b = {
    vert(p, nn, c, part, slot, pat = 0) { P.push(...p); N.push(...nn); C.push(...c); I.push(part, slot, pat); return n++; },
    // A tube through a list of rings [y, x, z, rx, rz], rounded off at both ends.
    tube(rings, { seg = 9, part = 0, slot = SLOT.fixed, color = '#ffffff', pat = 0, shade = null, square = 0 } = {}) {
      const col = rgb(color), rows = [];
      rings.forEach((r, i) => { const a = rings[Math.max(0, i - 1)], z = rings[Math.min(rings.length - 1, i + 1)], dy = (z[0] - a[0]) || 1e-3, dr = ((z[3] + z[4]) - (a[3] + a[4])) / 2, row = [];
        for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2; let cx = Math.sin(t), cz = Math.cos(t); if (square) { const m = Math.max(Math.abs(cx), Math.abs(cz)); cx = cx * (1 - square) + cx / m * square; cz = cz * (1 - square) + cz / m * square; }
          const s = dy < 0 ? -1 : 1, L = Math.hypot(dy, dr), q = shade ? shade(r[0], cz, cx) : 1;
          row.push(b.vert([r[1] + cx * r[3], r[0], r[2] + cz * r[4]], [Math.sin(t) * dy * s / L, -dr * s / L, Math.cos(t) * dy * s / L], col.map(v => v * q), part, slot, pat)); } rows.push(row); });
      const up = rings[rings.length - 1][0] > rings[0][0];
      for (let i = 0; i + 1 < rows.length; i++) for (let k = 0; k < seg; k++) { const a = rows[i][k], c = rows[i][(k + 1) % seg], d = rows[i + 1][k], e = rows[i + 1][(k + 1) % seg]; up ? X.push(a, c, e, a, e, d) : X.push(a, e, c, a, d, e); }
      for (const end of [0, rings.length - 1]) { const r = rings[end], top = (end > 0) === up, q = shade ? shade(r[0], 0, 0) : 1, m = b.vert([r[1], r[0], r[2]], [0, top ? 1 : -1, 0], col.map(v => v * q), part, slot, pat); for (let k = 0; k < seg; k++) { const a = rows[end][k], c = rows[end][(k + 1) % seg]; top ? X.push(m, a, c) : X.push(m, c, a); } }
      return b; },
    ball(x, y, z, rx, ry, rz, o = {}) { const k = o.rows || 6, rings = []; for (let i = 0; i <= k; i++) { const t = (i / k - .5) * Math.PI * .96; rings.push([y + Math.sin(t) * ry, x, z, Math.cos(t) * rx, Math.cos(t) * rz]); } return b.tube(rings, o); },
    box(x, y, z, w, h, d, o = {}) { return b.tube([[y, x, z, w * .7071, d * .7071], [y + h, x, z, w * .7071, d * .7071]], { ...o, seg: 4, turn: 1, square: 0, box: 1 }); },
    quad(a, c, d, e, o = {}) { const u = [0, 1, 2].map(i => c[i] - a[i]), v = [0, 1, 2].map(i => e[i] - a[i]), m = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], L = Math.hypot(...m) || 1, nn = m.map(q => q / L), col = rgb(o.color || '#ffffff'); const i = [a, c, d, e].map(p => b.vert(p, nn, col, o.part || 0, o.slot || 0, o.pat || 0)); X.push(i[0], i[1], i[2], i[0], i[2], i[3]); return b; },
    done(THREE) { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(N.map(v => Math.max(-127, Math.min(127, Math.round(v * 127))))), 3, true)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(C.map(v => Math.max(0, Math.min(255, Math.round(v * 255))))), 3, true)); g.setAttribute('aInfo', new THREE.BufferAttribute(new Uint8Array(I), 3, false)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(X), 1)); g.userData = { tris: X.length / 3, verts: n }; return g; },
  };
  return b; }

// What somebody wears. head: hair, bun, afro, scarf, hat, helmet, cap, pillbox. torso: shirt, jacket, dress, overalls, uniform, bare.
// legs: trousers, shorts, skirt (to the knee), wrap (to the ankle), skins. back: baby. near = false draws the same person with far fewer corners.
function person(THREE, w, near = true) {
  const b = Body(), S = near ? 9 : 5, s = near ? 7 : 4, R = near ? 7 : 4, child = !!w.child, hk = child ? 1.36 : 1.1, fem = !!w.woman;
  const skin = { part: 0, slot: SLOT.skin }, soft = (y, cz) => .82 + .18 * Math.max(0, cz * .5 + .5);
  const top = w.torso === 'bare' ? SLOT.skin : SLOT.top, legSlot = w.legs === 'trousers' ? (w.torso === 'overalls' ? SLOT.top : SLOT.bottom) : SLOT.skin;
  // legs
  for (const [side, L, Sh] of [[-1, PART.legL, PART.shinL], [1, PART.legR, PART.shinR]]) { const x = side * .088, lw = w.legs === 'trousers' ? 1.16 : 1;
    b.tube([[.5, x, .004, .056 * lw, .06 * lw], [.7, x * 1.02, 0, .068 * lw, .074 * lw], [.88, x * .97, 0, .08 * lw, .09 * lw], [.965, x * .8, 0, .05 * lw, .065 * lw]], { seg: s, part: L, slot: w.legs === 'shorts' ? SLOT.bottom : legSlot });
    b.tube([[.075, x, 0, .042 * lw, .046 * lw], [.28, x, -.012, .054 * lw, .06 * lw], [.53, x, .004, .057 * lw, .06 * lw]], { seg: s, part: Sh, slot: legSlot });
    b.tube([[0, x, .045, .05, .125], [.045, x, .04, .052, .125], [.1, x, 0, .04, .05]], { seg: near ? 8 : 4, part: Sh, color: w.feet === 'bare' ? '#3b2417' : w.feet || SHOE });
    if (w.legs === 'skins' && near) for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28; b.tube([[.2, x + Math.sin(a) * .09, Math.cos(a) * .09, .002, .002], [.36, x + Math.sin(a) * .058, Math.cos(a) * .058, .022, .022]], { seg: 3, part: Sh, color: k % 2 ? '#efe6d2' : '#cdbf9f' }); } // tufts under the knee
  }
  // hips and skirt
  const dress = w.torso === 'dress', waist = fem ? .112 : .125, hip = fem ? .158 : .14;
  b.tube([[.835, 0, 0, hip * .7, .05], [.865, 0, 0, hip * .95, .084], [.93, 0, 0, hip * 1.03, .108], [1.0, 0, 0, waist * 1.07, .098], [1.05, 0, 0, waist * .98, .088]], { seg: S, part: PART.hips, slot: w.torso === 'overalls' || dress ? SLOT.top : w.torso === 'bare' && w.legs !== 'skins' ? SLOT.bottom : SLOT.bottom, pat: w.pattern && dress ? 1 : 0 });
  if (w.legs === 'skirt' || w.legs === 'wrap') { const long = w.legs === 'wrap', y0 = long ? .2 : .44; b.tube([[y0, 0, 0, long ? .2 : .25, long ? .185 : .225], [y0 + .13, 0, 0, long ? .195 : .228, long ? .18 : .2], [(y0 + 1) / 2, 0, 0, .188, .16], [.9, 0, 0, hip * 1.07, .122], [1.04, 0, 0, waist * 1.12, .102]], { seg: near ? 12 : 6, part: PART.skirt, slot: dress && !w.twoPiece ? SLOT.top : SLOT.bottom, pat: w.pattern ? 1 : 0, shade: soft }); }
  if (w.legs === 'skins') { b.tube([[.5, 0, 0, .2, .17], [.72, 0, 0, .19, .155], [1, 0, 0, .15, .12]], { seg: near ? 10 : 6, part: PART.skirt, color: '#a5713a', shade: (y, cz, cx) => .7 + .4 * Math.abs(Math.sin(cx * 9 + cz * 5)) }); if (near) for (let k = 0; k < 9; k++) { const a = k / 9 * 6.28; b.tube([[.42, Math.sin(a) * .2, Math.cos(a) * .17, .004, .004], [.66, Math.sin(a) * .196, Math.cos(a) * .164, .03, .02]], { seg: 3, part: PART.skirt, color: k % 2 ? '#7b4b22' : '#d9bd88' }); } }
  if (w.legs === 'strips') for (let k = 0; k < (near ? 16 : 7); k++) { const a = k / (near ? 16 : 7) * 6.28, c = ['#8d2f1e', '#d8c7a0', '#3a2a1e', '#b98a2c'][k % 4]; b.quad([Math.sin(a - .2) * .15, 1.02, Math.cos(a - .2) * .12], [Math.sin(a - .24) * .25, .4 + (k % 3) * .06, Math.cos(a - .24) * .23], [Math.sin(a + .24) * .25, .4 + (k % 3) * .06, Math.cos(a + .24) * .23], [Math.sin(a + .2) * .15, 1.02, Math.cos(a + .2) * .12], { part: PART.skirt, color: c }); }
  // chest
  const cw = fem ? .168 : .196, cd = fem ? .112 : .118;
  b.tube([[.985, 0, 0, waist * 1.15, .108], [1.1, 0, 0, waist * 1.15, .103], [1.17, 0, fem ? .012 : .002, cw * .9, fem ? .116 : .11], [1.26, 0, fem ? .016 : .004, cw * .95, fem ? .128 : cd], [1.35, 0, 0, cw * .97, cd * .96], [1.415, 0, -.006, cw * .78, .086], [1.465, 0, -.008, .075, .066], [1.48, 0, -.008, .06, .058]], { seg: near ? 11 : 6, part: PART.chest, slot: top, pat: w.pattern && (dress || w.topPattern) ? 1 : 0, shade: soft });
  if (near) {
    if (w.torso === 'jacket') { const f = (x, y, z, o) => [x, y, z + o]; // shirt, tie, lapels
      b.quad([-.06, 1.455, .07], [-.02, 1.14, .128], [.02, 1.14, .128], [.06, 1.455, .07], { part: PART.chest, color: WHITE }); b.quad([-.014, 1.44, .084], [-.02, 1.2, .134], [.02, 1.2, .134], [.014, 1.44, .084], { part: PART.chest, slot: SLOT.accent });
      b.quad([-.075, 1.465, .05], [-.1, 1.33, .112], [-.012, 1.1, .136], [-.034, 1.42, .1], { part: PART.chest, slot: SLOT.top, color: '#d2d2d2' }); b.quad([.034, 1.42, .1], [.012, 1.1, .136], [.1, 1.33, .112], [.075, 1.465, .05], { part: PART.chest, slot: SLOT.top, color: '#d2d2d2' }); for (const y of [1.08, 1.02]) b.ball(.012, y, .122, .01, .01, .006, { rows: 2, seg: 5, part: PART.chest, color: '#15110e' }); }
    if (w.torso === 'shirt') { for (const q of [-1, 1]) b.quad(...(q < 0 ? [[-.07, 1.48, .05], [-.06, 1.42, .1], [-.008, 1.41, .108], [0, 1.45, .08]] : [[0, 1.45, .08], [.008, 1.41, .108], [.06, 1.42, .1], [.07, 1.48, .05]]), { part: PART.chest, slot: SLOT.top, color: '#e9e9e9' }); b.tube([[1.005, 0, 0, waist * 1.1, .102], [1.035, 0, 0, waist * 1.1, .102]], { seg: 9, part: PART.hips, color: '#2b1c12' }); }
    if (w.torso === 'overalls') { b.quad([-.045, 1.465, .07], [-.02, 1.3, .128], [.02, 1.3, .128], [.045, 1.465, .07], { part: PART.chest, color: WHITE }); for (const q of [-1, 1]) b.quad([q * .095 - .035, 1.27, .114 - .012], [q * .095 - .035, 1.19, .114 - .01], [q * .095 + .035, 1.19, .114 - .012], [q * .095 + .035, 1.27, .114 - .014], { part: PART.chest, slot: SLOT.top, color: '#b4b4b4' }); }
    if (w.torso === 'uniform') { b.tube([[1.0, 0, 0, waist * 1.17, .108], [1.055, 0, 0, waist * 1.17, .108]], { seg: 9, part: PART.hips, color: WHITE }); for (let k = 0; k < 4; k++) b.ball(0, 1.12 + k * .08, .118 - k * .003, .009, .009, .006, { rows: 2, seg: 4, part: PART.chest, color: '#e6c46a' }); }
    if (w.collar) b.tube([[1.43, 0, 0, .1, .1], [1.465, 0, 0, .082, .078]], { seg: 9, part: PART.chest, color: WHITE });
    if (w.beads) b.tube([[1.43, 0, .012, .088, .09], [1.45, 0, .008, .082, .08]], { seg: 9, part: PART.chest, slot: SLOT.accent });
  }
  // arms
  const sleeve = w.sleeves || (w.torso === 'jacket' || w.torso === 'overalls' || w.torso === 'uniform' ? 'long' : w.torso === 'bare' ? 'none' : 'short');
  for (const [side, U, F] of [[-1, PART.armL, PART.foreL], [1, PART.armR, PART.foreR]]) { const x = side * (cw + .012), long = sleeve === 'long' ? 1.14 : 1;
    b.tube([[1.11, x + side * .012, 0, .037 * long, .039 * long], [1.28, x + side * .006, 0, .046 * long, .049 * long], [1.37, x, 0, .053 * long, .056 * long], [1.415, x - side * .012, 0, .045, .05], [1.44, x - side * .03, 0, .02, .03]], { seg: s, part: U, slot: sleeve === 'none' ? SLOT.skin : SLOT.top, pat: w.pattern && dress ? 1 : 0 });
    if (near && sleeve === 'short') b.tube([[1.1, x + side * .012, 0, .038, .04], [1.2, x + side * .009, 0, .042, .045]], { seg: s, part: U, slot: SLOT.skin });
    b.tube([[.865, x + side * .016, .006, .027 * long, .03 * long], [1.0, x + side * .014, 0, .035 * long, .038 * long], [1.13, x + side * .012, 0, .038 * long, .04 * long]], { seg: s, part: F, slot: sleeve === 'long' ? SLOT.top : SLOT.skin });
    b.ball(x + side * .016, .815, .012, .031, .058, .038, { rows: near ? 4 : 2, seg: near ? 6 : 4, part: F, slot: SLOT.skin });
    if (w.legs === 'strips' && near) for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28; b.quad([x + Math.sin(a - .4) * .045, 1.1, Math.cos(a - .4) * .045], [x + Math.sin(a - .3) * .085, .88, Math.cos(a - .3) * .085], [x + Math.sin(a + .3) * .085, .88, Math.cos(a + .3) * .085], [x + Math.sin(a + .4) * .045, 1.1, Math.cos(a + .4) * .045], { part: F, color: ['#8d2f1e', '#d8c7a0', '#3a2a1e'][k % 3] }); }
    if (w.legs === 'skins' && near) b.tube([[1.1, x + side * .012, 0, .05, .052], [1.16, x + side * .01, 0, .06, .062]], { seg: 7, part: U, color: '#efe6d2' });
  }
  // neck and head: a little larger than life, so a face reads on a small screen
  const hy = 1.655, hr = .118 * hk, H = { part: PART.head }, face = { ...H, slot: SLOT.skin };
  b.tube([[1.44, 0, -.008, .062, .062], [1.48, 0, -.006, .054, .056], [1.57, 0, 0, .053, .057]], { seg: s, part: PART.head, slot: SLOT.skin, color: '#dddddd' });
  if (w.head !== 'mask') { b.tube([[hy - 1.15 * hr, 0, .018, .03, .034], [hy - .98 * hr, 0, .014, .066 * hk, .074 * hk], [hy - .55 * hr, 0, .006, .094 * hk, .1 * hk], [hy, 0, 0, .104 * hk, .113 * hk], [hy + .5 * hr, 0, -.004, .098 * hk, .107 * hk], [hy + .88 * hr, 0, -.008, .064 * hk, .072 * hk], [hy + 1.08 * hr, 0, -.008, .02, .024]], { seg: near ? 12 : 6, ...face });
    if (near) { const e = k => k * hk; for (const q of [-1, 1]) { b.ball(q * e(.1), hy - .004, -.002, .016, .03, .02, { rows: 3, seg: 5, ...face }); // ears, eyes, brows, nose, mouth
        b.ball(q * e(.042), hy + .014, e(.1), e(.021), e(.0175), .014, { rows: 4, seg: 7, ...H, color: '#fbf8f0' }); b.ball(q * e(.04), hy + .013, e(.1135), e(.0105), e(.0125), .006, { rows: 3, seg: 6, ...H, color: '#120c08' });
        b.quad(...(q < 0 ? [[-e(.064), hy + .052, e(.095)], [-e(.064), hy + .045, e(.098)], [-e(.02), hy + .044, e(.116)], [-e(.02), hy + .053, e(.112)]] : [[e(.02), hy + .053, e(.112)], [e(.02), hy + .044, e(.116)], [e(.064), hy + .045, e(.098)], [e(.064), hy + .052, e(.095)]]), { ...H, color: w.grey ? '#cfcac0' : HAIR }); }
      b.ball(0, hy - .018, e(.112), .02, .021, .018, { rows: 3, seg: 6, ...face, color: '#e8e8e8' });
      smile(b, hy - .056, e, w.woman ? '#8f3f38' : '#5f2c24'); } }
  const hair = w.grey ? '#cbc7bf' : HAIR, cap = (lo, rx, rz, yk, o) => b.tube([[hy + lo, 0, -.02, rx, rz], [hy + .35 * hr + lo * .3, 0, -.016, rx * 1.02, rz * 1.02], [hy + .85 * hr * yk, 0, -.012, rx * .82, rz * .82], [hy + 1.18 * hr * yk, 0, -.012, rx * .28, rz * .28]], { seg: near ? 11 : 6, ...H, ...o });
  if (['hair', 'bun', 'hat', 'cap', 'pillbox'].includes(w.head)) cap(.028, .1085 * hk, .107 * hk, 1, { color: hair });
  if (w.head === 'bun') b.ball(0, hy + .115 * hk, -.085 * hk, .05, .046, .046, { rows: 4, seg: 7, ...H, color: hair });
  if (w.head === 'afro') { b.ball(0, hy + .06 * hk, -.035 * hk, .135 * hk, .115 * hk, .12 * hk, { rows: near ? 6 : 4, seg: near ? 11 : 6, ...H, color: hair }); }
  if (w.head === 'scarf') { cap(.02, .113 * hk, .115 * hk, 1.06, { slot: SLOT.accent, pat: 0 }); b.ball(.0, hy + .02, -.115 * hk, .045, .038, .034, { rows: 3, seg: 6, ...H, slot: SLOT.accent, color: '#dcdcdc' }); }
  if (w.head === 'hat') { b.tube([[hy + .052, 0, -.008, .178 * hk, .19 * hk], [hy + .064, 0, -.008, .172 * hk, .185 * hk]], { seg: near ? 14 : 7, ...H, slot: SLOT.accent }); b.tube([[hy + .06, 0, -.008, .113 * hk, .126 * hk], [hy + .15, 0, -.008, .103 * hk, .116 * hk], [hy + .17, 0, -.008, .07 * hk, .085 * hk]], { seg: near ? 11 : 6, ...H, slot: SLOT.accent, color: '#d8d8d8' }); if (near) b.tube([[hy + .064, 0, -.008, .1155, .1285], [hy + .088, 0, -.008, .1135, .1265]], { seg: 11, ...H, color: '#241a12' }); }
  if (w.head === 'helmet') { b.tube([[hy + .04, 0, .01, .138, .158], [hy + .052, 0, .008, .13, .15], [hy + .11, 0, 0, .116, .13], [hy + .16, 0, 0, .07, .08], [hy + .172, 0, 0, .02, .03]], { seg: near ? 12 : 6, ...H, color: '#f4f2ea' }); if (near) b.ball(0, hy + .095, .128, .024, .02, .016, { rows: 3, seg: 6, ...H, color: '#ffe9a8' }); }
  if (w.head === 'cap') { b.tube([[hy + .045, 0, -.008, .113, .122], [hy + .09, 0, -.008, .128, .136], [hy + .125, 0, -.008, .122, .13], [hy + .135, 0, -.008, .05, .05]], { seg: near ? 11 : 6, ...H, slot: SLOT.accent }); if (near) b.quad([-.07, hy + .048, .1], [-.05, hy + .03, .165], [.05, hy + .03, .165], [.07, hy + .048, .1], { ...H, color: '#1a1512' }); }
  if (w.head === 'pillbox') b.tube([[hy + .07, 0, -.01, .088, .09], [hy + .135, 0, -.01, .09, .092]], { seg: near ? 11 : 6, ...H, slot: SLOT.accent });
  if (w.head === 'plumes') { cap(.028, .108, .107, 1, { color: hair }); b.tube([[hy + .05, 0, -.005, .115, .125], [hy + .1, 0, -.005, .118, .128]], { seg: near ? 11 : 6, ...H, color: '#b98b4a' }); for (let k = 0; k < (near ? 11 : 5); k++) { const a = (k / (near ? 10 : 4) - .5) * 3.6, x = Math.sin(a) * .1, z = -.03 - Math.cos(a) * .07; b.tube([[hy + .08, x, z, .016, .01], [hy + .24, x * 1.9, z * 1.3, .026, .01], [hy + .33 + Math.cos(a) * .05, x * 2.5, z * 1.5, .004, .004]], { seg: 4, ...H, color: k % 2 ? '#f2ead8' : '#4a3222' }); } }
  // A masked dancer. The face is our own plain design, not a copy of any one Nyau mask.
  if (w.head === 'mask') { b.tube([[hy - .17, 0, .02, .05, .06], [hy - .1, 0, .02, .105, .11], [hy + .05, 0, .01, .13, .13], [hy + .15, 0, 0, .09, .1], [hy + .18, 0, 0, .03, .03]], { seg: near ? 12 : 6, ...H, slot: SLOT.accent }); if (near) { for (const q of [-1, 1]) { b.ball(q * .05, hy + .03, .118, .03, .018, .014, { rows: 3, seg: 7, ...H, color: '#f5ecd6' }); b.ball(q * .05, hy + .03, .13, .012, .012, .008, { rows: 3, seg: 5, ...H, color: '#0e0a08' }); } b.ball(0, hy - .02, .135, .02, .045, .02, { rows: 3, seg: 5, ...H, color: '#1a100c' }); b.ball(0, hy - .085, .112, .045, .018, .016, { rows: 3, seg: 8, ...H, color: '#f5ecd6' }); }
    for (let k = 0; k < (near ? 15 : 6); k++) { const a = k / (near ? 14 : 5) * Math.PI * 2, x = Math.sin(a) * .1, z = Math.cos(a) * .09 - .02; b.tube([[hy + .12, x, z, .02, .02], [hy + .3 + (k % 3) * .03, x * 2, z * 2, .014, .014], [hy + .38 + (k % 3) * .04, x * 2.4, z * 2.4, .003, .003]], { seg: 3, ...H, color: ['#2a1c14', '#7a4a24', '#e4d6b4'][k % 3] }); } }
  if (w.grey && near) b.tube([[hy - .135, 0, .07, .03, .03], [hy - .1, 0, .066, .062, .046], [hy - .075, 0, .06, .07, .05]], { seg: 9, ...H, color: hair }); // a short grey beard
  // on the back: a baby tied with a cloth, the way mothers carry
  if (w.back === 'baby') { b.tube([[1.0, 0, -.1, .1, .07], [1.1, 0, -.155, .135, .115], [1.24, 0, -.15, .13, .11], [1.33, 0, -.11, .1, .07]], { seg: near ? 10 : 6, part: PART.chest, slot: SLOT.accent, pat: 1 }); b.ball(.01, 1.41, -.17, .075, .078, .08, { rows: near ? 6 : 3, seg: near ? 9 : 5, part: PART.chest, slot: SLOT.skin }); b.ball(.01, 1.435, -.185, .076, .07, .074, { rows: near ? 5 : 3, seg: near ? 9 : 5, part: PART.chest, color: HAIR }); if (near) { b.tube([[1.17, 0, 0, .19, .135], [1.235, 0, 0, .195, .138]], { seg: 11, part: PART.chest, slot: SLOT.accent, pat: 1 }); for (const q of [-1, 1]) b.ball(q * .15, 1.03, -.06, .03, .03, .05, { rows: 3, seg: 5, part: PART.chest, slot: SLOT.skin }); } }
  // in the hand
  if (w.hand === 'flag') { const x = cw + .028, pole = (t, o) => [x, .84 - t * .42, .02 + t * .14 + o]; b.tube([[.42, x, .16, .006, .006], [.84, x, .02, .006, .006]], { seg: 4, part: PART.foreR, color: '#8a6238' }); // the paper flag points up when the arm goes up
    const bit = (u0, u1, v0, v1, c) => { const at = (u, v) => { const p = pole(1 - v * .46, 0); return [x + .002, p[1] + u * .08, p[2] + u * .27]; }; const q = [at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)]; b.quad(...q, { part: PART.foreR, color: c }); b.quad(...q.slice().reverse(), { part: PART.foreR, color: c }); };
    bit(0, .64, 0, 1, '#1c7a35'); bit(.64, 1, 0, .4, '#1c7a35'); bit(.64, .76, .4, 1, '#d3281c'); bit(.76, .88, .4, 1, '#141210'); bit(.88, 1, .4, 1, '#ef7d00');
    if (near) for (const [u, v] of [[.69, .1], [.95, .1]]) { const m = .82; for (const q of [1, -1]) { const P = (uu, vv) => { const p = pole(1 - vv * .46, 0); return [x + .002 + q * .002, p[1] + uu * .08, p[2] + uu * .27]; }; b.quad(P(m, .16), P(m, .28), P(u, v + .09), P(u, v), { part: PART.foreR, color: '#ef7d00' }); b.quad(P(u, v), P(u, v + .09), P(m, .28), P(m, .16), { part: PART.foreR, color: '#ef7d00' }); } } } // the eagle, two wings over the stripes
  if (w.hand === 'paper') { const x = cw + .03, q = [[x - .08, .7, .07], [x + .08, .7, .07], [x + .08, .76, .28], [x - .08, .76, .28]]; b.quad(...q, { part: PART.foreR, color: '#f6f1e2' }); b.quad(...q.slice().reverse(), { part: PART.foreR, color: '#e2dac4' }); }
  if (w.hand === 'cane') b.tube([[0, cw + .05, .1, .012, .012], [.84, cw + .045, .03, .012, .012], [.87, cw + .045, .02, .02, .03]], { seg: 5, part: PART.hips, color: '#5b3a22' });
  return b.done(THREE);
}

// A smile: a dark curve with a line of teeth, turned up at the corners. The mouth part opens it when somebody speaks.
function smile(b, y, e, lip) {
  const n = 6, at = (u, k) => { const x = (u - .5) * 2; return [x * e(.04), y + x * x * .013 - .5 * k * (1 - x * x * .75) * .019, e(.1115) - x * x * e(.019) + .002]; };
  for (let i = 0; i < n; i++) { const a = i / n, c = (i + 1) / n; b.quad(at(a, -.55), at(a, 1), at(c, 1), at(c, -.55), { part: PART.mouth, color: lip }); const f = p => [p[0] * .93, p[1], p[2] + .0025]; if (i > 0 && i < n - 1) b.quad(f(at(a, -.12)), f(at(a, .5)), f(at(c, .5)), f(at(c, -.12)), { part: PART.mouth, color: '#f8f3e8' }); }
}

// ---------- the program that bends everybody at once ----------
// The light is the same for people, buildings and ground, so they belong together: moon, floodlights, lamps and a flash from fireworks.
const LIGHT = `
uniform vec3 uAmb, uMoon, uMoonDir, uFlood, uFlash; uniform vec4 uRing; uniform vec3 uFog; uniform float uFogFar;
float ringMask(vec3 w){ vec2 q = (w.xz - uRing.xy) / uRing.zw; return 1. - smoothstep(.72, 1.25, length(q)); }
vec3 litBy(vec3 w, vec3 n, float warm){
  vec3 c = uAmb * (.62 + .38 * n.y) + uMoon * max(dot(n, uMoonDir), 0.);
  float m = ringMask(w); c += uFlood * m * (.2 + .62 * max(dot(n, vec3(.44, .72, .53)), 0.) + .4 * max(dot(n, vec3(-.6, .66, .44)), 0.) + .26 * max(dot(n, vec3(.1, .5, -.86)), 0.));
  c += vec3(1., .62, .27) * warm * (.55 + .45 * max(dot(n, vec3(0., .35, .6)), 0.));
  return c + uFlash * (.35 + .65 * max(n.y, 0.)); }
vec3 tone(vec3 c){ c = max(c, 0.); float m = max(c.r, max(c.g, c.b)) + 1e-4, q = 1. - exp(-m * 1.35); return mix(c / m * q, vec3(q), .22 * q * q * smoothstep(.9, 2.2, m)); }
`;
const VERT = `
precision highp float;
attribute vec3 aCol; attribute vec3 aInfo;
attribute vec4 iA, iB, iC, iD, iE, iF, iG; // place, legs, arms, elbows and back, head, colours, extras
varying vec3 vA, vB; varying vec3 vPat; varying float vFog; varying vec3 vFogC;
${LIGHT}
vec3 un(float f){ return vec3(floor(f / 65536.), floor(mod(f, 65536.) / 256.), mod(f, 256.)) / 255.; }
void rx(inout vec3 p, inout vec3 n, vec3 o, float a){ float s = sin(a), c = cos(a); p -= o; p.yz = vec2(c * p.y - s * p.z, s * p.y + c * p.z); p += o; n.yz = vec2(c * n.y - s * n.z, s * n.y + c * n.z); }
void rz(inout vec3 p, inout vec3 n, vec3 o, float a){ float s = sin(a), c = cos(a); p -= o; p.xy = vec2(c * p.x - s * p.y, s * p.x + c * p.y); p += o; n.xy = vec2(c * n.x - s * n.y, s * n.x + c * n.y); }
void ry(inout vec3 p, inout vec3 n, vec3 o, float a){ float s = sin(a), c = cos(a); p -= o; p.xz = vec2(c * p.x + s * p.z, c * p.z - s * p.x); p += o; n.xz = vec2(c * n.x + s * n.z, c * n.z - s * n.x); }
void main(){
  vec3 p = position, n = normal; float k = aInfo.x;
  if (k > 6.5 && k < 10.5) { bool left = k < 8.5; float x = left ? -.088 : .088; if (k == 8. || k == 10.) rx(p, n, vec3(x, .51, 0.), left ? iB.z : iB.w); rx(p, n, vec3(x, .92, 0.), left ? -iB.x : -iB.y); }
  else if (k == 12.) { float w = smoothstep(-.14, .14, p.x), d = clamp((.95 - p.y) * 1.9, 0., 1.); float h = mix(iB.x, iB.y, w); rx(p, n, vec3(0., .95, 0.), -h * mix(d * .62, min(1., d * 2.2), smoothstep(1., 1.4, h))); p.x *= 1. + d * .05; }
  else if (k > .5) {
    if (k == 11.) { float q = p.x / .04; p.y -= iG.w * .026 * (q * q - .45); if (iG.w > .3 && aCol.r > .8) p.z -= .03; p.y = 1.597 + (p.y - 1.597) * (1. + iE.z * 1.7); } // iG.w: 0 a smile, .5 a straight mouth, 1 turned down. Without a smile no teeth show
    if (k == 2. || k == 11.) { ry(p, n, vec3(0., 1.55, 0.), iE.x); rx(p, n, vec3(0., 1.53, 0.), iE.y); }
    else if (k > 2.5 && k < 6.5) { bool left = k < 4.5; float s = left ? -1. : 1.; vec3 sh = vec3(s * .19, 1.385, 0.); if (k == 4. || k == 6.) rx(p, n, vec3(s * .205, 1.12, 0.), left ? -iD.x : -iD.y); rx(p, n, sh, left ? -iC.x : -iC.y); rz(p, n, sh, s * (left ? iC.z : iC.w)); }
    ry(p, n, vec3(0.), iD.w); rx(p, n, vec3(0., 1., 0.), iD.z);
  }
  p *= iE.w; ry(p, n, vec3(0.), iA.w); p += iA.xyz; n = normalize(n);
  vec3 own = aInfo.y < .5 ? vec3(1.) : un(aInfo.y < 1.5 ? iF.x : aInfo.y < 2.5 ? iF.y : aInfo.y < 3.5 ? iF.z : iF.w);
  vec3 L = litBy(p, n, iG.y), base = aCol * own; vec3 V = normalize(cameraPosition - p); float rim = pow(1. - max(dot(n, V), 0.), 3.) * .3;
  vA = base * L + rim * (uMoon * .8 + uFlood * ringMask(p) * .5); vB = un(iG.z) * L; vPat = vec3(position.xy + normal.xz * .0 + vec2(atan(position.x, position.z) * .17, 0.), aInfo.z > .5 ? iG.x : 0.);
  vFog = smoothstep(uFogFar * .25, uFogFar, distance(cameraPosition, p)) * .85; vFogC = uFog;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`;
const FRAG = `
precision highp float; varying vec3 vA, vB; varying vec3 vPat; varying float vFog; varying vec3 vFogC;
vec3 tone(vec3 c){ c = max(c, 0.); float m = max(c.r, max(c.g, c.b)) + 1e-4, q = 1. - exp(-m * 1.35); return mix(c / m * q, vec3(q), .22 * q * q * smoothstep(.9, 2.2, m)); }
void main(){ vec3 c = vA;
  if (vPat.z > .5) { vec2 q = vPat.xy * (vPat.z < 1.5 ? 15. : vPat.z < 2.5 ? 11. : 9.); float m;
    if (vPat.z < 1.5) { vec2 f = fract(q + vec2(step(1., mod(q.y, 2.)) * .5, 0.)) - .5; m = smoothstep(.3, .24, length(f)) - smoothstep(.16, .1, length(f)); } // rings
    else if (vPat.z < 2.5) { vec2 f = abs(fract(q) - .5); m = smoothstep(.34, .29, f.x + f.y); } // diamonds
    else { float z = abs(fract(q.x) - .5) * .9; m = smoothstep(.3, .36, abs(fract(q.y + z) - .5) * 1.0); } // zigzag
    c = mix(c, vB, m); }
  gl_FragColor = vec4(mix(tone(c), vFogC, vFog), 1.); }`;

// ---------- movements ----------
// Each act writes twelve numbers: hipL hipR kneeL kneeR | armL armR (forward) outL outR | elbowL elbowR lean twist | nod, and a lift.
const sin = Math.sin, abs = Math.abs, max = Math.max;
const ACTS = {
  idle(o, t, s) { const b = sin(t * 1.5 + s); o.set([.02, -.02, .03, .03, .03 + b * .02, .03 - b * .02, .1, .1, .16, .16, .01 * b, sin(t * .4 + s) * .05, .02 * b, 0]); },
  walk(o, t) { const a = sin(t), c = Math.cos(t); o.set([a * .52, -a * .52, max(0, -c) * .95 + .06, max(0, c) * .95 + .06, -a * .5, a * .5, .09, .09, .36 - a * .14, .36 + a * .14, .05, a * .09, 0, abs(c) * .028 - .014]); },
  talk(o, t, s) { const a = sin(t * 2.6 + s), b = sin(t * 1.7 + s * 2); o.set([.02, -.02, .03, .03, .08, .62 + a * .22, .12, .2 + b * .1, .3, 1.15 + a * .3, .02, b * .1, a * .05, 0]); },
  point(o, t, s) { o.set([.05, -.06, .03, .05, .05, 1.52 + sin(t * 2 + s) * .03, .12, .12, .2, .08, -.03, -.12, -.06, 0]); },
  cheer(o, t, s) { const u = abs(sin(t * 4.6 + s)), w = sin(t * 4.6 + s); o.set([.05 * u, .05 * u, .12 * (1 - u), .12 * (1 - u), 2.75 + w * .14, 2.75 - w * .14, .22, .22, .32 - w * .2, .32 + w * .2, -.07, w * .06, -.16, u * .16]); },
  clap(o, t, s) { const u = abs(sin(t * 5 + s)); o.set([.02, -.02, .05, .05, .95, .95, -.16 - u * -.2, -.16 - u * -.2, 1.05, 1.05, .01, 0, .02, u * .012]); },
  wave(o, t, s) { const a = sin(t * 7 + s); o.set([.02, -.02, .03, .03, .04, 2.5, .1, .42 + a * .2, .18, .55 + a * .3, 0, .05, -.04, 0]); },
  flag(o, t, s) { const a = sin(t * 5 + s); o.set([.02, -.02, .04, .04, .04, 2.2 + a * .12, .1, .16 + a * .12, .18, .7 + a * .2, 0, 0, -.06, abs(a) * .012]); }, // waving a small paper flag
  dance(o, t, s) { const a = sin(t * 5.2 + s), b = Math.cos(t * 5.2 + s); o.set([max(0, a) * .75, max(0, -a) * .75, max(0, a) * 1.0 + .25, max(0, -a) * 1.0 + .25, .7 + a * .5, .7 - a * .5, .55, .55, 1.15, 1.15, .22, a * .22, sin(t * 10.4) * .09, abs(b) * .05 - .05]); },
  stomp(o, t, s) { const a = sin(t * 5.2 + s), h = max(0, a), g = max(0, -a); o.set([h * 1.15, g * 1.15, h * 1.25 + .2, g * 1.25 + .2, 1.7 + a * .5, 1.1 - a * .5, .5, .5, .8, .8, .28, a * .3, a * .12, abs(Math.cos(t * 5.2 + s)) * .09 - .05]); },
  spin(o, t, s) { const a = sin(t * 6 + s); o.set([.3 + a * .35, .3 - a * .35, .5, .5, 1.2, 1.2, 1.1 + a * .2, 1.1 - a * .2, .5, .5, .3, a * .5, 0, abs(a) * .08 - .06]); },
  drum(o, t, s) { const a = sin(t * 10.4 + s), b = sin(t * 10.4 + s + 2.4); o.set([.32, -.06, .2, .14, .78 + a * .3, .78 + b * .3, .02, .02, .95 - a * .25, .95 - b * .25, .24, a * .05, .1 + sin(t * 5.2) * .06, 0]); },
  stand(o, t, s) { o.set([0, 0, 0, 0, 0, 0, .03, .03, .04, .04, 0, 0, sin(t * .7 + s) * .01, 0]); }, // at attention
  salute(o) { o.set([0, 0, 0, 0, 0, 1.35, .03, .95, .04, 2.15, 0, 0, 0, 0]); },
  hush(o, t, s) { o.set([.02, -.02, .02, .02, .1, .1, -.06, -.06, .5, .5, 0, 0, -.1 + sin(t * .5 + s) * .02, 0]); }, // hands together, looking up
  laugh(o, t, s) { const a = abs(sin(t * 6 + s)); o.set([.02, -.02, .06, .06, .2, .3, .16, .16, .9, .9, -.1 + a * .07, 0, -.16 + a * .1, a * .012]); },
  sit(o, t, s) { o.set([1.5, 1.5, 1.5, 1.5, .45, .45, .05, .05, .9, .9, sin(t * .8 + s) * .02, 0, 0, -.42]); },
  sell(o, t, s) { const a = sin(t * 2 + s); o.set([.02, -.02, .03, .03, .5 + a * .2, .8 - a * .2, .1, .1, .9, .8, .1, a * .1, .08, 0]); },
};
const tmp = new Float32Array(14);

// ---------- everybody in a place ----------
// kinds: { man: {...what they wear} }. add() puts one person in; draw() sends the ones in view to the graphics chip, near ones in full detail.
function People(THREE, uniforms, kinds, { nearAt = 13, far = 90 } = {}) {
  const group = new THREE.Group(), mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms }), list = [], meshes = {}, FIELDS = ['iA', 'iB', 'iC', 'iD', 'iE', 'iF', 'iG'];
  const blobs = blobMesh(THREE, uniforms); group.add(blobs.mesh);
  function meshOf(kind, near) { const key = kind + (near ? '' : '-far'); if (meshes[key]) return meshes[key]; const g = person(THREE, kinds[kind], near), m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m); return (meshes[key] = { m, g, cap: 0, n: 0, a: {} }); }
  function room(e, n) { if (n <= e.cap) return; e.cap = Math.ceil(n * 1.4) + 4; for (const f of FIELDS) { const old = e.a[f], arr = new Float32Array(e.cap * 4); if (old) arr.set(old.array); const at = new THREE.InstancedBufferAttribute(arr, 4); at.setUsage(THREE.DynamicDrawUsage); e.a[f] = at; e.g.setAttribute(f, at); } }
  function add(o) {
    const p = Object.assign(o, Object.assign({ kind: 'man', x: 0, y: 0, z: 0, yaw: 0, act: 'idle', speed: 0, skin: '#5a3825', top: '#e8e2d2', bottom: '#3a3a44', accent: '#8a2f5a', print: '#f6c445', pattern: 0, tall: 1, warm: 0, look: 0, nod: 0, mouth: 0, phase: Math.random() * 6.28, show: true }, o));
    p.cur = new Float32Array(14); ACTS[p.act](p.cur, p.phase, p.phase); p.dye = () => { p.c = [pack(p.skin), pack(p.top), pack(p.bottom), pack(p.accent)]; p.pr = pack(p.print); }; p.dye(); p.step = p.phase; p.headYaw = 0; list.push(p); return p; }
  const view = new THREE.Vector3();
  // dt: seconds since the last picture. beat: how far into the music. cam: where the player looks from.
  function draw(dt, t, cam, limit = 400) {
    for (const k in meshes) meshes[k].n = 0; let shown = 0; blobs.n = 0;
    cam.getWorldDirection(view); const cx = cam.position.x, cz = cam.position.z, ease = 1 - Math.exp(-dt * 9), hl = Math.hypot(view.x, view.z) || 1, vx = view.x / hl, vz = view.z / hl, wide = Math.atan(Math.tan(cam.fov * .00873) * Math.max(1, cam.aspect)) + .12, cw = Math.cos(Math.min(1.5, wide));
    for (const p of list) {
      if (!p.show) continue; if (p.fine) { blobs.put(p.x, p.y, p.z, .27 * p.tall); continue; } /* drawn in detail by engine/three-d/fine.js */ const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
      const seen = d < 2.5 || (d < far && (dx * vx + dz * vz) / d > cw); if (!seen && !p.always) continue;
      if (shown >= limit && !p.always) continue;
      // the movement: old pose melts into the new one, so nobody ever snaps
      const moving = p.speed > .15; if (moving) { p.step += dt * (2.6 + p.speed * 2.35) / p.tall; ACTS.walk(tmp, p.step); if (p.hold) { ACTS[p.hold](tmp2, t, p.phase); tmp[5] = tmp2[5]; tmp[7] = tmp2[7]; tmp[9] = tmp2[9]; } } else ACTS[p.act](tmp, t, p.phase);
      const c = p.cur, e = p.fast ? 1 : ease; for (let i = 0; i < 14; i++) c[i] += (tmp[i] - c[i]) * e;
      p.headYaw += (Math.max(-1, Math.min(1, p.look)) - p.headYaw) * ease * .7;
      const near = d < (p.always ? 30 : nearAt), m = meshOf(p.kind, near); room(m, m.n + 1); const i = m.n++ * 4, a = m.a; shown++;
      const s = p.tall, w = (f, x, y, z, q) => { const r = a[f].array; r[i] = x; r[i + 1] = y; r[i + 2] = z; r[i + 3] = q; };
      w('iA', p.x, p.y + c[13] * s, p.z, p.yaw); w('iB', c[0], c[1], c[2], c[3]); w('iC', c[4], c[5], c[6], c[7]); w('iD', c[8], c[9], c[10], c[11]); w('iE', p.headYaw, c[12] + p.nod, p.mouth, s); w('iF', p.c[0], p.c[1], p.c[2], p.c[3]); w('iG', p.pattern, p.warm, p.pr, p.sad || 0);
      if (d < 40) blobs.put(p.x, p.y, p.z, .36 * s);
    }
    for (const k in meshes) { const e = meshes[k]; e.g.instanceCount = e.n; e.m.visible = e.n > 0; if (e.n) for (const f of FIELDS) { const at = e.a[f]; at.updateRange.count = e.n * 4; at.needsUpdate = true; } }
    blobs.flush(); return shown;
  }
  return { group, list, add, draw, mat, remove(p) { const i = list.indexOf(p); if (i >= 0) list.splice(i, 1); } };
}
const tmp2 = new Float32Array(14);

// A soft dark spot under every pair of feet, so nobody seems to float.
function blobMesh(THREE) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); g.setIndex([0, 2, 1, 0, 3, 2]); const CAP = 420, at = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iP', at);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'attribute vec4 iP; varying vec2 v; void main(){ v = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(iP.xyz + vec3(position.x * iP.w, .03, position.z * iP.w), 1.); }', fragmentShader: 'precision highp float; varying vec2 v; void main(){ float a = max(0., 1. - length(v)); gl_FragColor = vec4(0., 0., 0., a * .62); }' })); m.frustumCulled = false; m.renderOrder = 2;
  const o = { mesh: m, n: 0, put(x, y, z, r) { if (o.n >= CAP) return; const i = o.n++ * 4, a = at.array; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = r; }, flush() { g.instanceCount = o.n; at.needsUpdate = true; } }; return o;
}

Object.assign(LIZ, { WalkPeople: People, walkPerson: person, WALK_LIGHT: LIGHT, WALK_ACTS: ACTS });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
