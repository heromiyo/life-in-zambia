// FIT: decides how much 3D this device can carry. Everybody starts in 3D. Only proof that a device can't keep up moves it down.
//   4 full   3 good   2 light   1 lightest   0 the flat pictures (the whole story, on any phone)
// On 3 and 4 a device that says it is strong (env.fine) also gets the detailed people and real shadows (`fine`, fine.js). Too slow
// with them: they go first, at the same level, and the simple people stand in their place.
// It looks at frames over a few seconds, the usual one and the bad ones, never at one hiccup. It goes down fast and up slowly,
// and never back up to a level that was too much in this visit, so the picture can't flicker to and fro.
// Nothing here draws or knows the screen: it gets times in and gives a level out. tools/test-fit.js plays whole phones through it.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
const RULES = {
  start: 3, startWeak: 2,   // the first visit; weak = a phone that says it has little memory or few processors
  settle: 1500,             // after loading, a new scene or a change of level nothing is measured for this long (ms)
  look: 2500, atLeast: 12,  // one look at the frames: this long, and at least so many frames
  slow: 42, rough: 85,      // too slow: the usual frame longer than this (under 24 a second), or 1 in 10 longer than that
  awful: 110,               // far too slow: go down two levels at once
  plain: 7,                 // days before a device that was too slow for the detailed people gets them again
  easy: 21, climb: 12000,   // the screen itself keeps its full speed for this long: there is room for one level more
  steady: 15000,            // a level that held this long is remembered
  again: [2, 7, 21, 60],    // days before a device that fell to flat pictures gets 3D again; longer each time it fails
  load: 20000,              // 3D that isn't there after this long is not coming
};
const DAY = 864e5, mid = a => a[a.length >> 1];
// env: { webgl, software, saveData, calm, slowNet, weak, fine }   choice: '3d', 'light' or null (the player's own, always wins)
// kept: what this device remembered   version: of the drawing code   now: clock in ms
function Fit({ env = {}, choice = null, kept = null, version = 1, now = 0, rules } = {}) {
  const R = Object.assign({}, RULES, rules), f = { level: 0, why: '', log: [], fine: !!env.fine && !(kept && kept.v === version && kept.plain && now - kept.plain < DAY * R.plain && now >= kept.plain) }; let calmTill = 0, W = [], E = [], winAt = 0, easyAt = 0, ceil = 4, heldAt = 0, saved = false, t0 = now;
  const fails = () => (kept && kept.fails) || 0;
  const set = (level, why, t) => { f.level = level; f.why = why; f.log.push([Math.round(t - t0), level, why]); if (f.log.length > 30) f.log.shift(); settle(t); heldAt = t; saved = false; };
  const settle = t => { calmTill = t + R.settle; W = []; E = []; winAt = easyAt = 0; };
  const keep = (t, more) => { kept = Object.assign({ v: version, level: f.level, at: t, fails: fails() }, f.plain ? { plain: f.plain } : kept && kept.plain && !f.fine ? { plain: kept.plain } : {}, more); f.save = kept; };
  const min = () => (choice === '3d' ? 1 : 0);
  // ----- where to begin -----
  if (choice === 'light') set(0, 'the player chose the light pictures', now);
  else if (!env.webgl) set(0, 'no 3D on this device', now);
  else if (env.software && choice !== '3d') set(0, 'no graphics chip: 3D would be drawn by the processor', now);
  else if (choice !== '3d' && env.saveData) set(0, 'Data Saver is on', now);
  else if (choice !== '3d' && env.slowNet) set(0, 'the connection is very slow', now);
  else if (choice !== '3d' && env.calm) set(0, 'the phone asks for less movement', now);
  else if (choice !== '3d' && kept && kept.level === 0 && kept.v === version && now - kept.at < DAY * R.again[Math.min(R.again.length, Math.max(1, fails())) - 1] && now >= kept.at) set(0, '3D was too much for this device not long ago', now);
  else if (kept && kept.level > 0 && kept.v === version) set(Math.min(4, kept.level), 'what worked here before', now);
  else set(env.weak || (kept && kept.level === 0) ? R.startWeak : R.start, choice === '3d' ? 'the player chose 3D' : 'everybody starts in 3D', now);

  Object.assign(f, { settle,
    // One screen refresh. raw: ms since the last one. drawn: ms since the last picture drawn, or 0 if none was drawn now.
    frame(t, raw, drawn, hidden) {
      if (!f.level) return; if (hidden || raw > 1000 || drawn > 1500) return settle(t); if (t < calmTill) return;
      if (!winAt) winAt = easyAt = t; E.push(raw); if (drawn) W.push(drawn);
      if (t - winAt >= R.look && W.length >= Math.min(R.atLeast, 4 + f.level * 2)) {
        const s = W.slice().sort((a, b) => a - b), usual = mid(s), bad = s[Math.floor(s.length * .9)]; f.fps = Math.round(1000 / usual); f.bad = Math.round(bad);
        const e = E.slice().sort((a, b) => a - b); if (e[Math.floor(e.length * .9)] > R.easy) easyAt = t; W = []; E = []; winAt = t;
        if (f.fine && f.level === 3 && (usual > R.slow || bad > R.rough)) { f.fine = false; f.plain = t; set(3, `too slow with the detailed people: usual frame ${Math.round(usual)} ms`, t); return keep(t); } if (usual > R.slow || bad > R.rough) { ceil = Math.min(ceil, Math.max(min(), f.level - 1)); const to = Math.max(min(), f.level - (usual > R.awful && !f.fine ? 2 : 1)); if (to === f.level) return; set(to, `slow: usual frame ${Math.round(usual)} ms, bad ones ${Math.round(bad)} ms`, t); if (!to) keep(t, { fails: fails() + 1 }); return; }
        if (t - easyAt >= R.climb && f.level < ceil) return set(f.level + 1, `room to spare: ${f.fps} a second with no slow frames`, t);
        if (!saved && t - heldAt >= R.steady) { saved = true; keep(t, { fails: Math.max(0, fails() - 1) }); } } },
    // Something that can't be measured away: the chip lost the picture, the files didn't come, the program was refused.
    broke(t, why, lasting = true) { if (!f.level) return; set(0, why, t); if (choice !== '3d') keep(t, lasting ? { fails: fails() + 1 } : { level: 0, fails: Math.max(1, fails()), at: t - DAY * (R.again[0] - .02) }); }, // a lost picture is often the phone's other work: try again in half an hour
    choose(c, t) { choice = c; ceil = 4; if (c === 'light') set(0, 'the player chose the light pictures', t); else if (env.webgl) set(Math.max(2, (kept && kept.v === version && kept.level) || (env.weak ? R.startWeak : R.start)), c === '3d' ? 'the player chose 3D' : 'back to automatic', t); return f.level; },
  });
  return f;
}
// What a level means for the drawing. px: how sharp (share of the screen's own points, never above max), crowd: people behind the speakers.
const LEVELS = [null,
  { px: .7, max: .75, crowd: 5, seats: .25, far: 0, smooth: false },
  { px: .8, max: 1, crowd: 9, seats: .5, far: 1, smooth: false },
  { px: 1, max: 1.5, fineMax: 1.25, crowd: 14, seats: .8, far: 2, smooth: true },
  { px: 1, max: 2, fineMax: 1.6, crowd: 22, seats: 1, far: 2, smooth: true }];
Object.assign(LIZ, { Fit, FIT_RULES: RULES, FIT_LEVELS: LEVELS });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
