// WORLD: the live street simulation, written in Blood and compiled to world-sim.wasm (its source, sim/world.blood, is missing for now: see the README).
// Blood moves fireworks sparks and street crowds and keeps the frame budget; this file only owns the buffers
// (one Float32Array per field, structure of arrays) and hands the results to three.js to draw.
// It is drawing state only: nothing here is saved, replayed or sent anywhere.
'use strict';
(function (root) {
  async function load(bytes) {
    const mod = await WebAssembly.compile(bytes);
    let e = null, groups = [];
    // A trap stops a Blood module for good, so on any error build a fresh one and give every group new buffers.
    function boot() { e = new WebAssembly.Instance(mod, {}).exports; if (e.__wasm_call_ctors) e.__wasm_call_ctors(); for (const g of groups) g.alloc(); }
    const safe = (fn, fallback) => { try { return fn(); } catch (err) { console.warn('[world] recovered from', err && err.message); boot(); return fallback; } };
    const f32 = (p, n) => new Float32Array(e.memory.buffer, p, n);
    const room = n => { const p = e.blood_alloc(Math.max(4, n * 4), 16) >>> 0; if (!p) throw new Error('out of memory'); new Uint8Array(e.memory.buffer, p, n * 4).fill(0); return p; };

    // Fireworks: up to max sparks. step() returns { pos, col, count } ready for a THREE.Points geometry.
    function Fireworks(max, floor) {
      const cols = ['px', 'py', 'pz', 'vx', 'vy', 'vz', 'life', 'hue']; let P = {}, st = 0, pos = 0, col = 0, bud = 0;
      const g = { alloc() { P = {}; for (const c of cols) P[c] = room(max); st = room(2); pos = room(max * 3); col = room(max * 3); bud = room(4); new Uint32Array(e.memory.buffer, bud, 4).set([max, floor, 0, 0]); } };
      groups.push(g); g.alloc();
      let seed = (Math.random() * 4e9) >>> 0, count = max;
      return {
        step(dt, o = {}) {
          const t0 = performance.now();
          const alive = safe(() => e.world_fireworks(P.px, count, P.py, count, P.pz, count, P.vx, count, P.vy, count, P.vz, count, P.life, count, P.hue, count, st, 2, pos, count * 3, col, count * 3,
            dt, o.big ? 1 : 0, seed, o.x || 0, o.z || 0, o.spread || 40, o.lift ?? 28), 0);
          const work = Math.round((performance.now() - t0) * 1000);
          count = Math.max(floor, safe(() => e.world_budget(bud, 4, (o.frameMs || dt * 1000), work), count));
          return { pos: f32(pos, count * 3), col: f32(col, count * 3), count, alive };
        },
        get count() { return count; },
      };
    }
    // A crowd of n people. step() moves them; read x, z, vx, vz per person afterwards.
    function Crowd(n) {
      const cols = ['x', 'z', 'vx', 'vz', 'gx', 'gz', 'spd', 'wait']; let P = {};
      const g = { alloc() { P = {}; for (const c of cols) P[c] = room(n); } };
      groups.push(g); g.alloc();
      const col = c => f32(P[c], n);
      let seed = (Math.random() * 4e9) >>> 0;
      return {
        n,
        // place person i at (x, z), with a walking speed; they stand a moment, then pick their own goals
        put(i, x, z, speed) { const c = k => col(k); c('x')[i] = x; c('z')[i] = z; c('gx')[i] = x; c('gz')[i] = z; c('vx')[i] = 0; c('vz')[i] = 0; c('spd')[i] = speed; c('wait')[i] = Math.random() * 3; },
        step(dt, o = {}) {
          seed = (seed + 1) >>> 0;
          return safe(() => e.world_crowd(P.x, n, P.z, n, P.vx, n, P.vz, n, P.gx, n, P.gz, n, P.spd, n, P.wait, n, dt, seed, o.ax || 0, o.az || 0, o.ar || 0, o.xlo ?? -140, o.xhi ?? 140, o.zlo ?? 7, o.zhi ?? 9.5), 0);
        },
        read() { return { x: col('x'), z: col('z'), vx: col('vx'), vz: col('vz') }; },
      };
    }
    boot();
    return { Fireworks, Crowd };
  }
  const api = { load };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LIZWorld = api;
})(typeof self !== 'undefined' ? self : globalThis);
