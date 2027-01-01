// PICTURES: draws the whole game as simple moving pictures on a plain 2D canvas.
// This is what every phone sees first: no 3D chip needed and nothing to download. The story, the people and what they
// do come from the same scene files and the same director as the 3D street; only the drawing is different.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
const TAU = Math.PI * 2, OLD = 1980;
const lerp = (a, b, f) => a + (b - a) * f, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const box = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
function limb(g, c, w, ...p) { g.strokeStyle = c; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }

// ---------- people ----------
const LOOKS = {
  m1: { skin: '#5a3825', top: '#40648f', in: '#f3f1ea', leg: '#5f7f9f' }, m2: { skin: '#6b4329', top: '#3c443f', in: '#35a3a8', leg: '#6b5436', hair: 'afro' },
  m3: { skin: '#553321', top: '#37322f', in: '#f5f1e6', tie: '#8a2f5a', leg: '#37322f' }, m4: { skin: '#4d2f1f', top: '#ef7d00', in: '#ef7d00', leg: '#198a00', shorts: true, num: '10' },
  m5: { skin: '#4f3020', top: '#2358ad', in: '#f0f0e8', leg: '#2358ad', hat: 'helmet' }, m6: { skin: '#593724', top: '#8b877d', in: '#8b877d', leg: '#33343a', hat: 'hood' },
  f1: { skin: '#5c3926', top: '#25314f', in: '#f4f1e8', leg: '#25314f', f: 1, skirt: '#25314f', hair: 'bun' }, f2: { skin: '#6a432c', top: '#f4f4f0', in: '#f4f4f0', leg: '#262a33', f: 1, hat: 'cap', hair: 'bun' },
  f3: { skin: '#543322', top: '#c8472b', in: '#c8472b', leg: '#543322', f: 1, skirt: '#1f7a4a', wrap: '#e8a020', print: '#f6c445' }, f4: { skin: '#5f3b27', top: '#f6f8f7', in: '#bfe0ea', leg: '#5f3b27', f: 1, skirt: '#f6f8f7', hat: 'nurse', hair: 'bun' },
  v1: { skin: '#70482e', top: '#9a3fa6', in: '#9a3fa6', leg: '#3d4438', f: 1, hair: 'afro' }, v2: { skin: '#5d3a26', top: '#4a4034', in: '#efe9da', tie: '#b5382c', leg: '#4a4034' },
};
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16), f = v => Math.round(clamp(v * k, 0, 255)); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
// Pictures an artist sent with a 3D model (content/characters and content/props, "picture:"). Until one has loaded, or if it
// fails, a person is drawn the ordinary way and a thing is left out, so nobody ever sees a hole.
const ART = {};
function art(name, url) { if (typeof url !== 'string') { ART[name] = { im: url, ok: true }; return; } /* drawn here already: a pack's drawing */ if (ART[name]) return; const im = new Image(); ART[name] = { im, ok: false }; im.onload = () => { ART[name].ok = im.width > 0 && im.height > 0; }; im.src = url; }
function drawArt(g, name, x, y, h, { face = 1, lift = 0, shadow = .3 } = {}) {
  const a = ART[name]; if (!a || !a.ok) return false; const w = h * a.im.width / a.im.height;
  g.save(); g.translate(x, y); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 0, w * shadow, Math.min(h, w) * .07, 0, 0, TAU); g.fill();
  g.scale(face < 0 ? -1 : 1, 1); g.drawImage(a.im, -w / 2, -h - lift, w, h); g.restore(); return true;
}
// Draws one person standing at (x, y = feet), h pixels tall. pose: idle, walk, talk, cheer, sit, wave. t: seconds. face: 1 right, -1 left.
function person(g, id, x, y, h, { pose = 'idle', t = 0, face = 1, elder = false, holds = null, feel = 'glad' } = {}) {
  if (ART[id] && drawArt(g, id, x, y, h * 1.02, { face, lift: pose === 'cheer' ? Math.abs(Math.sin(t * 6)) * h * .05 : pose === 'walk' ? Math.abs(Math.sin(t * 7)) * h * .015 : 0 })) return;
  const L = LOOKS[id] || LOOKS.m1, u = h / 100, skin = L.skin, arm = L.shorts || id === 'f2' || id === 'f4' || id === 'v1' ? skin : L.top;
  const bob = pose === 'cheer' ? Math.abs(Math.sin(t * 6)) * 5 : pose === 'walk' ? Math.abs(Math.sin(t * 7)) * 1.6 : Math.sin(t * 2) * .5, sit = pose === 'sit' ? 20 : 0;
  g.save(); g.translate(x, y); g.fillStyle = 'rgba(0,0,0,.28)'; g.beginPath(); g.ellipse(0, 0, 17 * u, 4 * u, 0, 0, TAU); g.fill();
  g.scale(u * (face < 0 ? -1 : 1), u); g.translate(0, -bob + sit);
  const sw = pose === 'walk' ? Math.sin(t * 7) * 11 : 0, legC = L.shorts ? skin : L.leg;
  // legs
  if (sit) { box(g, '#6b4526', -12, -37, 20, 4); box(g, '#54351d', -10, -33, 3, 13); box(g, '#54351d', 3, -33, 3, 13); /* a stool to sit on */ limb(g, legC, 8, -4, -42, 9, -40, 10, -22); limb(g, shade(legC, .85), 8, 3, -42, 15, -39, 17, -22); box(g, '#1d1714', 7, -23, 8, 4); box(g, '#1d1714', 14, -23, 8, 4); }
  else { limb(g, shade(legC, .82), 8, 4, -46, 5 + sw * .5, -24, 5 + sw, -3 + bob); limb(g, legC, 8, -4, -46, -5 - sw * .5, -24, -5 - sw, -3 + bob); for (const s of [5 + sw, -5 - sw]) { g.fillStyle = '#1d1714'; rr(g, s - 4, -4 + bob, 12, 5, 2.4); g.fill(); } if (L.shorts) { limb(g, L.leg, 10, -4, -46, -5 - sw * .4, -33); limb(g, L.leg, 10, 4, -46, 5 + sw * .4, -33); } }
  if (L.skirt) { poly(g, L.skirt, -9, -52, 9, -52, 13 + sw * .2, -22 + sit * .2, -13 + sw * .2, -22 + sit * .2); if (L.print) for (let i = 0; i < 7; i++) disc(g, L.print, -8 + (i * 5.3) % 18, -46 + (i * 7) % 22, 1.7); }
  // arms: back one, then the body, then the front one
  const a = { idle: [[-12, -58, -12, -45], [12, -58, 13, -45]], walk: [[-12, -58, -10 + sw, -46], [12, -58, 12 - sw, -46]], sit: [[-12, -56, -3, -46], [12, -56, 14, -46]],
    talk: [[-12, -58, -11, -46], [13, -60, 22, -64 + Math.sin(t * 5) * 7]], wave: [[-12, -58, -12, -45], [15, -78, 20 + Math.sin(t * 9) * 5, -96]], cheer: [[-16, -84, -14 + Math.sin(t * 8) * 3, -101], [16, -84, 15 - Math.sin(t * 8) * 3, -101]] }[pose] || [[-12, -58, -12, -45], [12, -58, 13, -45]];
  limb(g, shade(arm === skin ? skin : arm, .8), 6.5, -8, -72, ...a[0]); disc(g, skin, a[0][2], a[0][3], 3.6);
  g.fillStyle = L.top; rr(g, -11, -77, 22, 34, 7); g.fill(); if (L.in !== L.top) poly(g, L.in, -3.5, -77, 4.5, -77, 1.5, -52, -.5, -52); if (L.tie) poly(g, L.tie, -.6, -75, 2, -75, 1.8, -58, .6, -55, -.6, -58);
  if (L.num) { g.save(); if (face < 0) g.scale(-1, 1); g.fillStyle = '#fff'; g.font = '800 12px sans-serif'; g.textAlign = 'center'; g.fillText(L.num, 0, -56); g.restore(); } if (L.print) for (let i = 0; i < 6; i++) disc(g, L.print, -7 + (i * 6) % 15, -72 + (i * 8) % 24, 1.6);
  limb(g, arm, 6.5, 8, -72, ...a[1]); disc(g, skin, a[1][2], a[1][3], 3.6);
  if (holds === 'paper') { box(g, '#f4efe0', a[1][2] - 3, a[1][3] - 9, 11, 13); for (let k = 0; k < 3; k++) box(g, '#8a8474', a[1][2] - 1, a[1][3] - 7 + k * 3.4, 7, 1); }
  if (holds === 'flag') { limb(g, '#6b4a2a', 1.4, a[1][2], a[1][3] + 2, a[1][2], a[1][3] - 20); flag(g, a[1][2], a[1][3] - 20, 14, t); }
  if (elder) limb(g, '#5b3a22', 2.4, 17, -46, 18, -1 + bob);
  // head
  limb(g, shade(skin, .88), 6, 0, -80, 0, -76); disc(g, skin, 0, -89, 9.2); disc(g, shade(skin, .9), -8.6, -88.5, 2);
  const hair = elder ? '#d9d6cf' : '#17110d';
  if (L.hair === 'afro') { g.fillStyle = hair; g.beginPath(); g.arc(-1, -92.5, 11.3, Math.PI * .93, TAU * 1.02); g.fill(); } else if (L.hat !== 'hood') { g.fillStyle = hair; g.beginPath(); g.arc(0, -90.5, 9.5, Math.PI * .98, TAU); g.fill(); } if (L.hair === 'bun') disc(g, hair, -6, -99, 4.4);
  if (L.wrap) { g.fillStyle = L.wrap; g.beginPath(); g.ellipse(-.6, -96, 10.4, 6.6, -.12, 0, TAU); g.fill(); disc(g, shade(L.wrap, .85), -7, -101, 3.8); }
  if (elder) { box(g, '#4a3a2b', -12, -96.5, 25, 2.6); g.fillStyle = '#5a4734'; rr(g, -8, -105, 16, 9.5, 4); g.fill(); g.fillStyle = hair; g.beginPath(); g.arc(3, -84.6, 4.6, 0, Math.PI); g.fill(); }
  if (L.hat === 'helmet') { g.fillStyle = '#f2f2ec'; g.beginPath(); g.arc(0, -92, 10.6, Math.PI, TAU); g.fill(); box(g, '#f2f2ec', -11, -92.6, 25, 2.4); } if (L.hat === 'cap') { box(g, '#f4f4f0', -9, -102, 18, 7); box(g, '#1c2230', -9, -96.5, 21, 3); } if (L.hat === 'nurse') { g.fillStyle = '#fff'; rr(g, -7, -103, 14, 6, 2); g.fill(); box(g, '#2b7fa8', -7, -99, 14, 1.4); }
  if (L.hat === 'hood') { g.strokeStyle = L.top; g.lineWidth = 4.4; g.beginPath(); g.arc(-.6, -89, 9.6, Math.PI * .62, TAU * 1.02); g.stroke(); }
  // face: eyes toward where they look, and a mouth that fits the moment: a smile, a straight line on a hard day, turned down in mourning
  disc(g, '#fff', 2.2, -90, 1.8); disc(g, '#fff', 6.6, -90, 1.6); disc(g, '#120c08', 2.9, -90, 1); disc(g, '#120c08', 7.1, -90, .9);
  if (pose === 'talk') { const o = 1 + Math.abs(Math.sin(t * 8)) * 2; g.fillStyle = '#3a1210'; g.beginPath(); g.ellipse(4.6, -84, 2.5, o, 0, 0, TAU); g.fill(); } else if (feel !== 'glad' && pose !== 'cheer') { g.strokeStyle = '#2a1510'; g.lineWidth = 1.2; g.beginPath(); if (feel === 'sad') g.arc(4.5, -81.4, 2.5, Math.PI * 1.18, Math.PI * 1.82); else { g.moveTo(2.6, -83.4); g.lineTo(6.6, -83.4); } g.stroke(); } else { g.strokeStyle = pose === 'cheer' ? '#fff' : '#2a1510'; g.lineWidth = pose === 'cheer' ? 2 : 1.1; g.beginPath(); g.arc(4.4, -86, 2.8, .25, Math.PI * .8); g.stroke(); }
  g.restore();
}
function flag(g, x, y, w, t = 0) { // Zambia's flag, with a little wind in it
  const h = w * .66; g.save(); g.translate(x, y); g.transform(1, Math.sin(t * 3) * .06, 0, 1, 0, 0); box(g, '#198a00', 0, 0, w, h); ['#de2010', '#000', '#ef7d00'].forEach((c, i) => box(g, c, w * (.64 + i * .12), h * .4, w * .121, h * .6));
  g.strokeStyle = '#ef7d00'; g.lineWidth = Math.max(.8, w * .05); g.beginPath(); g.moveTo(w * .65, h * .2); g.quadraticCurveTo(w * .75, h * .08, w * .81, h * .24); g.quadraticCurveTo(w * .88, h * .08, w * .97, h * .2); g.stroke(); g.restore();
}

// ---------- places ----------
// b(...) helpers draw at the horizon line: x from the centre of the picture, in units of U (one person is about 1 unit tall).
function windows(g, x, y, w, h, cols, rows, lit, glass = '#33474e') { const cw = w / cols, rh = h / rows; for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const on = lit && (c * 7 + r * 5) % 3 !== 0; box(g, on ? '#ffd98a' : glass, x + c * cw + cw * .2, y + r * rh + rh * .24, cw * .6, rh * .5); } }
function sign(g, text, x, y, w, h, bg, fg) { box(g, bg, x - w / 2, y, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * .68; g.font = `800 ${s}px sans-serif`; const m = g.measureText(text).width; if (m > w * .92) { s *= w * .92 / m; g.font = `800 ${s}px sans-serif`; } g.fillText(text, x, y + h * .54); g.textBaseline = 'alphabetic'; }
function oldShop(g, U, x, y, w, name, lit, wall = '#e6d6b4') { // low, whitewashed, iron roof, wooden door, small panes
  const h = U * 1.5; box(g, wall, x - w / 2, y - h, w, h); box(g, '#a4532d', x - w / 2, y - h * .14, w, h * .14); poly(g, '#8a5640', x - w / 2 - U * .15, y - h * .94, x + w / 2 + U * .15, y - h * .94, x + w / 2 - U * .3, y - h * 1.42, x - w / 2 + U * .3, y - h * 1.42);
  g.strokeStyle = 'rgba(0,0,0,.14)'; g.lineWidth = 1; for (let i = 1; i < 12; i++) { const f = i / 12; g.beginPath(); g.moveTo(lerp(x - w / 2, x + w / 2, f), y - h * .94); g.lineTo(lerp(x - w / 2 + U * .3, x + w / 2 - U * .3, f), y - h * 1.42); g.stroke(); }
  box(g, '#5b3a22', x - U * .24, y - h * .72, U * .48, h * .72); for (const s of [-1, 1]) { const wx = x + s * w * .3; box(g, '#f7f1e0', wx - U * .28, y - h * .68, U * .56, U * .5); box(g, lit ? '#ffcf78' : '#3b4b4d', wx - U * .23, y - h * .68 + U * .05, U * .46, U * .4); box(g, '#f7f1e0', wx - 1.5, y - h * .68, 3, U * .5); box(g, '#f7f1e0', wx - U * .28, y - h * .68 + U * .23, U * .56, 3); }
  if (name) { g.fillStyle = '#5b2f1c'; g.textAlign = 'center'; g.font = `800 ${U * .2}px sans-serif`; g.fillText(name, x, y - h * .78); } for (const s of [-.5, -.17, .17, .5]) box(g, '#6b4a2a', x + s * w - 2, y - h * .8, 4, h * .9);
}
function block(g, U, x, y, w, h, wall, cols, rows, lit, name, bg) { box(g, wall, x - w / 2, y - h, w, h); box(g, 'rgba(0,0,0,.12)', x + w * .32, y - h, w * .18, h); windows(g, x - w / 2, y - h, w, h * .82, cols, rows, lit); box(g, '#2c3134', x - U * .35, y - U * .95, U * .7, U * .95); if (name) sign(g, name, x, y - h * .2 - U * .42, Math.min(w * .9, U * 3.4), U * .36, bg || '#1f4f8a', '#fff'); }
function house(g, U, x, y, w, wall, roof, lit) { const h = U * 1.05; box(g, wall, x - w / 2, y - h, w, h); poly(g, roof, x - w / 2 - U * .14, y - h, x + w / 2 + U * .14, y - h, x + w * .22, y - h - U * .6, x - w * .22, y - h - U * .6); box(g, '#5b3a22', x - U * .18, y - U * .72, U * .36, U * .72); for (const s of [-1, 1]) box(g, lit ? '#ffcf78' : '#3b4b4d', x + s * w * .3 - U * .16, y - U * .72, U * .32, U * .3); }
function tree(g, U, x, y, s = 1, c = '#3f6b2d') { limb(g, '#5a3c25', U * .1 * s, x, y, x + U * .04, y - U * 1.1 * s); for (const [dx, dy, r] of [[-.45, -1.3, .42], [.42, -1.35, .44], [0, -1.62, .5]]) disc(g, c, x + dx * U * s, y + dy * U * s, r * U * s); }
function bus(g, U, x, y, s = 1, c = '#e9ecee', stripe = '#1f62b5') { g.save(); g.translate(x, y); g.scale(U * s, U * s); g.fillStyle = c; rr(g, -1.05, -1.12, 2.1, .95, .16); g.fill(); box(g, stripe, -1.05, -.56, 2.1, .13); for (let i = 0; i < 4; i++) box(g, '#2b3d46', -.93 + i * .48, -1, .38, .34); for (const w of [-.62, .62]) { disc(g, '#15171a', w, -.14, .17); disc(g, '#8a8f94', w, -.14, .07); } g.restore(); }
function countryBus(g, U, x, y) { g.save(); g.translate(x, y); g.scale(U, U); g.fillStyle = '#cdbb8b'; rr(g, -1.2, -1.32, 2, 1.1, .1); g.fill(); g.fillStyle = '#7a2f22'; rr(g, .7, -.78, .62, .56, .12); g.fill(); box(g, '#7a2f22', -1.2, -.62, 2, .24); for (let i = 0; i < 4; i++) box(g, '#33444a', -1.08 + i * .46, -1.18, .34, .36); box(g, '#8a6a42', -.9, -1.56, .5, .24); box(g, '#4a6a8a', -.3, -1.5, .4, .18); for (const w of [-.75, .85]) { disc(g, '#15171a', w, -.17, .2); disc(g, '#9a9a90', w, -.17, .08); } g.restore(); }
function stall(g, U, x, y, c) { for (const s of [-1, 1]) limb(g, '#6b4a2a', U * .05, x + s * U * .62, y, x + s * U * .62, y - U * 1.35); poly(g, c, x - U * .8, y - U * 1.25, x + U * .8, y - U * 1.25, x + U * .62, y - U * 1.6, x - U * .62, y - U * 1.6); box(g, '#8a5a34', x - U * .68, y - U * .62, U * 1.36, U * .62); for (let i = 0; i < 8; i++) disc(g, ['#d8321c', '#f0b024', '#4f9a3c', '#d8321c'][i % 4], x - U * .54 + i * U * .155, y - U * .68, U * .085); }
function train(g, U, x, y) { for (let i = 0; i < 4; i++) { const cx = x - i * U * 2.5; g.fillStyle = i ? '#3c5266' : '#2f6a42'; rr(g, cx - U * 1.16, y - U * 1.4, U * 2.32, U * 1.2, U * .12); g.fill(); box(g, '#ead9a0', cx - U * 1.16, y - U * .74, U * 2.32, U * .14); for (let k = 0; k < 4; k++) box(g, '#223038', cx - U + k * U * .54, y - U * 1.24, U * .36, U * .32); for (const w of [-.7, .7]) disc(g, '#15171a', cx + w * U, y - U * .16, U * .17); } }
function room(g, w, h, hy, U, year, t) { // inside the family home
  const early = year < 2000; box(g, '#5f4a30', 0, 0, w, hy); const gl = g.createRadialGradient(w * .5, hy * .62, 10, w * .5, hy * .62, Math.max(w, hy) * .75); gl.addColorStop(0, '#e6c48a'); gl.addColorStop(.6, '#9c7748'); gl.addColorStop(1, '#3d2c1c'); g.fillStyle = gl; g.fillRect(0, 0, w, hy);
  box(g, '#6f4229', 0, hy - U * .34, w, U * .34); box(g, '#7d2f20', 0, hy, w, h - hy); for (let i = 0; i < 9; i++) box(g, 'rgba(0,0,0,.08)', 0, hy + (h - hy) * (i / 9) ** 1.5, w, 1.5);
  const cx = w / 2, dx = cx - Math.min(w * .36, U * 2.3), wx = cx + Math.min(w * .3, U * 1.9); box(g, '#3f2817', dx - U * .44, hy - U * 1.72, U * .88, U * 1.72); box(g, '#6b4528', dx - U * .37, hy - U * 1.65, U * .74, U * 1.65); disc(g, '#d8b25a', dx + U * .24, hy - U * .8, U * .05);
  box(g, '#3f2817', wx - U * .5, hy - U * 1.6, U, U * .8); box(g, '#0e1830', wx - U * .43, hy - U * 1.53, U * .86, U * .66); for (let i = 0; i < 6; i++) disc(g, '#fff', wx - U * .36 + (i * 37 % 70) / 100 * U, hy - U * (1.45 - (i * 23 % 50) / 100), 1); box(g, '#3f2817', wx - 2, hy - U * 1.53, 4, U * .66); for (const s of [-1, 1]) poly(g, '#b4532a', wx + s * U * .5, hy - U * 1.66, wx + s * U * .22, hy - U * 1.66, wx + s * U * .46, hy - U * .78, wx + s * U * .6, hy - U * .78);
  box(g, '#4f321b', cx - U * .55, hy - U * 1.3, U * 1.1, U * .07); // a shelf with the radio, or the family photo
  if (early) { disc(g, '#2f5f8f', cx, hy - U * 1.52, U * .21); disc(g, '#dfe6e2', cx, hy - U * 1.52, U * .11); box(g, '#1a2a3a', cx - 1, hy - U * 1.61, 2, U * .1); } else { box(g, '#22272b', cx - U * .36, hy - U * 1.74, U * .72, U * .43); box(g, '#3a4650', cx - U * .32, hy - U * 1.7, U * .64, U * .35); }
  const ty = hy + U * .1, lx = cx + U * .05; box(g, '#6b4526', cx - U * .8, ty - U * .5, U * 1.6, U * .1); for (const s of [-1, 1]) box(g, '#4f321b', cx + s * U * .68 - U * .04, ty - U * .42, U * .08, U * .44); box(g, '#e9e9e2', cx - U * .5, ty - U * .62, U * .11, U * .12); box(g, '#3a6aa0', cx + U * .42, ty - U * .62, U * .11, U * .12);
  const fl = 1 + Math.sin(t * 9) * .05; const lg = g.createRadialGradient(lx, ty - U * .74, 1, lx, ty - U * .74, U * 1.3 * fl); lg.addColorStop(0, early ? 'rgba(255,214,130,.85)' : 'rgba(235,244,255,.7)'); lg.addColorStop(1, 'rgba(255,200,110,0)'); g.fillStyle = lg; g.fillRect(lx - U * 1.5, ty - U * 2.2, U * 3, U * 3); box(g, '#8a7a3a', lx - U * .08, ty - U * .62, U * .16, U * .12); g.fillStyle = '#ffe3a0'; g.beginPath(); g.ellipse(lx, ty - U * .74, U * .07, U * .13 * fl, 0, 0, TAU); g.fill();
}
const PLACE_ART = {
  home(g, U, c, y, o) { house(g, U, c - U * 2.1, y, U * 1.9, '#d9b98a', '#7c4434', o.night); house(g, U, c + U * .3, y, U * 2.1, '#e7dabb', '#8a8d8a', o.night); house(g, U, c + U * 2.7, y, U * 1.8, '#c9a37a', '#6e4434', o.night); tree(g, U, c - U * .85, y, 1); },
  market(g, U, c, y, o) { ['#c0392b', '#2f8a4a', '#e0a020', '#1f62b5', '#c0392b', '#2f8a4a'].forEach((k, i) => stall(g, U, c + (i - 2.5) * U * 1.7, y + (i % 2) * U * .1, k)); for (let i = 0; i < 5; i++) { box(g, '#f2ead2', c - U * 1.2 + i * U * .3, y - U * .36 - (i % 2) * U * .26, U * .27, U * .36); box(g, '#d8321c', c - U * 1.2 + i * U * .3, y - U * .22 - (i % 2) * U * .26, U * .27, U * .07); } },
  rank(g, U, c, y, o) { if (o.old) { oldShop(g, U, c - U * 2, y, U * 3, 'GENERAL DEALER', o.night); countryBus(g, U * 1.25, c + U * 1.2, y + U * .12); } else { block(g, U, c - U * 2.3, y, U * 2.5, U * 2.2, '#cfc4ae', 4, 3, o.night); ['#1f62b5', '#198a00', '#c0392b'].forEach((k, i) => bus(g, U * 1.12, c + (i - .7) * U * 2.2, y + U * (.1 + .07 * i), 1, '#eef0ee', k)); } },
  bank(g, U, c, y, o) { if (o.old) { oldShop(g, U, c - U * 2.5, y, U * 2.5, 'TAILOR', o.night, '#d9dccb'); oldShop(g, U, c + U * .3, y, U * 2.9, 'BANK', o.night, '#efe6cf'); oldShop(g, U, c + U * 3.2, y, U * 2.5, 'BAKERY', o.night, '#e8d3c2'); } else { block(g, U, c - U * 2.4, y, U * 2.1, U * 3.4, '#b9b2a2', 4, 6, o.night); block(g, U, c + U * .3, y, U * 2.7, U * 2.4, '#e2d8c2', 5, 3, o.night, 'BANK'); block(g, U, c + U * 3, y, U * 2, U * 4, '#8fa0a8', 4, 7, o.night); } },
  unza(g, U, c, y, o) { box(g, '#d8cfbd', c - U * 3, y - U * 1.9, U * 6, U * 1.9); for (let r = 0; r < 3; r++) { box(g, '#8f8877', c - U * 3, y - U * 1.9 + r * U * .62, U * 6, U * .1); } windows(g, c - U * 3, y - U * 1.84, U * 6, U * 1.4, 14, 2, o.night); sign(g, 'UNIVERSITY OF ZAMBIA', c, y - U * 2.24, U * 3.4, U * .34, '#1d5a2a', '#fff'); tree(g, U, c - U * 3.4, y, 1.2); tree(g, U, c + U * 3.4, y, 1.1); },
  hospital(g, U, c, y, o) { block(g, U, c, y, U * 4.6, U * 2, '#eef1ee', 8, 3, o.night); /* a plain H: the red cross is a protected emblem in Zambia */ for (const d of [-.26, .12]) box(g, '#1f6f4a', c + U * d, y - U * 2.72, U * .14, U * .6); box(g, '#1f6f4a', c - U * .2, y - U * 2.49, U * .4, U * .14); },
  mall(g, U, c, y, o) { if (o.old) { oldShop(g, U, c - U * 1.6, y, U * 2.8, 'GENERAL DEALER', o.night); oldShop(g, U, c + U * 1.6, y, U * 2.6, 'TAILOR', o.night, '#d9dccb'); } else { box(g, '#e6e2d8', c - U * 3, y - U * 1.8, U * 6, U * 1.8); box(g, o.night ? '#ffe2a0' : '#6fa3b5', c - U * 2.7, y - U * 1.1, U * 5.4, U * 1.1); for (let i = 1; i < 8; i++) box(g, '#e6e2d8', c - U * 2.7 + i * U * .675, y - U * 1.1, 3, U * 1.1); sign(g, 'SHOPPING MALL', c, y - U * 1.68, U * 3.2, U * .42, '#c0392b', '#fff'); } },
  ground(g, U, c, y, o) { const w = U * 4.2; for (let r = 0; r < 5; r++) { box(g, r % 2 ? '#8b8f8a' : '#a5a9a2', c - w, y - U * (.34 + r * .32), w * 2, U * .34); for (let i = 0; i < 46; i++) { const k = (i * 13 + r * 7) % 9; disc(g, ['#3a2418', '#4a2e1e', '#57351f'][k % 3], c - w + (i + .5) * w / 23, y - U * (.46 + r * .32) - (o.cheer ? Math.abs(Math.sin(o.t * 5 + i)) * U * .07 : 0), U * .075); box(g, ['#d8321c', '#198a00', '#ef7d00', '#f2ead2', '#1f62b5'][k % 5], c - w + (i + .5) * w / 23 - U * .07, y - U * (.39 + r * .32) - (o.cheer ? Math.abs(Math.sin(o.t * 5 + i)) * U * .07 : 0), U * .14, U * .13); } } },
  church(g, U, c, y, o) { box(g, '#efe7d6', c - U * 1.3, y - U * 1.5, U * 2.6, U * 1.5); poly(g, '#8a3b2a', c - U * 1.5, y - U * 1.5, c + U * 1.5, y - U * 1.5, c, y - U * 2.6); box(g, '#5b3a22', c - U * .3, y - U * .9, U * .6, U * .9); box(g, '#5b3a22', c - U * .04, y - U * 3.1, U * .08, U * .55); box(g, '#5b3a22', c - U * .18, y - U * 2.95, U * .36, U * .08); for (const s of [-1, 1]) { box(g, o.night ? '#ffd98a' : '#5b87a0', c + s * U * .85 - U * .14, y - U * 1.1, U * .28, U * .6); tree(g, U, c + s * U * 2.5, y, 1.1); } },
  civic(g, U, c, y, o) { if (o.old) { box(g, '#e9dfc8', c - U * 2.6, y - U * 1.7, U * 5.2, U * 1.7); for (let i = 0; i < 9; i++) box(g, '#fbf6e8', c - U * 2.4 + i * U * .6, y - U * 1.5, U * .12, U * 1.5); box(g, '#8f5a44', c - U * 2.8, y - U * 1.95, U * 5.6, U * .28); sign(g, 'CIVIC CENTRE', c, y - U * 2.3, U * 2.6, U * .34, '#e9dfc8', '#5b2f1c'); } else block(g, U, c, y, U * 4.4, U * 3, '#d5d0c2', 9, 5, o.night, 'CIVIC CENTRE', '#1d5a2a'); limb(g, '#cfd3d2', U * .05, c - U * 3, y, c - U * 3, y - U * 2.6); flag(g, c - U * 3, y - U * 2.6, U * .8, o.t); },
  library(g, U, c, y, o) { if (o.old) oldShop(g, U, c, y, U * 3.6, 'LIBRARY', o.night); else block(g, U, c, y, U * 3.6, U * 2, '#d9c7a3', 6, 3, o.night, 'LIBRARY'); tree(g, U, c - U * 2.6, y, 1.1); },
  airport(g, U, c, y, o) { box(g, '#dfe4e4', c - U * 3, y - U * 1.1, U * 6, U * 1.1); windows(g, c - U * 3, y - U * 1, U * 6, U * .8, 12, 1, o.night); box(g, '#c6cccc', c + U * 1.9, y - U * 2.4, U * .5, U * 1.4); box(g, '#31505c', c + U * 1.7, y - U * 2.7, U * .9, U * .36); },
  music(g, U, c, y, o) { oldShop(g, U, c - U * .6, y, U * 3.6, o.old ? 'TEA ROOM' : 'NSHIMA & MUSIC', o.night, '#e0c49a'); const k = ['#ffd54a', '#e8452c', '#4fb04a', '#4a90e8']; for (let i = 0; i < 12; i++) disc(g, k[(i + (o.t * 2 | 0)) % 4], c - U * 3 + i * U * .55, y - U * (2.35 - Math.sin(i / 11 * Math.PI) * .3), U * .055); if (o.year >= 1961) { const tv = Math.min(c + U * 1.7, c * 2 - U * 1.58); /* the whole TV stays on a narrow screen */ box(g, '#171a1d', tv, y - U * 1.9, U * 1.5, U * .95); box(g, '#2f8a4a', tv + U * .07, y - U * 1.83, U * 1.36, U * .8); disc(g, '#fff', tv + U * (.75 + Math.sin(o.t * 1.7) * .5), y - U * (1.42 + Math.cos(o.t * 2.3) * .2), U * .05); box(g, '#5b3a22', tv + U * .65, y - U * .95, U * .2, U * .95); } },
  techhub(g, U, c, y, o) { block(g, U, c, y, U * 3.4, U * 2.6, '#c7d0d4', 6, 5, o.night, 'TECH HUB', '#ef7d00'); },
  farm(g, U, c, y, o) { const dry = o.year === 2024; house(g, U, c + U * 2, y, U * 1.7, '#c9a37a', '#8a7a4a', o.night); for (let i = 0; i < 22; i++) { const x = c - U * 3.4 + i * U * .2; limb(g, dry ? '#a58a4a' : '#4f8a34', U * .04, x, y + U * .1, x + Math.sin(o.t + i) * U * .03, y - U * (dry ? .6 : 1)); limb(g, dry ? '#b59a58' : '#6aa845', U * .035, x, y - U * .5, x + U * .16, y - U * .7); } },
  school(g, U, c, y, o) { box(g, '#e3d2ae', c - U * 2.8, y - U * 1.2, U * 5.6, U * 1.2); box(g, '#3d6d8f', c - U * 2.8, y - U * .4, U * 5.6, U * .4); poly(g, '#8a8d8a', c - U * 3, y - U * 1.2, c + U * 3, y - U * 1.2, c + U * 2.7, y - U * 1.66, c - U * 2.7, y - U * 1.66); windows(g, c - U * 2.7, y - U * 1.12, U * 5.4, U * .8, 9, 1, o.night); sign(g, 'SCHOOL', c, y - U * 2.05, U * 1.6, U * .34, '#f2ead2', '#3a2a1a'); tree(g, U, c - U * 3.4, y, 1.2); },
  kapiri(g, U, c, y, o) { box(g, '#efe7d6', c - U * .2, y - U * 1.7, U * 3.6, U * 1.7); box(g, '#a3532d', c - U * .4, y - U * 1.95, U * 4, U * .28); sign(g, 'KAPIRI MPOSHI', c + U * 1.6, y - U * 1.55, U * 2.5, U * .38, '#f3ead2', '#1d2a22'); box(g, '#b8ae9c', c - U * 6, y - U * .04, U * 12, U * .16); const come = Math.min(1, o.age / 5), e = 1 - (1 - come) ** 3; train(g, U * 1.15, c - U * 1.4 - (1 - e) * U * 9, y + U * .26); },
};

// ---------- the whole picture ----------
// o: { w, h (canvas), vw, vh (the free part above or beside the words), place, year, hour, out (power cut), t, age (seconds in this scene),
//      people: [{ look, x, d, pose, face, elder, holds, talk }], flag: null or 0..1, stage, drums: 0..1, radio, fireworks, cheer }
function picture(g, o) {
  const { w, h, vw, vh, t } = o, hr = o.hour, day = clamp((hr < 12 ? hr - 5.3 : 19 - hr) / 1.6), night = day < .35, hy = vh * .6, U = Math.min(vh * .3, vw * .27), c = vw / 2, old = o.year < OLD;
  if (o.place === 'homeroom') room(g, w, h, hy, U * 1.15, o.year, t);
  else {
    const mix = (a, b, f) => { const p = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], f))).join(',')})`; };
    const dusk = 1 - Math.abs(day - .45) * 2.2, sky = g.createLinearGradient(0, 0, 0, hy); sky.addColorStop(0, mix('#0a1230', '#4aa3d8', day)); sky.addColorStop(1, dusk > 0 ? mix(day < .5 ? '#2a3566' : '#bfe3f0', '#f6a04a', clamp(dusk)) : mix('#22305e', '#cfeaf3', day)); g.fillStyle = sky; g.fillRect(0, 0, w, hy + 2);
    if (night) { for (let i = 0; i < 46; i++) { g.globalAlpha = .35 + .5 * Math.abs(Math.sin(t * .7 + i)); disc(g, '#fff', (i * 197 % 1000) / 1000 * w, (i * 131 % 1000) / 1000 * hy * .7, 1 + i % 2 * .5); } g.globalAlpha = 1; disc(g, '#f4ecd0', w * .82, hy * .2, U * .2); } else { disc(g, 'rgba(255,236,170,.35)', w * .78, hy * lerp(.75, .2, day), U * .45); disc(g, '#ffe9a0', w * .78, hy * lerp(.75, .2, day), U * .26); for (let i = 0; i < 3; i++) { const x = ((i * .37 + t * .004) % 1.3 - .15) * w; g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.ellipse(x, hy * (.18 + i * .12), U * .6, U * .12, 0, 0, TAU); g.ellipse(x + U * .25, hy * (.15 + i * .12), U * .34, U * .14, 0, 0, TAU); g.fill(); } }
    if (o.fireworks) fireworks(g, w, hy, U, t);
    g.fillStyle = mix('#151d1c', '#6f9a5a', day); g.beginPath(); g.moveTo(0, hy); for (let i = 0; i <= 12; i++) g.lineTo(i / 12 * w, hy - U * (.25 + .22 * Math.sin(i * 1.7 + 1))); g.lineTo(w, hy); g.fill(); // trees and hills far off
    const gr = g.createLinearGradient(0, hy, 0, h), pitch = o.place === 'ground'; gr.addColorStop(0, mix(pitch ? '#1e3a1c' : '#3d2418', pitch ? '#5aa544' : '#b56a3c', clamp(day + .15))); gr.addColorStop(1, mix(pitch ? '#14260f' : '#24140d', pitch ? '#3c7a2e' : '#8a4a28', clamp(day + .1))); g.fillStyle = gr; g.fillRect(0, hy, w, h - hy);
    const lit = night && !o.out; (PLACE_ART[o.place] || PLACE_ART.home)(g, U, c, hy, { night: lit, old, year: o.year, t, age: o.age || 9, cheer: o.cheer });
    if (night) { g.fillStyle = o.out ? 'rgba(4,8,22,.5)' : 'rgba(8,14,40,.2)'; g.fillRect(0, 0, w, hy + U * .05); const gl = g.createRadialGradient(c, hy + U, U * .2, c, hy + U, U * 3.4); gl.addColorStop(0, 'rgba(255,196,110,.34)'); gl.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = gl; g.fillRect(0, hy - U * 2, w, h); }
  }
  if (o.stage) { const sx = c + U * 1.7, sy = hy + U * .1; box(g, '#8a5a34', sx - U * 1.1, sy - U * .4, U * 2.2, U * .5); box(g, '#6b4526', sx - U * 1.1, sy - U * .02, U * 2.2, U * .12); ['m3', 'f1', 'm3'].forEach((k, i) => person(g, k, sx + (i - 1) * U * .55, sy - U * .38, U * .62, { pose: i === 1 ? 'talk' : 'idle', t: t + i, face: -1 })); }
  if (o.flag != null) { const fx = c - U * 1.55, fy = hy + U * .16; limb(g, '#dfe2e0', U * .05, fx, fy, fx, fy - U * 2.5); flag(g, fx, fy - U * lerp(.55, 2.48, o.flag), U * .95, t); }
  // people: the far ones first. Everyone is drawn inside the free part of the screen, whatever its shape.
  const H = Math.min(vh * .47, vw * .44), span = o.span || 4, k = Math.min(H / 1.6, vw / (span + 1.5));
  for (const p of [...o.people, ...(o.things || [])].sort((a, b) => b.d - a.d)) {
    const f = clamp((p.d + 1.2) / 9) ** .75, s = lerp(1, .42, f), y = lerp(vh * .955, hy + U * .12, f), x = c + p.x * k * lerp(1, .8, f); if (x < -H || x > w + H) continue;
    if (p.thing) { drawArt(g, p.thing, x, y, H * s * p.tall / 1.72, { shadow: .46 }); continue; } // a thing an artist made, at its true size beside the people
    person(g, p.look, x, y, H * s, { pose: p.pose, t: t + p.x * 1.7, face: p.face, elder: p.elder, holds: p.holds, feel: o.feel });
    if (p.talk) { const bx = clamp(x + H * .13, H * .28, vw - H * .28), by = Math.max(H * .17, y - H * s * 1.24); g.fillStyle = '#fff'; rr(g, bx - H * .17, by - H * .1, H * .34, H * .18, H * .08); g.fill(); poly(g, '#fff', bx - H * .08, by + H * .06, bx + H * .02, by + H * .06, bx - H * .13, by + H * .15); for (let i = 0; i < 3; i++) disc(g, '#1c2a22', bx + (i - 1) * H * .08, by - H * .01 - Math.max(0, Math.sin(t * 6 - i)) * H * .025, H * .021); }
  }
  if (o.drums != null) for (let i = 0; i < 3; i++) { const x = c + U * (1 + i * .5), y = vh * .93, b = o.drums > 0 ? Math.abs(Math.sin(t * 9 + i)) * U * .05 : 0; poly(g, i % 2 ? '#6b3e1e' : '#8a5a34', x - U * .2, y - U * .5 - b, x + U * .2, y - U * .5 - b, x + U * .14, y, x - U * .14, y); g.fillStyle = '#ead9b4'; g.beginPath(); g.ellipse(x, y - U * .5 - b, U * .2, U * .06, 0, 0, TAU); g.fill(); }
  if (o.radio) { const x = c - U * 1.2, y = vh * .9; box(g, '#6b4a2a', x - U * .3, y - U * .4, U * .6, U * .4); box(g, '#3a2a1a', x - U * .2, y - U * .62, U * .4, U * .22); disc(g, '#c9a25a', x - U * .08, y - U * .51, U * .07); for (let i = 1; i < 4; i++) { g.strokeStyle = `rgba(255,220,140,${.7 - i * .18})`; g.lineWidth = 2; g.beginPath(); g.arc(x + U * .1, y - U * .62, U * (.12 * i + (t % 1) * .1), -1.2, .2); g.stroke(); } }
}
function fireworks(g, w, hy, U, t) { const C = ['#ffd54a', '#ff6a3c', '#5ee06a', '#ff5a7a', '#8ac6ff']; for (let k = 0; k < 4; k++) { const T = t * .45 + k * .27, n = Math.floor(T), f = T - n, x = ((n * 53 + k * 31) % 90 + 5) / 100 * w, y = hy * (.12 + ((n * 29 + k * 17) % 40) / 100), r = U * 1.1 * Math.sqrt(f); g.globalAlpha = (1 - f) ** 1.2; for (let i = 0; i < 20; i++) { const a = i / 20 * TAU; disc(g, C[(n + k + (i % 2)) % 5], x + Math.cos(a) * r, y + Math.sin(a) * r + f * f * U * .35, Math.max(1, U * .035)); } } g.globalAlpha = 1; }

// A small ready picture of each look, for the "Who are you?" tiles: drawn once, at once, with no download.
const tiles = {};
function tile(id) { if (tiles[id]) return tiles[id]; const c = document.createElement('canvas'); c.width = 150; c.height = 190; const g = c.getContext('2d'), b = g.createLinearGradient(0, 0, 0, 190); b.addColorStop(0, '#f2c46a'); b.addColorStop(1, '#c9683a'); g.fillStyle = b; g.fillRect(0, 0, 150, 190); person(g, id, 72, 272, 250, { t: .4 }); return (tiles[id] = c.toDataURL('image/png')); }

LIZ.Pictures = { person, picture, tile, art, LOOKS, PLACE_ART, PLACES: Object.keys(PLACE_ART) };
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
