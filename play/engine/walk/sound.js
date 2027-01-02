// SOUND for the world you walk in: drums, a crowd and fireworks, all made by the phone itself. No recording, no song, nothing to download.
// The drums play a common twelve-beat pattern. They get louder as you walk to them.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
function WalkSound(on = true) {
  let ac = null, out, murmur, roar, drumBus, pan, next = 0, beat = 0, mood = 'party', timer = 0, noise, wanted = on;
  const STEP = .2014, LOW = [1, 0, 0, 0, 0, 0, .8, 0, 0, .55, 0, 0], MID = [.5, 0, 0, .8, 0, .4, 0, 0, .8, .5, 0, .7], HIGH = [.8, 0, .6, 0, .6, .8, 0, .6, 0, .6, 0, .7];
  function start() {
    if (ac) { ac.resume && ac.resume().catch(() => {}); return; } const C = root.AudioContext || root.webkitAudioContext; if (!C) return; try { ac = new C(); } catch (e) { return; }
    out = ac.createGain(); out.gain.value = wanted ? .8 : 0; const squash = ac.createDynamicsCompressor(); out.connect(squash); squash.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = noise.getChannelData(0); let a = 0; for (let i = 0; i < d.length; i++) { a = a * .94 + (Math.random() * 2 - 1) * .24; d[i] = a; }
    const bed = (freq, q) => { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(out); s.start(0, Math.random() * 2); return g; };
    murmur = bed(520, .7); roar = bed(1150, .5); drumBus = ac.createGain(); drumBus.gain.value = .1; pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) { drumBus.connect(pan); pan.connect(out); } else drumBus.connect(out);
    next = ac.currentTime + .1; timer = setInterval(play, 60);
  }
  function hit(t, f, len, v, skin) { const o = ac.createOscillator(), g = ac.createGain(); o.frequency.setValueAtTime(f * 1.6, t); o.frequency.exponentialRampToValueAtTime(f, t + .05); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(g); g.connect(drumBus); o.start(t); o.stop(t + len); const n = ac.createBufferSource(), h = ac.createGain(), b = ac.createBiquadFilter(); n.buffer = noise; b.type = 'highpass'; b.frequency.value = skin; h.gain.setValueAtTime(v * .55, t); h.gain.exponentialRampToValueAtTime(.001, t + .05); n.connect(b); b.connect(h); h.connect(drumBus); n.start(t, Math.random()); n.stop(t + .06); }
  function play() { if (!ac || ac.state !== 'running') return; while (next < ac.currentTime + .18) { const i = beat % 12, human = () => next + Math.random() * .012; if (mood === 'party' || mood === 'joy' || mood === 'cheer') { if (LOW[i]) hit(human(), 72, .42, LOW[i], 500); if (MID[i]) hit(human(), 150, .2, MID[i] * .7, 900); if (HIGH[i]) hit(human(), 285, .11, HIGH[i] * .5, 1800); } beat++; next += STEP; } }
  const to = (g, v, s = .4) => { if (ac && g) g.gain.setTargetAtTime(v, ac.currentTime, s); };
  return {
    start, get on() { return wanted; },
    set(v) { wanted = v; if (v) start(); to(out, v ? .8 : 0, .05); },
    mood(m) { mood = m; to(murmur, { party: .3, hush: .05, dark: .02, cheer: .4, joy: .5 }[m] ?? .3, m === 'dark' ? .7 : .4); if (m === 'cheer') { to(roar, .5, .15); setTimeout(() => to(roar, .06, 1.2), 1700); } else if (m !== 'joy') to(roar, m === 'party' ? .03 : 0, .5); },
    cue(c) { if (!ac) return; const t = ac.currentTime; if (c === 'roar') { to(roar, 1, .12); setTimeout(() => to(roar, .32, 3), 5200); } if (c === 'pop') { const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = noise; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(90, t + .7); g.gain.setValueAtTime(.9 * (.4 + Math.random() * .6), t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .9); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + 1); } },
    at(me, yaw, o) { if (!ac || (this.n = (this.n || 0) + 1) % 6) return; const dx = o.drums[0] - me.x, dz = o.drums[1] - me.z, d = Math.hypot(dx, dz); to(drumBus, 1.15 / (1 + d / 7), .2); if (pan) pan.pan.setTargetAtTime(Math.max(-.8, Math.min(.8, -Math.sin(Math.atan2(dx, dz) - yaw) * .8)), ac.currentTime, .2); },
    sleep(v) { if (!ac) return; v ? ac.suspend().catch(() => {}) : ac.resume().catch(() => {}); },
    stop() { clearInterval(timer); if (ac) ac.close().catch(() => {}); ac = null; },
  };
}
Object.assign(LIZ, { WalkSound });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
