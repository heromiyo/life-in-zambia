// The real things in the game: homes from PropertyLink and businesses from Mesa. Both are Zambrite's own sites, and both lists are
// already public there. The game asks this server and this server asks them, so neither site learns anything about a player:
// no address, no browser, no game. Nothing is kept about who asked.
//
//   GET /api/homes                 {"items":[{id,area,beds,baths,price,currency,offer,from,photos}]}
//   GET /api/homes/photo/<id>/<n>  one small photo of a listed home, for the list; <n>-large for its own page
//   GET /api/businesses            {"items":[{slug,name,kind,label,about,town,hours,chat,books,mobileMoney}]}
//
// Only the fields above pass through, each one checked. When a site can't be reached the last good answer serves for a while, and
// after that the answer is an error: the game then says it can't reach the site. It never shows an old or an invented list.
const HOMES = 'https://propertylink.zambrite.com', MESA = 'https://mesa.zambrite.com';
const FRESH = 5 * 6e4, LAST = 60 * 6e4; // asked again after five minutes; the last good answer serves for an hour at most
const ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/, SLUG = /^[a-z0-9][a-z0-9-]{0,99}$/, CHAT = /^https:\/\/wa\.me\/\d{8,15}(\?text=[^\s"<>]{0,300})?$/;
const PRETEND = /\b(demo|test|sample|sandbox|example)\b/i; // both sites leave these out or mark them; they never reach a player
const WAIT = new Set(['a-home-on-hold']); // homes the owner has not confirmed yet: take the id out when it is really for rent
const text = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');
const count = v => (Number.isFinite(v) && v > 0 && v < 1e10 ? v : 0);
const kept = new Map(); // in this server's memory only
const say = (body, status, age) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': age ? `public, max-age=${age}` : 'no-store', 'X-Content-Type-Options': 'nosniff' } });
const get = (url, ms = 7000) => fetch(url, { headers: { Accept: '*/*', 'User-Agent': 'LifeInZambiaGame/1' }, redirect: 'manual', signal: AbortSignal.timeout(ms) });
async function json(url) { const r = await get(url); if (!r.ok) throw new Error(`${r.status}`); return r.json(); }

export function home(l) {
  if (!l || !ID.test(l.id) || WAIT.has(l.id) || PRETEND.test([l.headline, l.propertyName, l.unitLabel, l.organizationName].join(' '))) return null;
  return { id: l.id, area: text(l.location, 60), beds: count(l.bedrooms), baths: count(l.bathrooms), price: count(l.price), currency: /^[A-Z]{3}$/.test(l.currency) ? l.currency : 'ZMW', offer: ['rent', 'sale', 'short_stay', 'commercial_lease'].includes(l.listingType) ? l.listingType : 'rent', from: /^\d{4}-\d\d-\d\d/.test(l.availableFrom || '') ? l.availableFrom.slice(0, 10) : '', photos: Math.min(10, Array.isArray(l.imageUrls) ? l.imageUrls.length : 0) };
}
export function business(b) {
  if (!b || !SLUG.test(b.slug) || !CHAT.test(b.chatUrl) || PRETEND.test(b.name)) return null;
  const name = text(b.name, 60); if (!name) return null; let about = text(b.tagline, 160); if (about.toLowerCase().startsWith(name.toLowerCase() + ':')) about = about.slice(name.length + 1).trim();
  return { slug: b.slug, name, kind: text(b.category, 20), label: text(b.categoryLabel, 40), about: about && about[0].toUpperCase() + about.slice(1), town: text(b.town, 40), hours: ['open', 'closed', 'always'].includes(b.hours) ? b.hours : '', chat: b.chatUrl, books: !!b.bookings, mobileMoney: !!b.mobileMoney };
}
const LISTS = {
  async homes() { const d = await json(HOMES + '/api/public/listings?limit=50'); if (!Array.isArray(d.listings)) throw new Error('not a list'); return d.listings.map(home).filter(Boolean); },
  async businesses() {
    const all = []; for (let p = 1, pages = 1; p <= pages && p <= 8; p++) { const d = await json(`${MESA}/api/directory?limit=24&page=${p}`); if (!Array.isArray(d.items)) throw new Error('not a list'); pages = d.pages || 1; if (p === 1) all.push(...(d.sponsored || [])); all.push(...d.items); }
    const seen = new Set(); return all.map(business).filter(b => b && !seen.has(b.slug) && seen.add(b.slug));
  },
};
export async function real(request, url) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return say({ error: 'GET only' }, 405);
  const photo = /^\/api\/homes\/photo\/([^/]+)\/(\d)(-large)?$/.exec(url.pathname);
  if (photo) {
    if (!ID.test(photo[1])) return say({ error: 'no such photo' }, 404);
    try { const r = await get(`${HOMES}/api/public/listings/${photo[1]}/image/${photo[2]}?w=${photo[3] ? 800 : 400}`); const type = r.headers.get('Content-Type') || ''; if (!r.ok || !/^image\/(jpeg|png|webp)$/.test(type)) return say({ error: 'no such photo' }, 404);
      return new Response(r.body, { headers: { 'Content-Type': type, 'Cache-Control': 'public, max-age=3600', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox" } });
    } catch (e) { return say({ error: 'no photo right now' }, 503); }
  }
  const what = url.pathname.slice(5); if (!Object.hasOwn(LISTS, what)) return say({ error: 'nothing here' }, 404);
  const had = kept.get(what), old = had ? Date.now() - had.at : Infinity; if (old < FRESH) return say({ items: had.items }, 200, 300);
  try { const items = await LISTS[what](); kept.set(what, { at: Date.now(), items }); return say({ items }, 200, 300); }
  catch (e) { return old < LAST ? say({ items: had.items }, 200, 60) : say({ error: 'not right now' }, 503); }
}
