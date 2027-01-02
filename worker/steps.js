// Where players stall, and why: totals only. play/engine/counts/steps.js sends, play/numbers.html shows, docs/analytics.md explains.
//
//   POST /api/steps   adds one to a few totals of today. The message may hold only the words listed here; anything else is dropped.
//   GET  /api/steps   the totals, day by day, only with the owner's password (the secret NUMBERS_KEY, set in Cloudflare).
//                     With no NUMBERS_KEY set, nobody can read them. Counting goes on all the same.
//
// What is kept for a day: how many phones reached each step, the same split by one thing at a time (kind of link, screen size,
// connection, graphics, voice or reading), where visits stopped with the signs of trouble there, which of our own files had an
// error, and taps on links to real services. The splits are never joined, so no line in here is about one phone. Not kept: addresses,
// names, ids, places, hours, what anybody chose. Days older than KEEP are deleted.
// Numbers from the test addresses are kept apart, and never mixed with the real ones.
const ROAD = ['home', 'ready', 'play', 'who', 'family', 'house', 'start', 'opening', 'midnight', 'end', 'life', 'share', 'picture', 'walk', 'walk-end', 'friend', 'friend-end', 'continue', 'skip'];
const SIGNS = ['loading', 'slow', 'error', 'graphics', 'wait', 'reading', 'back', 'quick', 'offline', 'link'];
const TAPS = ['homes-open', 'homes-go', 'homes-all', 'homes-list', 'business-open', 'business-chat', 'business-page', 'business-all', 'sms-go', 'mesa-go'];
const KINDS = { from: ['friend', 'social', 'search', 'site', 'direct', 'ourpages'], size: ['small', 'phone', 'tablet', 'wide'], net: ['saver', '2g', '3g', '4g', 'unknown'], look: ['flat', 'simple', 'detailed', 'none'], sound: ['voice', 'reading', 'none'] };
const SPLIT = ['home', 'ready', 'play', 'start', 'opening', 'midnight', 'end', 'life', 'share']; // the steps that are also counted by kind
const CHAPTERS = ['chachacha', 'independence', 'unza', 'kwacha1968', 'oneparty', 'tazara', 'riots1986', 'riots1990', 'multiparty1991', 'gabon1993', 'thirdterm2001', 'hipc2005', 'pf2011', 'afcon2012', 'rebase2013', 'kuomboka2017', 'eligible2018', 'handover2021', 'darkhours', 'termlimits2026'];
const STEPS = new Set([...ROAD, ...CHAPTERS.flatMap(c => ['c:' + c, 'd:' + c])]), FAULT = /^[a-z0-9-]{1,24}\.(js|html):\d{1,5}$/;
const KEEP = 120, EACH = 240, ALL = 3000, A_DAY = 60000, FAULTS = 30; // days; messages a minute from one place (a school shares one address) and in all; messages a day; kinds of error a day
export const WORDS = { ROAD, SIGNS, TAPS, KINDS, SPLIT, CHAPTERS, KEEP, EACH, A_DAY };

const list = (x, ok, most) => (Array.isArray(x) ? [...new Set(x.filter(v => typeof v === 'string' && ok(v)))].slice(0, most) : []);
// Only known words come through. Whatever else a message holds is not looked at.
export function read(text) {
  let m; try { m = JSON.parse(text); } catch (e) { return null; } if (!m || typeof m !== 'object' || m.v !== 1) return null;
  const spot = x => (x && typeof x === 'object' && STEPS.has(x.at) ? { at: x.at, w: list(x.w, v => SIGNS.includes(v), 10) } : null), k = m.k && typeof m.k === 'object' ? m.k : {};
  const out = { s: list(m.s, v => STEPS.has(v), 40), p: list(m.p, v => TAPS.includes(v), 10), e: list(m.e, v => FAULT.test(v), 5), x: spot(m.x), u: spot(m.u), k: Object.entries(KINDS).map(([n, all]) => (all.includes(k[n]) ? n + ':' + k[n] : null)).filter(Boolean) };
  return out.s.length || out.p.length || out.e.length || out.x || out.u ? out : null;
}
const add = (o, k, n = 1) => { const v = Math.max(0, (o[k] || 0) + n); if (v) o[k] = v; else delete o[k]; };
export function count(day, m) {
  const d = day || { n: 0, s: {}, k: {}, x: {}, w: {}, e: {}, p: {} }; d.n++;
  for (const s of m.s) { add(d.s, s); if (SPLIT.includes(s)) for (const k of m.k) add(d.k[s] = d.k[s] || {}, k); }
  for (const p of m.p) add(d.p, p); for (const e of m.e) if (d.e[e] || Object.keys(d.e).length < FAULTS) add(d.e, e);
  const spot = (x, n) => { if (!x) return; if (n < 0 && !d.x[x.at]) return; /* the day changed in between */ add(d.x, x.at, n); const w = d.w[x.at] = d.w[x.at] || {}; for (const s of x.w) add(w, s, n); if (!Object.keys(w).length) delete d.w[x.at]; };
  spot(m.u, -1); spot(m.x, 1); return d;
}
export const lusaka = (t, back = 0) => new Date(t + 72e5 - back * 864e5).toISOString().slice(0, 10);

// The part that lives beside the counter of players, in an object of its own ("steps" for the real game, "steps-test" for tests).
export class Steps {
  constructor(state) { this.store = state.storage; this.minute = 0; this.seen = new Map(); this.total = 0; }
  // a place may send so many a minute; "from" is already scrambled, and forgotten with the minute
  room(from, each) { const m = Math.floor(Date.now() / 6e4); if (m !== this.minute) { this.minute = m; this.seen.clear(); this.total = 0; } const n = (this.seen.get(from) || 0) + 1; if (n > each || this.total >= ALL) return false; this.seen.set(from, n); this.total++; return true; }
  async add(from, text) {
    const m = read(text); if (!m) return 400; if (!this.room(from, EACH)) return 429; const today = lusaka(Date.now()), key = 'day:' + today;
    const now = await this.store.get(key); if (now && now.n >= A_DAY) return 429; await this.store.put(key, count(now, m)); // nothing else runs between this read and this write
    if (!now) { if (!(await this.store.get('since'))) await this.store.put('since', { day: today, time: new Date(Date.now() + 72e5).toISOString().slice(11, 16) }); const old = await this.store.list({ prefix: 'day:', end: 'day:' + lusaka(Date.now(), KEEP) }); for (const k of old.keys()) await this.store.delete(k); }
    return 204;
  }
  async all() { const days = {}; for (const [k, v] of await this.store.list({ prefix: 'day:' })) days[k.slice(4)] = v; return { today: lusaka(Date.now()), since: (await this.store.get('since')) || null, days }; }
}

const digest = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export async function same(a, b) { const [x, y] = await Promise.all([digest(a), digest(b)]); let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i]; return d === 0; }
