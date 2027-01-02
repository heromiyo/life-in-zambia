// Plays whole devices through the 3D switch (engine/three-d/fit.js) and checks that each one ends where it should. node tools/test-fit.js
'use strict';
const { Fit, FIT_RULES: R } = require('../play/engine/three-d/fit.js');
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.error('  NO ' + m); } else if (process.argv[2] === '-v') console.log('  ok ' + m); };
const DAY = 864e5;
// cost: ms the chip needs for one picture at each level. The screen refreshes every hz ms; we draw every picture that is 30 ms after the last.
function play(name, { cost, hz = 16.67, secs = 90, hiccup = 0, noise = .08, at = () => {}, ...o }) {
  let s = 7; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647; const t0 = o.now || 1e12, f = Fit({ env: { webgl: true }, now: t0, ...o }), seen = []; let t = t0, lastDraw = t, busy = 0;
  let raw = hz;
  while (t < t0 + secs * 1000) {
    t += raw; at(f, (t - t0) / 1000, t); const due = t - lastDraw >= 29, drawn = due ? t - lastDraw : 0; if (due) lastDraw = t; f.frame(t, raw, drawn, false); raw = hz;
    if (due && f.level) { const c = (typeof cost === 'function' ? cost(f.level, (t - t0) / 1000) : cost[f.level]) * (1 + (rnd() - .5) * 2 * noise) + (hiccup && rnd() < hiccup ? 180 : 0); raw = Math.max(1, Math.ceil(c / hz)) * hz; }
    if (!seen.length || seen[seen.length - 1] !== f.level) seen.push(f.level); }
  console.log(`${name}: ${seen.join(' > ')}  (${f.fps || 0} a second; ${f.why})`); f.seen = seen; return f; }
const flips = s => s.slice(2).filter((v, i) => Math.sign(v - s[i + 1]) !== Math.sign(s[i + 1] - s[i])).length;

let f = play('fast laptop', { cost: [0, 2, 3, 4, 6] }); ok(f.level === 4, 'fast laptop ends at full'); ok(f.save && f.save.level === 4, 'and remembers it');
f = play('laptop with a small built-in chip (Intel P630)', { cost: [0, 4, 6, 9, 15] }); ok(f.level === 4, 'P630 profile ends at full');
f = play('mid-range phone', { cost: [0, 9, 13, 19, 46], noise: .15 }); ok(f.level === 3 && f.seen.length === 1, 'mid-range phone stays at good');
f = play('mid-range phone that could nearly do more', { cost: [0, 6, 9, 13, 47], secs: 240 }); ok(f.level === 3 && f.seen.join() === '3,4,3', 'tries once, steps back, never flickers');
f = play('small phone', { cost: [0, 20, 31, 60, 90], env: { webgl: true, weak: true } }); ok(f.level === 2, 'small phone stays at light 3D');
f = play('smaller phone', { cost: [0, 26, 55, 95, 140] }); ok(f.level === 1, 'smaller phone ends at the lightest 3D');
f = play('very slow phone', { cost: [0, 120, 190, 300, 500], secs: 40 }); ok(f.level === 0 && f.log[f.log.length - 1][0] < 12000, 'very slow phone gets flat pictures within 12 seconds'); ok(f.save.level === 0 && f.save.fails === 1, 'and remembers it');
const was = f.save, t1 = was.at;
f = play('the same phone an hour later', { cost: [0, 120, 190, 300, 500], kept: was, now: t1 + 36e5, secs: 20 }); ok(f.seen.join() === '0', 'starts flat at once');
f = play('the same phone 3 days later', { cost: [0, 120, 190, 300, 500], kept: was, now: t1 + 3 * DAY, secs: 40 }); ok(f.seen[0] === 2 && f.level === 0 && f.save.fails === 2, 'gets another try, from the light end, then waits longer');
f = Fit({ env: { webgl: true }, kept: f.save, now: f.save.at + 3 * DAY }); ok(f.level === 0, 'second failure waits a week');
f = Fit({ env: { webgl: true }, kept: was, version: 2, now: t1 + 1000 }); ok(f.level === 2, 'a new version tries again at once');
f = play('3D off in the browser', { cost: [0, 1, 1, 1, 1], env: { webgl: false }, secs: 5 }); ok(f.level === 0, 'no WebGL: flat');
f = Fit({ env: { webgl: true, software: true } }); ok(f.level === 0, 'drawn by the processor: flat');
f = Fit({ env: { webgl: true, saveData: true } }); ok(f.level === 0, 'Data Saver: flat'); f = Fit({ env: { webgl: true, saveData: true }, choice: '3d' }); ok(f.level > 0, 'but the player\'s own choice wins');
f = Fit({ env: { webgl: true, calm: true } }); ok(f.level === 0, 'less movement: flat'); f = Fit({ env: { webgl: true }, choice: 'light' }); ok(f.level === 0, 'the player chose light');
f = play('picture lost in the middle of a scene', { cost: [0, 5, 7, 9, 13], at: (q, s, t) => { if (s > 20 && !q.hit) { q.hit = 1; q.broke(t, 'the graphics chip lost the picture', false); } } }); ok(f.level === 0, 'lost picture: flat at once'); { const g = Fit({ env: { webgl: true }, kept: f.save, now: f.save.at + 5 * DAY }); ok(g.level > 0, 'and 3D comes back another time'); const h = Fit({ env: { webgl: true }, kept: f.save, now: 1e12 + 20000 + DAY / 12 }); ok(h.level > 0, 'two hours later already'); const i = Fit({ env: { webgl: true }, kept: f.save, now: 1e12 + 21000 }); ok(i.level === 0, 'but not at the next reload'); }
f = play('good phone with a hiccup now and then', { cost: [0, 9, 13, 19, 24], hiccup: .02, secs: 120 }); ok(f.level >= 3, 'hiccups alone never cost a level');
f = play('phone that gets hot after a minute', { cost: (l, s) => [0, 9, 13, 20, 28][l] * (s > 60 ? 2.4 : 1), secs: 150 }); ok(f.level >= 1 && f.level <= 2 && flips(f.seen) <= 1, 'steps down when it gets hot, and stays there');
f = play('a 120 Hz phone', { cost: [0, 5, 7, 10, 14], hz: 8.33 }); ok(f.level === 4, '120 Hz phone ends at full');
f = play('the player insists on 3D on a very slow phone', { cost: [0, 120, 190, 300, 500], choice: '3d' }); ok(f.level === 1, 'stays in 3D, at the lightest');
{ const g = Fit({ env: { webgl: true }, now: 0 }); let t = 0; for (let i = 0; i < 600; i++) { t += 400; g.frame(t, 400, 400, true); } ok(g.level === 3, 'a hidden tab is never measured'); g.frame(t += 60000, 60000, 60000, false); ok(g.level === 3, 'nor the jump when it comes back'); }
// the detailed people: only where the device says it is strong, and the first thing to go
const strong = { webgl: true, fine: true };
f = play('desktop with the detailed people', { cost: [0, 2, 3, 6, 12], env: strong }); ok(f.level === 4 && f.fine, 'a desktop keeps the detailed people, at full');
f = play('a laptop that is too slow for them', { cost: [0, 9, 13, 60, 90], env: strong, secs: 20 }); ok(!f.fine && f.log.some(l => l[1] === 3 && /detailed people/.test(l[2])), 'they go first, at the same level'); ok(f.save && f.save.plain, 'and that is remembered');
{ const k = f.save; let g = Fit({ env: strong, kept: k, now: k.at + DAY }); ok(!g.fine, 'the next day it starts without them'); g = Fit({ env: strong, kept: k, now: k.plain + 8 * DAY }); ok(g.fine, 'after a week it may try again'); g = Fit({ env: strong, kept: k, version: 9, now: k.at + 1000 }); ok(g.fine, 'and with a new version at once'); }
f = Fit({ env: { webgl: true } }); ok(!f.fine, 'a phone that is not strong never asks for them');
console.log(bad ? `${bad} WRONG` : 'The 3D switch ends every device where it should.'); process.exit(bad ? 1 : 0);
