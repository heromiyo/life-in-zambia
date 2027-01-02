// REAL SERVICES: the few things in the game that are real. Homes to rent (PropertyLink) and businesses (Mesa), both by Zambrite.
// The rules, in plain words:
//   - Real things wear the cream sign board (services.css). Nothing pretend does, so a player can always tell them apart.
//   - They open outside the game, in a new tab, and only from a page that says so and says it is for adults.
//   - Nothing about the player goes with them: our own server asks PropertyLink and Mesa, and the links carry no name, no score, no life.
//   - Game money never buys anything real. Prices of real homes are written "real money".
//   - Nothing is made up. An empty list says it is empty; when a service can't be reached the game says so and life goes on.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
// Everybody sees them once LIVE is true. Until then only somebody who opens the game with ?real does, to try them on a real phone.
const LIVE = true, on = LIVE || /[?&]real\b/.test((root.location || {}).search || '');
const HOMES = 'https://propertylink.zambrite.com', MESA = 'https://mesa.zambrite.com', ZAMBOX = 'https://zambox.zambrite.com';
// Which real businesses belong to which place on the map: Mesa's own groups. A business that joins Mesa shows up by itself.
const AT = {
  1: { kinds: ['shops', 'hardware'], t: 'Real shops', pic: 'market' },
  2: { kinds: ['cargo'], t: 'Real transport and deliveries', pic: 'rank' },
  4: { kinds: ['education'], t: 'Real colleges and courses', pic: 'unza' },
  5: { kinds: ['health'], t: 'Real health and beauty', pic: 'hospital' },
  6: { kinds: ['shops', 'solar'], t: 'Real shops and solar', pic: 'mall' },
  11: { kinds: ['cargo'], t: 'Real cargo and couriers', pic: 'airport' },
  12: { kinds: ['food'], t: 'Real places to eat', pic: 'music' },
  13: { kinds: ['tech', 'services'], t: 'Real tech and services', pic: 'techhub' },
  14: { kinds: ['farming'], t: 'Real farm businesses', pic: 'farm' },
  15: { kinds: ['education'], t: 'Real schools and courses', pic: 'school' },
};
const COLOURS = ['#2f7d4a', '#8a3b2a', '#3a5fa0', '#7a3fa0', '#c0571f', '#2a6f7a', '#8a6a2a'];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n, cur) => (cur && cur !== 'ZMW' ? cur + ' ' : 'K') + Math.round(n).toLocaleString('en-US');

// ---------- asking ----------
const kept = {}; // for this visit only
async function ask(what) {
  const had = kept[what]; if (had && Date.now() - had.at < 3e5) return had.list;
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 9000);
  try {
    const r = await fetch('/api/' + what, { signal: stop.signal, credentials: 'omit' }); if (!r.ok) throw new Error(String(r.status));
    const list = (await r.json()).items; if (!Array.isArray(list)) throw new Error('not a list'); kept[what] = { at: Date.now(), list }; return list;
  } finally { clearTimeout(t); }
}

// ---------- words ----------
const PER = { rent: ' a month', commercial_lease: ' a month', short_stay: ' a night', sale: '' };
const offer = h => ({ rent: 'To rent', sale: 'For sale', short_stay: 'Short stay', commercial_lease: 'Business space to rent' }[h.offer] || 'To rent');
const homeName = h => h.beds === 1 ? 'One bedroom' : h.beds > 1 ? `${h.beds} bedrooms` : 'Home';
const homePrice = h => h.price ? money(h.price, h.currency) + (PER[h.offer] ?? '') : 'Ask for the price';
const initials = n => n.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '?';
const colour = n => COLOURS[[...n].reduce((a, c) => a + c.charCodeAt(0), 0) % COLOURS.length];
const face = b => `<span class="rs-face" style="background:${colour(b.name)}" aria-hidden="true">${esc(initials(b.name))}</span>`;
const out = (href, label, cls, count) => `<a class="out ${cls}" href="${esc(href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" data-count="${count}">${esc(label)}</a>`;
const rule = t => `<p class="rs-rule"><b>REAL</b><span>${t}</span></p>`;
const waiting = '<div class="rs-wait" role="status" aria-label="Loading"></div><div class="rs-wait"></div>';

// ---------- the pages ----------
// game: { sheet(title, html, foot), body() the sheet's own element, picture(canvas, place, sign), count(word), open() is this page still up }
let G = null, turn = 0, up = null; // up: where one step back leads from a page below a list
function page(title, html, foot) {
  G.sheet(title, html, foot);
  const c = G.body().querySelector('canvas[data-pic]'); if (c) { try { G.picture(c, c.dataset.pic, c.dataset.sign); } catch (e) { c.parentNode.remove(); } }
  for (const a of G.body().parentNode.querySelectorAll('a[data-count]')) a.addEventListener('click', () => G.count(a.dataset.count));
}
const pic = (place, sign) => `<div class="rs-pic"><canvas width="1120" height="420" data-pic="${place}" data-sign="${esc(sign)}" role="img" aria-label="${esc(sign)}"></canvas></div>`;
const again = (fn) => { const b = G.body().querySelector('[data-again]'); if (b) b.onclick = fn; };
const trouble = (who) => `<p class="evc">We can't reach ${who} right now.</p><p class="note">Your life in the game is safe. Try again in a little while.</p><button class="act" data-again><span>Try again</span></button>`;

const HOME_RULE = 'These homes are real and for adults. They open outside the game, and game money does not work there.';
// at: how far down the list the player was, when they come back to it from one of its pages
async function homes(at) {
  up = null; const me = ++turn, title = 'Real homes', top = pic('home', 'TO LET') + rule(HOME_RULE);
  const foot = out(HOMES + '/listings', 'See all on PropertyLink', 'soft', 'homes-all') + out(HOMES + '/list-your-property-zambia', 'List your property', 'soft', 'homes-list');
  if (at == null) G.count('homes-open'); page(title, top + waiting, foot);
  let list; try { list = await ask('homes'); } catch (e) { if (me === turn && G.open(title)) { page(title, top + trouble('PropertyLink'), foot); again(() => homes()); } return; }
  if (me !== turn || !G.open(title)) return;
  const n = list.length, rooms = list.filter(h => h.beds === 1).length;
  const head = !n ? 'No homes to show here yet' : `${n} ${n === 1 ? 'home' : 'homes'} from PropertyLink`;
  const more = !n ? '<p class="note">Landlords can list on PropertyLink, free for up to 2 units. A new home shows here by itself.</p>' : rooms ? '' : '<p class="note">No single rooms yet. Landlords can list on PropertyLink, free for up to 2 units.</p>';
  page(title, top + `<h4 class="rs-h">${head}</h4>` + list.map((h, i) => `<button class="rs" data-i="${i}">${h.photos ? `<img class="rs-face ph" src="/api/homes/photo/${esc(h.id)}/0" alt="" loading="lazy" width="64" height="64">` : '<span class="rs-face" aria-hidden="true">🏠</span>'}<span><b>${esc(homeName(h))}</b><small>${esc([offer(h), h.area].filter(Boolean).join(' · '))}</small><span class="pr">${esc(homePrice(h))}</span></span><em aria-hidden="true">›</em></button>`).join('') + more, foot);
  G.body().querySelectorAll('img.ph').forEach(im => { im.onerror = () => { const s = document.createElement('span'); s.className = 'rs-face'; s.textContent = '🏠'; im.replaceWith(s); }; });
  G.body().querySelectorAll('[data-i]').forEach(b => { b.onclick = () => home(list[+b.dataset.i], G.body().scrollTop); });
  if (at) G.body().scrollTop = at;
}
function home(h, at = 0) {
  turn++; const facts = [offer(h), h.beds ? `${h.beds} ${h.beds === 1 ? 'bedroom' : 'bedrooms'}` : '', h.baths ? `${h.baths} ${h.baths === 1 ? 'bathroom' : 'bathrooms'}` : '', h.from ? 'From ' + h.from : ''].filter(Boolean);
  page('A real home', (h.photos ? `<img class="rs-photo" src="/api/homes/photo/${esc(h.id)}/0-large" alt="Photo of this home" width="600" height="400">` : pic('home', 'TO LET'))
    + `<div><h4 class="rs-h" style="font-size:22px">${esc(h.area || homeName(h))}</h4><p class="evc" style="margin:4px 0 0">${esc(homePrice(h))} <span class="note">real money</span></p></div><ul class="rs-facts">${facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`
    + rule('This opens PropertyLink, outside the game. It is for adults. Viewing a home there is free: never pay anybody to look.'),
    out(`${HOMES}/listings/${h.id}`, 'Open on PropertyLink', '', 'homes-go') + `<button id="rs-back">Back</button>`);
  const im = G.body().querySelector('.rs-photo'); if (im) im.onerror = () => im.remove(); backTo(() => homes(at));
}
function backTo(fn) { up = fn; const b = G.body().parentNode.querySelector('#rs-back'); if (b) b.onclick = fn; }

// A place shows its row only when real businesses are there: the list is asked for once, when the player first stands at such a place.
// If Mesa can't be reached there is simply no row, and the game goes on.
const here = place => { const w = AT[place], k = kept.businesses; return w && k ? k.list.filter(b => w.kinds.includes(b.kind)) : []; };
let looking = false;
function near(place, redraw) {
  if (!AT[place]) return 0; const n = here(place).length;
  if (!kept.businesses && !looking) { looking = true; ask('businesses').then(() => { if (here(place).length) redraw(); }, () => { setTimeout(() => { looking = false; }, 6e4); }); }
  return n;
}
// For somebody who runs a real business themselves. What is said here is what the two sites say about themselves; prices stay on the sites.
const YOURS = [
  { name: 'SMS with Zambox', kind: 'SMS for your business', face: '💬', bg: '#1f62b5', t: 'Send SMS to your own customers on MTN, Airtel and Zamtel.', facts: ['Pay for what you send', 'No monthly fee'], url: ZAMBOX + '/', go: 'Open Zambox', word: 'sms-go' },
  { name: 'WhatsApp with Mesa', kind: 'WhatsApp for your business', face: '🟢', bg: '#0f7a3a', t: 'An assistant answers your customers on your own WhatsApp number, day and night, from your price list.', facts: ['Orders and bookings', 'Free trial'], url: MESA + '/', go: 'Open Mesa', word: 'mesa-go' },
];
const yoursRows = () => '<h4 class="rs-h">Do you run a business?</h4>' + YOURS.map((y, i) => `<button class="rs" data-y="${i}"><span class="rs-face" style="background:${y.bg}" aria-hidden="true">${y.face}</span><span><b>${esc(y.name)}</b><small>${esc(y.t)}</small></span><em aria-hidden="true">›</em></button>`).join('');
function yours(y, from) {
  turn++; page('A real service', `<div class="rs-big"><span class="rs-face" style="background:${y.bg}" aria-hidden="true">${y.face}</span><div><h4>${esc(y.name)}</h4><span>${esc(y.kind)}</span></div></div><p class="evc">${esc(y.t)}</p><ul class="rs-facts">${y.facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>` + rule('This opens outside the game. It is for adults with a real business, and it costs real money.'),
    out(y.url, y.go, '', y.word) + '<button id="rs-back">Back</button>');
  backTo(from);
}
const SHOP_RULE = 'These businesses are real and for adults. They answer on WhatsApp, outside the game.';
async function businesses(place, at) {
  up = null; const me = ++turn, w = AT[place] || { t: 'Real businesses', pic: 'market' }, title = w.t, top = pic(w.pic, 'OPEN') + rule(SHOP_RULE);
  const foot = out(MESA + '/directory', 'See all on Mesa', 'soft', 'business-all');
  if (at == null) G.count('business-open'); page(title, top + waiting, foot);
  let list; try { list = await ask('businesses'); } catch (e) { if (me === turn && G.open(title)) { page(title, top + trouble('Mesa'), foot); again(() => businesses(place)); } return; }
  if (me !== turn || !G.open(title)) return;
  if (w.kinds) list = list.filter(b => w.kinds.includes(b.kind));
  page(title, top + (list.length ? '' : '<p class="evc">None here yet.</p><p class="note">When a business like this joins Mesa, it shows here by itself.</p>')
    + list.map((b, i) => `<button class="rs" data-i="${i}">${face(b)}<span><b>${esc(b.name)}</b><small>${esc(b.about || b.label)}</small></span><em aria-hidden="true">›</em></button>`).join('') + (place ? '' : yoursRows()), foot);
  G.body().querySelectorAll('[data-y]').forEach(x => { x.onclick = () => { const y = G.body().scrollTop; yours(YOURS[+x.dataset.y], () => businesses(place, y)); }; });
  G.body().querySelectorAll('[data-i]').forEach(x => { x.onclick = () => business(list[+x.dataset.i], place, G.body().scrollTop); });
  if (at) G.body().scrollTop = at;
}
function business(b, place, at = 0) {
  turn++; const facts = [{ always: 'Answers any time', open: 'Open now', closed: 'Closed now' }[b.hours], b.town, b.books ? 'Takes bookings' : '', b.mobileMoney ? 'Mobile money' : ''].filter(Boolean);
  page('A real business', `<div class="rs-big">${face(b)}<div><h4>${esc(b.name)}</h4><span>${esc(b.label)}</span></div></div>${b.about ? `<p class="evc">${esc(b.about)}</p>` : ''}<ul class="rs-facts">${facts.map(f => `<li>${esc(f)}</li>`).join('')}</ul>`
    + rule('This opens WhatsApp, outside the game. A real business will read your message and see your number. For adults.'),
    out(b.chat, 'Chat on WhatsApp', 'wa', 'business-chat') + `<button id="rs-back">Back</button>` + out(`${MESA}/businesses/${b.slug}`, 'More on Mesa', 'soft', 'business-page'));
  backTo(() => businesses(place, at));
}

LIZ.Services = { on, start(game) { G = game; }, homes, businesses, near, titleAt: p => AT[p] && AT[p].t, back() { if (!up || !(G.open('A real home') || G.open('A real business') || G.open('A real service'))) return false; const f = up; up = null; f(); return true; }, AT, _: { homeName, homePrice, offer, initials, money, ask, kept } };
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
