// The only server code of the public game: one number, how many phones have played.
// Everything else on the site is a plain file from play/ and never comes through here.
//
//   POST /api/players   a phone started playing for the first time. The body is one word: "play", or "friend" when the
//                       player came through a link somebody shared. Answers {"players":N,"friends":F,"since":"2027-01-02"}.
//                       "check" adds nobody and says whether this browser would be counted.
//   GET  /api/players   the same answer, without adding anything. Anyone may read it.
//
// What is kept: two totals and the day the counting began. No name, no address, no device, no time of anybody's visit.
// To stop one person pushing the number up, the counter remembers for one minute, in working memory only, a scrambled
// form of where a request came from. It is never written down and is gone when the minute is over.
// The number is real or absent: on any trouble the answer is an error and the game shows nothing.
const HOME = new Set(['lifeinzambia.com', 'www.lifeinzambia.com']); // test copies of the site (workers.dev, previews) read the number and never add to it
const ROBOT = /bot|crawl|spider|slurp|headless|lighthouse|preview|facebookexternalhit|whatsapp|curl|wget|python|node|phantom|playwright|puppeteer/i;
const EACH = 12, ALL = 600; // new players a minute: from one place (a school or a phone network shares one address), and in all
const json = (body, status = 200, age = 0) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': age ? `public, max-age=${age}` : 'no-store', 'X-Content-Type-Options': 'nosniff' } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== '/api/players') return env.ASSETS.fetch(request); // not ours: the files answer, with their own "not found" page
    try {
      const counter = env.PLAYERS.get(env.PLAYERS.idFromName('all'));
      if (request.method === 'GET') { const r = await counter.fetch('https://count/read'); return json(await r.json(), r.status, r.ok ? 30 : 0); }
      if (request.method !== 'POST') return json({ error: 'GET or POST' }, 405);
      const word = (await request.text()).slice(0, 20), agent = request.headers.get('User-Agent') || '';
      const from = request.headers.get('Origin'), ours = from === url.origin || ((from === null || from === 'null') && request.headers.get('Sec-Fetch-Site') === 'same-origin'); // some browsers leave the Origin empty
      const no = !ours ? 'from another site' : !agent || ROBOT.test(agent) ? 'not a person' : !['play', 'friend', 'check'].includes(word) ? 'unknown word' : !HOME.has(url.hostname) ? 'not the real site' : null;
      if (word === 'check') return json({ wouldCount: !no, why: no }); // a dry run, to test a browser without adding a player
      if (no) return json({ error: 'not counted', why: no }, 403);
      const r = await counter.fetch('https://count/' + word, { method: 'POST', body: request.headers.get('CF-Connecting-IP') || '' });
      return json(await r.json(), r.status);
    } catch (e) { return json({ error: 'no number right now' }, 503); }
  },
};

export class Players {
  constructor(state) { this.state = state; this.salt = crypto.randomUUID(); this.minute = 0; this.seen = new Map(); this.total = 0; }
  async fetch(request) {
    const store = this.state.storage, word = new URL(request.url).pathname.slice(1);
    let now = await store.get(['players', 'friends', 'since']); const out = () => Response.json({ players: now.get('players') || 0, friends: now.get('friends') || 0, since: now.get('since') || null });
    if (request.method !== 'POST') return out();
    const from = await this.scramble(await request.text()), minute = Math.floor(Date.now() / 6e4);
    if (minute !== this.minute) { this.minute = minute; this.seen.clear(); this.total = 0; }
    const n = (this.seen.get(from) || 0) + 1; if (n > EACH || this.total >= ALL) return Response.json({ error: 'try later' }, { status: 429 });
    this.seen.set(from, n); this.total++;
    // read again right before writing: nothing else runs between this read and the write, so no player is lost
    now = await store.get(['players', 'friends', 'since']);
    now.set('players', (now.get('players') || 0) + 1); if (word === 'friend') now.set('friends', (now.get('friends') || 0) + 1);
    if (!now.get('since')) now.set('since', new Date(Date.now() + 72e5).toISOString().slice(0, 10)); // the day in Lusaka
    await store.put(Object.fromEntries(now)); return out();
  }
  async scramble(s) { const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(this.salt + s))); return btoa(String.fromCharCode(...b.slice(0, 12))); }
}
