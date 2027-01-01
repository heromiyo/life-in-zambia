// The Blood rules, compiled to rules.wasm, wrapped for the browser and the server.
// The page never changes money itself: it asks the rules, and keeps a log of
// what it asked, so the server can replay the log with the same file.
'use strict';
(function (root) {
  const OP = { wait: 1, go: 2, eat: 3, sleep: 4, wash: 5, work: 6, hire: 7, study: 8, play: 9, rent: 10, borrow: 11, repay: 12, buy: 13, deposit: 14, withdraw: 15, move: 16, buyer: 17, ask: 18, accept: 19, refuse: 20, choose: 21, kick: 22, travel: 23, chat: 24, chapter: 25, claim: 26, checkin: 27, perk: 28 };
  const SLOT = { ver: 0, seed: 1, min: 2, cash: 3, bank: 4, food: 5, rest: 6, clean: 7, fun: 8, social: 9, job: 10, shifts: 11, book: 12, hand: 13, people: 14, home: 15, rent: 16, debt: 17, city: 18, place: 19, solar: 20, ride: 21, mealie: 22, stock: 23, outage: 24, event: 25, lastev: 26, buyer: 27, offer: 28, patience: 29, goals: 30, chapters: 33, love: 34, married: 35, sold: 36, earned: 37, clinic: 39, worked: 41, stall: 42, lastpay: 43, lottery: 45, hday: 46, hdone: 47, hclaim: 48, checkin: 49, streak: 50, respect: 51, wday: 52, wdone: 53, perks: 54 };
  const WHY = { '-1': 'Not enough kwacha', '-2': 'Too tired', '-3': 'Not here', '-4': 'Closed now', '-5': 'Needs more skill', '-6': 'Answer what is happening first', '-7': 'Not now', '-8': 'That is not allowed', '-9': 'Too hungry to work' };

  async function load(bytes) {
    // A trap (a Wasm error) stops a Blood module for good, so on any error we build a fresh copy and carry on.
    // The saved life lives in JS (data below), so nothing is lost: the failed step just changes nothing.
    const mod = await WebAssembly.compile(bytes);
    let e, sp, cp, N, CN;
    function boot() {
      e = new WebAssembly.Instance(mod, {}).exports;
      if (e.__wasm_call_ctors) e.__wasm_call_ctors();
      N = e.life_len(); CN = e.life_cfg_len();
      sp = e.blood_alloc(N * 4, 16) >>> 0; cp = e.blood_alloc(CN * 4, 16) >>> 0;
    }
    boot();
    const safe = (fn, fallback) => { try { return fn(); } catch (err) { if (typeof console !== 'undefined') console.warn('[rules] recovered from', err && err.message); boot(); return fallback; } };
    const view = () => new Int32Array(e.memory.buffer, sp, N);
    const defaults = () => Array.from({ length: CN }, (_, i) => e.life_default_setting(i));

    function Life() {
      let data = new Int32Array(N);
      const put = () => view().set(data), take = () => { data = view().slice(); };
      return {
        start(seed, settings) {
          const c = new Int32Array(e.memory.buffer, cp, CN);
          const d = defaults();
          for (let i = 0; i < CN; i++) { const v = settings && Number.isInteger(settings[i]) ? settings[i] : d[i]; c[i] = v; }
          safe(() => { e.life_start(sp, N, seed | 0, cp, CN); take(); });
        },
        load(arr) { if (!arr || arr.length !== N) return false; data = Int32Array.from(arr); return true; },
        act(op, a = 0, b = 0) { return safe(() => { put(); const r = e.life_act(sp, N, op | 0, a | 0, b | 0); take(); return r; }, -7); },
        fare(to, mode) { return safe(() => { put(); return e.life_fare(sp, N, to, mode);; }, 0); },
        minutes(to, mode) { return safe(() => { put(); return e.life_minutes(sp, N, to, mode);; }, 0); },
        price(item) { return safe(() => { put(); return e.life_price(sp, N, item);; }, 0); },
        rent(level) { return safe(() => { put(); return e.life_rent(sp, N, level);; }, 0); },
        wage(job) { return safe(() => { put(); return e.life_wage(sp, N, job);; }, 0); },
        get(k) { return data[SLOT[k]]; },
        get raw() { return Array.from(data); },
      };
    }
    const spot = (city, place) => { const v = safe(() => e.life_spot(city, place), 500500); return { x: Math.floor(v / 1000) - 500, z: (v % 1000) - 500 }; };
    const open = (place, hour) => safe(() => e.life_open(place, hour) === 1, false);
    // Replays a whole log from the start. The server uses this to decide the money.
    function replay(seed, settings, log) {
      const l = Life(); l.start(seed, settings);
      for (const step of log) {
        if (!Array.isArray(step) || step.length !== 3 || !step.every(Number.isInteger)) throw new Error('bad step');
        l.act(step[0], step[1], step[2]);
      }
      return l;
    }
    const lottery = sd => safe(() => e.life_lottery(sd | 0), 0), mission = (d, k) => safe(() => e.life_mission(d | 0, k | 0), -1), wish = (d, k) => safe(() => e.life_wish(d | 0, k | 0), -1), wishWorth = w => safe(() => e.life_wish_worth(w | 0), 1);
    return { Life, spot, open, replay, defaults, lottery, mission, wish, wishWorth, N, CN, _trap: () => safe(() => { e.life_act(0, 200, 0, 0, 0); return 'no trap'; }, 'recovered') };
  }
  const api = { load, OP, SLOT, WHY };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.ZedLife = api;
})(typeof self !== 'undefined' ? self : globalThis);
