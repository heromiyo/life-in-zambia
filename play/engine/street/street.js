// Life in Zambia: the street, the screens and the controls.
// Money and needs are decided only by the Blood rules (rules.wasm, via life.js).
// The save lives in this browser only. The site keeps totals: how many phones play, and where they stop (engine/counts). Never whose.
'use strict';
{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const K = n => 'K' + Math.round(n).toLocaleString('en-ZM');
// ---------- saving: one small key-value store on this device ----------
// Reads come from memory; every write goes to the first place that works here: localStorage, then IndexedDB,
// then (only inside the claude.ai preview, where the page runs in a sandbox) the preview's private per-person storage.
// If none works, the game still plays, and the title says progress can't be saved in this browser.
const SAVE = 'liz.save.v2', PREF = 'liz.pref.v1', ONB = 'liz.onboard.v1', KEYS = [SAVE, PREF, ONB, 'liz.storyday', 'liz.seen', 'liz.choices.v1', 'liz.everyday.v1', 'liz.read.v1', 'liz.lived.v1', 'liz.counted.v1'];
const mem = {}; let saver = { kind: 'none', put() {} };
const store = {
  get(k) { return k in mem ? JSON.parse(JSON.stringify(mem[k])) : null; },
  set(k, v) { mem[k] = JSON.parse(JSON.stringify(v)); try { saver.put(k, mem[k]); } catch (e) { console.warn('save failed', e); } },
  del(k) { delete mem[k]; try { saver.put(k, null); } catch (e) { console.warn('delete failed', e); } },
};
// Where in the game the player is, for the totals of engine/counts. Without that file (an ad blocker, say) the game plays the same.
const count = (how, name) => { try { if (LIZ.Steps) LIZ.Steps[how](name); } catch (e) { /* counting never stops the game */ } };
const within = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
async function openStore() {
  try {
    if (window.claude && typeof window.claude.use === 'function') {
      const [db, user] = await within(Promise.all([window.claude.use('db'), window.claude.use('user')]), 15000);
      if (db && user) { const id = await within(user.id(), 8000); const doc = k => db.doc(`data/users/${id}/${k.replace(/\./g, '_')}`);
        await Promise.all(KEYS.map(async k => { try { const sn = await within(doc(k).get(), 8000); if (sn.exists && sn.data().json) mem[k] = JSON.parse(sn.data().json); } catch {} }));
        const queue = {}; let busy = false;
        const flush = async () => { if (busy) return; busy = true; while (Object.keys(queue).length) { const k = Object.keys(queue)[0], v = queue[k]; delete queue[k]; try { v === null ? await doc(k).delete() : await doc(k).set({ json: JSON.stringify(v), t: Date.now() }); } catch (e) { console.warn('preview save failed', e); } } busy = false; };
        saver = { kind: 'your Claude preview', put(k, v) { queue[k] = v; flush(); } }; return; }
    }
  } catch {}
  try { localStorage.setItem('liz.probe', '1'); if (localStorage.getItem('liz.probe') === '1') { localStorage.removeItem('liz.probe');
    for (const k of KEYS) { try { const v = localStorage.getItem(k); if (v) mem[k] = JSON.parse(v); } catch {} }
    saver = { kind: 'this browser', put(k, v) { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } }; return; } } catch {}
  try {
    const db = await within(new Promise((ok, no) => { const r = indexedDB.open('lifeinzambia', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), 4000);
    await Promise.all(KEYS.map(k => new Promise(ok => { const q = db.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => { if (q.result != null) mem[k] = q.result; ok(); }; q.onerror = () => ok(); })));
    saver = { kind: 'this browser', put(k, v) { const t = db.transaction('kv', 'readwrite').objectStore('kv'); v === null ? t.delete(k) : t.put(v, k); } }; return;
  } catch {}
}
const pref = { light: !!(self.LIZ_DEVICE && self.LIZ_DEVICE.lowEnd) || (/Android|iPhone|iPad/.test(navigator.userAgent) && (navigator.hardwareConcurrency || 4) <= 4) }; // light graphics on by default on low-end phones (engine/device)
const { OP, WHY } = ZedLife;

// ---------- two ways to draw the same game ----------
// Pictures (engine/pictures): simple moving drawings on a plain canvas. Every phone starts here: small, quick, no 3D chip.
// 3D: the full street. Only when the player turns it on, and only if this device can really draw it.
const can3D = () => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2') || c.getContext('webgl'); if (!g) return false; const l = g.getExtension('WEBGL_lose_context'); if (l) l.loseContext(); return true; } catch (e) { return false; } };
let FLAT = true;
const PIC = LIZ.Pictures, LOOK_IDS = { m1: 'Denim jacket', m2: 'Hoodie', m3: 'Suit', m4: 'Football kit', m5: 'Overalls', m6: 'Grey hood', f1: 'Office wear', f2: 'Pilot', f3: 'Printed dress', f4: 'Nurse', v1: 'Purple top', v2: 'Brown suit' };
// A person in the pictures: the same shape as a 3D person, with no model to download.
const flatPerson = id => { const o = { mesh: new THREE.Group(), id, mix: { update() {} }, now: 'idle', until: 0,
  play(n, fade, once) { o.now = { Walking_A: 'walk', Running_A: 'walk', Talk: 'talk', Working_A: 'talk', Interact: 'talk', Waving: 'wave', Cheering: 'cheer', Sit_Chair_Idle: 'sit', Sit_Floor_Idle: 'sit' }[n] || 'idle'; o.until = once ? performance.now() + 2600 : 0; } }; return o; };
const AVATARS = () => (FLAT ? Object.fromEntries(Object.entries(LOOK_IDS).map(([k, label]) => [k, { label }])) : Humans.manifest.avatars);
const loadScript = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('missing ' + src)); document.head.appendChild(s); });

// ---------- places (Lusaka) ----------
const PLACES = [
  { n: 'Home', sub: 'Your place in Matero', m: 'small-house-with-a-porch' },
  { n: 'Soweto Market', sub: 'Food, stalls and a buyer for everything', m: 'market' },
  { n: 'Minibus rank', sub: 'Conductors shout the routes', m: 'rank' },
  { n: 'Bank and mobile money', sub: 'Save your kwacha', m: 'corner-building' },
  { n: 'UNZA', sub: 'Great East Road campus · Computer Science DataLab', m: 'business-building' },
  { n: 'Hospital', sub: 'Open day and night', m: 'hospital' },
  { n: 'The mall', sub: 'Cinema, shops, car dealer', m: 'commercial-building' },
  { n: 'Football ground', sub: 'Kick about and penalties', m: 'pitch' },
  { n: 'Church', sub: 'Sunday service and weddings', m: 'church' },
  { n: 'Civic Centre', sub: 'Council offices', m: 'office-building' },
  { n: 'Library', sub: 'Study for free', m: 'shop-building' },
  { n: 'Airport', sub: 'Flights to Kitwe and Livingstone', m: 'large-warehouse' },
  { n: 'Nshima and music spot', sub: 'Food, music and friends', m: 'shop' },
  { n: 'Tech hub', sub: 'Coders wanted', m: 'apartment-building' },
  { n: 'Farm', sub: 'Maize fields on the edge of town', m: 'farm' },
  { n: 'School', sub: 'Teachers wanted', m: 'town-house' },
];
const JOBS = ['', 'Market helper', 'Minibus conductor', 'Farm worker', 'Shop assistant', 'Teacher', 'Nurse', 'Bank teller', 'Council clerk', 'Coder', 'Miner', 'Tour guide'];
const JOBAT = { 1: 1, 2: 2, 3: 14, 4: 6, 5: 15, 6: 5, 7: 3, 8: 9, 9: 13 };
const JOBNEED = { 1: 'no experience', 2: '1 friend at work', 3: 'no experience', 4: '3 friends', 5: 'study level 8', 6: 'study level 10', 7: 'study level 6', 8: 'study level 5', 9: 'study level 14' };
const HOMES = ['One room', 'Two rooms', 'House', 'Big house'];
const LOTS = [
  { em: '🏘️', t: 'Compound hustler', s: 'Born in Matero. One room, big family, everyone knows you.', p: ['One room in Matero, rent due in 7 days', 'Two friends already', 'K900 in your pocket'], go: 'Move into your room' },
  { em: '🏢', t: "Civil servant's child", s: 'Born in Chilenje. Your mother works at the Civic Centre.', p: ['Two rooms in Chilenje', 'A head start at school', 'K1,500 in your pocket'], go: 'Move into Chilenje' },
  { em: '🌽', t: 'Farm family from Kapiri', s: 'Born in Kapiri Mposhi. You came to Lusaka with mealie meal and strong hands.', p: ['Twelve days of mealie meal', 'Good with your hands', 'K600 in your pocket'], go: 'Catch the bus to Lusaka' },
  { em: '🚙', t: 'Well connected', s: 'Born in Kabulonga. Your uncle knows people.', p: ['A house, rent paid for four weeks', 'Your own car (just buy fuel)', 'K3,600 in your pocket'], go: 'Move into Kabulonga' },
];
const EVENTS = [null,
  ['Rain! The sky has opened on your way.', 'Pay a taxi K30 to the door', 'Wait under a shop veranda and chat'],
  ['Oh no, the minibus is stuck in a fuel queue.', 'Sit and wait', 'Walk the rest of the way'],
  ['Your cousin needs K200 for school fees.', 'Send K200 on mobile money', 'Say "Sorry, not this month"'],
  ['A neighbour is roasting chicken with nshima.', 'Buy a plate for K40', 'Keep walking, you are on a budget'],
  ['Kitchen party invite! Bring a gift.', 'Go with a K150 gift', 'Make an excuse'],
  ['Chipolopolo are playing tonight!', 'Watch with a friend at the music spot', 'Take an extra shift (+K60)'],
  ['No water in the taps today.', 'Wait for the water bowser', 'Carry buckets from the borehole'],
  ['Oh no! Your phone screen cracked.', 'Fix it at the market for K120', 'Ask your friend who repairs phones'],
  ['A neighbour invites you to a wedding visit.', 'Go and dance', 'Stay home'],
  ['Mealie meal went up at the corner shop.', 'Buy a small bag for K60', 'Skip a meal'],
  ['ZESCO cut the power tonight. Neighbours are outside by a fire.', 'Join them and tell stories', 'Try to sleep in the heat'],
  ['A friend says a scheme will double your money. Sounds too good.', 'Go to a free study session instead', 'Put K220 into the scheme'],
  ['Church needs help moving chairs.', 'Help out', 'Give K40 instead'],
  ['Sunday barbecue at a friend\u2019s place.', 'Bring drinks for K30', 'Help cook and dance'],
  ['A neighbour needs help at their stall.', 'Help for K180', 'Help for free, as a friend'],
  ['Traffic jam on Cairo Road. Nothing is moving.', 'Sit it out in the minibus', 'Pay K90 for a taxi through back roads'],
  ['A relative is visiting from the village.', 'Buy them lunch for K100', 'Show them around town'],
  ['Community clean-up on Saturday.', 'Join in', 'Stay home'],
];
const NEEDS = [['food', 'Food', '#f0a030'], ['rest', 'Rest', '#5fa0e0'], ['clean', 'Clean', '#5fd0c8'], ['fun', 'Fun', '#e070b0'], ['social', 'Friends', '#7fd38f']];

// ---------- state ----------
let WORLD = null; // the Blood street simulation (engine/world): fireworks and crowds
let Z = null, L = null, FACTS = [], SETTINGS = null, look = null, seed = 0, saveLog = [], lastNow = 0;
let scene, cam, ren, clock3 = new THREE.Clock(), me = null, crowd = [], cars = [], sun, hemi, sky, streetLights = [], lampMat, windowMat, fireworks = null, ADS = [];
const W = { tx: 0, tz: 0, zoom: 1, yaw: .6, follow: true };

// ---------- UI state: one store ----------
// Every screen change goes through setUI(patch); renderScreens() then shows exactly the one right screen from `ui`.
// Life itself (money, needs, time, place) is not here: the rules (L and its log) stay the only source of truth for that.
// screen: 'title' | 'maker' | 'lot' (birth lottery, then home) | 'yin' (You're in) | 'story' | 'game' | 'loading' (only the street)
const ui = {
  screen: 'title', lotStep: 'family', startMode: 'story',
  storyPanel: false,      // the story panel is up (it hides while the years rewind and during the countdown)
  year: null,             // the big year over the street: null, 'rewind' or 'count'
  chapter: -1, route: [], // the chapter on screen and the road through the chapters
  sheet: null,            // title of the open sheet, or null
  phoneOpen: false,       // the open sheet is drawn as the phone
};
const SCREEN_EL = { title: 'title', maker: 'maker', lot: 'lot', yin: 'yin', story: 'story', game: 'hud' };
let shownScreen = 'title', booted = false;
function setUI(patch) { Object.assign(ui, patch); renderScreens(); }
function renderScreens() {
  for (const s in SCREEN_EL) { const el = $(SCREEN_EL[s]); if (el) el.hidden = s !== ui.screen || (s === 'story' && !ui.storyPanel); }
  $('year').hidden = !ui.year;
  const sh = $('sheet'); sh.hidden = !ui.sheet; sh.classList.toggle('phone', !!ui.sheet && ui.phoneOpen); $('s-back').hidden = !ui.sheet || !ui.phoneOpen || ui.sheet === 'Phone';
  if (booted) { const seat = { title: 'ready', maker: 'play', lot: ui.lotStep === 'family' ? 'who' : 'family', yin: 'house' }[ui.screen]; if (seat) count('at', seat); }
  document.body.dataset.screen = ui.screen; $('nv-year').hidden = !!(guest || CONTENT.trial); document.body.classList.toggle('sheet-open', !!ui.sheet);
  if (shownScreen !== ui.screen) { const was = shownScreen; shownScreen = ui.screen; if (ui.screen === 'title' && was !== 'title') { titlePhotos(); titleSpin(); } }
  syncBack();
}
// The phone's own Back button follows the same store: one press is one step back inside the game, and only the title lets it leave.
// Browsers skip history entries a page adds by itself, so a few are laid down with the player's own taps, and taken up again on the title.
const STEPS = 8; let depth = 0, unwinding = false, backing = false, touched = -1e9, backT = 0; try { depth = (history.state && history.state.liz) | 0; } catch (e) { /* a page without history */ }
const canBack = () => !!ui.sheet || ui.screen !== 'title';
function layBack() { if (unwinding || !canBack() || performance.now() - touched > 4000) return; try { while (depth < STEPS) { history.pushState({ liz: depth + 1 }, ''); depth++; } } catch (e) { /* Back then leaves the page, as before */ } }
function syncBack() { // checked after this turn, so close-then-open does not flicker
  clearTimeout(backT); backT = setTimeout(() => { if (canBack()) return layBack(); if (!depth || unwinding) return; const n = depth; depth = 0; unwinding = true; setTimeout(() => { unwinding = false; }, 800); try { history.go(-n); } catch (e) { unwinding = false; } }, 0);
}
for (const t of ['click', 'keydown']) addEventListener(t, () => { if (backing) return; touched = performance.now(); setTimeout(layBack, 0); }, true);
addEventListener('popstate', e => { const at = (e.state && e.state.liz) | 0, went = depth - at; depth = at; if (unwinding) { unwinding = false; return layBack(); } if (went > 0) { backing = true; touched = -1e9; /* no new entries until the player taps again: the browser would skip all of them */ try { goBack(); } finally { backing = false; } } });
function goBack() {
  if (walkIn.on) return self.LIZ_WALK.leave();
  if (ui.sheet && REAL.back()) return; if (ui.sheet) { if (L && L.get('event')) return goHome(); /* it waits there until it is answered */ if (ui.phoneOpen && ui.sheet !== 'Phone') return phoneHome(); return closeSheet(); }
  const b = { maker: 'mk-back', lot: 'lt-back', yin: 'yi-back' }[ui.screen]; if (b) return $(b).click();
  if (ui.screen === 'story') return stepBack(); if (ui.screen === 'game') return goHome(); renderScreens();
}
// ---------- going back, and going home ----------
// storyPrev is set by the page of the story that is open: what one step back means there. road goes up when the player leaves, so
// whatever the story still had running (the years turning, the countdown, a scene on its way) stops and never draws over the new place.
let storyPrev = null, road = 0;
function stepBack() { (storyPrev || goHome)(); }
// Home from anywhere. Everything is saved at every step already, so nothing is asked and nothing is lost: Continue comes back to the same words.
function goHome() {
  road++; playScene.n = (playScene.n || 0) + 1; startLine = -1; storyPrev = null; clearInterval(enterGame.t); if (walkIn.on) self.LIZ_WALK.leave(); DIRECTOR.stop();
  if (trip) { if (trip.vehicle) scene.remove(trip.vehicle); if (me) me.mesh.visible = true; trip = null; }
  if (guest) { guest = null; L = null; look = null; } // a friend's moment was never a life on this phone
  photoMode = false; newYear.big = false; flat.see = null; flat.sad = ''; flat.holds = null; $('wipe').classList.remove('rw'); W.ease = 2.2; storyClock = { h: 23.8, out: false }; setEra(2026); showLabels(false);
  setUI({ screen: 'title', storyPanel: false, year: null, sheet: null, phoneOpen: false });
  const mk = PLACES[1].b; W.tx = mk.x - 6; W.tz = mk.z - Math.sign(mk.z) * 9; W.yaw = (mk.z > 0 ? Math.PI : 0) + .5; W.follow = false; W.zoom = 1.5; W.pitch = .28; W.lift = 3.5; camSnap = true;
  titleButtons(); ($('b-cont').hidden ? $('b-new') : $('b-cont')).focus({ preventScroll: true });
}
document.querySelectorAll('[data-home]').forEach(b => { b.onclick = goHome; }); $('nv-back').onclick = stepBack; $('nv-year').onclick = () => timeline();
// Keys: Escape closes what is open, or goes back a step on the way in. In the story, left and right turn the page like a book.
let byKey = false; addEventListener('pointerdown', () => { byKey = false; }, true);
addEventListener('keydown', e => {
  byKey = true; if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === 'Escape') { if (ui.sheet || ['maker', 'lot', 'yin'].includes(ui.screen)) goBack(); return; }
  if (ui.screen !== 'story' || !ui.storyPanel || ui.sheet || e.repeat) return;
  if (e.key === 'ArrowLeft') { e.preventDefault(); stepBack(); } if (e.key === 'ArrowRight') { const go = $('st-foot').querySelectorAll('.go'); if (go.length === 1) { e.preventDefault(); go[0].click(); } }
});
// The story draws new buttons at every step. Somebody who plays by keys stays on them, and never has to find them again.
new MutationObserver(() => { if (!byKey || ui.sheet || (document.activeElement && document.activeElement !== document.body)) return; const b = $('st-foot').querySelector('.go'); if (b) b.focus({ preventScroll: true }); }).observe($('st-foot'), { childList: true });

// ---------- helpers ----------
let toastT = 0;
function toast(t) { const e = $('toast'); e.textContent = t; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, Math.max(2600, t.length * 60)); }
function sheet(title, html, foot = '') { $('s-title').textContent = title; $('s-in').innerHTML = html; $('s-foot').innerHTML = foot; $('s-foot').hidden = !foot; setUI({ sheet: title }); }
function closeSheet() { setUI({ sheet: null, phoneOpen: false }); }
// Real homes and businesses (engine/services): the game gives them its own sheet and its own pictures, in the style this device shows.
const REAL = LIZ.Services || { on: false, start() {}, back: () => false, near: () => 0 }; // without that file the game plays on, with no real services
REAL.start({ sheet, body: () => $('s-in'), open: t => ui.sheet === t, count: w => { if (window.LIZ_COUNT) window.LIZ_COUNT(w); },
  picture(c, place, sign) {
    const w = c.width, h = c.height, g = c.getContext('2d'), o = { w, h, vw: w, vh: h, t: 2.2, place, year: 2026, hour: 15, span: 5, still: true, people: [{ look: 'f3', x: -2.4, d: .2, pose: 'talk', face: 1 }, { look: 'm1', x: -1.5, d: .5, pose: 'idle', face: -1 }] };
    const im = VIEW && VIEW.still ? VIEW.still(o, w, h) : null; if (im) g.drawImage(im, 0, 0, w, h); else PIC.picture(g, o);
    const x = w * .76, y = h * .2, sw = w * .3, sh = h * .34; for (const k of [-.36, .36]) PIC.kit.box(g, '#5b3a22', x + sw * k - 9, y, 18, h); PIC.kit.box(g, '#5b3a22', x - sw / 2 - 8, y - 8, sw + 16, sh + 16); PIC.kit.sign(g, sign, x, y, sw, sh, '#f3ead2', '#1c0f00'); // a painted board on two posts
  } });
$('s-x').onclick = closeSheet; $('s-back').onclick = () => { if (!REAL.back()) phoneHome(); }; $('sheet').addEventListener('click', e => { if (e.target.id === 'sheet' && !L?.get('event')) closeSheet(); });
const hourOf = () => (L.get('min') % 1440) / 60 | 0, dayOf = () => L.get('min') / 1440 | 0;
const timeStr = m => String((m % 1440) / 60 | 0).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
let PHOTOS = [];
const DATALAB = { kind: 'Place', title: 'UNZA DataLab, Great East Road campus', sub: 'Department of Computer Science, School of Natural Sciences', facts: [
  { text: "The University of Zambia's DataLab Research Group, in the Department of Computer Science, works on data mining, digital libraries and technology-enhanced learning.", publisher: 'UNZA DataLab', date: null, url: 'https://datalab.unza.zm/home', more: [{ publisher: 'Networked Digital Library of Theses and Dissertations', url: 'https://ndltd.org/directory/board-of-directors/lighton-phiri/' }] }] };
const CH_PHOTO = { chachacha: ['chilenje394', 'Chilenje House 394, where Kaunda lived from 1960 to 1962'], kwacha1968: ['kaunda1970', 'President Kaunda at the Hoechst works, Frankfurt, 3 May 1970'], oneparty: ['kaunda1977', 'President Kaunda on a visit to the Netherlands, 13 June 1977'], tazara: ['tazara', 'A TAZARA train on the Lusaka to Dar es Salaam service, 2018'], riots1986: ['kaunda1986', 'President Kaunda, photographed 15 April 1986'], thirdterm2001: ['lusaka2002', 'Lusaka, February 2002'], afcon2012: ['cairo2010', 'Cairo Road, Lusaka, 21 June 2010'], rebase2013: ['downtown', 'Downtown Lusaka and FINDECO House, 8 December 2013'] };
const small = p => (innerWidth <= 760 ? p.file.replace(/photos\/(.+)\.jpg$/, 'photos/small/$1.webp') : p.file); // a phone gets a photo its own size, a quarter of the data
const photoHTML = (id, caption) => { const p = PHOTOS.find(x => x.id === id); if (!p) return ''; return `<figure class="ph"><img src="${esc(small(p))}" onerror="this.onerror=null;this.src='${esc(p.file)}'" alt="${esc(caption)}" loading="lazy" width="${p.w}" height="${p.h}"><figcaption>${esc(caption)}<small>Real photo: ${esc(p.artist)}, ${esc(p.licence)}${p.note ? ', ' + esc(p.note.toLowerCase()) : ''} · <a href="${esc(p.page)}" target="_blank" rel="noopener noreferrer">Wikimedia Commons</a></small></figcaption></figure>`; };
const src = f => `<div class="src ${f.side || ''}"><p>${esc(f.text)}</p><small>${esc(f.publisher)}${f.date ? ', ' + esc(f.date) : ''} · <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">Open source</a>${(f.more || []).map(m => ` · <a href="${esc(m.url)}" target="_blank" rel="noopener noreferrer">${esc(m.publisher.split(' (')[0])}</a>`).join('')}</small></div>`;

// ---------- city models ----------
let CITY = null;
function parseCity(buf) {
  const dv = new DataView(buf), hl = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))), base = 4 + hl, out = {};
  for (const [name, e] of Object.entries(head)) {
    const q = new Uint16Array(buf, base + e.o, e.v * 3), nb = new Uint8Array(buf, base + e.o + e.v * 6, e.v * 3), cb = new Uint8Array(buf, base + e.o + e.v * 9, e.v * 3);
    const P = new Float32Array(e.v * 3), N = new Float32Array(e.v * 3), C = new Float32Array(e.v * 3);
    for (let i = 0; i < e.v; i++) for (let k = 0; k < 3; k++) {
      P[i * 3 + k] = e.lo[k] + q[i * 3 + k] * e.s; const n = nb[i * 3 + k]; N[i * 3 + k] = (n > 127 ? n - 256 : n) / 127; const c = cb[i * 3 + k] / 255; C[i * 3 + k] = c * c;
    }
    const ix = e.w ? new Uint32Array(buf, base + e.io, e.i) : new Uint16Array(buf, base + e.io, e.i);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setIndex(new THREE.BufferAttribute(ix.slice(), 1));
    // sit on the ground, centred
    g.translate(-(e.lo[0] + e.hi[0]) / 2, -e.lo[1], -(e.lo[2] + e.hi[2]) / 2); g.computeBoundingBox();
    out[name] = g;
  }
  return out;
}
let MAT = null;
function model(name, x, z, rot = 0, s = 1) { const g = CITY && CITY[name]; if (!g) return null; const m = new THREE.Mesh(g, MAT); m.position.set(x, 0, z); m.rotation.y = rot; m.scale.setScalar(s); m.castShadow = !pref.light; m.receiveShadow = !pref.light; scene.add(m); return m; }
const instGroups = {};
function inst(name, x, z, rot = 0, s = 1, years = null) { const k = years ? name + '|' + years.join('|') : name; (instGroups[k] = instGroups[k] || []).push([x, z, rot, s]); }
function flushInst() { const o = new THREE.Object3D(); for (const [key, list] of CITY ? Object.entries(instGroups) : []) { const [name, y0, y1] = key.split('|'), g = CITY[name]; if (!g) continue; const im = new THREE.InstancedMesh(g, MAT, list.length); list.forEach(([x, z, r, s], i) => { o.position.set(x, 0, z); o.rotation.set(0, r, 0); o.scale.setScalar(s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }); im.castShadow = !pref.light; im.frustumCulled = false; if (y0) im.userData.era = [+y0, +y1]; scene.add(im); } }

function label(text, sub) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = '#0d1410e0'; g.beginPath(); g.roundRect ? g.roundRect(4, 14, 504, 100, 24) : g.rect(4, 14, 504, 100); g.fill();
  g.fillStyle = '#ef7d00'; g.fillRect(4, 14, 14, 100);
  g.fillStyle = '#fff'; g.font = '800 42px Nunito Sans, sans-serif'; g.fillText(text, 34, 62);
  g.fillStyle = '#a9b8ad'; g.font = '600 26px Nunito Sans, sans-serif'; g.fillText(sub, 34, 98);
  const t = new THREE.CanvasTexture(c); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: true, transparent: true })); s.scale.set(16, 4, 1); s.userData.label = true; return s;
}
function billboardTex(ad) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = ad.bg; g.fillRect(0, 0, 512, 256); g.fillStyle = ad.fg; g.font = '800 54px Rowdies, Nunito Sans, sans-serif'; g.fillText(ad.t, 28, 110); g.font = '700 30px Nunito Sans, sans-serif'; g.fillText(ad.s, 30, 168);
  g.fillStyle = '#000a'; g.fillRect(400, 214, 104, 34); g.fillStyle = '#fff'; g.font = '700 22px Nunito Sans, sans-serif'; g.fillText('Advert', 414, 239);
  const t = new THREE.CanvasTexture(c); return t;
}

// ---------- building the street ----------
const STREETS = [-146, -104, -62, -20, 20, 62, 104, 146];
const pos = p => Z.spot(0, p);
function buildFlat() { // the same places and lights the rest of the game talks to, with nothing to draw in 3D
  scene = new THREE.Scene(); sky = new THREE.Color('#8ec9e8'); scene.background = sky; scene.fog = new THREE.Fog(sky, 140, 330); hemi = new THREE.HemisphereLight(); lamp = new THREE.PointLight(); sun = new THREE.DirectionalLight(); scene.add(sun, sun.target);
  PLACES.forEach((pl, i) => { const p = pos(i), side = p.z > 0 ? 1 : -1; pl.at = new THREE.Vector3(p.x + 4.5, 0, p.z); pl.b = new THREE.Vector3(p.x + 12, 0, p.z + side * 2); }); buildCity.hits = [];
}
function buildCity() {
  if (FLAT) return buildFlat();
  scene = new THREE.Scene(); sky = new THREE.Color('#8ec9e8'); scene.background = sky; scene.fog = new THREE.Fog(sky, 140, 330);
  hemi = new THREE.HemisphereLight('#ffffff', '#6a5a3a', .85); scene.add(hemi); lamp = new THREE.PointLight('#ffc77a', 0, 30, 1.6); scene.add(lamp);
  sun = new THREE.DirectionalLight('#fff1d6', .8); sun.position.set(60, 120, 40); scene.add(sun); scene.add(sun.target);
  if (!pref.light) { sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.far = 300; }
  MAT = new THREE.MeshLambertMaterial({ vertexColors: true });
  // red earth, grass blocks, tar roads
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(700, 400), new THREE.MeshLambertMaterial({ color: '#7c4b2f' })); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const grassM = new THREE.MeshLambertMaterial({ color: '#5d7a36' }), roadM = new THREE.MeshLambertMaterial({ color: '#3b3d3f' }), lineM = new THREE.MeshBasicMaterial({ color: '#e8d26a' }), walkM = new THREE.MeshLambertMaterial({ color: '#c9b9a0' });
  const flat = (w, d, x, z, m, y = .02) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.x = -Math.PI / 2; p.position.set(x, y, z); p.receiveShadow = true; scene.add(p); return p; };
  for (let i = 0; i < STREETS.length - 1; i++) for (const z of [-46, 46]) flat(30, 44, (STREETS[i] + STREETS[i + 1]) / 2, z, grassM, .01);
  flat(340, 13, 0, 0, roadM, .03); flat(340, 2.2, 0, 7.6, walkM, .04); flat(340, 2.2, 0, -7.6, walkM, .04);
  for (let x = -165; x < 165; x += 8) flat(3.2, .25, x, 0, lineM, .05);
  for (const x of STREETS) { flat(7, 150, x, 0, roadM, .025); }
  const cairo = label('Cairo Road', 'Lusaka'); cairo.position.set(-8, 7, -9); cairo.scale.set(12, 3, 1); scene.add(cairo);
  // places
  PLACES.forEach((pl, i) => {
    const p = pos(i), side = p.z > 0 ? 1 : -1, bx = p.x + 12, bz = p.z + side * 2, rot = -Math.PI / 2;
    pl.at = new THREE.Vector3(p.x + 4.5, 0, p.z); pl.b = new THREE.Vector3(bx, 0, bz);
    if (pl.m === 'market') { [[0, 0], [5, 3], [-4, 4], [3, -5], [-3, -4], [7, -2]].forEach(([dx, dz], k) => inst(['green-market-stall', 'red-market-stall', 'market-stand'][k % 3], bx + dx, bz + dz, k)); inst('fruit-stand', bx + 1, bz + 7); inst('crate-of-potatoes', bx - 5, bz); inst('wooden-cart', bx + 8, bz + 5, 1); }
    else if (pl.m === 'rank') { const bus = model('city-bus', bx + 2, bz, 0); if (bus) era(bus, MODERN); inst('van', bx + 8, bz - 3, .2, 1, [MODERN, 9999]); inst('van', bx - 5, bz + 2, -.1, 1, [MODERN, 9999]); inst('bench', bx + 2, bz + 8); oldBus(bx + 2, bz - side * 1.5); oldCar(bx - 5, bz + 2, 1.4, '#6f7f6a'); }
    else if (pl.m === 'pitch') { flat(26, 16, bx + 2, bz, new THREE.MeshLambertMaterial({ color: '#4f9a3c' }), .06); const pm = new THREE.MeshBasicMaterial({ color: '#fff' }); for (const dx of [-12, 12]) { const g = new THREE.Mesh(new THREE.BoxGeometry(.3, 2.4, 6), pm); g.position.set(bx + 2 + dx, 1.2, bz); scene.add(g); } inst('bench', bx + 2, bz + 9.5); }
    else if (pl.m === 'farm') { for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) inst((r + c) % 2 ? 'corn-plant' : 'ripe-corn-plant', bx - 6 + c * 2.4, bz - 8 + r * 2.2); model('village-house', bx + 10, bz + 6, rot); inst('cow', bx + 4, bz + 9, 1); inst('cute-chicken', bx + 7, bz + 3); inst('stone-well', bx + 12, bz - 4); }
    else { pl.mesh = model(pl.m, bx, bz, rot); // the big modern blocks stand only in the later years; before that, the low brick building that came first
      if (pl.mesh && /apartment|commercial|office|business|corner|shop|warehouse|town-house/.test(pl.m)) { era(pl.mesh, MODERN); if (!/mall|hub/i.test(pl.n)) oldBuilding(bx, bz, side, { long: 15, sign: OLD_SIGN[i] || '' }); } }
    const lb = label(pl.n, pl.sub); const hgt = pl.mesh ? pl.mesh.geometry.boundingBox.max.y : 4; lb.position.set(bx, Math.min(hgt, 16) + 3, bz); scene.add(lb); pl.label = lb;
    // a tap target that covers the plot
    const hit = new THREE.Mesh(new THREE.BoxGeometry(22, 14, 20), new THREE.MeshBasicMaterial({ visible: false })); hit.position.set(bx, 7, bz); hit.userData.place = i; scene.add(hit); (buildCity.hits = buildCity.hits || []).push(hit);
  });
  // filler buildings so the street feels full
  const fill = ['family-house', 'little-house', 'two-story-house', 'suburban-house', 'corner-shop-building', 'city-apartment-building', 'house'];
  let k = 0;
  for (let i = 0; i < STREETS.length - 1; i++) for (const z of [-30, 30]) { const x = (STREETS[i] + STREETS[i + 1]) / 2 - 2; if (PLACES.some(p => Math.abs(p.b.x - x) < 10 && Math.abs(p.b.z - z) < 14)) continue; const f = fill[k++ % fill.length], m = model(f, x, z, z > 0 ? Math.PI : 0, .9); if (m && /shop|apartment|two-story/.test(f)) { era(m, MODERN); const o = model('village-house', x, z, z > 0 ? Math.PI : 0, .9); if (o) era(o, 0, MODERN - 1); } }
  // trees, lights, people-sized things
  for (let x = -160; x <= 160; x += 16) { inst('street-light', x, 9.2, 0); inst('street-light', x + 8, -9.2, Math.PI); }
  const trees = ['low-poly-savanna-acacia-tree', 'broad-green-tree', 'round-tree', 'tree-with-a-full-crown', 'palm'];
  let sd = 1964; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
  const clear = (x, z, r) => !PLACES.some(p => Math.abs(p.b.x - x) < r && Math.abs(p.b.z - z) < r) && !STREETS.some(sx => Math.abs(sx - x) < 6);
  // back rows of houses so every view has a town behind it
  const back = ['family-house', 'little-house', 'suburban-house', 'house', 'two-story-house', 'village-house'];
  for (let i = 0; i < STREETS.length - 1; i++) for (const z of [-62, -84, 62, 84]) for (const dx of [-10, 10]) { const x = (STREETS[i] + STREETS[i + 1]) / 2 + dx + (rnd() - .5) * 3; if (!clear(x, z, 16)) continue; const bn = back[(i * 7 + (z > 0 ? 3 : 0) + (dx > 0 ? 1 : 0)) % back.length], bm = model(bn, x, z + (rnd() - .5) * 4, z > 0 ? Math.PI : 0, .85 + rnd() * .2); if (bm && /two-story|suburban/.test(bn)) era(bm, MODERN); }
  for (let i = 0; i < 140; i++) { const x = -170 + rnd() * 340, z = (rnd() < .5 ? -1 : 1) * (48 + rnd() * 80), t = trees[i % 5]; if (!clear(x, z, 20)) continue; inst(t, x, z, rnd() * 6, t.startsWith('low') ? 3.2 : 1); }
  model('water-tower', -150, -80, 0, .9);
  // adverts: free while we launch, placed at random; real ones come from the portal after review
  ADS = [{ t: 'Your shop here', s: 'Free boards open soon', bg: '#198a00', fg: '#fff' }, { t: 'Sell on this board', s: 'Free, opening soon', bg: '#ef7d00', fg: '#1c0f00' }, { t: 'Life in Zambia', s: 'lifeinzambia.com', bg: '#1f62b5', fg: '#fff' }];
  [[-84, 11, 0], [40, -11, Math.PI], [124, 11, 0], [-124, -11, Math.PI]].forEach(([x, z, r], i) => { const b = model('billboard', x, z, r); const ad = ADS[(i + (Math.random() * 3 | 0)) % ADS.length]; const pl = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), new THREE.MeshBasicMaterial({ map: billboardTex(ad) })); pl.position.set(x, 3.6, z + (r ? -.35 : .35)); pl.rotation.y = r; scene.add(pl); pl.userData.modern = true; if (b) b.userData.modern = true; });
  buildLandmarks();
  flushInst();
  // the lamps, as small glows we can switch off when ZESCO cuts power
  lampMat = new THREE.MeshBasicMaterial({ color: '#ffe9a8' });
  const lg = new THREE.SphereGeometry(.35, 6, 4);
  for (let x = -160; x <= 160; x += 16) for (const [dx, z] of [[0, 9.2], [8, -9.2]]) { const s = new THREE.Mesh(lg, lampMat); s.position.set(x + dx, 5.8, z * .86); scene.add(s); streetLights.push(s); }
  // traffic: minibuses (vans) and blue taxis on Cairo Road
  const nCars = pref.light ? 5 : 10;
  for (let i = 0; i < nCars; i++) { const m = model(['van', 'taxi', 'sedan', 'van', 'suv', 'truck'][i % 6], 0, 0, 0, .9); if (!m) continue; const lane = i % 2 ? 2.6 : -2.6; cars.push({ m, lane, x: -170 + i * 37, v: (i % 2 ? -1 : 1) * (9 + (i % 3) * 3) }); }
  // the few cars of the early years: round, slow and far apart
  [['#2f4a3a', -2.6], ['#8a2f26', 2.6], ['#d8cfb8', -2.6]].forEach(([c, lane], i) => { const m = oldCar(0, 0, 0, c); cars.push({ m, lane, x: -120 + i * 95, v: (lane > 0 ? -1 : 1) * 6, old: true }); });
  buildRoom();
}


// ---------- the early years: low brick and whitewash, iron roofs, painted names, no glass fronts ----------
const MODERN = 1980; // the year the taller shops, minibuses and blocks take over the street
const OLD_SIGN = { 3: 'BANK', 4: 'UNIVERSITY', 9: 'CIVIC OFFICES', 10: 'LIBRARY', 11: 'AIRPORT', 12: 'TEA ROOM', 15: 'SCHOOL' };
function slab(w, h, d, color, x, y, z, parent, rx = 0) { const m = box(w, h, d, color, x, y, z, parent); m.rotation.x = rx; return m; }
function oldBuilding(x, z, side, { long = 13, sign = '', wall = '#e9dfc8', roof = '#8f5a44', door = '#5b3a22' } = {}) {
  const g = era(new THREE.Group(), 0, MODERN - 1); g.position.set(x, 0, z); g.rotation.y = side > 0 ? Math.PI : 0; scene.add(g); // the front faces +z inside the group
  box(long, 3.3, 6, wall, 0, 1.65, -1, g); box(long + .1, .5, 6.1, '#a5542f', 0, .25, -1, g); // red polished plinth
  slab(long + 1, .14, 4.2, roof, 0, 4.15, .85, g, .42); slab(long + 1, .14, 4.2, roof, 0, 4.15, -2.85, g, -.42); // iron roof, two slopes
  slab(long + .6, .1, 2.6, '#9c9488', 0, 2.85, 3.2, g, .14); // veranda
  for (let c = -long / 2 + .5; c <= long / 2 - .4; c += (long - 1) / 4) box(.16, 2.7, .16, '#6b4a2a', c, 1.35, 4.3, g);
  box(1.1, 2.1, .1, door, 0, 1.3, 2.04, g); box(.08, .08, .1, '#d8b25a', .4, 1.3, 2.12, g);
  for (const c of [-long / 2 + 1.9, -long / 2 + 4.2, long / 2 - 4.2, long / 2 - 1.9]) { box(1.25, 1.15, .06, '#f6f1e2', c, 1.9, 2.02, g); box(1.02, .92, .06, '#3a4a4c', c, 1.9, 2.05, g); box(.07, .92, .07, '#f6f1e2', c, 1.9, 2.07, g); box(1.02, .07, .07, '#f6f1e2', c, 1.9, 2.07, g); }
  if (sign) { const s = new THREE.Mesh(new THREE.PlaneGeometry(5, .8), new THREE.MeshLambertMaterial({ map: signTex(sign, '', wall, '#5b2f1c', 512, 82) })); s.position.set(0, 2.95, 2.06); g.add(s); }
  return g;
}
function wheels(g, xs, zs, r) { const geo = new THREE.CylinderGeometry(r, r, .22, 12), m = new THREE.MeshLambertMaterial({ color: '#1c1c1c' }); for (const x of xs) for (const z of zs) { const w = new THREE.Mesh(geo, m); w.rotation.z = Math.PI / 2; w.position.set(x, r, z); g.add(w); } }
function oldCar(x, z, rot, color) { // a small saloon with a round roof, drawn nose to +z
  const g = era(new THREE.Group(), 0, MODERN - 1); g.position.set(x, 0, z); g.rotation.y = rot; scene.add(g);
  box(1.5, .62, 3.7, color, 0, .72, 0, g); box(1.1, .3, 1.1, color, 0, 1.1, 1.2, g); const top = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshLambertMaterial({ color })); top.scale.set(.7, .62, 1.15); top.position.set(0, 1.12, -.35); g.add(top);
  box(1.36, .32, 1.5, '#2c3a40', 0, 1.32, -.35, g); box(1.56, .12, .14, '#d9d9d2', 0, .5, 1.88, g); box(1.56, .12, .14, '#d9d9d2', 0, .5, -1.88, g); wheels(g, [-.72, .72], [-1.2, 1.2], .33);
  return g;
}
function oldBus(x, z) { // a bonneted country bus with a roof rack
  const g = era(new THREE.Group(), 0, MODERN - 1); g.position.set(x, 0, z); scene.add(g);
  box(2.3, 2.1, 7.2, '#c9b98c', 0, 1.9, -.6, g); box(2.34, .7, 7.24, '#7a2f22', 0, 1.15, -.6, g); box(1.5, 1, 1.6, '#7a2f22', 0, 1.15, 3.7, g); for (let k = 0; k < 6; k++) for (const s of [-1, 1]) box(.04, .7, .8, '#33444a', s * 1.17, 2.3, -3.6 + k * 1.15, g);
  box(1.9, .7, .05, '#33444a', 0, 2.3, 3.02, g); box(2, .1, 5, '#5a4630', 0, 3.1, -.8, g); box(.9, .5, 1.2, '#8a6a42', -.3, 3.4, -1.6, g); box(.7, .6, .8, '#4a6a8a', .4, 3.45, .2, g); wheels(g, [-1, 1], [-3, 2.9], .48);
  return g;
}

// ---------- inside a family home ----------
// A room with its fourth wall open, like a stage. It sits past the edge of town and shows only while a scene is inside it.
const ROOM = new THREE.Vector3(300, 0, 0); let roomSet = null;
function buildRoom() {
  const g = roomSet = new THREE.Group(); g.position.copy(ROOM); g.visible = false; scene.add(g);
  const early = [0, 1999], late = [2000, 9999], put = (o, y) => { if (y) o.userData.era = y.slice(); return o; };
  const dark = new THREE.Mesh(new THREE.BoxGeometry(60, 30, 60), new THREE.MeshBasicMaterial({ color: '#0a0806', side: THREE.BackSide, fog: false })); dark.position.y = 14.9; g.add(dark);
  box(11, .1, 8, '#7d2f20', 0, .01, .6, g); // red polished floor
  box(11, 3.2, .2, '#cdb98f', 0, 1.6, 4.6, g); box(.2, 3.2, 8, '#bda87e', -5.5, 1.6, .6, g); box(.2, 3.2, 8, '#bda87e', 5.5, 1.6, .6, g); // walls
  box(11, .5, .24, '#7c4a2e', 0, .25, 4.5, g); for (let x = -5; x <= 5; x += 2.5) box(.14, .14, 8, '#4a3220', x, 3.15, .6, g); // dado and roof poles
  box(1.1, 2.2, .1, '#5b3a22', -3.6, 1.1, 4.46, g); box(1.3, .1, .14, '#3f2817', -3.6, 2.25, 4.45, g); box(.08, .08, .14, '#d8b25a', -3.2, 1.1, 4.38, g); // the door uncle asks you to close
  box(1.5, 1.1, .1, '#3f2817', 2.6, 1.9, 4.46, g); box(1.3, .9, .12, '#0e1830', 2.6, 1.9, 4.44, g); box(.06, .9, .14, '#3f2817', 2.6, 1.9, 4.42, g); for (const s of [-1, 1]) box(.35, 1.3, .1, '#b4532a', 2.6 + s * .78, 1.9, 4.38, g); // window and curtains
  box(1.9, .09, .9, '#6b4526', .6, .74, 3, g); for (const x of [-.2, 1.4]) for (const z of [2.65, 3.35]) box(.08, .72, .08, '#4f321b', x, .36, z, g); // table
  for (const [x, z] of [[-2.4, -.35], [3.4, 2.6], [-1.5, 3.1]]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.24, .2, .42, 10), new THREE.MeshLambertMaterial({ color: '#7a5230' })); s.position.set(x, .21, z); g.add(s); } // stools
  const cup = (x, z, c) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.055, .045, .1, 8), new THREE.MeshLambertMaterial({ color: c })); m.position.set(x, .84, z); g.add(m); }; cup(.1, 2.85, '#e9e9e2'); cup(.35, 3.2, '#3a6aa0'); cup(1.1, 2.8, '#e9e9e2');
  const pot = new THREE.Mesh(CITY['clay-pot'] || new THREE.BoxGeometry(.4, .5, .4), CITY['clay-pot'] ? MAT : new THREE.MeshLambertMaterial({ color: '#8a4a2a' })); pot.position.set(4.6, 0, 3.7); g.add(pot);
  box(1.2, .06, .3, '#4f321b', -1.2, 1.75, 4.36, g); // shelf
  // early years: a round battery radio on the shelf and a paraffin lamp on the table
  { const r = put(new THREE.Mesh(new THREE.CylinderGeometry(.24, .24, .2, 18), new THREE.MeshLambertMaterial({ color: '#2f5f8f' })), early); r.rotation.x = Math.PI / 2; r.position.set(-1.2, 2.02, 4.34); g.add(r);
    const base = put(new THREE.Mesh(new THREE.CylinderGeometry(.1, .14, .16, 10), new THREE.MeshLambertMaterial({ color: '#8a7a3a' })), early); base.position.set(.75, .87, 3, 0); g.add(base);
    const glass = put(new THREE.Mesh(new THREE.SphereGeometry(.11, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffd58a' })), early); glass.scale.y = 1.5; glass.position.set(.75, 1.08, 3); g.add(glass); }
  // later years: a dark television and a phone torch's small white light
  { put(box(1.3, .8, .1, '#15181b', .6, 1.25, 3.3, g), late); put(box(.5, .06, .3, '#15181b', .6, .82, 3.3, g), late); put(box(.18, .02, .34, '#eef6ff', 1.25, .8, 2.85, g), late).material = new THREE.MeshBasicMaterial({ color: '#eef6ff' }); }
}
const inRoom = () => !!(roomSet && roomSet.visible);

// ---------- real Lusaka landmarks, drawn by the game, each shown only from the year it stood ----------
const KAPIRI = new THREE.Vector3(-212, 0, 0);
function signTex(text, sub, bg = '#f3ead2', fg = '#1d2a22', w = 512, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, w, h); g.fillStyle = fg; g.textAlign = 'center'; g.font = `800 ${sub ? 46 : 56}px Nunito Sans, sans-serif`; g.fillText(text, w / 2, sub ? 58 : 82);
  if (sub) { g.font = '700 28px Nunito Sans, sans-serif'; g.fillText(sub, w / 2, 102); } return new THREE.CanvasTexture(c);
}
function box(w, h, d, color, x, y, z, parent = scene) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshLambertMaterial({ color })); m.position.set(x, y, z); m.castShadow = !pref.light; m.receiveShadow = !pref.light; parent.add(m); return m; }
function era(o, from, to = 9999) { o.userData.era = [from, to]; return o; }
function windowsTex(cols, rows, wall, glass) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512; const g = c.getContext('2d'); g.fillStyle = wall; g.fillRect(0, 0, 256, 512);
  const cw = 256 / cols, rh = 512 / rows; g.fillStyle = glass; for (let y = 0; y < rows; y++) g.fillRect(0, y * rh + rh * .3, 256, rh * .45);
  g.fillStyle = wall; for (let x = 0; x < cols; x++) g.fillRect(x * cw, 0, cw * .14, 512); const t = new THREE.CanvasTexture(c); return t;
}
function buildLandmarks() {
  // Cairo Road shop fronts: two-storey rows with a veranda on columns, the look of the 1950s and 60s street
  const shops = ['Mulenga Hardware', 'Tembo Outfitters', 'Zulu Bakery', 'Chileshe Radio', 'Mwila Fashions', 'Kasonde Books', 'Phiri Bicycles', 'Mwansa Tailors', 'Mumba Furniture', 'Sakala Shoes', 'Musonda Wholesale', 'Ngoma Records'];
  const walls = ['#e8dcc0', '#d9c7a3', '#efe6d2', '#cfd8c4', '#e6cfb8', '#d8d2c8'];
  let k = 0;
  for (const side of [-1, 1]) for (let i = 0; i < STREETS.length - 1; i++) for (const dx of [-9.5, 9.5]) {
    const x = (STREETS[i] + STREETS[i + 1]) / 2 + dx, z = side * 15.5;
    if (PLACES.some(p => Math.sign(p.b.z) === side && Math.abs(p.b.z) < 30 && Math.abs(p.b.x - x) < 17)) continue;
    if (Math.abs(x) < 9 && side < 0) continue; // Findeco corner
    const g = era(new THREE.Group(), MODERN); g.position.set(x, 0, z); scene.add(g); const wall = walls[k % walls.length];
    oldBuilding(x, z, side, { sign: shops[k % shops.length].toUpperCase(), wall: ['#ece2cb', '#e3d2ae', '#d9dccb', '#e8d3c2'][k % 4], roof: ['#8f5a44', '#8d8a82', '#7a4a36'][k % 3], door: ['#5b3a22', '#2f5a3a', '#33507a'][k % 3] });
    { const wm = new THREE.MeshLambertMaterial({ map: windowsTex(6, 2, wall, '#2f3c45') }), pm = new THREE.MeshLambertMaterial({ color: wall }); const b = new THREE.Mesh(new THREE.BoxGeometry(15, 7.4, 7), [pm, pm, new THREE.MeshLambertMaterial({ color: '#8a3b22' }), pm, wm, wm]); b.position.set(0, 3.7, side * .8); b.castShadow = !pref.light; g.add(b); } box(15.6, .5, 3.4, '#8a7a62', 0, 3.4, -side * 3.6, g);
    for (let c = -7; c <= 7; c += 3.5) box(.35, 3.3, .35, '#f4efe4', c, 1.65, -side * 5.1, g);
    box(15.2, 1.1, .3, '#f4efe4', 0, 7.6, -side * 2.75, g);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.6), new THREE.MeshBasicMaterial({ map: signTex(shops[k % shops.length].toUpperCase(), '', ['#1f4f8a', '#7a1f1f', '#1d5a2a', '#5a3a12'][k % 4], '#fff', 512, 128) }));
    sign.position.set(0, 5.4, -side * 2.71); sign.rotation.y = side > 0 ? Math.PI : 0; g.add(sign);
    const glass = new THREE.MeshLambertMaterial({ color: '#2a3a44' }); for (let c = -5.25; c <= 5.25; c += 3.5) { const w = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.2), glass); w.position.set(c, 1.4, -side * 2.72); w.rotation.y = side > 0 ? Math.PI : 0; g.add(w); }
    k++;
  }
  // FINDECO House, 23 floors on Cairo Road at Independence Avenue, built 1978 to 1979
  { const g = era(new THREE.Group(), 1979); g.position.set(0, 0, -17); scene.add(g); const t = windowsTex(8, 23, '#eadcc2', '#4a3426'); t.repeat.set(1, 1);
    const mat = new THREE.MeshLambertMaterial({ map: t }); const top = new THREE.MeshLambertMaterial({ color: '#d8d0c0' });
    const tower = new THREE.Mesh(new THREE.BoxGeometry(13, 72, 13), [mat, mat, top, top, mat, mat]); tower.position.y = 36; tower.castShadow = !pref.light; g.add(tower);
    box(20, 5, 18, '#cfc6b4', 0, 2.5, 0, g); box(14, 3, 14, '#bfb6a4', 0, 73.5, 0, g); }
  // Freedom Statue, put up in 1974 for ten years of independence: a man breaking his chains
  { const g = era(new THREE.Group(), 1974); g.position.set(6, 0, -40); scene.add(g);
    box(7, .6, 7, '#9a958c', 0, .3, 0, g); box(3.2, 3.6, 3.2, '#b9b2a4', 0, 2.4, 0, g);
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(2.4, .9), new THREE.MeshBasicMaterial({ map: signTex('FREEDOM', '24 October 1964', '#3a3226', '#e8d28a', 256, 128) })); plaque.position.set(0, 2.6, 1.62); g.add(plaque);
    g.userData.statue = true; landmarks.statue = g; }
  // Kapiri Mposhi: where TAZARA from Dar es Salaam meets the Zambia Railways line, opened 1975 to 1976
  { const g = era(new THREE.Group(), 1975); g.position.copy(KAPIRI); scene.add(g);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 130), new THREE.MeshLambertMaterial({ color: '#6e4a30' })); ground.rotation.x = -Math.PI / 2; ground.position.y = .03; g.add(ground);
    for (const rx of [-6, -2]) { box(.18, .2, 130, '#6a6a6a', rx - .7, .15, 0, g); box(.18, .2, 130, '#6a6a6a', rx + .7, .15, 0, g); }
    for (let z = -64; z <= 64; z += 1.6) { box(2.4, .12, .35, '#4a3a2a', -6, .08, z, g); box(2.4, .12, .35, '#4a3a2a', -2, .08, z, g); }
    box(4, 1, 70, '#b8ae9c', 2.6, .5, 0, g);
    const st = new THREE.Group(); st.position.set(10, 0, 0); g.add(st); box(9, 6, 26, '#efe7d6', 0, 3, 0, st); box(10.5, .5, 28, '#a3532d', 0, 6.25, 0, st); box(4, .4, 26, '#a3532d', -5.5, 4.2, 0, st);
    for (let z = -12; z <= 12; z += 4) box(.3, 4, .3, '#efe7d6', -7, 2, z, st);
    const name = new THREE.Mesh(new THREE.PlaneGeometry(10, 2), new THREE.MeshBasicMaterial({ map: signTex('KAPIRI MPOSHI', 'TAZARA', '#f3ead2', '#1d2a22') })); name.position.set(-4.56, 5.1, 0); name.rotation.y = -Math.PI / 2; st.add(name);
    const train = new THREE.Group(); train.position.set(-2, 0, -8); g.add(train);
    const body = ['#2f5a3a', '#e9e2cc']; box(3, 3.6, 16, body[0], 0, 2.4, 0, train); box(3.05, .7, 16.05, body[1], 0, 2.2, 0, train); box(2.6, 1, 4, '#22303a', 0, 4.6, 6, train);
    for (let c = 1; c <= 3; c++) { const car = new THREE.Group(); car.position.z = -c * 17.5; train.add(car); box(2.9, 3.2, 16, '#3a4a5a', 0, 2.2, 0, car); box(2.95, .6, 16.05, '#c7b98e', 0, 2.9, 0, car); }
    landmarks.train = train; }
}
const landmarks = {};
function eraLandmarks(y) { scene.traverse(o => { const e = o.userData.era; if (e) o.visible = y >= e[0] && y <= e[1]; }); }

// ---------- people ----------
function placeWalkPath(from, to) { const a = PLACES[from].at, b = PLACES[to].at; return [a.clone(), new THREE.Vector3(a.x - 4.5, 0, a.z), new THREE.Vector3(a.x - 4.5, 0, Math.sign(a.z) * 4.4), new THREE.Vector3(b.x - 4.5, 0, Math.sign(b.z) * 4.4), new THREE.Vector3(b.x - 4.5, 0, b.z), b.clone()]; }
async function makeStatue() {
  if (!landmarks.statue) return; const f = await Humans.make('m5', { tall: 1.5 }); f.play('Cheering'); f.mix.update(.9);
  const bronze = new THREE.MeshLambertMaterial({ color: '#5c4128', skinning: true }); f.mesh.traverse(o => { if (o.isMesh) o.material = bronze; });
  f.mesh.position.set(0, 4.2, 0); landmarks.statue.add(f.mesh);
}
let WALK = null, MEET = null; // the street's Blood crowds
self.LIZ_STATE = () => ({ world: !!WORLD, fireworks: fireworks && { alive: fireworks.alive, sample: fireworks.sample }, walkers: WALK ? WALK.people.length : 0, gathering: MEET ? MEET.people.length : 0, light: !!pref.light, scene: DIRECTOR.scene && DIRECTOR.scene.file }); // read-only, for tests
// Each frame: Blood moves the group, then each person follows, walking or standing and facing where they go.
function stepBloodCrowd(grp, dt) {
  if (!grp || !grp.people.length || !grp.people[0].mesh.visible) return;
  grp.sim.step(dt, grp.opts); const d = grp.sim.read();
  grp.people.forEach((p, i) => { p.mesh.position.x = d.x[i]; p.mesh.position.z = d.z[i]; const v = Math.hypot(d.vx[i], d.vz[i]);
    if (v > .25) { p.play('Walking_A'); let a = Math.atan2(d.vx[i], d.vz[i]) - p.mesh.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); p.mesh.rotation.y += a * Math.min(1, dt * 8); } else p.play(grp === MEET && i % 3 === 0 ? 'Cheering' : i % 2 ? 'Talk' : 'Idle_A'); });
}
async function makeCrowd() {
  if (FLAT) return;
  makeStatue().catch(e => console.error(e));
  const ids = Object.keys(AVATARS()).filter(i => i !== look?.id), pool = ids.sort(() => Math.random() - .5).slice(0, pref.light ? 2 : 4);
  const n = pref.light ? 5 : 10;
  if (WORLD) { // Blood walks them along both pavements and gathers a second group at the market for crossover night
    const walkers = pref.light ? 6 : 14, gather = pref.light ? 6 : 12, mk = PLACES[1].b;
    WALK = { sim: WORLD.Crowd(walkers), people: [], opts: { xlo: -140, xhi: 140, zlo: 7, zhi: 9.5 } };
    MEET = { sim: WORLD.Crowd(gather), people: [], opts: { ax: mk.x - 4, az: Math.sign(mk.z) * 8, ar: 6, xlo: -140, xhi: 140, zlo: 7, zhi: 9.5 } };
    for (const [grp, count] of [[WALK, walkers], [MEET, gather]]) for (let i = 0; i < count; i++) {
      const p = await Humans.make(pool[(i + (grp === MEET ? 1 : 0)) % pool.length], { tall: .94 + Math.random() * .12 });
      const x = grp === MEET ? grp.opts.ax + (Math.random() - .5) * 8 : -120 + Math.random() * 240, z = grp === MEET ? grp.opts.az + (Math.random() - .5) * 4 : (Math.random() < .5 ? -1 : 1) * (7 + Math.random() * 2.5);
      grp.sim.put(i, x, z, 1.1 + Math.random() * .5); p.mesh.position.set(x, 0, z); p.play('Idle_A'); p.mix.update(Math.random() * 2); p.blood = true; scene.add(p.mesh); crowd.push(p); grp.people.push(p);
    }
  } else for (let i = 0; i < n; i++) {
    const p = await Humans.make(pool[i % pool.length], { tall: .95 + Math.random() * .1 }); const a = i % 16, b = (i * 7 + 3) % 16; const path = placeWalkPath(a, b === a ? (a + 1) % 16 : b);
    p.path = path; p.t = Math.random() * path.length; p.speed = 1.2 + Math.random() * .4; p.play('Walking_A'); p.mix.update(Math.random()); scene.add(p.mesh); crowd.push(p);
  }
  // crossover night: groups out on the street at the market and the football ground
  for (const pl of [1, 7]) { const b = PLACES[pl].b, sz = Math.sign(b.z); for (let j = 0; j < (pref.light ? 3 : 7); j++) { const p = await Humans.make(pool[(j + pl) % pool.length], { tall: .94 + Math.random() * .1 }); const ang = j / 7 * 6.28; p.mesh.position.set(b.x - 4 + Math.cos(ang) * 3.2 + (j % 3), 0, b.z - sz * 7.5 + Math.sin(ang) * 2.2); p.mesh.rotation.y = Math.atan2(b.x - 4 - p.mesh.position.x, b.z - sz * 7.5 - p.mesh.position.z); p.play(['Cheering', 'Talk', 'Idle_A'][j % 3]); p.mix.update(Math.random() * 2); scene.add(p.mesh); crowd.push(p); } }
  for (const [k, [pl, anim]] of [[1, 'Talk'], [1, 'Idle_A'], [7, 'Cheering'], [12, 'Sit_Chair_Idle'], [2, 'Talk']].entries()) { if (pref.light && k > 2) continue; const p = await Humans.make(pool[k % pool.length]); const b = PLACES[pl].b; p.mesh.position.set(b.x - 6 + k * 1.6, 0, b.z + (k % 2 ? 3 : -3)); p.mesh.rotation.y = -Math.PI / 2; p.play(anim); p.mix.update(Math.random()); scene.add(p.mesh); crowd.push(p); }
}
function walkAlong(p, path, t) { const i = Math.min(path.length - 2, Math.floor(t)), f = t - i, a = path[i], b = path[i + 1]; p.mesh.position.lerpVectors(a, b, f); const dx = b.x - a.x, dz = b.z - a.z; if (dx || dz) p.mesh.rotation.y = Math.atan2(dx, dz); }
function segLens(path) { const l = []; for (let i = 0; i < path.length - 1; i++) l.push(path[i].distanceTo(path[i + 1])); return l; }

// trip animation for the player
let trip = null;
function startTrip(from, to, mode) {
  const path = placeWalkPath(from, to); const lens = segLens(path), total = lens.reduce((a, b) => a + b, 0);
  let vehicle = null;
  if (mode > 0) { vehicle = model(mode === 1 ? 'van' : mode === 2 ? 'taxi' : (L.get('ride') === 2 ? 'sedan' : 'bicycle'), path[0].x, path[0].z, 0, .9); }
  trip = { path, lens, total, d: 0, speed: Math.max(mode === 0 ? 14 : mode === 1 ? 26 : 34, FLAT ? total / 1.5 : 0), vehicle, mode }; // in pictures you arrive after a moment
  me.play(mode === 0 || (mode === 3 && L.get('ride') === 1) ? 'Walking_A' : 'Idle_A');
  W.follow = true;
}
function stepTrip(dt) {
  if (!trip) return; trip.d += trip.speed * dt; let d = Math.min(trip.d, trip.total), i = 0; while (i < trip.lens.length - 1 && d > trip.lens[i]) { d -= trip.lens[i]; i++; }
  const f = trip.lens[i] ? d / trip.lens[i] : 1; const a = trip.path[i], b = trip.path[i + 1]; const at = new THREE.Vector3().lerpVectors(a, b, Math.min(1, f));
  const yaw = Math.atan2(b.x - a.x, b.z - a.z);
  if (trip.vehicle) { trip.vehicle.position.copy(at); trip.vehicle.rotation.y = yaw; me.mesh.visible = trip.mode === 3 && L.get('ride') === 1; me.mesh.position.copy(at); } else { me.mesh.position.copy(at); me.mesh.rotation.y = yaw; }
  if (trip.d >= trip.total) { if (trip.vehicle) scene.remove(trip.vehicle); me.mesh.visible = true; trip = null; me.play('Idle_A'); }
}

// ---------- renderer ----------
function startRenderer() {
  cam = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .5, 600);
  if (FLAT) {
    const c = document.createElement('canvas'), fit = () => { const r = Math.min(devicePixelRatio || 1, pref.light ? 1 : 1.6); c.width = Math.round(innerWidth * r); c.height = Math.round(innerHeight * r); c.style.width = '100%'; c.style.height = '100%'; c.getContext('2d').setTransform(r, 0, 0, r, 0, 0); };
    ren = { domElement: c, shadowMap: {}, setPixelRatio() {}, setSize() {} }; $('view').appendChild(c); fit(); addEventListener('resize', fit); document.body.classList.add('flat'); return;
  }
  ren = new THREE.WebGLRenderer({ antialias: !pref.light, powerPreference: 'high-performance' });
  ren.setPixelRatio(Math.min(devicePixelRatio, pref.light ? 1 : 1.75)); ren.setSize(innerWidth, innerHeight); ren.shadowMap.enabled = !pref.light; ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = .95;
  $('view').appendChild(ren.domElement);
  addEventListener('resize', () => { ren.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; if (ui.screen === 'story') storyView(true); else if (ui.screen === 'title') titleView(); cam.updateProjectionMatrix(); });
}
let photoMode = false, camSnap = true, sunH = 90; const camGoal = new THREE.Vector3(), lookGoal = new THREE.Vector3(), lookNow = new THREE.Vector3();
function frameCamera(dt) {
  if (photoMode) return;
  if (W.follow && me) { W.tx += (me.mesh.position.x - W.tx) * Math.min(1, dt * 3); W.tz += (me.mesh.position.z - W.tz) * Math.min(1, dt * 3); }
  const dist = 34 / W.zoom, h = Math.max(2.2, 26 / W.zoom * (W.pitch || 1));
  camGoal.set(W.tx + Math.sin(W.yaw) * dist, h, W.tz + Math.cos(W.yaw) * dist); lookGoal.set(W.tx, 1.2 + (W.lift || 0), W.tz);
  if (camSnap) { cam.position.copy(camGoal); lookNow.copy(lookGoal); camSnap = false; }
  else { const k = 1 - Math.exp(-dt * (W.ease || 2.2)); cam.position.lerp(camGoal, k); lookNow.lerp(lookGoal, k); }
  cam.lookAt(lookNow);
  sun.position.set(W.tx + 40, sunH, W.tz + 30); sun.target.position.set(W.tx, 0, W.tz);
}
let storyClock = null; // { h, out } while a story scene sets the time
function lightForTime() { if (storyClock) return setLight(storyClock.h, storyClock.out); if (L) setLight((L.get('min') % 1440) / 60, L.get('outage') > 0); }
function setLight(h, out) {
  const day = Math.max(0, Math.min(1, (h < 12 ? (h - 5.5) : (19 - h)) / 1.5));
  const night = new THREE.Color('#0b1430'), noon = new THREE.Color('#8ec9e8'), dusk = new THREE.Color('#f0a060');
  if (day < .6) sky.copy(night).lerp(dusk, day / .6); else sky.copy(dusk).lerp(noon, (day - .6) / .4);
  scene.fog.color.copy(sky); hemi.intensity = .5 + .3 * day; hemi.color.set(day < .3 ? '#9fb4ff' : '#ffffff'); sun.intensity = .1 + .7 * day; sunH = 22 + 68 * day * day; sun.color.set(day < .97 ? '#ffc58a' : '#fff1d6'); if (lamp) { lamp.intensity = day < .4 && !out ? 1.3 : 0; lamp.position.set(W.tx + 2, 6.5, W.tz + 3); if (inRoom()) { lamp.intensity = 1.5; lamp.position.set(ROOM.x + .7, 2.3, ROOM.z + 1.6); hemi.intensity = .62; hemi.color.set('#ffdcae'); } }
  for (const s of streetLights) s.visible = day < .5 && !out;
}
// ---------- painting the pictures ----------
// Who stands where and what they do comes from the same director as the 3D street. This only turns it into a drawing.
const PLACE_PIC = ['🏠', '🧺', '🚌', '🏦', '🎓', '🏥', '🛍️', '⚽', '⛪', '🏛️', '📚', '✈️', '🍲', '💻', '🌽', '🏫'];
const PLACE_ID = ['home', 'market', 'rank', 'bank', 'unza', 'hospital', 'mall', 'ground', 'church', 'civic', 'library', 'airport', 'music', 'techhub', 'farm', 'school'];
const flat = { t: 0, wait: 0, key: '', since: 0, see: null };
const CALM = matchMedia('(prefers-reduced-motion: reduce)'); // only the phone's own setting may switch the movement off: then every picture stands still
function freeView() { // the part of the screen the words don't cover
  const w = innerWidth, h = innerHeight, el = ui.screen === 'story' ? (ui.storyPanel ? $('story') : null) : ui.screen === 'maker' ? document.querySelector('#maker .side') : null;
  if (!el) { // in daily life on a phone you stand above the panel of things to do, not behind it
    const here = ui.screen === 'game' ? $('here').getBoundingClientRect() : null;
    return { vw: w, vh: !here ? h : here.width > w * .6 ? Math.max(h * .42, Math.min(h * .62, here.top + 8)) : h * .86 };
  }
  const r = el.getBoundingClientRect(); return r.width > w * .7 ? { vw: w, vh: Math.max(h * .3, r.top) } : { vw: Math.max(w * .4, r.left), vh: h };
}
const SPARE_LOOK = { uncle: ['m6', 'v2'], barber: ['m1', 'm6'], conductor: ['m2', 'm1'], cousin: ['m2', 'm6'], friend: ['m6', 'm1'], auntie: ['v1', 'f2'], neighbour: ['f1', 'v1'], grandmother: ['f1', 'v1'], nurse: ['f2', 'f1'], student: ['f1', 'f2'] };
function paintFlat(dt) {
  flat.t += dt; flat.wait -= dt; if (flat.wait > 0 || document.visibilityState === 'hidden' || ui.screen === 'lot' || ui.screen === 'yin') return;
  // About 30 pictures a second everywhere. How many people a slow phone gets, and how they are drawn, is settled in graphics-rules/graphics.blood.
  flat.wait = CALM.matches ? .4 : .030; const began = performance.now(); if (!VIEW) return; /* the rules say what to draw with (engine/graphics); until they are here the loading picture stays */
  const g = ren.domElement.getContext('2d'), w = innerWidth, h = innerHeight, { vw, vh } = freeView(), t = CALM.matches ? 2 : flat.t, now = performance.now(), sc = DIRECTOR.scene, hour = storyClock ? storyClock.h : L ? (L.get('min') % 1440) / 60 : 23.8;
  const o = { w, h, vw, vh, t, hour, year: eraNow, out: storyClock ? storyClock.out : !!(L && L.get('outage') > 0), people: [], place: 'market' };
  const pose = p => { if (p.until && now > p.until) { p.until = 0; p.now = 'idle'; } return p.walk ? 'walk' : p.now; }, side = f => (Math.sin(f || 0) < -.05 ? -1 : 1);
  if (ui.screen === 'maker') { o.place = 'home'; o.hour = 9; o.people = [{ look: look ? look.id : 'm1', x: 0, d: -1, pose: 'wave', face: 1 }]; o.span = 1; }
  else if (sc && ui.screen === 'story') {
    o.place = sc.place === 'station' ? 'kapiri' : sc.place; const c = STAGE.centre, s = STAGE.side, line = flat.say;
    const add = (p, role) => { if (!p || !p.mesh.visible) return; const m = p.mesh.position; o.people.push({ look: p.id.replace('c:', ''), x: (m.x - c.x) * (role ? 1 : vw < 700 ? .34 : .62), // the crowd gathers in, so a small screen still shows it
       d: (m.z - c.z) * s + (role ? 0 : 2.2), pose: pose(p), face: side(p.face == null ? p.mesh.rotation.y : p.face), elder: p === elder, cast: !!role, role, talk: role && role === line && now < flat.sayUntil, holds: role === 'you' && flat.holds && now < flat.holdsUntil ? flat.holds : null }); };
    for (const r of sc.cast) add(STAGE.who(r), r);
    const room = Math.max(3, Math.round(vw / 62)); for (const p of STAGE.extras.slice(0, Math.min(room + 4, VIEW.crowd))) add(p, null);
    // Room for everyone: the speakers never stand on top of each other, the crowd stays behind them and wears other clothes.
    const cast = o.people.filter(p => p.cast).sort((a, b) => a.x - b.x), gap = 1.15, worn = new Set(cast.map(p => p.look)), spare = [...new Set([...LIZ.looksFor(CONTENT.eras, sc.year), 'm2', 'f2', 'm6'])].filter(x => !worn.has(x));
    for (const p of cast) if (p.role !== 'you' && !p.elder && look && p.look === look.id && spare.length) p.look = (SPARE_LOOK[p.role] || spare).find(x => !worn.has(x)) || spare[0]; // nobody else wears exactly what the player chose, and each person keeps the same other clothes in every year
    if (cast.length) { const mid = cast.reduce((a, p) => a + p.x, 0) / cast.length; for (let i = 1; i < cast.length; i++) cast[i].x = Math.max(cast[i].x, cast[i - 1].x + gap); const off = cast.reduce((a, p) => a + p.x, 0) / cast.length - mid; cast.forEach(p => (p.x -= off)); }
    const front = Math.max(...cast.map(p => p.d), -.5); let ei = 0; const stood = []; if (flat.key !== sc.file || !flat.spots) flat.spots = new Map(); for (const p of o.people) if (!p.cast) { p.d = Math.max(p.d, front + 1.3); ei++; const q = p => 1 - .2 * Math.min(1, Math.max(0, (p.d + 1.2) / 9)) ** .75, px = p.x * q(p), near = cast.reduce((a, c) => { const v = c.x * q(c); return a == null || Math.abs(v - px) < Math.abs(a - px) ? v : a; }, null), on = cast.map(c => c.x * q(c)), way = near != null && px < near ? -1 : 1, want = [0, .54, -.54, 1.08, -1.08, 1.62, -1.62].map(v => (Math.abs(v) ? near + v * way : px)).find(x => on.every(v => Math.abs(v - x) >= .53) && stood.every(v => Math.abs(v - x) >= .4)) ?? px, was = flat.spots.get(ei), at = was == null ? want : was + (want - was) * .15; flat.spots.set(ei, at); stood.push(want); p.x = at / q(p); /* never a head right above a speaker's head, nor two people on one spot; they step aside, they don't jump */ if (worn.has(p.look) && spare.length) p.look = spare[ei % spare.length]; }
    o.span = Math.max(2.4, 2 * Math.min(5, Math.max(...cast.map(p => Math.abs(p.x)), 1)));
    const pr = STAGE.props; if (pr.flagpole) o.flag = pr.flagpole.up ? pr.flagpole.up() : 0; o.stage = !!pr.stage; if (pr.drums) o.drums = pr.drums.beat ? pr.drums.beat() : 0; o.radio = !!pr.radio;
    o.things = Object.values(pr).filter(x => x.art).map(x => ({ ...x.art, x: (x.at.x - c.x) * .84, d: (x.at.z - c.z) * s }));
    o.feel = sc.tone === 'mourning' || flat.sad === sc.file ? 'sad' : sc.crowd.mood === 'angry' ? 'angry' : sc.crowd.mood === 'queue' ? 'steady' : 'glad'; // nobody smiles at a funeral, or while somebody tells of one
    o.cheer = o.people.filter(p => p.pose === 'cheer').length > 2; o.fireworks = sc.chapter === 'independence' ? o.flag > .95 : sc.chapter === 'opening' && hour > 23; /* in 1964 they came after the flag was up */ const key = sc.file; if (flat.key !== key) { flat.key = key; flat.since = t; } o.age = t - flat.since; { const at = sc.lines.findIndex(l => l.before.some(a => a.who === 'crowd' && a.verb === 'cheers')); if (at >= 0 && DIRECTOR.line < at) flat.cheered = t; o.arrive = at < 0 ? 9 : t - (flat.cheered ?? t - 9); }
    liven(o, sc, t);
  } else if (ui.screen === 'game') {
    o.place = trip ? 'rank' : PLACE_ID[L.get('place')] || 'home'; o.people = [{ look: look.id, x: trip ? Math.sin(t) * .3 : 0, d: -.6, pose: trip ? 'walk' : me ? pose(me) : 'idle', face: 1 }]; for (let i = 0; i < Math.min(5, VIEW.crowd); i++) { const k = ((t * .5 + i * 2.7) % 11) - 5.5; o.people.push({ look: ['f3', 'm1', 'f1', 'm4', 'v1'][(i + L.get('place')) % 5], x: i % 2 ? k : -k, d: 3 + i, pose: 'walk', face: i % 2 ? 1 : -1 }); } o.span = 4;
    o.fireworks = L.get('min') < 1440 && (hour >= 18 || hour < 3);
  } else { // the title, the years turning, and midnight
    const mid = newYear.big; o.place = mid ? 'ground' : ui.year === 'rewind' ? 'home' : 'market'; o.hour = mid || ui.screen === 'title' ? 23.9 : hour; o.fireworks = mid || ui.screen === 'title'; o.cheer = mid; o.span = mid ? 5 : 6;
    if (ui.screen === 'title') { o.vw = w > 900 && w > h ? w * .52 : w; o.vh = h; }
    const C = mid ? [[look ? look.id : 'm1', 1], ['m3', -.6, 1]] : [['m3', -.5, 1], ['f3', 1.2]]; C.forEach(([id, x, e]) => o.people.push({ look: id, x, d: -.8, pose: mid ? 'cheer' : e ? 'wave' : 'talk', face: x < 0 ? 1 : -1, elder: !!e }));
    ['m1', 'f1', 'm4', 'v1', 'm5', 'f4', 'm2', 'f3'].forEach((id, i) => o.people.push({ look: id, x: (i - 3.5) * 1.35, d: 2.6 + (i * 1.7) % 4, pose: (mid || i % 3 === 0) ? (i % 2 ? 'dance' : 'cheer') : i % 3 === 1 ? 'talk' : 'dance', holds: mid && i % 3 === 0 ? 'flag' : null, face: i % 2 ? 1 : -1 }));
  }
  if (ui.screen === 'story' && !sc && !newYear.big && ui.storyPanel === false && me) { o.people.length = 0; o.people.push({ look: look.id, x: .8, d: -.6, pose: 'walk', face: 1 }, { look: 'm3', x: -.8, d: -.6, pose: 'walk', face: 1, elder: true }); o.place = 'home'; }
  // 3D draws the very same picture when the rules say so (engine/three-d). The event itself then hangs over it, in a frame.
  o.scene = sc && ui.screen === 'story' ? sc.file : ui.screen; o.needed = ui.screen !== 'title'; o.film = !!flat.see && seeing() > 0; const gone = Math.min(.1, flat.t - (flat.was || 0)); flat.was = flat.t; if (VIEW.paint(o, gone, () => seeOver3D(gone, sc))) { if (!o.film && !$('see').hidden) $('see').hidden = true; return; } if (!$('see').hidden) $('see').hidden = true;
  // Always fill the whole screen: resizing the canvas, or a slow phone stepping down, must never leave the picture small in a corner.
  const cv = ren.domElement; g.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0); g.globalAlpha = 1;
  // While the event itself is on, it has the whole picture to itself. It fades in over the street, and out again.
  const see = flat.see, f = see ? seeing(t) : 0; if (f < 1) { // on a slow phone the houses behind are drawn eight times a second, and the people every time
    if (!(VIEW.G.flatMs > 9)) PIC.picture(g, o);
    else { const b = flat.far || (flat.far = document.createElement('canvas')), id = o.place + w + 'x' + vw + 'x' + Math.round(vh); if (flat.farId !== id || t - flat.farAt > .12 || t < flat.farAt) { if (b.width !== cv.width || b.height !== cv.height) { b.width = cv.width; b.height = cv.height; } const q = b.getContext('2d'); q.setTransform(cv.width / w, 0, 0, cv.height / h, 0, 0); PIC.picture(q, { ...o, layer: 1 }); flat.farId = id; flat.farAt = t; } g.drawImage(b, 0, 0, w, h); PIC.picture(g, { ...o, layer: 2 }); }
  }
  if (f > 0) { g.save(); g.globalAlpha = 1; if (f < 1) { const b = flat.back || (flat.back = document.createElement('canvas')); b.width = Math.max(2, cv.width >> 1); b.height = Math.max(2, cv.height >> 1); const q = b.getContext('2d'); q.setTransform(b.width / w, 0, 0, b.height / h, 0, 0); drawSee(q, w, h, vw, vh); g.globalAlpha = f; g.drawImage(b, 0, 0, w, h); } else drawSee(g, w, h, vw, vh); g.restore(); }
  VIEW.flat(performance.now() - began);
}
// ---------- the historical event itself ----------
const SEE_WAIT = .5; // at the first line of a scene the people walk in first
function seeStart(id, again) { if (id === 'flag1964' && storyClock) storyClock.h = 23.99; // the clock reaches midnight with the flag
  flat.see = id && LIZ.Moments && LIZ.Moments.has(id) ? { id, since: CALM.matches ? 0 : flat.t + (again ? 0 : DIRECTOR.line <= 0 ? 3 : SEE_WAIT) } : null; const c = $('see'); if (c && !flat.see) c.hidden = true; }
function seeing() { const s = flat.see, m = LIZ.Moments.LIST[s.id]; if (CALM.matches) return 1; const a = flat.t - s.since; if (a <= 0) return 0; if (a > m.secs + .5) { flat.see = null; return 0; } return Math.min(1, a / .4, (m.secs + .5 - a) / .5); }
function drawSee(g, w, h, vw, vh) { const s = flat.see, m = s && LIZ.Moments.LIST[s.id]; if (m) LIZ.Moments.draw(g, s.id, { w, h, vw, vh, t: CALM.matches ? m.secs * .9 : Math.min(m.secs, Math.max(0, flat.t - s.since)), top: w < 700 ? 26 : 34 }); }
// Over the 3D scene the event is a film in a frame: the scene stays where it is, and the people in the film are drawn by the 3D too.
function seeOver3D(dt = .033, sc = null) {
  const c = $('see'); if (!flat.see || !VIEW || !VIEW.on) { if (!c.hidden) c.hidden = true; return; } const f = seeing(); c.hidden = f <= 0; if (f <= 0) return;
  const { vw, vh } = freeView(), edge = Math.max(8, Math.min(vw, vh) * .035), top = vw < 700 ? 8 : 20, w = Math.round(vw - edge * 2), h = Math.round(Math.min(vh - top - edge, w * 1.05)), px = Math.min(2, devicePixelRatio || 1), y = Math.round(top + Math.max(0, vh - top - edge - h) / 2);
  if (c.width !== Math.round(w * px) || c.height !== Math.round(h * px)) { c.width = Math.round(w * px); c.height = Math.round(h * px); } Object.assign(c.style, { left: edge + 'px', top: y + 'px', width: w + 'px', height: h + 'px', opacity: f, transform: `scale(${.96 + .04 * f})` });
  VIEW.actors(g => { g.setTransform(px, 0, 0, px, 0, 0); drawSee(g, w, h, w, h); }, c.getContext('2d'), dt, sc ? sc.year : eraNow);
}
// Everyone in the picture is alive: they walk in, turn to whoever speaks, chat, sway and dance. In mourning they only stand and breathe.
function liven(o, sc, t) {
  if (CALM.matches) return; const sad = o.feel === 'sad', say = o.people.find(p => p.talk) || null, cast = o.people.filter(p => p.cast), mid = cast.reduce((a, p) => a + p.x, 0) / (cast.length || 1), come = 1.7;
  let beat = null; for (const l of sc.lines.slice(0, DIRECTOR.line + 1)) for (const a of l.before) if (a.who === 'crowd' || a.verb === 'hushes') beat = a.verb; const party = !sad && beat !== 'hushes' && (beat === 'dances' || beat === 'cheers' || sc.crowd.mood === 'celebrating');
  o.people.forEach((p, i) => {
    if (p.pose === 'idle') {
      if (p.talk) p.pose = 'talk';
      else if (!p.cast && party) p.pose = (i + Math.floor(t / 4)) % 3 === 0 ? 'cheer' : 'dance';
      else if (!p.cast && !sad && Math.sin(t * .6 + i * 2.1) > .45) p.pose = o.feel !== 'glad' ? 'talk' : ['talk', 'wave', 'talk'][i % 3]; // neighbours chat among themselves
    }
    if (p.pose !== 'walk') { const to = say && say !== p ? say.x : p.cast ? mid : null; if (to != null && Math.abs(to - p.x) > .2) p.face = to < p.x ? -1 : 1; }
    const late = (p.cast ? 0 : .25) + (i % 4) * .22, left = come + late - o.age; // the scene opens with people walking in from both sides
    if (left > 0) { const dir = p.x < mid || (p.x === mid && i % 2) ? -1 : 1, k = Math.min(1, left / come); p.x += dir * k * (o.span * .75 + 1); p.pose = 'walk'; p.face = -dir; p.talk = false; }
  });
  if (!sad && o.place !== 'homeroom' && o.people.length < 16) for (let i = 0; i < (VIEW.crowd > 8 ? 2 : 1); i++) { const k = (((t * (.55 + i * .13) + i * 7 + sc.year) % 15) + 15) % 15 - 7.5; o.people.push({ look: (sc.year < 1980 ? ['m3', 'f4'] : ['f3', 'm2'])[i], x: i % 2 ? -k : k, d: 7.6 + i * .5, pose: 'walk', face: i % 2 ? -1 : 1 }); } // somebody is always passing by
}
let last = performance.now(), lightT = 0, lamp = null, VIEW = null;
function frame() {
  requestAnimationFrame(frame); if (walkIn.on) return; /* the player is walking in the place itself */ if (VIEW) VIEW.tick();
  const dt = Math.min(.1, clock3.getDelta());
  // slow phone? step down quietly: sharper pixels and shadows go first
  if (!frame.tuned && !(store.get(PREF) || {}).set) { frame.n = (frame.n || 0) + 1; frame.t = (frame.t || 0) + dt; if (frame.n === 150) { frame.tuned = true; if (frame.t / frame.n > 1 / 24) { ren.setPixelRatio(1); ren.shadowMap.enabled = false; sun.castShadow = false; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); } } }
  for (const p of crowd) { if (p.path) { const lens = p.lens || (p.lens = segLens(p.path)); p.t += dt * p.speed / (lens[Math.min(lens.length - 1, Math.floor(p.t))] || 1); if (p.t >= p.path.length - 1) { p.path.reverse(); p.lens = null; p.t = 0; } walkAlong(p, p.path, p.t); } p.mix.update(dt); }
  for (const c of cars) { c.x += c.v * dt; if (c.x > 175) c.x = -175; if (c.x < -175) c.x = 175; c.m.position.set(c.x, 0, c.lane); c.m.rotation.y = c.v > 0 ? Math.PI / 2 : -Math.PI / 2; }
  if (me) { me.mix.update(dt); stepTrip(dt); stepFree(dt); }
  DIRECTOR.update(dt); for (const pr of PROPS_LIVE) pr.step && pr.step(dt); stepBloodCrowd(WALK, dt); stepBloodCrowd(MEET, dt);
  if (fireworks) fireworks.step(dt);
  lightT -= dt; if (lightT <= 0) { lightT = .25; lightForTime(); }
  if (FLAT) return paintFlat(dt);
  frameCamera(dt);
  ren.render(scene, cam); flat.t += dt;
}

// ---------- controls: drag to look around, pinch or wheel to zoom, tap a place ----------
function controls() {
  const el = ren.domElement, pts = new Map(); let moved = 0, pinch = 0;
  el.addEventListener('pointerdown', e => { pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = 0; el.setPointerCapture(e.pointerId); });
  el.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    if (pts.size === 2) { const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch) W.zoom = Math.max(.45, Math.min(2.6, W.zoom * d / pinch)); pinch = d; return; }
    if (moved > 6) { W.follow = false; const s = .12 / W.zoom; W.tx -= (dx * Math.cos(W.yaw) + dy * Math.sin(W.yaw)) * s; W.tz -= (-dx * Math.sin(W.yaw) + dy * Math.cos(W.yaw)) * s; W.tx = Math.max(-170, Math.min(170, W.tx)); W.tz = Math.max(-90, Math.min(90, W.tz)); }
  });
  const up = e => { const p = pts.get(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; if (p && moved < 8 && pts.size === 0) tapAt(e.clientX, e.clientY); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', e => { pts.delete(e.pointerId); pinch = 0; });
  el.addEventListener('wheel', e => { e.preventDefault(); W.zoom = Math.max(.45, Math.min(2.6, W.zoom * (e.deltaY > 0 ? .9 : 1.1))); }, { passive: false });
}
const ray = new THREE.Raycaster();
function tapAt(x, y) {
  if (!L || ui.screen !== 'game') return;
  if (FLAT) return openMap();
  ray.setFromCamera({ x: x / innerWidth * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, cam);
  const hit = ray.intersectObjects(buildCity.hits)[0]; if (hit) openTrip(hit.object.userData.place);
}
// free walking: joystick or WASD, then step into a place
const keys = {}; let stick = { x: 0, y: 0 }, freePos = null;
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; keys[e.key.toLowerCase()] = 1; });
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = 0; });
function setupStick() {
  const s = $('stick'), k = s.firstElementChild; let id = null;
  s.addEventListener('pointerdown', e => { id = e.pointerId; s.setPointerCapture(id); });
  s.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const r = s.getBoundingClientRect(); let x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } stick = { x, y }; k.style.transform = `translate(${x * 33}px,${y * 33}px)`; });
  const end = () => { id = null; stick = { x: 0, y: 0 }; k.style.transform = ''; }; s.addEventListener('pointerup', end); s.addEventListener('pointercancel', end);
  if (!matchMedia('(pointer:coarse)').matches) s.hidden = true;
}
function stepFree(dt) {
  if (trip || !L) return; let x = stick.x + ((keys.d || keys.arrowright) ? 1 : 0) - ((keys.a || keys.arrowleft) ? 1 : 0), y = stick.y + ((keys.s || keys.arrowdown) ? 1 : 0) - ((keys.w || keys.arrowup) ? 1 : 0);
  if (!x && !y) { if (me.now === 'Walking_A' && !trip) me.play('Idle_A'); return; }
  const sp = 7 * dt, c = Math.cos(W.yaw), s = Math.sin(W.yaw); const vx = (x * c + y * s) * sp, vz = (-x * s + y * c) * sp;
  me.mesh.position.x = Math.max(-170, Math.min(170, me.mesh.position.x + vx)); me.mesh.position.z = Math.max(-90, Math.min(90, me.mesh.position.z + vz)); me.mesh.rotation.y = Math.atan2(vx, vz); me.play('Walking_A'); W.follow = true;
  // nearest place you could step into
  let best = -1, bd = 14; PLACES.forEach((p, i) => { const d = Math.hypot(p.b.x - me.mesh.position.x, p.b.z - me.mesh.position.z); if (d < bd) { bd = d; best = i; } });
  const en = $('enter'); if (best >= 0 && best !== L.get('place')) { en.hidden = false; en.textContent = 'Go into ' + PLACES[best].n; en.onclick = () => { en.hidden = true; doGo(best, 0, true); }; } else en.hidden = true;
}

// ---------- the rules, through one door ----------
function act(op, a = 0, b = 0, quiet = false) {
  const before = { cash: L.get('cash'), place: L.get('place') };
  const r = L.act(op, a, b);
  saveLog.push([op, a, b]); save(); // every call is logged, refused ones too, so a replay walks the same path
  if (r < 0 && !quiet) toast(WHY[r] || 'Not now');
  refresh();
  if (L.get('event')) showEvent();
  else if (r === -6 && L.get('patience') && ui.screen === 'game') showHaggle(); // somebody closed the buyer's window without an answer: the rules wait for one, so show it again
  else if (!quiet && r >= 0 && op !== OP.wait && STORY && $('story').hidden && Math.random() < .12) historyDrop();
  return r;
}
function historyDrop() {
  const c = STORY.chapters[Math.random() * STORY.chapters.length | 0], m = c.moments[Math.random() * c.moments.length | 0];
  sheet(`On the radio: a story from ${c.year}`, `<p class="evc">${esc(m.story)}</p>${src(m.fact)}<p class="note">An old song plays, and the street remembers ${esc(c.title.toLowerCase())}.</p>`, '<button class="go" id="hd-ok">Back to life</button>');
  $('hd-ok').onclick = closeSheet;
}
function save() { store.set(SAVE, { v: 2, seed, look, settings: SETTINGS.values, log: saveLog, t: Date.now() }); }
function doGo(to, mode, walked) {
  const from = L.get('place'); const r = act(OP.go, to, mode); if (r < 0) return; closeSheet();
  if (walked) { me.mesh.position.copy(PLACES[to].at); me.play('Idle_A'); } else startTrip(from, to, mode);
}

// ---------- HUD ----------
const FIRST = [
  ['Eat something', 'Nshima at home or a snack on your phone', () => L.get('food') > 700 || dayOf() > 0],
  ['Get a job', 'Phone → Jobs, then go and ask', () => L.get('job') > 0],
  ['Work your first shift', 'At your new job', () => L.get('shifts') > 0],
  ['Save K100 in ZedMoney', 'At the bank and mobile money agent', () => L.get('bank') >= 100],
  ['Visit the UNZA DataLab', 'Great East Road campus', () => !!(store.get('liz.seen') || {}).datalab],
];
// Each first-day step takes you there.
const goTo = p => (L.get('place') === p ? closeSheet() : openTrip(p));
const FIRST_GO = [() => goTo(0), () => openJobs(), () => (L.get('job') ? goTo(JOBAT[L.get('job')] ?? 1) : openJobs()), () => goTo(3), () => goTo(4)];
const firstRows = g => g.map((x, i) => x.ok ? `<div class="act job"><span>✓ ${esc(x.t)}<small>${esc(x.s)}</small></span></div>` : `<button class="act" data-f="${i}"><span>${esc(x.t)}<small>${esc(x.s)}</small></span><em>›</em></button>`).join('');
$('s-in').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) FIRST_GO[+b.dataset.f](); });
function firstDay() { return FIRST.map(([t, s, ok]) => ({ t, s, ok: !!ok() })); }
function openFirstDay() { const g = firstDay(); sheet('Your first day', `<p class="note">Mr Mulenga says: start small. One step at a time.</p>` + firstRows(g)); }
// ---------- Today's Hustle: three missions a day and a check-in. The rules decide and pay. ----------
const MISSIONS = [
  { i: '💼', t: 'Work one shift', s: 'At your job. No job yet? The Jobs app has some.', go: () => L.get('job') ? openTrip(JOBAT[L.get('job')] ?? 1) : openJobs() },
  { i: '🍲', t: 'Eat a meal', s: 'Nshima at home, or a plate at the market.', go: () => openMap() },
  { i: '🗣️', t: 'Chat with someone', s: 'Anyone you meet out on the street.', go: () => openTrip(1) },
  { i: '🚐', t: 'Ride a minibus', s: 'Pick Minibus when you travel.', go: () => openMap() },
  { i: '🎉', t: 'Go out for fun', s: 'A bar, the mall, or the football ground.', go: () => openMap() },
  { i: '🌽', t: 'Buy mealie meal', s: 'Soweto Market sells the 25 kg bag.', go: () => openTrip(1) },
];
const today = () => Math.floor(L.get('min') / 1440);
// Daily wishes pay respect, never money. Respect buys perks that last for good.
const WISHES = [['🛁', 'Take a bath', 'At home'], ['😴', 'Sleep at home', 'A full night in your own bed'], ['🍲', 'Eat nshima at home', 'From your own mealie meal'], ['💪', 'Work two shifts today', 'Morning and afternoon'], ['🏦', 'Save money at the bank', 'Any amount at the bank on Cairo Road'], ['⚽', 'Go out for fun', 'A bar, the mall or the football']];
const PERKS = [['🦵', 'Strong back', 'A shift tires you less.'], ['🛒', 'Market regular', '10% off everything you buy.'], ['🤝', 'Good neighbour', 'Chatting lifts you more.']];
function hustle() {
  const d = today(), same = L.get('hday') === d, done = same ? L.get('hdone') : 0, got = same ? L.get('hclaim') : 0, cfg = SETTINGS.values || [];
  const ms = [0, 1, 2].map(k => { const m = Z.mission(d, k), b = 1 << k; return { k, m, ...MISSIONS[m], done: !!(done & b), got: !!(got & b) }; });
  const ci = L.get('checkin') !== d + 1, streak = L.get('checkin') === d ? L.get('streak') + 1 : 1;
  return { ms, ci, streak, pay: cfg[36] ?? 100, bonus: cfg[37] ?? 150, ciPay: (cfg[38] ?? 25) * Math.min(7, streak), waiting: ci || ms.some(x => x.done && !x.got) };
}
function openHustle(tab) {
  const h = hustle(), g = firstDay(), left = g.filter(x => !x.ok).length; tab = tab || (left ? 'first' : 'today');
  const tabs = `<div class="tabs2">${[['first', `First day${left ? ' · ' + left : ''}`], ['today', "Today's Hustle"], ['wish', 'Wishes']].map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === tab}">${n}${k === 'today' && h.waiting ? ' <i class="rd"></i>' : ''}</button>`).join('')}</div>`;
  let body = '';
  if (tab === 'wish') {
    const d = today(), wd = L.get('wday') === d ? L.get('wdone') : 0, cfg = SETTINGS.values || [], rs = L.get('respect'), pk = L.get('perks');
    body = `<div class="lt-cash"><span>Respect on your street</span><b>${rs} ⭐</b><small>Fulfil wishes to earn it. Spend it on perks that last for good.</small></div><h4 class="ph-h">Today's wishes</h4>` +
      [0, 1, 2].map(k => { const w = Z.wish(d, k), x = WISHES[w], ok = wd & (1 << k); return `<div class="act hu ${ok ? 'job' : ''}"><span>${x[0]} ${esc(x[1])}<small>${esc(x[2])}</small></span><em>${ok ? '✓' : '+' + Z.wishWorth(w) + ' ⭐'}</em></div>`; }).join('') +
      `<h4 class="ph-h">Perks</h4>` + PERKS.map(([i, t, d2], p) => { const own = pk & (1 << p), cost = cfg[39 + p] ?? [6, 10, 25][p]; return `<div class="act hu"><span>${i} ${esc(t)}<small>${esc(d2)}</small></span>${own ? '<em>Yours</em>' : `<button class="sm ${rs >= cost ? 'go' : ''}" data-p="${p}" ${rs >= cost ? '' : 'disabled'}>${cost} ⭐</button>`}</div>`; }).join('');
  } else if (tab === 'first') body = `<p class="note">Mr Mulenga says: start small. One step at a time.</p>` + firstRows(g);
  else body = `<div class="act hu"><span>📅 Check in today<small>${h.ci ? `Day ${h.streak} in a row pays ${K(h.ciPay)}. Seven days in a row pays the most.` : 'Done. Come back tomorrow to keep your streak.'}</small></span>${h.ci ? '<button class="go sm" id="hu-ci">Claim</button>' : '<em>✓</em>'}</div>
    <p class="note">Three missions for today. Each pays ${K(h.pay)}, and all three pay ${K(h.bonus)} more. They change at midnight.</p>` +
    h.ms.map(x => `<div class="act hu"><span>${x.i} ${esc(x.t)}<small>${esc(x.s)}</small></span>${x.got ? '<em>✓</em>' : x.done ? `<button class="go sm" data-c="${x.k}">Claim ${K(h.pay)}</button>` : `<button class="sm" data-g="${x.m}">Go</button>`}</div>`).join('');
  sheet('Goals', tabs + body);
  $('s-in').querySelectorAll('[data-t]').forEach(b => b.onclick = () => openHustle(b.dataset.t));
  if ($('hu-ci')) $('hu-ci').onclick = () => { const r = act(OP.checkin, 0, 0, true); if (r > 0) toast(`Checked in: +${K(r)}`); openHustle('today'); };
  $('s-in').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const r = act(OP.claim, +b.dataset.c, 0, true); if (r > 0) toast(`+${K(r)} in ZedMoney`); openHustle('today'); });
  $('s-in').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { if (act(OP.perk, +b.dataset.p, 0, true) >= 0) toast(`${PERKS[+b.dataset.p][1]} is yours for good`); openHustle('wish'); });
  $('s-in').querySelectorAll('[data-g]').forEach(b => b.onclick = () => { closeSheet(); MISSIONS[+b.dataset.g].go(); });
}
function moodWord() {
  const low = NEEDS.map(([k, n]) => [L.get(k), n]).sort((a, b) => a[0] - b[0])[0];
  if (low[0] > 700) return 'Feeling great'; if (low[0] > 450) return 'Doing fine';
  return { Food: 'Hungry', Rest: 'Tired', Clean: 'Needs a bath', Fun: 'Bored', Friends: 'Lonely' }[low[1]] || 'Doing fine';
}
function openMe(tab = 'needs') {
  const nm = look.name || 'You', job = L.get('job');
  const tabs = [['needs', 'Needs'], ['goals', 'Goals'], ['career', 'Career']];
  let body = '';
  if (tab === 'needs') {
    body = NEEDS.map(([k, n, c]) => { const v = Math.round(L.get(k) / 10); return `<div class="nb"><span>${n}</span><b>${v}</b><i><u style="width:${v}%;background:${v < 20 ? '#de2010' : c}"></u></i></div>`; }).join('');
    const feel = []; if (L.get('food') > 800) feel.push(['Belly full', 'That nshima was nice.']); if (L.get('home') > 0) feel.push(['Good house', 'Your place looks fine.']); if (L.get('people') > 2) feel.push(['Good friends', 'People know your name on this street.']); if (L.get('bank') > 500) feel.push(['Saving', 'ZedMoney is growing.']); if (L.get('debt') > 0) feel.push(['Owing money', 'The kaloba is on your mind.']); if (L.get('rest') < 300) feel.push(['Tired', 'Sleep soon.']);
    body += `<h4 class="ph-h">Feelings</h4>` + (feel.length ? feel.map(([a, b]) => `<div class="act"><span>${esc(a)}<small>${esc(b)}</small></span></div>`).join('') : '<p class="note">Nothing special yet.</p>');
  } else if (tab === 'goals') {
    const g = firstDay(); body = `<h4 class="ph-h">Your first day</h4>` + firstRows(g) +
      `<h4 class="ph-h">The story of Zambia</h4><button class="act" id="me-tl"><span>Walk through the years again<small>${STORY.chapters.length} short moments from 1961 to New Year 2027</small></span><em>›</em></button>`;
  } else {
    const at = JOBAT[job]; body = job ? `<div class="ph-bal"><small>${esc(PLACES[at].n)}</small><b>${esc(JOBS[job])}</b><small>${K(L.wage(job))} a shift · ${L.get('shifts')} shifts worked · earned ${K(L.get('earned'))} so far</small></div>` : '<p class="note">No job yet. Open your phone and tap Jobs.</p>';
    body += `<h4 class="ph-h">Study level ${L.get('book')}</h4><p class="note">Study at UNZA or the library to unlock nurse, bank teller, teacher and coder jobs.</p><button class="act" id="me-jobs"><span>See all jobs<small>Phone → Jobs</small></span><em>›</em></button>`;
  }
  sheet(nm, `<div class="tabs2">${tabs.map(([k, n]) => `<button data-t="${k}" aria-pressed="${k === tab}">${n}</button>`).join('')}</div>${body}`);
  $('s-in').querySelectorAll('[data-t]').forEach(b => b.onclick = () => openMe(b.dataset.t));
  if ($('me-tl')) $('me-tl').onclick = () => { closeSheet(); startStory(1); };
  if ($('me-jobs')) $('me-jobs').onclick = () => openJobs();
}
function refresh() {
  if (!L) return; const m = L.get('min');
  $('c-time').textContent = `Day ${dayOf() + 1} · ${timeStr(m)}`;
  $('c-where').textContent = PLACES[L.get('place')].n + ' · ' + moodWord() + (L.get('outage') ? ' · ZESCO cut' : '');
  { const job = L.get('job'), gw = $('gowork'); if (gw) { const at = JOBAT[job]; gw.hidden = !job || !at || at === L.get('place') || !!trip; if (!gw.hidden) gw.innerHTML = `Go to work<small>${esc(PLACES[at].n)}</small>`; } }
  $('w-cash').textContent = K(L.get('cash')); if ($('d-gift')) $('d-gift').classList.toggle('dot', hustle().waiting); { const g = firstDay(), n = g.filter(x => x.ok).length, fd = $('firstday'), next = g.find(x => !x.ok); if (fd) { fd.hidden = !next; if (next) fd.innerHTML = `<b>${esc(next.t)}</b> <span>${n + 1}/${g.length}</span><small>${esc(next.s)}</small>`; } }
  $('w-bank').textContent = `ZedMoney ${K(L.get('bank'))}` + (L.get('debt') ? ` · owe ${K(L.get('debt'))}` : '');
  $('needs').innerHTML = NEEDS.map(([k, n, c]) => { const v = L.get(k) / 10; return `<div class="need" title="${n}">${n}<i><b style="width:${v}%;background:${v < 20 ? '#de2010' : c}"></b></i></div>`; }).join('');
  renderHere(); lightForTime();
}
function line(t, sub, cost, on, cls = '') { return { t, sub, cost, on, cls }; }
// Mr Mulenga's story of the day: after midnight the story goes on, one chapter a day at Soweto Market.
function storyOfDay() {
  const heard = L.get('chapters') || 0, seen = store.get('liz.storyday') || {}, d = today();
  const n = STORY.chapters.findIndex((c, i) => !(heard & (1 << i)) && !(store.get(LIVED) || []).includes(c.id)); if (n < 0) return null;
  return { n, c: STORY.chapters[n], ready: seen.d !== d };
}
function openStoryOfDay() {
  const s = storyOfDay(); if (!s) return; const c = s.c;
  const moments = c.moments.map(m => `<div class="card"><p class="evc">${esc(m.story)}</p>${src(m.fact)}</div>`).join('');
  const extras = (c.president ? presCard(c.president) : '') + (c.extra || []).map(cardHTML).join('');
  sheet(`Mr Mulenga: ${c.year}`, `${CH_PHOTO[c.id] ? photoHTML(...CH_PHOTO[c.id]) : ''}<h3 style="margin:0">${esc(c.title)}</h3><p class="note">${esc(c.date)}</p><div class="say"><b>Mr Mulenga</b>Sit down. Let me tell you about ${esc(c.title.toLowerCase())}.</div><p class="you">${esc(c.you)}</p>${moments}${extras}`,
    `<button class="go" id="sd-ok">Thank you (+${K(150)})</button>`);
  $('sd-ok').onclick = () => { const r = act(OP.chapter, ruleNo(s.n), 0, true); store.set('liz.storyday', { d: today() }); closeSheet(); if (r > 0) toast(`+${K(r)}. Come back tomorrow for another story.`); refresh(); };
}
function placeActions(p) {
  const h = hourOf(), open = Z.open(p, h), A = [], job = L.get('job'), cash = L.get('cash');
  const jobHere = Object.entries(JOBAT).filter(([, at]) => at === p).map(([j]) => +j);
  for (const j of jobHere) {
    if (job === j) A.push(line('Work a shift', `${JOBS[j]} · 4 hours`, '+' + K(L.wage(j)), () => { me.play('Working_A'); act(OP.work); }, 'job'));
    else A.push(line(`Ask for a job: ${JOBS[j]}`, `Needs ${JOBNEED[j]}`, K(L.wage(j)) + '/shift', () => { if (act(OP.hire, j) >= 0) toast(`You're a ${JOBS[j].toLowerCase()} now`); }, 'job'));
  }
  if (p === 0) {
    A.push(line('Eat nshima at home', `${L.get('mealie')} meals of mealie meal left`, '', () => { me.play('Sit_Chair_Idle'); act(OP.eat, 0); }));
    const hrs = Math.max(3, Math.min(9, (30 - Math.floor(L.get('min') % 1440 / 60)) % 24)), up = (L.get('min') + hrs * 60) % 1440; A.push(line('Sleep', `${hrs} hours, until ${String(Math.floor(up / 60)).padStart(2, '0')}:${String(up % 60).padStart(2, '0')}`, '', () => { me.play('Sit_Floor_Idle'); act(OP.sleep); }));
    A.push(line('Bath and wash clothes', '25 minutes', '', () => act(OP.wash)));
    const rd = L.get('rent'); A.push(line('Pay rent for a week', rd > 6 ? `Paid for ${rd} days` : rd < 0 ? `Late by ${-rd} days` : `Due in ${rd} days`, K(L.rent(L.get('home'))), () => act(OP.rent)));
    if (REAL.on) A.push(line('See real homes to rent', 'Real, for adults, outside the game', '↗', () => REAL.homes(), 'real'));
    for (let lv = 0; lv < 4; lv++) if (lv !== L.get('home')) A.push(line(`Move: ${HOMES[lv]}`, '2 weeks rent up front', K(L.rent(lv) * 2), () => act(OP.move, lv)));
  }
  if (p === 1) {
    const sd = storyOfDay(); if (sd) A.push(line(sd.ready ? `Mr Mulenga has a story: ${sd.c.year}` : 'Mr Mulenga is resting', sd.ready ? sd.c.title : 'Come back tomorrow for the next story', sd.ready ? '+' + K(150) : '', () => sd.ready ? openStoryOfDay() : toast('Mr Mulenga says: tomorrow, mwana.'), sd.ready ? 'job' : ''));
    A.push(line('Buy 25 kg mealie meal', '14 meals at home', K(L.price(1)), () => act(OP.buy, 1)));
    A.push(line('Plate of nshima and relish', 'Eat here', K(L.price(2)), () => act(OP.eat, 1)));
    if (!L.get('stall')) A.push(line('Rent a market stall', 'Sell and haggle with buyers', K(L.price(8)), () => act(OP.buy, 8)));
    else { A.push(line('Restock your stall (5)', `${L.get('stock')} items left`, K(L.price(7) * 5), () => act(OP.buy, 7))); A.push(line('Call a buyer', 'Haggle for a good price', '', () => { if (act(OP.buyer) >= 0) showHaggle(); })); }
    A.push(line('Buy a bicycle', 'Cheaper trips', K(L.price(4)), () => act(OP.buy, 4)));
    A.push(line('Buy a solar kit', 'Lights stay on in load shedding', K(L.price(6)), () => act(OP.buy, 6)));
    if (!L.get('debt')) A.push(line('Street loan K500', `Pay back ${K(500 + 500 * SETTINGS.values[29] / 100)}, grows daily`, '', () => act(OP.borrow, 500)));
  }
  if (p === 2) A.push(line('Coach to Kitwe or Livingstone', 'Opens with the next cities', '', () => toast('Kitwe and Livingstone come in the next update')));
  if (p === 3) { const keep = Math.max(0, cash - 200); A.push(line('Save in ZedMoney', 'Keep K200 cash', K(keep), () => keep > 0 ? act(OP.deposit, keep) : toast('Nothing to save'))); }
  if (p === 4) A.push(line('Visit the DataLab', 'Computer Science, UNZA', 'Free', () => { store.set('liz.seen', Object.assign(store.get('liz.seen') || {}, { datalab: 1 })); sheet('UNZA DataLab', cardHTML(DATALAB), ''); refresh(); })); if (p === 4 || p === 10 || p === 15) A.push(line(p === 4 ? 'Evening class' : 'Study', `Study level ${L.get('book')} · 2 hours`, p === 4 ? K(SETTINGS.values[30]) : 'Free', () => act(OP.study)));
  if (p === 6) { A.push(line('Cinema and window shopping', '80 minutes', K(SETTINGS.values[32]), () => { me.play('Cheering'); act(OP.play); })); A.push(line('Food court nshima', 'Eat here', K(L.price(2)), () => act(OP.eat, 1))); A.push(line('Buy a used car', 'Faster, cheaper trips', K(L.price(5)), () => act(OP.buy, 5))); A.push(line('Buy a solar kit', 'Lights stay on', K(L.price(6)), () => act(OP.buy, 6))); }
  if (p === 7) { A.push(line('Kick about with friends', 'Free · 1 hour', '', () => { me.play('Running_A'); act(OP.play); })); A.push(line('Take penalties', 'Up to 10 a day', '', showPenalty)); }
  if (p === 8) { A.push(line('Go to the service', 'Once a day', '', () => act(OP.play))); if (L.get('love') >= 100 && !L.get('married')) A.push(line('Kitchen party and wedding', 'You found the one', K(L.price(9)), () => act(OP.buy, 9))); }
  if (p === 11) A.push(line('Fly to Kitwe or Livingstone', 'Opens with the next cities', '', () => toast('Flights open in the next update')));
  if (p === 12) { A.push(line('Night out: food and music', '100 minutes', K(SETTINGS.values[31]), () => { me.play('Cheering'); act(OP.play); })); A.push(line('Plate of nshima', 'Eat here', K(L.price(2)), () => act(OP.eat, 1))); }
  if (REAL.on) { const n = REAL.near(p, () => { if (L && ui.screen === 'game' && L.get('place') === p) renderHere(); }); if (n) A.push(line(REAL.titleAt(p), `${n} on WhatsApp, outside the game`, '↗', () => REAL.businesses(p), 'real')); } // real businesses that belong to this place (engine/services)
  return { A, open };
}
function renderHere() {
  const p = L.get('place'), { A, open } = placeActions(p);
  const sub = p === 0 ? `${HOMES_A[L.get('home')][0].toUpperCase() + HOMES_A[L.get('home')].slice(1)} in ${HOOD[L.get('home')]}` : PLACES[p].sub; $('h-name').textContent = PLACES[p].n; $('h-open').textContent = open ? sub : 'Closed now · ' + sub;
  renderHere.list = A;
  $('acts').innerHTML = A.map((a, i) => `<button class="act ${a.cls}" data-i="${i}"><span>${esc(a.t)}<small>${esc(a.sub)}</small></span><em>${esc(a.cost || '')}</em></button>`).join('') || '<p class="note">Nothing to do here right now. Open the Map to go somewhere.</p>';
}
$('acts').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (b) renderHere.list[+b.dataset.i].on(); });
$('h-hide').onclick = () => { const a = $('acts'); a.hidden = !a.hidden; $('h-hide').textContent = a.hidden ? '+' : '–'; };

// ---------- map and rides ----------
function openTrip(to) {
  const here = L.get('place');
  if (to === here) { toast('You are here'); return; }
  const modes = [['Walk', 0], ['Minibus', 1], ['Taxi', 2]]; if (L.get('ride')) modes.push([L.get('ride') === 2 ? 'Your car' : 'Your bicycle', 3]);
  let pick = L.get('cash') >= L.fare(to, 1) ? 1 : 0;
  const draw = () => {
    sheet(PLACES[to].n, `<p class="note">${esc(PLACES[to].sub)}. ${Z.open(to, hourOf()) ? 'Open now.' : 'Closed at this hour.'}</p>
    <div class="ride">${modes.map(([n, m]) => `<button data-m="${m}" aria-pressed="${m === pick}"><b>${n}</b><span>${L.fare(to, m) ? K(L.fare(to, m)) : 'Free'} · ${L.minutes(to, m)} min</span></button>`).join('')}</div>`, `<button class="go" id="t-go">Go</button>`);
    $('s-in').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { pick = +b.dataset.m; draw(); });
    $('t-go').onclick = () => doGo(to, pick);
  };
  draw();
}
function openMap() {
  sheet('Map of the street', `<canvas id="minimap" width="760" height="400" aria-label="Map. Tap a place to go."></canvas><p class="note">Tap a place, choose how to get there, then Go.${FLAT ? '' : ' You can also drag the street and tap a building.'}</p><div class="mlist">` + PLACES.map((p, i) => `<button class="act ${i === L.get('place') ? 'job' : ''}" data-go="${i}"><span>${PLACE_PIC[i] || '📍'} ${esc(p.n)}${i === L.get('place') ? '<small>You are here</small>' : ''}</span></button>`).join('') + '</div>');
  $('s-in').querySelectorAll('[data-go]').forEach(b => b.onclick = () => goTo(+b.dataset.go));
  const c = $('minimap'), g = c.getContext('2d'), sx = x => 380 + x * 2.2, sz = z => 200 + z * 2.2;
  g.fillStyle = '#2b4a31'; g.fillRect(0, 0, 760, 400); g.fillStyle = '#555'; g.fillRect(0, sz(-6.5), 760, 13 * 2.2); for (const x of STREETS) g.fillRect(sx(x) - 7, 30, 14, 340);
  g.font = '800 15px Nunito Sans, sans-serif';
  PLACES.forEach((p, i) => { const x = sx(p.b.x), y = sz(p.b.z), here = i === L.get('place'); g.fillStyle = here ? '#ef7d00' : '#f3f6ef'; g.beginPath(); g.arc(x, y, here ? 11 : 8, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillText(p.n.split(' ')[0], x - 28, y + (p.b.z > 0 ? 28 : -16)); });
  g.fillStyle = '#ffd45e'; g.fillText('Cairo Road', 12, sz(0) + 5);
  c.onclick = e => { const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * 760, y = (e.clientY - r.top) / r.height * 400; let best = -1, bd = 40; PLACES.forEach((p, i) => { const d = Math.hypot(sx(p.b.x) - x, sz(p.b.z) - y); if (d < bd) { bd = d; best = i; } }); if (best >= 0) openTrip(best); };
}
function openJobs() {
  const book = L.get('book'), friends = L.get('people'), now = L.get('job');
  const can = j => { const n = JOBNEED[j]; const m = /study level (\d+)/.exec(n), f = /(\d+) friend/.exec(n); return m ? book >= +m[1] : f ? friends >= +f[1] : true; };
  const rows = Object.keys(JOBAT).map(Number).sort((a, b) => L.wage(a) - L.wage(b)).map(j => `<button class="act ${j === now ? 'job' : ''}" data-j="${j}" ${can(j) || j === now ? '' : 'aria-disabled="true"'}><span>${esc(JOBS[j])}<small>${esc(PLACES[JOBAT[j]].n)} · ${j === now ? 'your job' : can(j) ? 'you can apply' : 'needs ' + esc(JOBNEED[j])}</small></span><em>${K(L.wage(j))}/shift</em></button>`).join('');
  sheet('Jobs', `<p class="note">Pick a job and go there to apply. Study at UNZA or the library to open better jobs.</p>${rows}`);
  $('s-in').querySelectorAll('[data-j]').forEach(b => b.onclick = () => { const j = +b.dataset.j, at = JOBAT[j]; closeSheet(); if (L.get('place') === at) { renderHere(); toast(j === now ? 'Work a shift here' : 'Ask for the job here'); } else openTrip(at); });
}
const APPS = [
  ['Jobs', '#2f7d4a', 'M4 8h16v11H4zM9 8V5h6v3', () => openJobs()],
  ['ZedMoney', '#198a00', 'M3 7h18v12H3zM3 11h18M7 15h4', () => openWallet()],
  ['Goals', '#ef7d00', 'M4 10h16v10H4zM3 7h18v3H3zM12 7v13M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0', () => { closeSheet(); openHustle(); }],
  ['Houses', '#8a3b2a', 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6', () => openHouses()],
  ...(!(LIZ.Services || {}).on ? [] : [['Businesses', '#c98a10', 'M4 10l1-5h14l1 5M4 10v10h16V10M4 10h16M9 20v-6h6v6', () => { setUI({ phoneOpen: true }); REAL.businesses(0); }]]),
  ['Courses', '#3a5fa0', 'M2 9l10-5 10 5-10 5zM6 11v5c3 2 9 2 12 0v-5', () => openCourses()],
  ['Food', '#c0571f', 'M6 3v8a3 3 0 0 0 6 0V3M9 11v10M17 3c-2 2-2 6 0 8v10', () => openFood()],
  ['Friends', '#7a3fa0', 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM16 11a3 3 0 1 0 0-6M2 20c0-4 3-6 6-6s6 2 6 6M14 14c3 0 6 2 6 6', () => openFriends()],
  ['News', '#1f62b5', 'M4 5h13v14H6a2 2 0 0 1-2-2zM17 9h3v8a2 2 0 0 1-2 2M7 9h7M7 13h7', () => { setUI({ phoneOpen: true }); openNews(); }],
  ['Map', '#2a6f7a', 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14', () => { setUI({ phoneOpen: true }); openMap(); }],
  ['Data saver', '#4a5a52', 'M12 3v12M7 10l5 5 5-5M4 19h16', () => openSaver()],
  ['Photo', '#8a6a2a', 'M4 8h3l2-3h6l2 3h3v11H4zM12 16a3 3 0 1 0 0-6 3 3 0 0 0 0 6z', () => { closeSheet(); openPhoto(''); }],
];
function openHouses() {
  setUI({ phoneOpen: true }); const mine = L.get('home');
  sheet('Houses', `<p class="note">Rent is weekly. Moving means paying two weeks up front.</p>` + HOME_CARD.map((h, i) => `<div class="act hu"><span>${h.i} ${esc(h.t)}<small>${esc(h.s)} ${K(L.rent(i))} a week.</small></span>${i === mine ? '<em>Home</em>' : `<button class="sm" data-h="${i}">Move ${K(L.rent(i) * 2)}</button>`}</div>`).join(''));
  if (REAL.on) { $('s-in').insertAdjacentHTML('beforeend', '<button class="act real" id="hs-real"><span>See real homes to rent<small>Real, for adults, outside the game</small></span><em>↗</em></button>'); $('hs-real').onclick = () => REAL.homes(); }
  $('s-in').querySelectorAll('[data-h]').forEach(b => b.onclick = () => { if (act(OP.move, +b.dataset.h) >= 0) { toast(`You moved: ${HOME_CARD[+b.dataset.h].t}`); closeSheet(); } });
}
function openCourses() {
  setUI({ phoneOpen: true }); const C = [[4, 'UNZA short course', `Two hours, ${K(SETTINGS.values[30])}. Book learning +2.`], [10, 'Library', 'Two hours of reading, free. Book learning +1.'], [15, 'Night class at the school', 'Two hours, free. Book learning +1.']];
  sheet('Courses', `<p class="note">Book learning opens better jobs: teacher, nurse, bank teller, coder. You have ${L.get('book')} points.</p>` + C.map(([p, t, d]) => `<div class="act hu"><span>🎓 ${esc(t)}<small>${esc(d)} ${Z.open(p, hourOf()) ? 'Open now.' : 'Closed now.'}</small></span><button class="sm" data-p="${p}">Go</button></div>`).join(''));
  $('s-in').querySelectorAll('[data-p]').forEach(b => b.onclick = () => { closeSheet(); openTrip(+b.dataset.p); });
}
function openSaver() {
  setUI({ phoneOpen: true }); sheet('Data saver', `<p class="note">3D is a small download, once: about 60 KB, as much as one photo. On a strong phone or a computer the detailed people add about 3 MB, once. Flat pictures need nothing more and work on every phone. The story is the same, and your life is saved either way.</p><div class="act hu"><span>📶 3D<small>${is3D() ? 'On' : 'Off'}. You can change it at any time.</small></span><button class="sm go" id="sv-t">${is3D() ? 'Turn off' : 'Turn on'}</button></div>`);
  $('sv-t').onclick = () => set3D(!is3D());
}
function phoneHome() {
  setUI({ phoneOpen: true }); const m = L.get('min');
  sheet('Phone', `<div class="ph-top"><b>${timeStr(m)}</b><span>Day ${dayOf() + 1} · Lusaka</span></div><div class="ph-grid">${APPS.map(([n, c, d], i) => `<button class="ph-app" data-app="${i}"><i style="background:${c}"><svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg></i>${esc(n)}</button>`).join('')}</div><button class="act" id="ph-wait"><span>Wait 30 minutes<small>Let time pass</small></span><em>⏱</em></button>`);
  $('s-in').querySelectorAll('[data-app]').forEach(b => b.onclick = () => { setUI({ phoneOpen: true }); APPS[+b.dataset.app][3](); });
  $('ph-wait').onclick = () => { closeSheet(); act(OP.wait, 30); };
}
function phoneList(title, items, note = '') {
  setUI({ phoneOpen: true }); sheet(title, note + items.map((x, i) => `<button class="act" data-i="${i}"><span>${esc(x[0])}<small>${esc(x[1])}</small></span><em></em></button>`).join(''));
  $('s-in').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { closeSheet(); items[+b.dataset.i][2](); });
}
function openWallet() { phoneList('ZedMoney', [
    ['Withdraw K200', 'Game money only', () => act(OP.withdraw, Math.min(200, L.get('bank')))],
    ['Pay rent with ZedMoney', K(L.rent(L.get('home'))), () => { if (L.get('cash') < L.rent(L.get('home')) && L.get('bank') > 0) act(OP.withdraw, Math.min(L.get('bank'), L.rent(L.get('home')) - L.get('cash')), 0, true); act(OP.rent); }],
    ...(L.get('debt') ? [['Repay the street loan', K(L.get('debt')), () => act(OP.repay, L.get('debt'))]] : []),
  ], `<div class="ph-bal"><small>ZedMoney balance</small><b>${K(L.get('bank'))}</b><small>Cash on you ${K(L.get('cash'))}${L.get('debt') ? ' · you owe ' + K(L.get('debt')) : ''}. Save at the bank and mobile money agent.</small></div>`); }
function openFood() { phoneList('Food', [['Snack: fritters and tea', K(L.price(3)), () => act(OP.eat, 2)]], '<p class="note">For a full meal, eat nshima at home or at the music spot.</p>'); }
function openFriends() { phoneList('Friends', [['Call a friend', '25 minutes', () => act(OP.chat, 0)], ['Call someone special', '25 minutes', () => act(OP.chat, 1)]], `<p class="note">Friends: ${L.get('people')}. Some jobs need friends who vouch for you.</p>`);
  const pick = REAL.on && LIZ.Shares.best(CONTENT.shares, chosen()); if (!pick) return; // a real friend: one moment of this life, sent by the player from their own phone
  $('s-in').insertAdjacentHTML('beforeend', '<button class="act real" id="fr-real"><span>Write to a real friend<small>Send them a moment of your life</small></span><em>↗</em></button>'); $('fr-real').onclick = () => { setUI({ phoneOpen: true }); shareMoment(pick.m, pick.tag); }; }
function openPhone() { phoneHome(); }
function openPhoneOld() {
  const items = [
    ['Jobs', JOBS[L.get('job')] ? 'You work as ' + JOBS[L.get('job')].toLowerCase() : 'Find work', openJobs],
    ['Your first day', `${firstDay().filter(g => g.ok).length} of ${firstDay().length} done`, openFirstDay],
    ['Snack: fritters and tea', K(L.price(3)), () => act(OP.eat, 2)],
    ['Call a friend', '25 min', () => act(OP.chat, 0)],
    ['Call someone special', '25 min', () => act(OP.chat, 1)],
    ['Withdraw K200 from ZedMoney', 'Agent fee free in game', () => act(OP.withdraw, Math.min(200, L.get('bank')))],
    ['Pay rent with ZedMoney', K(L.rent(L.get('home'))), () => { if (L.get('cash') < L.rent(L.get('home')) && L.get('bank') > 0) act(OP.withdraw, Math.min(L.get('bank'), L.rent(L.get('home')) - L.get('cash')), 0, true); act(OP.rent); }],
    ...(L.get('debt') ? [['Repay the street loan', K(L.get('debt')), () => act(OP.repay, L.get('debt'))]] : []),
    ['Wait 30 minutes', '', () => act(OP.wait, 30)],
  ];
  sheet('Phone', `<p class="note">Job: <b>${esc(JOBS[L.get('job')] || 'none yet')}</b>${L.get('job') ? ` · ${L.get('shifts')} shifts` : ''} · Home: ${HOMES[L.get('home')]} · Friends: ${L.get('people')} · Study level ${L.get('book')}</p>` + items.map((x, i) => `<button class="act" data-i="${i}"><span>${esc(x[0])}</span><em>${esc(x[1])}</em></button>`).join(''));
  $('s-in').querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const f = items[+b.dataset.i][2]; if (f !== openJobs && f !== openFirstDay) closeSheet(); f(); });
}
function showEvent() {
  const id = L.get('event'), e = EVENTS[id]; if (!e || ui.screen !== 'game') return; // never over the story: it waits for daily life
  sheet('Life happens', `<p class="evc">${esc(e[0])}</p>`, `<button data-c="0">${esc(e[1])}</button><button data-c="1">${esc(e[2])}</button>`);
  $('s-foot').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { const r = act(OP.choose, +b.dataset.c); if (r >= 0 && !L.get('event')) closeSheet(); });
}
function showHaggle() {
  const draw = () => {
    if (!L.get('patience')) { closeSheet(); return; }
    const offer = L.get('offer');
    sheet('A buyer at your stall', `<p class="evc">They offer <b>${K(offer)}</b>. Ask for more, but they will not wait forever.</p><p class="note">Patience left: ${L.get('patience')}</p>`,
      `<button id="hg-ok">Sell for ${K(offer)}</button><button id="hg-up" class="go">Ask ${K(Math.round(offer * 1.3))}</button><button id="hg-no">Send away</button>`);
    $('hg-ok').onclick = () => { act(OP.accept); toast('Sold!'); closeSheet(); };
    $('hg-up').onclick = () => { const r = act(OP.ask, Math.round(offer * 1.3)); if (r > 0) { toast(`Sold for ${K(r)}!`); closeSheet(); } else draw(); };
    $('hg-no').onclick = () => { act(OP.refuse); closeSheet(); };
  };
  draw();
}
function showPenalty() {
  sheet('Penalty kicks', `<p class="note">Pick a side and how hard. Too hard and it flies over.</p><div class="ride"><button data-a="-70">Left</button><button data-a="0">Middle</button><button data-a="70">Right</button></div><p class="note">Goals so far: ${L.get('goals')}</p>`);
  $('s-in').querySelectorAll('[data-a]').forEach(b => b.onclick = () => { const r = act(OP.kick, +b.dataset.a + (Math.random() * 20 - 10 | 0), 55 + (Math.random() * 25 | 0)); if (r === 1) { me.play('Cheering'); toast('GOAL! +K15'); } else if (r === 2) toast('Saved by the keeper'); else if (r === 3) toast('Over the bar'); showPenalty(); });
}

// ---------- news, with every claim sourced ----------
function openNews() {
  const by = id => FACTS.find(f => f.id === id);
  sheet('News stand', `<p class="note">Every line here links to where it was published. The game takes no side.</p>
   <h3>Prices this month</h3>${src(by('prices'))}${src(by('mealie'))}
   <h3>The government's plan</h3>${src(by('grow'))}
   <h3>Talk of the town: presidential term limits</h3>${src(by('motion'))}${src(by('notlaw'))}${src(by('for'))}${src(by('against'))}
   <p class="note">Checked ${esc(FACTS.checked || '')}.</p>`);
}
function openMenu() {
  sheet('More', `<button class="act" id="m-home"><span>🏠 Home page<small>Your life is saved. Continue brings you back here</small></span><em>›</em></button>
   <button class="act" id="m-story"><span>🕰️ Mr Mulenga's story<small>${yearsLeft().length ? yearsLeft().length + ' more years you have not lived yet' : 'Play it again from 1961'}</small></span><em>›</em></button>
   <button class="act" id="m-gfx"><span>Graphics<small>Pictures are faster on small phones</small></span><em>${is3D() ? '3D' : 'Pictures'}</em></button>
   <button class="act" id="m-new"><span>Start a new life<small>Your current life on this phone is replaced</small></span><em></em></button>
   ${LIZ.Packs.menu()}
   <a class="act" href="https://github.com/heromiyo/life-in-zambia/blob/main/CONTRIBUTING.md" target="_blank" rel="noopener noreferrer"><span>🤝 How the game is made<small>The open source code, and how to help with facts, pictures or code</small></span><em>›</em></a>
   <div class="src"><p><b>Your privacy.</b> No sign-up and no personal details. Your life is saved only in this browser on this phone. The game keeps totals only: how many phones play, how far they get and where it is slow. It never sends your name or what you choose, and if your browser asks not to be tracked, it counts nothing of how you play.</p></div>
   <div class="src"><p><b>Game money.</b> Kwacha and ZedMoney here are game money. You cannot buy them or cash them out.</p></div>
   <div class="src"><p><b>Made with.</b> Game rules written in Blood. 3D by three.js (MIT). Buildings and movements: Kenney, Quaternius and KayKit models (CC0), via mintdotgg/free-low-poly-models and KayKit Character Animations.</p></div>`);
  $('m-home').onclick = goHome;
  $('m-gfx').onclick = () => set3D(!is3D());
  $('m-new').onclick = () => { closeSheet(); askNewLife(); };
  $('m-story').onclick = () => { closeSheet(); openStory(); };
}

// ---------- 1964 and today ----------
function eraShot(era, w, h) {
  if (FLAT) { const old = era < 1990, o = { w, h, vw: w, vh: h, t: 2.2, place: old ? 'bank' : 'market', year: era, hour: old ? 16.5 : 23.9, fireworks: !old, flag: old ? 1 : null, span: 5, people: [{ look: look.id, x: -.4, d: -.9, pose: 'cheer', face: 1 }, { look: 'm3', x: 1.3, d: -.7, pose: 'wave', face: -1, elder: true }, ...['f3', 'm5', 'f1', 'm4', 'f4'].map((id, i) => ({ look: id, x: (i - 2) * 1.8, d: 2.5 + i % 3, pose: i % 2 ? 'cheer' : 'talk', face: i % 2 ? 1 : -1 }))] }; const shot = VIEW && VIEW.still(o, w, h); if (shot) return shot; const c = document.createElement('canvas'); c.width = w; c.height = h; PIC.picture(c.getContext('2d'), o); return c; }
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 0 }); const c2 = new THREE.PerspectiveCamera(40, w / h, .5, 400);
  const x0 = -42; c2.position.set(x0, 2.6, -4.5); c2.lookAt(x0 + 40, 5.2, 1); eraLandmarks(era); setLight(era < 1990 ? 16.6 : 23.9, false);
  const modern = []; scene.traverse(o => { if (o.userData.modern || (era === 1964 && o.isMesh && /apartment|commercial|office|business/.test(o.geometry?.name || ''))) modern.push(o); });
  const hide = era < 1990; const saved = []; if (roomSet) { saved.push([roomSet, roomSet.visible]); }
  if (hide) { for (const o of modern) { saved.push([o, o.visible]); o.visible = false; } for (const c of cars) { saved.push([c.m, c.m.visible]); c.m.visible = false; } for (const pl of PLACES) if (pl.mesh && /apartment|commercial|office|business/.test(pl.m)) { saved.push([pl.mesh, pl.mesh.visible]); pl.mesh.visible = false; } }
  const fig = eraShot.fig; fig.mesh.position.set(x0 + 12, 0, -2.2); fig.mesh.rotation.y = -Math.PI / 2 - .5; fig.play(era === 1964 ? 'Talk' : 'Cheering', 0, true); fig.mix.update(.8); scene.add(fig.mesh);
  const keepBg = scene.background; if (hide) scene.background = new THREE.Color('#bcd9e6');
  ren.setRenderTarget(rt); ren.render(scene, c2); const px = new Uint8Array(w * h * 4); ren.readRenderTargetPixels(rt, 0, 0, w, h, px); ren.setRenderTarget(null);
  scene.remove(fig.mesh); scene.background = keepBg; for (const [o, v] of saved) o.visible = v; rt.dispose(); eraLandmarks(eraNow); lightForTime();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4; let r = px[s], gg = px[s + 1], b = px[s + 2]; if (hide) { const l = .3 * r + .59 * gg + .11 * b; r = Math.min(255, l * 1.07 + 18); gg = Math.min(255, l * .95 + 8); b = l * .78; } img.data[d] = r; img.data[d + 1] = gg; img.data[d + 2] = b; img.data[d + 3] = 255; }
  g.putImageData(img, 0, 0); return c;
}
// The choices a player made in scenes, as [year, what they chose], oldest first. Read from this phone only.
// The picture is posted in public, so nothing that could read as taking a side goes on it: no vote, no party, no term limit.
const OFF_PICTURE = new Set(['opening', 'oneparty', 'riots1986', 'riots1990', 'multiparty1991', 'thirdterm2001', 'pf2011', 'eligible2018', 'handover2021', 'darkhours', 'termlimits2026']);
function lifePath() {
  const picked = chosen(), out = [];
  for (const sc of Object.values(CONTENT.scenes)) for (const l of sc.lines) if (l.choose) for (const o of l.choose) if (picked.has(o.tag) && !OFF_PICTURE.has(sc.chapter)) out.push([sc.year, o.text]);
  return out.sort((a, b) => a[0] - b[0]);
}
async function makePhoto(wish) {
  if (!FLAT) eraShot.fig = await Humans.make(look.id);
  // 9:16, the size of a WhatsApp status or a TikTok
  const path = lifePath(), W1 = 1080, H1 = 1920, ph = path.length ? 600 : 760, top = 150, gap = wish ? 170 : 60, c = document.createElement('canvas'); c.width = W1; c.height = H1; const g = c.getContext('2d');
  g.fillStyle = '#0d1410'; g.fillRect(0, 0, W1, H1);
  const a = eraShot(1964, W1, ph), b = eraShot(2027, W1, ph);
  g.drawImage(a, 0, top); g.drawImage(b, 0, top + ph + gap);
  g.fillStyle = '#fff'; g.font = '700 64px Rowdies, sans-serif'; g.fillText('My Lusaka street', 44, 96);
  const tag = (t, y) => { g.fillStyle = '#000b'; g.fillRect(30, y, 210, 76); g.fillStyle = '#ffd45e'; g.font = '800 52px Nunito Sans, sans-serif'; g.fillText(t, 52, y + 56); };
  tag('1964', top + 24); tag('2027', top + ph + gap + 24);
  if (wish) { g.fillStyle = '#ef7d00'; g.fillRect(0, top + ph, W1, gap); g.fillStyle = '#1c0f00'; g.font = '800 34px Nunito Sans, sans-serif'; g.fillText('My wish for Zambia in 2027:', 44, top + ph + 58);
    g.font = '800 50px Nunito Sans, sans-serif'; const w = wish.length > 34 ? wish.slice(0, 33) + '…' : wish; g.fillText(w, 44, top + ph + 128); }
  if (path.length) { // the player's own path through history, from the choices they made in the scenes
    let y = top + ph * 2 + gap + 56; g.fillStyle = '#ffd45e'; g.font = '800 34px Nunito Sans, sans-serif'; g.fillText('My path', 44, y); g.font = '700 32px Nunito Sans, sans-serif'; g.fillStyle = '#fff';
    for (const [yr, text] of path.slice(-4)) { y += 46; const t = `${yr}: ${text}`; g.fillText(t.length > 52 ? t.slice(0, 51) + '…' : t, 44, y); } }
  g.fillStyle = '#c9d4cb'; g.font = '600 26px Nunito Sans, sans-serif';
  g.fillText('Game scenes, not photos. Zambia became independent', 44, H1 - 120); g.fillText('on 24 October 1964 (Times of Zambia).', 44, H1 - 86);
  g.fillStyle = '#ef7d00'; g.font = '800 44px Nunito Sans, sans-serif'; g.fillText('lifeinzambia.com', 44, H1 - 30);
  ['#198a00', '#de2010', '#000', '#ef7d00'].forEach((col, i) => { g.fillStyle = col; g.fillRect(W1 - 220 + i * 44, H1 - 62, 44, 22); });
  return c;
}
function openPhoto(wish) {
  sheet('Your street, 1964 and 2027', `<p class="note">Making your picture…</p>`);
  setTimeout(async () => {
    let c; try { c = await makePhoto(wish); } catch (e) { $('s-in').innerHTML = `<p class="note">The picture could not be made on this device.</p>`; return; }
    const url = c.toDataURL('image/jpeg', .88);
    const text = encodeURIComponent((wish ? 'My wish for Zambia in 2027: ' + wish + '. ' : '') + 'My Lusaka street, 1964 and 2027. Live it yourself: https://lifeinzambia.com');
    $('s-in').innerHTML = `<img id="shot" alt="The same street drawn in 1964 and today" src="${url}"><p class="note">Press and hold the picture to save it, then post it. Or share the link:</p>
     <div class="chips"><a class="act" href="https://wa.me/?text=${text}" target="_blank" rel="noopener noreferrer">WhatsApp</a><a class="act" href="https://twitter.com/intent/tweet?text=${text}" target="_blank" rel="noopener noreferrer">X</a><a class="act" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://lifeinzambia.com')}" target="_blank" rel="noopener noreferrer">Facebook</a></div>
     ${src(FACTS.find(f => f.id === 'independence'))}`;
    $('s-foot').innerHTML = '<button class="go" id="p-share">Share picture</button>'; $('s-foot').hidden = false;
    $('s-in').querySelectorAll('.chips a').forEach(a => a.addEventListener('click', () => count('mark', 'share')));
    $('p-share').onclick = async () => { count('mark', 'share'); try { const blob = await (await fetch(url)).blob(); const file = new File([blob], 'my-lusaka-street.jpg', { type: 'image/jpeg' }); if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], text: 'My Lusaka street, 1964 and today', url: 'https://lifeinzambia.com' }); else toast('Press and hold the picture to save it'); } catch { toast('Press and hold the picture to save it'); } };
  }, 60);
}

// ---------- New Year over Lusaka ----------
// a soft round spark, drawn once on a tiny canvas
function sparkTexture() { try { const c = document.createElement('canvas'); c.width = c.height = 32; const g = c.getContext('2d'); const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.35, 'rgba(255,255,255,.8)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 32, 32); return new THREE.CanvasTexture(c); } catch (e) { return null; } }
function newYear() {
  const now = new Date(), lusaka = new Date(now.getTime() + (now.getTimezoneOffset() + 120) * 60000);
  const m = lusaka.getMonth(), d = lusaka.getDate(), season = (m === 11 && d === 31) || (m === 0 && d === 1); if (!season && !newYear.force) return; if (fireworks) return;
  const ny = $('ny'), tny = $('t-ny'); ny.hidden = true; if (tny) tny.hidden = !season;
  const tick = () => { const n = new Date(), l = new Date(n.getTime() + (n.getTimezoneOffset() + 120) * 60000); const target = new Date(l); target.setFullYear(l.getMonth() === 11 ? l.getFullYear() + 1 : l.getFullYear(), 0, 1); target.setHours(0, 0, 0, 0); const s = (target - l) / 1000; tny && (tny.textContent = s > 0 && l.getMonth() === 11 ? `${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m to ${target.getFullYear()}` : `Happy New Year ${l.getFullYear()}!`); ny.textContent = s > 0 && l.getMonth() === 11 ? `New Year in Lusaka in ${Math.floor(s / 3600)}h ${String(Math.floor(s / 60) % 60).padStart(2, '0')}m` : `Happy New Year ${l.getFullYear()} from Lusaka!`; };
  tick(); setInterval(tick, 15000); if (FLAT) { fireworks = { step() {} }; return; }
  const N = pref.light ? 300 : 900, geo = new THREE.BufferGeometry(), P = new Float32Array(N * 3), C = new Float32Array(N * 3), V = new Float32Array(N * 3), life = new Float32Array(N);
  geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.BufferAttribute(C, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 2.6, map: sparkTexture(), alphaTest: .02, fog: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(pts);
  const cols = ['#198a00', '#de2010', '#ef7d00', '#ffd45e', '#ffffff'].map(c => new THREE.Color(c)); let next = 0, wait = 0;
  const sim = WORLD && WORLD.Fireworks(N, pref.light ? 150 : 300), fwDir = new THREE.Vector3();
  fireworks = { step(dt) {
    const h = L ? (L.get('min') % 1440) / 60 : 20; pts.visible = storyClock ? (storyClock.h >= 18 || storyClock.h < 5) && eraNow >= 2026 : (h >= 18 || h < 5);
    if (!pts.visible) return;
    if (sim) { // Blood decides when bursts go up, where the sparks fly and how they fade
      const near = !$('title').hidden || newYear.big, d = cam.getWorldDirection(fwDir); fwDir.y = 0; fwDir.normalize();
      const r = sim.step(dt, { big: newYear.big || !$('title').hidden, x: near ? W.tx + fwDir.x * 26 - fwDir.z * (innerWidth > innerHeight ? 10 : 0) : 0, z: near ? W.tz + fwDir.z * 26 + fwDir.x * (innerWidth > innerHeight ? 10 : 0) : 30, spread: near ? 26 : 120, lift: near ? 11 : 28 });
      fireworks.alive = r.alive; { let k = 0; while (k < r.count && r.pos[k * 3 + 1] < -50) k++; const v = new THREE.Vector3(r.pos[k * 3], r.pos[k * 3 + 1], r.pos[k * 3 + 2]); const w = v.clone().project(cam); fireworks.sample = [Math.round(v.x), Math.round(v.y), Math.round(v.z), +w.x.toFixed(2), +w.y.toFixed(2), +w.z.toFixed(3), Math.round(cam.position.x), Math.round(cam.position.y), Math.round(cam.position.z)]; } P.set(r.pos); C.set(r.col); if (r.count < N) { P.fill(-99, r.count * 3); } geo.setDrawRange(0, r.count);
      geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true; return;
    }
    wait -= dt; if (wait <= 0) { wait = newYear.big ? .12 + Math.random() * .25 : .7 + Math.random(); const near = !$('title').hidden || newYear.big, cx = near ? W.tx + (Math.random() * 2 - 1) * 45 : (Math.random() * 2 - 1) * 120, cz = near ? W.tz + (Math.random() < .5 ? -1 : 1) * (25 + Math.random() * 30) : (Math.random() * 2 - 1) * 60, cy = near ? 22 + Math.random() * 16 : 45 + Math.random() * 20, col = cols[Math.random() * cols.length | 0]; for (let k = 0; k < N / 6; k++) { const i = next++ % N, a = Math.random() * 6.28, b = Math.acos(Math.random() * 2 - 1), s = 9 + Math.random() * 5; P.set([cx, cy, cz], i * 3); V.set([Math.sin(b) * Math.cos(a) * s, Math.cos(b) * s, Math.sin(b) * Math.sin(a) * s], i * 3); C.set([col.r, col.g, col.b], i * 3); life[i] = 1.6; } }
    for (let i = 0; i < N; i++) { if (life[i] <= 0) { P[i * 3 + 1] = -99; continue; } life[i] -= dt; V[i * 3 + 1] -= 6 * dt; for (let k = 0; k < 3; k++) P[i * 3 + k] += V[i * 3 + k] * dt; const f = Math.max(0, life[i] / 1.6); C[i * 3] *= .995; C[i * 3 + 1] *= .995; C[i * 3 + 2] *= .995; if (f < .1) P[i * 3 + 1] = -99; }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
  } };
}


// ---------- posters for the front page, drawn from the game's own street ----------
async function shot(o) {
  const w = o.w, h = o.h, rt = new THREE.WebGLRenderTarget(w, h), c2 = new THREE.PerspectiveCamera(o.fov || 34, w / h, .3, 500);
  c2.position.set(...o.cam); c2.lookAt(...o.look);
  const keepEra = eraNow, keepClock = storyClock; setEra(o.era); storyClock = { h: o.hour, out: false }; setLight(o.hour, false);
  const ppl = []; for (const q of o.people) { const p = await Humans.make(q.id, { tall: q.tall || 1 }); p.mesh.position.set(q.x, 0, q.z); p.mesh.rotation.y = q.ry || 0; p.play(q.anim || 'Idle_A', 0, true); p.mix.update(q.t || .9); scene.add(p.mesh); ppl.push(p); }
  ren.setRenderTarget(rt); ren.render(scene, c2); const px = new Uint8Array(w * h * 4); ren.readRenderTargetPixels(rt, 0, 0, w, h, px); ren.setRenderTarget(null); rt.dispose();
  for (const p of ppl) scene.remove(p.mesh); setEra(keepEra); storyClock = keepClock; lightForTime();
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const s0 = ((h - 1 - y) * w + x) * 4, d = (y * w + x) * 4; let r = px[s0], gg = px[s0 + 1], b = px[s0 + 2]; if (o.sepia) { const l = .3 * r + .59 * gg + .11 * b; r = Math.min(255, l * 1.08 + 20); gg = Math.min(255, l * .94 + 8); b = l * .74; } else { r = Math.min(255, r * 1.06 + 6); b = b * .92; } img.data[d] = r; img.data[d + 1] = gg; img.data[d + 2] = b; img.data[d + 3] = 255; }
  g.putImageData(img, 0, 0); return c.toDataURL('image/jpeg', .85);
}
async function makePosters() {
  const m = PLACES[1].b, ids = ['m1', 'f4', 'm4', 'f2'];
  const set = (id, url) => { const e = $(id); if (e) e.style.backgroundImage = `url(${url})`; };
  try {
    set('bg-lusaka', await shot({ w: 720, h: 900, era: 2026, hour: 18.15, cam: [m.x - 13, 1.5, m.z - 12.5], look: [m.x - 7, 1.4, m.z - 3], people: [
      { id: ids[0], x: m.x - 8.2, z: m.z - 5.6, ry: -.5, anim: 'Talk', t: .4 }, { id: ids[1], x: m.x - 7.1, z: m.z - 5.2, ry: -.95, anim: 'Cheering', t: 1.2 },
      { id: ids[2], x: m.x - 6, z: m.z - 6.4, ry: -1.4, anim: 'Talk', t: 2 }, { id: ids[3], x: m.x - 9.3, z: m.z - 4.3, ry: -.2, anim: 'Idle_A', t: .7 }] }));
    const r = PLACES[2].b;
    set('bg-story', await shot({ w: 820, h: 900, era: 1964, hour: 17.6, sepia: true, cam: [r.x - 14, 1.6, r.z - 12], look: [r.x - 6, 1.5, r.z - 2], people: [
      { id: 'm3', x: r.x - 8, z: r.z - 5, ry: -.7, anim: 'Talk', t: .5 }, { id: 'f3', x: r.x - 6.6, z: r.z - 5.6, ry: -1.1, anim: 'Idle_A', t: 1 }, { id: 'm5', x: r.x - 9.2, z: r.z - 3.6, ry: -.3, anim: 'Cheering', t: 1.6 }] }));
    const f = PLACES[13].b;
    set('bg-cb', await shot({ w: 360, h: 900, era: 2026, hour: 19.2, cam: [f.x - 10, 1.6, f.z + 8], look: [f.x - 4, 2.2, f.z], people: [{ id: 'm5', x: f.x - 6, z: f.z + 4, ry: 2.3, anim: 'Idle_A', t: 1 }] }));
  } catch (e) { console.error(e); }
}

// ---------- who are you, and the birth lottery ----------
let preview = null, STORY = null;
async function showPreview() {
  if (FLAT) return;
  const id = look.id; const p = await Humans.make(id); if (look.id !== id) return;
  if (preview) { scene.remove(preview.mesh); crowd = crowd.filter(x => x !== preview); }
  preview = p; const at = PLACES[0].at; p.mesh.position.set(at.x, 0, at.z); p.mesh.rotation.y = .4; p.play('Talk'); scene.add(p.mesh); crowd.push(p);
  photoMode = true; const narrow = innerWidth < 760, d = narrow ? 7.2 : 4.4; cam.position.set(at.x + Math.sin(.4) * d, 1.45, at.z + Math.cos(.4) * d); cam.lookAt(at.x + (narrow ? 0 : .9), narrow ? 1.0 : 1.1, at.z);
  // on a phone the character sits in the top part of the screen, above the picker
  if (narrow) { const h = innerHeight; cam.setViewOffset(innerWidth, h, -innerWidth * .16, h * .27, innerWidth, h); } else cam.clearViewOffset();
}
function renderMaker() {
  const A = AVATARS();
  if (!$('mk-name')) { $('mk-tabs').innerHTML = `<label class="nm"><span>Your name in the game</span><input id="mk-name" maxlength="20" autocomplete="off" enterkeyhint="done" placeholder="Mwila"></label>`; $('mk-name').oninput = e => { look.name = e.target.value.replace(/[^\p{L}\p{N} .'-]/gu, '').slice(0, 20); }; }
  if ($('mk-name').value !== (look.name || '')) $('mk-name').value = look.name || '';
  $('mk-opts').innerHTML = `<div class="pick">${Object.entries(A).map(([id, a]) => `<button aria-pressed="${look.id === id}" data-id="${id}"><canvas width="150" height="190" role="img" aria-label="${esc(a.label)}"></canvas><span>${esc(a.label)}</span></button>`).join('')}</div>
   <p class="note">Pick who you are. Your name and look stay on this phone only.</p>`;
  paintCards();
}
// The cards show the same twelve people as the scene behind them, in the same style: the 3D photographs them, or the flat pictures
// draw them, as the rules settled it (engine/graphics). Until then a card is empty, so nobody is seen in one style and then in another.
function paintCards() {
  const all = [...$('mk-opts').querySelectorAll('[data-id] canvas')]; if (!VIEW) { VIEWED.push(paintCards); return; }
  VIEW.when(() => all.forEach(c => { if (!c.isConnected) return; const id = c.parentNode.dataset.id, p = VIEW.card(id); if (!p) return; const from = p === 'flat' ? PIC.tile(id) : p; c.width = from.width; c.height = from.height; c.getContext('2d').drawImage(from, 0, 0); c.dataset.style = VIEW.shows; }));
}
const VIEWED = [];
$('mk-opts').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; look.id = b.dataset.id; renderMaker(); showPreview(); });
// Where the player is in the story. Two open tabs share one phone's save, so a tab never pulls the other one back to an earlier chapter.
const TAB = Math.random().toString(36).slice(2);
function saveStep(extra) {
  const s = store.get(ONB); if (!s || s.step !== 'story') return;
  try { const o = JSON.parse(localStorage.getItem(ONB) || 'null'); if (o && o.step === 'story' && o.tab && o.tab !== TAB && Date.now() - (o.t || 0) < 6e5 && (o.chapter ?? -1) > (extra.chapter ?? s.chapter ?? -1)) return; } catch (e) {}
  store.set(ONB, Object.assign(s, extra, { tab: TAB, t: Date.now() }));
}
// Going back or choosing a year is the player's own wish, so the save follows them there, also to an earlier chapter.
// After midnight the story is over and its place is no longer kept: going back into it opens it again, next to the life they already have.
function claim() {
  const o = store.get(ONB); if (guest || CONTENT.trial) return; if (o && o.step === 'story') return store.set(ONB, Object.assign(o, { tab: TAB, t: Date.now() }));
  if (!o && L) { away = away || { cash: L.get('cash') }; onboard('story', { chapter: ui.chapter, past: true, route: ui.route, back: true, cash: away.cash }); }
}
// The public count of players (engine/counts/players.js): one word, once per phone, when somebody starts to play.
const playersEnv = () => ({ host: location.hostname, nav: navigator, fetch: (u, o) => fetch(u, o), store: { get: store.get, set: store.set, keeps: () => saver.kind === 'this browser' } });
const countPlayer = friend => { try { LIZ.Players.add(playersEnv(), friend === true).catch(() => {}); } catch (e) { /* the file is not there: an ad blocker, say */ } };
// The rules and older saves know each chapter by a number. A chapter added later keeps its own "rule" number in the rules, and
// a life that was saved before it was added is moved along once (every: how many chapters there were when it was saved).
const ruleNo = n => { const c = STORY.chapters[n]; return c.rule ?? n - STORY.chapters.slice(0, n).filter(x => x.rule != null).length; };
function moveSave() {
  const o = store.get(ONB); if (!o || !STORY || o.every === STORY.chapters.length) return; const was = o.every || STORY.chapters.filter(c => c.rule == null).length, now = STORY.chapters;
  if (was === now.filter(c => c.rule == null).length) { const old = now.map((c, i) => i).filter(i => now[i].rule == null), to = i => (Number.isInteger(i) && i >= 0 && i < old.length ? old[i] : i); if (Number.isInteger(o.chapter)) o.chapter = to(o.chapter); if (Array.isArray(o.route)) o.route = o.route.map(to); if (o.mid && Number.isInteger(o.mid.nx)) o.mid.nx = to(o.mid.nx); }
  o.every = now.length; store.set(ONB, o);
}
const LIVED = 'liz.lived.v1'; // the chapters this life has walked through, so none is ever offered as new again
const lived = id => store.set(LIVED, [...new Set([...(store.get(LIVED) || []), id])]);
let startLine = -1; // the line a reload brings the player back to
function onboard(step, extra = {}) { store.set(ONB, Object.assign({ step, look, seed, homePick, startMode: ui.startMode, every: STORY ? STORY.chapters.length : undefined, t: Date.now() }, extra)); }
function showMaker(keep) { if (!keep) { const ids = Object.keys(AVATARS()); look = { id: ids[Math.random() * ids.length | 0], name: '' }; } setUI({ screen: 'maker' }); renderMaker(); showPreview(); if (!keep) onboard('maker'); }
$('mk-back').onclick = () => { photoMode = false; setUI({ screen: 'title' }); };
$('mk-next').onclick = () => { count('reach', 'who'); showFamily(); setUI({ screen: 'lot' }); onboard('family'); };
// The birth lottery. Every line says what it does for you in play; the numbers come from the rules themselves.
const LOTS_Z = [
  { em: '🏘️', t: 'Compound hustler', s: 'Born in Matero. One room, a big family, and everybody knows your business.', from: 'Matero, Lusaka', skill: 'Good with people', jobs: [1, 2, 4, 11], go: 'Move into your room' },
  { em: '🏢', t: "Civil servant's child", s: 'Born in Chilenje. Your mother works at the Civic Centre and checks your homework.', from: 'Chilenje, Lusaka', skill: 'Good at school', jobs: [5, 6, 7, 8, 9], go: 'Move into Chilenje' },
  { em: '🌽', t: 'Farm family from Kapiri', s: 'Born in Kapiri Mposhi, where the TAZARA line begins. You came to Lusaka with a bag of mealie meal and strong hands.', from: 'Kapiri Mposhi', skill: 'Good with your hands', jobs: [3, 10], go: 'Catch the bus to Lusaka' },
  { em: '🚙', t: 'Well connected', s: 'Born in Kabulonga. Your uncle knows people, and the people know your uncle.', from: 'Kabulonga, Lusaka', skill: null, jobs: [], go: 'Move into Kabulonga' },
];
const HOMES_A = ['one room', 'two rooms', 'a house', 'a big house'], HOOD = ['Matero', 'Chilenje', 'Kabulonga', 'Kabulonga'];
const kw = n => 'K' + Math.round(n).toLocaleString('en-ZM');
function lotFacts(sd) {
  const t = Z.Life(); t.start(sd, SETTINGS.values); const id = Z.lottery(sd), lot = LOTS_Z[id], bonus = (SETTINGS.values || [])[35] ?? 20;
  const home = t.get('home'), rows = [];
  rows.push({ i: '🏠', k: 'Home', v: id === 2 ? 'From Kapiri, now ' + HOMES_A[home] + ' in Matero' : HOMES_A[home][0].toUpperCase() + HOMES_A[home].slice(1) + ' in ' + HOOD[home], d: t.get('rent') > 7 ? `Rent is paid for ${t.get('rent')} days. Then ${kw(t.rent(home))} a week.` : `Rent ${kw(t.rent(home))} a week. First payment in ${t.get('rent')} days.` });
  rows.push({ i: '🍲', k: 'Food', v: `${t.get('mealie')} plates of nshima at home`, d: t.get('mealie') > 3 ? 'From the mealie meal you brought. Most people start with 3.' : 'Then buy mealie meal at the market, or eat out.' });
  if (lot.skill) { const j = lot.jobs[0], w = t.wage(j); rows.unshift({ i: '💪', k: 'Skill', v: lot.skill, d: `${bonus}% more pay as ${lot.jobs.map(n => JOBS[n].toLowerCase()).join(', ').replace(/, ([^,]*)$/, ' or $1')}. ${JOBS[j]}: ${kw(w)} a shift, others get ${kw(w * 100 / (100 + bonus))}.` }); }
  if (t.get('ride') === 2) rows.unshift({ i: '🚗', k: 'Car', v: 'Your own car', d: 'Faster than a minibus. You only buy fuel.' });
  if (t.get('book') >= 8) rows.push({ i: '🎓', k: 'School', v: 'You finished school well', d: 'Office jobs like bank teller and council clerk are open from day one.' });
  return { id, lot, cash: t.get('cash'), rows };
}
let lastLot = null;
function rollLottery() {
  // The family is decided once (here, once on this phone). A new life keeps the family but gets a fresh seed.
  const r = new Uint32Array(1), want = Number.isInteger(pref.lot) ? pref.lot : -1, kept = store.get(ONB);
  if (kept && kept.seed && (want < 0 || Z.lottery(kept.seed) === want) && kept.step !== 'maker') seed = kept.seed; else
  for (let k = 0; k < 400; k++) { crypto.getRandomValues(r); seed = (r[0] % 2147483000) + 1; if (want < 0 || Z.lottery(seed) === want) break; }
  if (want < 0) { pref.lot = Z.lottery(seed); store.set(PREF, pref); }
  const f = lastLot = lotFacts(seed);
  $('lt-card').innerHTML = `<div class="lt-head"><div class="em" aria-hidden="true">${f.lot.em}</div><div><h3>${esc(f.lot.t)}</h3><p class="note">${esc(f.lot.s)}</p></div></div>
   <div class="lt-cash"><span>Starting money</span><b>${kw(f.cash)}</b><small>in your pocket, pretend money for the game</small></div>
   <ul class="lt-rows">${f.rows.map(x => `<li><i aria-hidden="true">${x.i}</i><span><small>${esc(x.k)}</small><b>${esc(x.v)}</b><em>${esc(x.d)}</em></span></li>`).join('')}</ul>
   <p class="note">Your family is decided once on this phone, like real life. A new life keeps it.</p>`;
  $('lt-go').textContent = 'This is me';
}
$('lt-roll').hidden = true;
// Step 3: compare the homes, see the rent and what money you keep, then move in.
const HOME_CARD = [
  { i: '🏚️', t: 'One room in Matero', s: 'A compound room. Loud, busy, and close to Soweto Market.' },
  { i: '🏠', t: 'Two rooms in Chilenje', s: 'A quiet council house street with a small yard.' },
  { i: '🏡', t: 'A house in Kabulonga', s: 'Your own gate, a garden and a wall. You sleep better.' },
  { i: '🏰', t: 'A big house in Kabulonga', s: 'Room for the whole family when they visit.' },
];
let homePick = 0, homeCash = 0;
function showHomes() {
  setUI({ lotStep: 'home' }); $('lt-h').textContent = 'Pick your home'; $('lt-tag').textContent = 'Where you sleep changes how well you rest.'; $('lt-step').textContent = '3 of 3'; $('lt-bar').style.width = '100%';
  const t = Z.Life(); t.start(seed, SETTINGS.values); const mine = t.get('home'), cash = t.get('cash'); homePick = mine;
  $('lt-card').innerHTML = `<p class="note">Rent is weekly. You start in your family's home; moving now means paying two weeks up front.</p>` + HOME_CARD.map((h, i) => {
    const r = t.rent(i), cost = i === mine ? 0 : r * 2, left = cash - cost, ok = left >= 0;
    const line = i === mine ? `${kw(r)} a week. ${t.get('rent') > 7 ? `Paid for ${t.get('rent')} days.` : `First payment in ${t.get('rent')} days.`} You keep ${kw(cash)}.` : ok ? `${kw(r)} a week. Pay ${kw(cost)} now, you keep ${kw(left)}.` : `${kw(r)} a week. You need ${kw(cost)} to move in.`;
    return `<button class="hm" data-h="${i}" aria-pressed="${i === mine}" ${ok ? '' : 'disabled'}><i aria-hidden="true">${h.i}</i><span><b>${esc(h.t)}${i === mine ? '<span class="tag">Your family</span>' : ''}</b><small>${esc(h.s)}</small><small>${esc(line)}</small></span></button>`;
  }).join('');
  homeCash = cash; $('lt-card').querySelectorAll('.hm').forEach(b => b.onclick = () => { homePick = +b.dataset.h; homeCash = homePick === mine ? cash : cash - t.rent(homePick) * 2; $('lt-card').querySelectorAll('.hm').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('lt-go').textContent = 'Move in';
}
function showFamily() { setUI({ lotStep: 'family' }); $('lt-h').textContent = 'Birth lottery'; $('lt-tag').textContent = 'Every Zambian is born into something.'; $('lt-step').textContent = '2 of 3'; $('lt-bar').style.width = '66%'; rollLottery(); }
$('lt-back').onclick = () => { if (ui.lotStep === 'home') return showFamily(); setUI({ screen: 'maker' }); };
$('lt-go').onclick = () => { if (ui.lotStep === 'family') { count('reach', 'family'); showHomes(); return onboard('home'); } count('reach', 'house'); const f = lastLot; onboard('yin');
  $('yi-cash').textContent = kw(homeCash); $('yi-home').textContent = HOME_CARD[homePick].t; $('yi-skill').textContent = f.lot.skill || 'A car and a house';
  $('yi-name').textContent = look.name ? look.name + ', you' : 'You'; yinPhoto(); setUI({ screen: 'yin' }); };
function yinPhoto() { const p = PHOTOS.find(x => x.id === 'cairo2010') || PHOTOS[0]; if (!p) return; $('yin').style.backgroundImage = `linear-gradient(180deg,#0b0f0dcc 0%,#0b0f0d33 35%,#0b0f0dee 72%), url("${p.file}")`; $('yi-credit').textContent = `Real Lusaka, Cairo Road · ${p.artist}, ${p.licence}`; }
$('yi-back').onclick = () => { setUI({ screen: 'lot' }); showHomes(); };
$('yi-go').onclick = async () => { count('reach', 'start'); countPlayer(); setUI({ screen: 'loading' }); L = Z.Life(); L.start(seed, SETTINGS.values); saveLog = []; if (homePick !== L.get('home')) act(OP.move, homePick, 0, true); save(); onboard(ui.startMode === 'live' ? 'done' : 'story', { chapter: -1 }); await placeMe(); if (ui.startMode === 'live') { enterGame(); toast(`Welcome to Lusaka${look.name ? ', ' + look.name : ''}. Enjoy your day!`); } else startStory(-1); };

async function placeMe() {
  photoMode = false; cam.clearViewOffset(); if (preview) { scene.remove(preview.mesh); crowd = crowd.filter(p => p !== preview); preview = null; }
  if (me) scene.remove(me.mesh); me = await Humans.make(look.id); me.mesh.position.copy(PLACES[L.get('place')].at); me.play('Idle_A'); scene.add(me.mesh);
  W.tx = me.mesh.position.x; W.tz = me.mesh.position.z; W.follow = true;
}
function enterGame() {
  count('reach', 'life');
  road++; storyPrev = null;
  showLabels(true); W.pitch = 1; W.lift = 0; newYear.big = false;
  storyClock = null; setEra(2026); setUI({ screen: 'game', storyPanel: false, year: null });
  refresh(); if (L.get('event')) showEvent(); else if (L.get('patience')) showHaggle();
  clearInterval(enterGame.t); enterGame.t = setInterval(() => { if (ui.screen === 'game' && !ui.sheet && !trip && document.visibilityState === 'visible') act(OP.wait, 10, 0, true); }, 15000);
}

// ---------- eras: the same street, older ----------
let eraNow = 2026, elder = null;
function setEra(y) {
  eraNow = y; if (FLAT) { ren.domElement.style.filter = y < 1975 ? 'sepia(.28) saturate(.95)' : y < 1992 ? 'sepia(.14)' : ''; return; } const old = y < 1990, mid = y < 2005; eraLandmarks(y);
  scene.traverse(o => { if (o.userData.modern) o.visible = !old; });
  if (roomSet && !DIRECTOR.scene) roomSet.visible = false;
  cars.forEach(c => { c.m.visible = c.old ? y < MODERN : y >= MODERN; });
  ren.domElement.style.filter = y < 1975 ? 'sepia(.6) saturate(.75) contrast(1.05)' : y < 1992 ? 'sepia(.35) saturate(.85)' : mid ? 'saturate(.92)' : '';
}
function rewind(from, to, done, back) { // back: where Back leads while the years are still turning
  const mine = ++road; playScene.n = (playScene.n || 0) + 1; storyPrev = back || goHome; newYear.big = false; DIRECTOR.stop();
  if (roomSet) roomSet.visible = false; if (W.tx > 200) { W.tx = PLACES[0].b.x - 4; W.tz = 0; camSnap = true; } // step out of the house before the years turn
  const yr = $('year'), w = $('wipe'); setUI({ year: 'rewind', storyPanel: false }); yr.classList.remove('go'); void yr.offsetWidth; yr.classList.add('go'); w.classList.add('rw');
  const t0 = performance.now(), dur = Math.min(2600, 900 + Math.abs(from - to) * 28), spin = to < from ? -1 : 1, yaw0 = W.yaw, z0 = W.zoom, p0 = W.pitch || 1; W.ease = 5;
  (function tick(t) { if (mine !== road) return; const f = Math.max(0, Math.min(1, (t - t0) / dur)), e = f < .5 ? 2 * f * f : 1 - (-2 * f + 2) ** 2 / 2; const y = Math.round(from + (to - from) * e); yr.textContent = y; if (Math.abs(y - eraNow) >= 6 || f === 1) setEra(y);
    W.yaw = yaw0 + spin * Math.PI * 2 * e; W.zoom = z0 * (1 - .45 * Math.sin(Math.PI * f)); W.pitch = p0 + .9 * Math.sin(Math.PI * f);
    if (f < 1) requestAnimationFrame(tick); else { W.ease = 2.2; W.pitch = p0; w.classList.remove('rw'); setTimeout(() => { if (ui.year === 'rewind' && mine === road) setUI({ year: null }); }, 500); done && done(); } })(t0);
}
function cardHTML(c) { return `<div class="card"><span class="k">${esc(c.kind)}</span><h4>${esc(c.title)}</h4>${c.sub ? `<span class="sub">${esc(c.sub)}</span>` : ''}${c.facts.map(src).join('')}${reportHTML([c.kind, c.title].filter(Boolean).join(', '))}</div>`; }
function presCard(id) { const p = STORY.presidents.find(x => x.id === id); if (!p) return ''; return cardHTML({ kind: 'On the radio: the President', title: p.name, sub: p.years + ' · ' + p.moment, facts: p.facts }); }

// ---------- the story ----------
// ---------- the story engine: engine/story (words), engine/visual (the scene), engine/coordination (timing) ----------
// Scenes, characters, places and eras are plain text files in content/. This part only connects them to the street.
const CONTENT = { places: {}, eras: [], money: [], characters: {}, props: {}, scenes: {}, everyday: [], problems: [] };
const txtKept = {}; // each text file is fetched once, all of them at the same time: on a slow line, one after another takes a minute
// Every text file of the story travels in one file, content/all.json (tools/stamp-service-worker.cjs writes it): sixty small
// downloads become one. On a contributor's own machine, and for a file it does not hold, the file itself is read.
const oneFile = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) ? Promise.resolve({}) : fetch('content/all.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
const txt = f => txtKept[f] || (txtKept[f] = (async () => { const all = await oneFile; if (typeof all[f] === 'string') return all[f]; const r = await fetch(f); if (!r.ok) throw new Error('missing ' + f); return r.text(); })().catch(e => { delete txtKept[f]; throw e; }));
async function loadCharacter(role) {
  if (CONTENT.characters[role] || role === 'you' || !/^[a-z]+(-[a-z]+)*$/.test(role)) return;
  const { character, errors } = LIZ.parseCharacter(await txt(`content/characters/${role}.character`), `content/characters/${role}.character`);
  CONTENT.problems.push(...errors); CONTENT.characters[role] = character; if (FLAT && character.picture && !errors.length) PIC.art(role, character.picture);
}
async function loadProp(id) { // a thing an artist made (content/props/*.prop); the built-in props need no file
  if (CONTENT.props[id] || LIZ.PROPS[id] || !LIZ.NAME_RULES.prop.test(id + '.prop')) return;
  const { prop, errors } = LIZ.parseProp(await txt(`content/props/${id}.prop`), `content/props/${id}.prop`);
  if (errors.length) { CONTENT.problems.push(...errors); throw new Error(errors[0]); } CONTENT.props[id] = prop;
  if (FLAT && prop.picture) PIC.art('prop:' + id, prop.picture);
}
async function loadScene(f) {
  try {
    const { scene, errors } = LIZ.parseScene(await txt(f), f);
    for (const r of scene.cast) await loadCharacter(r).catch(e => errors.push(e.message));
    for (const p of scene.props) await loadProp(p).catch(() => {}); // a missing prop is explained by the check below
    const looks = Object.keys(AVATARS()), chapters = Object.fromEntries(STORY.chapters.map(c => [c.id, c]));
    errors.push(...LIZ.checkScene(scene, { characters: CONTENT.characters, places: CONTENT.places, looks, chapters, props: CONTENT.props, tags: CONTENT.tags || [] }));
    if (errors.length) { CONTENT.problems.push(...errors); console.warn('[story] ' + f + ' was not loaded:\n' + errors.join('\n')); return null; }
    if (scene.years && !scene.chapter) CONTENT.everyday.push(scene); else CONTENT.scenes[scene.chapter || f] = scene; return scene;
  } catch (e) { CONTENT.problems.push(`${f}: ${e.message}`); console.warn('[story]', f, e); return null; }
}
async function loadContent() {
  const P = LIZ.parsePlaces(await txt('content/places/places.txt')), E = LIZ.parseEras(await txt('content/eras/eras.txt'));
  CONTENT.places = P.places; CONTENT.eras = E.eras; CONTENT.problems.push(...P.errors, ...E.errors);
  const names = t => t.split('\n').map(x => x.trim()).filter(x => x && !x.startsWith('#')), M = LIZ.parseMoney(await txt('content/eras/money-and-news.txt').catch(() => '')); CONTENT.money = M.eras; CONTENT.problems.push(...M.errors);
  const list = [...names(await txt('content/chapters/chapters.txt')).map(f => 'content/chapters/' + f), ...names(await txt('content/everyday/everyday.txt').catch(() => '')).map(f => 'content/everyday/' + f)];
  CONTENT.shares = LIZ.Shares.parse(await txt('content/shares.txt').catch(() => ''));
  CONTENT.tags = []; // every choice any scene offers, so a scene can remember a choice made in an earlier one
  const texts = await Promise.all(list.map(f => txt(f).catch(() => '')));
  texts.forEach(t => LIZ.parseScene(t).scene.lines.filter(l => l.choose).forEach(l => CONTENT.tags.push(...l.choose.map(o => o.tag))));
  await Promise.all([...new Set(texts.flatMap(t => LIZ.parseScene(t).scene.cast))].map(r => loadCharacter(r).catch(() => {})));
  for (const f of list) await loadScene(f);
  // try a scene before it is listed: ?scene=content/chapters/your-file.scene (only files in this folder)
  const trial = new URLSearchParams(location.search).get('scene');
  if (trial && /^content\/(chapters|everyday)\/[a-z0-9-]+\.scene$/.test(trial)) CONTENT.trial = await loadScene(trial);
  // packs: things contributors add, each in its own folder (engine/packs). Nothing waits for them, except when one is being tried with ?pack=
  const packs = LIZ.Packs.start({ CONTENT, pic: PIC, G, flat: () => FLAT, looks: () => Object.keys(AVATARS()), loadScript, lang: { get: () => (store.get(PREF) || {}).lang || null, set: v => { pref.lang = v; store.set(PREF, pref); } } });
  if (new URLSearchParams(location.search).get('pack')) CONTENT.trial = await packs;
}
const G = {
  THREE, Humans, characters: CONTENT.characters, props: CONTENT.props,
  get scene() { return scene; }, get crowd() { return crowd; }, get light() { return !!pref.light; }, get eras() { return CONTENT.eras; },
  player: () => me, playerLook: () => look && look.id, shared: role => (role === 'elder' ? elder : null),
  anchor(id) {
    const pl = CONTENT.places[id]; if (roomSet) roomSet.visible = !!(pl && pl.room);
    if (pl && pl.room) return { x: ROOM.x, z: ROOM.z + .2, y: .06, side: 1, open: true, room: true, area: { x0: ROOM.x - 4.6, x1: ROOM.x + 4.6, z0: ROOM.z + 2, z1: ROOM.z + 3.9 }, keep: [{ x: ROOM.x + .6, z: ROOM.z + 3, r: 1.2 }] };
    if (pl && pl.spot < 0) return { x: KAPIRI.x + 6, z: KAPIRI.z + 5, y: 1, side: 1 };
    const b = PLACES[pl ? pl.spot : 1].b, side = Math.sign(b.z || 1);
    // the football ground is open space: the scene stands on the pitch, and the crowd fills it and its edges
    if (PLACES[pl ? pl.spot : 1].m === 'pitch') return { x: b.x - 1, z: b.z - side * 4.5, side, bx: b.x, bz: b.z, open: true, area: { x0: b.x - 13, x1: b.x + 17, z0: b.z - 9.5, z1: b.z + 9.5 }, keep: [{ x: b.x + 6, z: b.z, r: 4.2 }, { x: b.x - 4, z: b.z, r: 1.2 }] };
    // Soweto Market: the scene stands in front of the stalls, where the title camera looks, with the crowd between the stalls and the road
    if (PLACES[pl ? pl.spot : 1].m === 'market') { const za = b.z - side * 13.5, zb = b.z - side * 6; return { x: b.x - 5, z: b.z - side * 9, side, bx: b.x, bz: b.z, open: true, area: { x0: b.x - 16, x1: b.x + 13, z0: Math.min(za, zb), z1: Math.max(za, zb) }, keep: [] }; }
    return { x: b.x - 4, z: side * 6.2, side, bx: b.x, bz: b.z };
  },
  setEra: y => setEra(y), setTime: h => { storyClock = { h, out: false }; lightForTime(); },
  ambient(on, noCars) {
    for (const p of crowd) if (!p.stage && p !== me) p.mesh.visible = on;
    if (on) { if (roomSet) roomSet.visible = false; setEra(eraNow); } else if (noCars) cars.forEach(c => (c.m.visible = false));
  },
  shotsFor(c, side, cast, a) { if (a && a.open) { const y = (side > 0 ? Math.PI : 0) + .35, d = 34 / 2.4; return [{ x: c.x + Math.sin(y) * d, z: c.z + Math.cos(y) * d }, { x: c.x - 7, z: c.z - side * 2.5 }, { x: c.x + 7, z: c.z - side * 2.5 }]; } return [{ x: c.x + 14, z: c.z - side * 3.5 }, { x: c.x - 7, z: c.z - side * 2.5 }, { x: c.x + 7, z: c.z - side * 2.5 }]; },
  drift(d) { if (DIRECTOR.scene && !photoMode) W.yaw += d; },
  prop(kind, a) { return makeProp(kind, a); },
  frame(s) {
    // Each shot has a few camera angles to try. The first one that sees the speaker's face without a wall in the way wins.
    let target, tries, zoom, pitch, lift, face;
    if (s.kind === 'look') { // look up at something: a flag going up, a stage
      target = { x: s.at.x, z: s.at.z }; face = null; const base = Math.atan2(0, -s.side); tries = [base + .5, base - .5, base + .9, base - .9]; zoom = 2.8; pitch = .22; lift = Math.max(1, s.at.y - 2.5);
    } else if (s.kind === 'wide') {
      const on = s.on ? s.on.mesh.position : s.centre; target = { x: s.centre.x * .6 + on.x * .4, z: s.centre.z }; face = s.on || null;
      const base = s.open ? (s.side > 0 ? Math.PI : 0) + .35 : Math.atan2(14, -s.side * 3.5); tries = [base, -base, base + .35, -base - .35, base - .35, -base + .35]; zoom = s.open ? 2.4 : 3.1; pitch = s.open ? .75 : .6; lift = .5;
    } else {
      const S = s.speaker.mesh.position, L = (s.listener || s.speaker).mesh.position; target = { x: S.x + (L.x - S.x) * .3, z: S.z + (L.z - S.z) * .3 }; face = s.speaker;
      const base = s.listener ? Math.atan2(L.x - S.x, L.z - S.z) : (s.side > 0 ? Math.PI : 0), road = y => Math.abs(target.z + Math.cos(y) * 7.5);
      tries = [.6, -.6, .9, -.9, .3, -.3, 1.3, -1.3].map(d => base + d).sort((a, b) => road(a) - road(b)); zoom = 4.6; pitch = .32; lift = .35;
    }
    if (inRoom() && s.kind !== 'look') { // inside a home the camera stays on the open side, close, and low enough to feel like you are in the room
      tries = [Math.PI + .28, Math.PI - .28, Math.PI + .5, Math.PI - .5, Math.PI]; zoom = s.kind === 'wide' ? 4 : 5; pitch = .34; lift = .3; target = { x: ROOM.x + (target.x - ROOM.x) * .7, z: Math.max(target.z, ROOM.z + .5) };
    }
    const see = yaw => { const d = 34 / zoom, h = Math.max(2.2, 26 / zoom * pitch), c = new THREE.Vector3(target.x + Math.sin(yaw) * d, h, target.z + Math.cos(yaw) * d); return !face || G.clearView(c, face.mesh); };
    const yaw = tries.find(see) ?? tries[0];
    Object.assign(W, { tx: target.x, tz: target.z, yaw, zoom, pitch, lift, follow: false }); storyView(true);
    if (s.cut) camSnap = true; // a cut, like in film: the first shot of a scene jumps straight there
  },
  // Is there a straight line from point c to this person's head with no building in the way?
  clearView(c, m) {
    if (FLAT) return true;
    const head = m.position.clone(); head.y += 1.55; const d = head.clone().sub(c), len = d.length();
    camRay.set(c, d.normalize()); camRay.far = len - .4; camRay.camera = cam;
    return !camRay.intersectObjects(solids(), false).length;
  },
  onScreen(m) {
    if (FLAT) return true;
    const v = m.position.clone(); v.y += 1.1; v.project(cam); if (v.z > 1 || Math.abs(v.x) > .96 || Math.abs(v.y) > .96) return false;
    if (!G.clearView(cam.position, m)) return false;
    const r = $('story').getBoundingClientRect(), x = (v.x + 1) / 2 * innerWidth, y = (1 - v.y) / 2 * innerHeight;
    return !(ui.storyPanel && x > r.left && x < r.right && y > r.top && y < r.bottom);
  },
};
let solidCache = null; // buildings and street things a camera can bump into (not people), gathered once
function solids() { if (!solidCache) { solidCache = []; scene.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && !o.userData.label && o.geometry && !isPerson(o) && !(o.material && o.material.transparent)) solidCache.push(o); }); } return solidCache.filter(o => o.visible && o.parent && o.parent.visible !== false); }
// Props a scene can ask for (content says "props: flagpole, stage"). Each returns { remove(), ... }.
function flagTexture() { // Zambia's flag: green field, orange eagle, red, black and orange stripes at the fly
  try { const c = document.createElement('canvas'); c.width = 96; c.height = 64; const g = c.getContext('2d');
    g.fillStyle = '#198a00'; g.fillRect(0, 0, 96, 64); [['#de2010', 60], ['#000000', 72], ['#ef7d00', 84]].forEach(([col, x]) => { g.fillStyle = col; g.fillRect(x, 24, 12, 40); });
    g.fillStyle = '#ef7d00'; g.beginPath(); g.moveTo(58, 12); g.quadraticCurveTo(72, 2, 90, 8); g.quadraticCurveTo(78, 12, 74, 18); g.quadraticCurveTo(70, 12, 58, 12); g.fill(); g.fillRect(72, 13, 4, 8);
    return new THREE.CanvasTexture(c); } catch (e) { return null; } }
function makeProp(kind, a) {
  const grp = new THREE.Group(), mat = c => new THREE.MeshLambertMaterial({ color: c }); scene.add(grp);
  const out = { remove() { scene.remove(grp); } };
  const onPitch = a.bx != null ? { x: a.bx + 2, z: a.bz } : { x: a.x + 6, z: a.z + a.side * 6 };
  if (kind === 'flagpole') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 10, 8), mat('#d8d8d8')); pole.position.set(onPitch.x - 6, 5, onPitch.z); grp.add(pole);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.6, 8, 1), new THREE.MeshBasicMaterial({ map: flagTexture(), color: flagTexture ? '#ffffff' : '#198a00', side: THREE.DoubleSide })); flag.position.set(onPitch.x - 6 + 1.25, 1.4, onPitch.z); grp.add(flag);
    let t = 0, up = false; out.top = new THREE.Vector3(onPitch.x - 6, 8.6, onPitch.z);
    out.raise = () => { up = true; }; out.up = () => clamp01((flag.position.y - 1.4) / 7.6); out.step = dt => { t += dt; if (up && flag.position.y < 9) flag.position.y = Math.min(9, flag.position.y + dt * 2.5); flag.rotation.y = Math.sin(t * 2.2) * .18; };
  } else if (kind === 'stage') {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7, 1.1, 3.4), mat('#8a5a34')); deck.position.set(onPitch.x + 4, .55, onPitch.z); grp.add(deck);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(7, .1, .1), mat('#e8e8e8')); rail.position.set(onPitch.x + 4, 1.9, onPitch.z - Math.sign(onPitch.z || 1) * 1.6); grp.add(rail);
    out.front = new THREE.Vector3(onPitch.x + 4, 2, onPitch.z);
    // small, unnamed figures far away on the stage; the story text says who stood there, with a source
    (async () => { for (const [i, id] of ['m3', 'f1', 'm3'].entries()) { const p = await Humans.make(id, { tall: .95 }); p.mesh.position.set(onPitch.x + 2 + i * 2, 1.1, onPitch.z); p.mesh.rotation.y = Math.atan2(0, -Math.sign(onPitch.z || 1)); p.play(i === 1 ? 'Talk' : 'Idle_A'); grp.add(p.mesh); out.people = (out.people || []).concat(p); } })().catch(() => {});
    out.step = dt => { for (const p of out.people || []) p.mix.update(dt); };
  } else if (kind === 'drums') {
    out.beat = () => beat; const drums = []; for (let i = 0; i < 4; i++) { const d = new THREE.Mesh(new THREE.CylinderGeometry(.3, .26, .7, 10), mat(i % 2 ? '#6b3e1e' : '#8a5a34')); d.position.set(a.x + 3 + i * .8, .35, a.z + a.side * 2.2); grp.add(d); drums.push(d); }
    let beat = 0; out.play = () => { beat = 6; }; out.step = dt => { beat = Math.max(0, beat - dt); drums.forEach((d, i) => { d.scale.y = 1 + (beat > 0 ? Math.abs(Math.sin((beat * 9) + i)) * .12 : 0); }); };
  } else if (kind === 'radio') {
    const table = new THREE.Mesh(new THREE.BoxGeometry(1, .8, .6), mat('#6b4a2a')); table.position.set(a.x + 1.5, .4, a.z + a.side * 1.6); grp.add(table);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(.5, .3, .22), mat('#3a2a1a')); radio.position.set(a.x + 1.5, .95, a.z + a.side * 1.6); grp.add(radio);
    let on = 0; out.play = () => { on = 8; }; out.step = dt => { on = Math.max(0, on - dt); radio.scale.setScalar(1 + (on > 0 ? Math.sin(on * 30) * .03 : 0)); };
  } else if (kind === 'stall') {
    const top = new THREE.Mesh(new THREE.BoxGeometry(2.4, .1, 1.4), mat('#c0392b')); top.position.set(a.x + 3, 2.1, a.z + a.side * 2); grp.add(top);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(2.2, .8, 1.1), mat('#8a5a34')); bench.position.set(a.x + 3, .4, a.z + a.side * 2); grp.add(bench);
    for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(new THREE.SphereGeometry(.12, 8, 6), mat(i % 2 ? '#d63a1a' : '#e8b020')); t.position.set(a.x + 2.2 + i * .3, .9, a.z + a.side * 2); grp.add(t); }
  }
  else if (CONTENT.props[kind]) { // the story never waits for it, and goes on without it if it cannot load
    const p = CONTENT.props[kind], at = a.spot || { x: a.x + 3, z: a.z }; let gone = false; const rm0 = out.remove; out.remove = () => { gone = true; rm0(); };
    out.at = at; out.art = { thing: 'prop:' + kind, tall: p.height };
    if (!FLAT) (p.model ? Humans.thing(p.model, p.height) : LIZ.Packs.board(kind)).then(m => { if (gone) return; m.position.set(at.x, a.y || 0, at.z); m.rotation.y = a.side > 0 ? Math.PI : 0; grp.add(m); }).catch(e => console.warn('[prop]', kind, e));
  }
  PROPS_LIVE.push(out); const rm = out.remove; out.remove = () => { rm(); const i = PROPS_LIVE.indexOf(out); if (i >= 0) PROPS_LIVE.splice(i, 1); };
  return out;
}
const PROPS_LIVE = [], clamp01 = v => Math.max(0, Math.min(1, v));
const STAGE = LIZ.Stage(G), DIRECTOR = LIZ.Director(G, STAGE);
async function ensureElder() { if (!elder) { elder = await Humans.make('m3', { tall: .97 }); scene.add(elder.mesh); crowd.push(elder); } elder.keep = true; elder.stage = true; elder.mesh.visible = true; }
// Report a mistake: opens the player's own mail app with the moment already named. Nothing is sent or kept by the game.
// Put the address for corrections here. While it is empty the link stays hidden.
const REPORT_TO = '';
const reportHTML = (where, what = '') => !REPORT_TO ? '' : `<a class="report" href="mailto:${REPORT_TO}?subject=${encodeURIComponent('Life in Zambia, a mistake: ' + where)}&body=${encodeURIComponent('Where: ' + where + (what ? '\nIt says: ' + what : '') + '\n\nWhat is wrong:\n\nWhere I can check it (a book, a page, a person):\n')}">Report a mistake</a>`;
// A choice can start with a picture: "🚲 Borrow the bicycle". It shows large, so a child can choose without reading.
const PIC_FIRST = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*/u;
const pic = t => { const m = /^(\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*)\s*(.+)$/u.exec(t); return m ? `<i class="pic" aria-hidden="true">${m[1]}</i><span>${esc(m[2])}</span>` : `<span>${esc(t)}</span>`; };
const personName = r => (r === 'you' ? 'You' : (CONTENT.characters[r] || {}).name || r);
function lineHTML(l, sc) {
  const ch = STORY.chapters.find(c => c.id === sc.chapter), m = l.fact ? (sc.facts || (ch && ch.moments) || [])[l.fact - 1] : null, f = m && m.fact;
  return `<div class="say"><b>${esc(personName(l.who))}</b>${esc(l.text)}${f ? `<small class="said-src">Source: <a href="${esc(f.url)}" target="_blank" rel="noopener noreferrer">${esc(f.publisher.replace(/\s*\([^)]*\)\s*$/, ''))}</a></small>` : ''}${reportHTML(`${sc.title}, ${sc.year}`, l.text)}</div>${l.see && LIZ.Moments && LIZ.Moments.has(l.see) ? `<button class="see" data-see="${l.see}">▶ See it again</button>` : ''}`;
}
// What the player chose in scenes, kept on this phone only (never sent), so later chapters can remember.
const STORY_FLAGS = 'liz.choices.v1';
let guest = null; // a friend who opened a shared moment: { m, tag, picks }. Nothing they do there touches a life saved on this phone.
const chosen = () => guest ? new Set(guest.picks) : new Set(store.get(STORY_FLAGS) || []);
function choose(tag, others = []) { if (guest) { guest.picks = [tag]; return countPlayer(true); } const c = chosen(); for (const o of others) c.delete(o); c.add(tag); store.set(STORY_FLAGS, [...c]); } // picking again replaces the earlier pick on the same question
// Play a scene in the story panel, one line per tap. A "choose:" line shows buttons; lines marked @tag only play after that choice.
async function playScene(sc, when, finish, before) { // before: what Back does at the first words
  const mine = playScene.n = (playScene.n || 0) + 1, from = startLine; startLine = -1; storyPrev = before || goHome; // an older scene never draws over a newer one
  setUI({ storyPanel: false });
  // The picture gets a few seconds to get ready. If it can't, the story goes on without it.
  try { await Promise.race([(async () => { await ensureElder(); await DIRECTOR.play(sc); })(), new Promise(ok => setTimeout(ok, 5000))]); } catch (e) { console.error('[story] scene', e); }
  if (mine !== playScene.n) return; LIZ.Packs.hear(sc);
  let k = from > 0 && from < sc.lines.length ? from - 1 : -1; const shown = [];
  const madeUp = () => { const made = sc.cast.filter(r => r !== 'you' && (CONTENT.characters[r] || {}).madeUp).map(personName); return made.length ? `<p class="note">${esc(made.join(' and '))} ${made.length > 1 ? 'are' : 'is'} made up. Everything about history comes with a source you can tap.</p>` : ''; };
  const fits = l => !l.only || chosen().has(l.only);
  for (const l of sc.lines.slice(0, k + 1)) if (l.choose) { const o = l.choose.find(x => chosen().has(x.tag)); if (o) shown.push({ choice: o.text }); } else if (fits(l)) shown.push(l); // what was said before the words we come back to
  const nextIndex = () => { let j = k + 1; while (j < sc.lines.length && !fits(sc.lines[j])) j++; return j; };
  const here = guest ? 'friend' : CONTENT.trial || sc.everyday ? '' : sc.chapter === 'opening' ? 'opening' : sc.chapter ? 'c:' + sc.chapter : ''; let seen = false;
  const draw = (extra = '') => {
    if (here && !seen) { seen = true; count('reach', here); } // its first words are on the screen
    setUI({ storyPanel: true }); $('st-title').textContent = sc.title; $('st-when').textContent = when || sc.time;
    const mo = sc.everyday && !sc.facts && moneyOf(sc.year);
    $('st-in').innerHTML = (mo ? `<p class="note">An everyday moment, made up. In your pocket: ${esc(mo.money)}. Your news: ${esc(mo.news)}.</p>` : '') + (shown.length < 2 ? LIZ.Packs.note(sc) + (guest ? '<p class="note">One scene from a free game about Zambian history. Your friend was here too.</p>' : '') : '') + shown.slice(-2).map((x, i, a) => x.choice ? `<p class="picked">${pic(x.choice)}</p>` : i < a.length - 1 && !a[a.length - 1].choice ? '' : lineHTML(x, sc)).join('') + extra; // one line at a time, big enough for a small phone $('st-in').scrollTop = 1e6;
  };
  const offer = l => {
    $('st-foot').innerHTML = l.choose.map(o => `<button class="go alt chz" data-tag="${esc(o.tag)}" data-text="${esc(o.text)}">${pic(o.text)}</button>`).join('');
    $('st-foot').querySelectorAll('[data-tag]').forEach((bt, _, all) => bt.onclick = () => { if (bt.disabled) return; all.forEach(x => (x.disabled = true)); /* a double tap counts once */ choose(bt.dataset.tag, l.choose.map(o => o.tag)); shown.push({ choice: bt.dataset.text }); next(); });
  };
  // The event on the picture can be seen again as often as the player likes.
  $('st-in').onclick = e => { const b = e.target.closest('[data-see]'); if (b) seeStart(b.dataset.see, true);
    if (e.target.closest('#st-walk')) walkIn(sc, () => { if (mine !== playScene.n || ui.screen !== 'story') return; k = sc.lines.length; shown.length = 0; draw(madeUp()); done(); }); };
  const done = () => { if (here && here !== 'opening') count('reach', guest ? 'friend-end' : 'd:' + sc.chapter); Promise.resolve(DIRECTOR.end()).catch(() => {}); finish(); };
  const next = () => {
    if (mine !== playScene.n || ui.screen !== 'story') return;
    k = nextIndex(); const l = sc.lines[k];
    if (!l) { draw(madeUp()); return done(); }
    if (l.choose) { draw(); return offer(l); }
    if (!sc.everyday && !guest) saveStep({ line: k }); // a reload comes back to these words, and to the choice under them
    // The words come at once and Next works at once. The people move while the player reads; nobody waits for them.
    try { Promise.resolve(DIRECTOR.say(k)).catch(e => console.error('[story]', e)); } catch (e) { console.error('[story]', e); }
    if (l.see) flat.sad = /^mourning/.test(l.see) ? sc.file : ''; else if (l.fact != null) flat.sad = ''; // sad news stays in the faces until the story moves on
    seeStart(l.see); shown.push(l); flat.say = l.who; flat.sayUntil = performance.now() + Math.min(7000, 1500 + l.text.length * 45); draw(shown.length === 1 ? walkDoor(sc) : '');
    const after = nextIndex(); LIZ.ReadAloud.ahead(sc.lines.slice(after, after + 3).filter(fits).flatMap(x => (x.choose ? x.choose.map(o => ({ who: '', text: o.text.replace(PIC_FIRST, '') })) : [{ who: personName(x.who), text: x.text }])));
    if (after >= sc.lines.length) { $('st-in').insertAdjacentHTML('beforeend', madeUp()); return done(); }
    if (sc.lines[after].choose) { k = after; return offer(sc.lines[after]); } // the choice stands right under the words that lead to it
    $('st-foot').innerHTML = '<button class="go" id="st-next">Next</button>'; $('st-next').onclick = next;
  };
  // One step back: the words before these. Back at a choice, the player may choose again, and the new choice takes the place of the old one.
  const prev = () => {
    if (mine !== playScene.n || ui.screen !== 'story') return; if (!shown.length && k >= sc.lines.length) { k = -1; return next(); } // back from the walk: the scene again, from its start
    let j = shown.length - 1; if (j >= 0 && !shown[j].choice) j--; while (j >= 0 && shown[j].choice) j--; if (j < 0) return (before || goHome)(); k = sc.lines.indexOf(shown[j]) - 1; shown.length = j; next();
  };
  storyPrev = prev; next();
}
// ---------- walk in ----------
// Some moments have a place to walk in yourself (play/walk.html, engine/walk): the same people, words and choices, in 3D all
// around you. It opens over the game, downloads only when asked for, and gives the choice back to the story when it ends.
const WALKS = { independence: 'independence' }; // chapter: the name walk.html knows
const walkDoor = sc => (WALKS[sc.chapter] && !guest && VIEW && VIEW.on ? '<button class="see" id="st-walk">🚶 Walk there yourself<small>About 100 KB. Same story, same choices.</small></button>' : '');
function walkIn(sc, end) {
  if (walkIn.on) return; const f = document.createElement('iframe'); f.title = sc.title; f.allow = 'autoplay'; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;z-index:60;background:#0b1020'; if (LIZ.ReadAloud && LIZ.ReadAloud.leave) LIZ.ReadAloud.leave(true);
  const close = after => { if (walkIn.on !== f) return; walkIn.on = null; self.LIZ_WALK = null; f.remove(); count(after ? 'mark' : 'at', after ? 'walk-end' : 'c:' + sc.chapter); if (after) count('at', 'c:' + sc.chapter); if (LIZ.ReadAloud && LIZ.ReadAloud.leave) LIZ.ReadAloud.leave(false); if (after) after(); };
  self.LIZ_WALK = { graphics: VIEW.G, picks: [...chosen()], look, history: STORY, choose: (tag, all) => choose(tag, all), done: () => close(end), leave: () => close() };
  count('reach', 'walk'); walkIn.on = f; f.src = `walk.html?m=${WALKS[sc.chapter]}`; document.body.appendChild(f); f.focus();
}
// ---------- a moment for a friend ----------
// The player reads the message first and sends it themselves, from their own WhatsApp. The game sends nothing and sees no contacts.
function shareLine(box, pick) {
  if (!pick) return; const b = document.createElement('button'); b.className = 'act'; b.innerHTML = '<span>💬 Ask a friend what they would have done<small>They open this moment and play it too</small></span><em>›</em>';
  b.onclick = e => { e.stopPropagation(); shareMoment(pick.m, pick.tag); }; box.appendChild(b);
}
function shareMoment(m, tag) {
  const text = LIZ.Shares.message(m, tag), more = typeof navigator.share === 'function', canText = REAL.on && LIZ.Shares.isPhone(navigator.userAgent); // SMS on phones; a computer has Copy
  sheet('Send this moment to a friend', `<div class="say" id="sh-text">${esc(m.say[tag])}<br><small>${esc(LIZ.Shares.link(m, tag))}</small></div><p class="note">You choose who gets it. The game sends nothing by itself.${canText ? ' An SMS uses your own airtime.' : ''}</p>`,
    `<a class="go" id="sh-wa" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>${canText ? `<a class="out soft" id="sh-sms" href="${esc(LIZ.Shares.smsLink(m, tag))}">Send by SMS</a>` : ''}${more ? '<button id="sh-more">Another app</button>' : ''}<button id="sh-copy">Copy</button>`);
  $('sh-wa').addEventListener('click', () => count('mark', 'share')); if (canText) $('sh-sms').addEventListener('click', () => count('mark', 'share')); if (more) $('sh-more').onclick = () => { count('mark', 'share'); navigator.share({ text }).catch(() => {}); }; // closing the phone's own list is not a mistake
  $('sh-copy').onclick = async () => {
    let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) { // some in-app browsers have no clipboard: the old way, then by hand
      const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { ok = document.execCommand('copy'); } catch (e2) { /* by hand */ } t.remove(); }
    if (ok) { count('mark', 'share'); $('sh-copy').textContent = 'Copied ✓'; return; } const r = document.createRange(); r.selectNodeContents($('sh-text')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast('Press and hold the words to copy them');
  };
}
// A friend opened a shared moment: they play that one scene, then go on to the whole story, or back to their own life.
async function openMoment(hit) {
  const n = STORY.chapters.findIndex(c => c.id === hit.m.chapter), sc = CONTENT.scenes[hit.m.chapter]; if (n < 0 || !sc) return false;
  guest = { m: hit.m, tag: hit.tag, picks: [] }; look = look || { id: 'm1', name: '' }; L = Z.Life(); L.start(1, SETTINGS.values); await placeMe();
  setUI({ screen: 'story', storyPanel: false, chapter: n }); await ensureElder(); showLabels(false); setTimeout(slideIn, 0);
  playScene(sc, STORY.chapters[n].date, () => {
    const g = guest, mine = g.picks[0], theirs = g.tag && sc.lines.flatMap(l => l.choose || []).find(o => o.tag === g.tag), box = $('st-in'), has = store.get(SAVE) || (store.get(ONB) && store.get(ONB).step !== 'done');
    const made = box.querySelector(':scope > .note:last-child'); // the small print goes last
    if (theirs) box.insertAdjacentHTML('beforeend', `<p class="note">${mine === g.tag ? 'You and your friend chose the same: ' : 'Your friend chose: '}<b>${esc(theirs.text)}</b></p>`);
    if (mine && g.m.say[mine]) shareLine(box, { m: g.m, tag: mine });
    if (made) box.appendChild(made);
    $('st-foot').innerHTML = `<button class="go" id="gs-all">${has ? 'Go on with my own life' : 'Play the whole story from 1961'}</button>`;
    $('gs-all').onclick = () => { guest = null; DIRECTOR.stop(); storyView(false); L = null; look = null; if (has) { countPlayer(); return resume(); } newLife(); };
  });
  return true;
}
// The picture on a moment card, from its first word, so the card can be understood before it is read.
const MOMENT_PIC = { watch: '👀', see: '👀', look: '👀', dance: '💃', cheer: '🙌', celebrate: '🎉', join: '👥', ask: '💬', hear: '📻', listen: '📻', learn: '💡', find: '🔎', read: '📰', check: '🔎', count: '🔢', vote: '🗳️', queue: '⏳', wait: '⏳', walk: '🚶', visit: '🚶', fly: '✈️', write: '✏️', remember: '🕯️', stand: '🕊️', stay: '🌙', laugh: '😄', argue: '⚽', cross: '🛶', follow: '🛶', honk: '🚗', chant: '📣', rewrite: '🏷️', give: '💵', two: '🚗' };
const momentPic = t => MOMENT_PIC[String(t).toLowerCase().split(/[^a-z]+/)[0]] || '⭐';
let shownPres = {};
// First visit: a short road through the big moments (about 4 to 5 minutes to midnight). After that, all chapters.
const QUICK = ['chachacha', 'independence', 'kwacha1968', 'tazara', 'multiparty1991', 'gabon1993', 'thirdterm2001', 'afcon2012', 'kuomboka2017', 'termlimits2026'];
function makeRoute() { const all = STORY.chapters.map((c, i) => i); const o = store.get(ONB); if (o && Array.isArray(o.route) && o.route.length) return o.route.filter(i => STORY.chapters[i]); // the years this player asked for
  const q = QUICK.map(id => STORY.chapters.findIndex(c => c.id === id)).filter(i => i >= 0); return q.length > 3 ? q : all; }
function nextAfter(n) { const route = ui.route, p = route.indexOf(n); if (p >= 0) return p < route.length - 1 ? route[p + 1] : -1; return n < STORY.chapters.length - 1 ? n + 1 : -1; }
async function startStory(n) {
  setUI({ screen: 'story', storyPanel: false }); const g = road; await ensureElder(); if (g !== road) return; showLabels(false); setTimeout(slideIn, 0);
  setUI({ route: makeRoute() }); if (n >= 0) return playChapter(n); setUI({ chapter: -1 });
  const sc = CONTENT.trial || CONTENT.scenes.opening;
  playScene(sc, null, () => {
    if (CONTENT.trial) { $('st-foot').innerHTML = '<button class="go" id="st-next">Play it again</button>'; $('st-next').onclick = () => startStory(-1); return; }
    $('st-foot').innerHTML = '<button class="go" id="st-next">Show me</button><button id="st-skip">Skip the story</button>';
    $('st-next').onclick = () => rewind(2026, STORY.chapters[ui.route[0]].year, () => playChapter(ui.route[0]), toOpening);
    $('st-skip').onclick = () => { count('mark', 'skip'); storyEnd(); };
  });
}
function storyCam(px, pz, bz, o = {}) {
  if (elder && Math.abs(px - KAPIRI.x) > 40) elder.mesh.position.y = 0; if (me && Math.abs(px - KAPIRI.x) > 40) me.mesh.position.y = 0;
  W.follow = false; W.tx = px - .6; W.tz = pz; W.zoom = o.zoom || 4.8; W.pitch = o.pitch || .4; W.lift = o.lift ?? .35;
  W.yaw = (bz > pz ? Math.PI : 0) + (o.turn ?? .38); storyView(true); unblockCam();
}
// Turn the story camera until nothing solid stands between it and the people it is looking at.
const camRay = new THREE.Raycaster();
function unblockCam() {
  if (FLAT) return;
  const solid = []; scene.traverse(o => { if (o.isMesh && o.visible && !o.isSkinnedMesh && !o.userData.label && !(o.parent && o.parent.isBone) && o.geometry) solid.push(o); });
  const look = new THREE.Vector3(W.tx, 1.2 + (W.lift || 0), W.tz), dist = 34 / W.zoom, h = Math.max(2.2, 26 / W.zoom * (W.pitch || 1)), base = W.yaw;
  const clearAt = yaw => { const c = new THREE.Vector3(W.tx + Math.sin(yaw) * dist, h, W.tz + Math.cos(yaw) * dist), d = c.clone().sub(look), len = d.length(); camRay.set(look, d.normalize()); camRay.far = len; camRay.camera = cam; return !camRay.intersectObjects(solid, false).some(x => x.distance > .8 && !isPerson(x.object)); };
  for (let k = 0; k <= 18; k++) { const y = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * .35; if (clearAt(y)) { W.yaw = y; break; } }
  if (DIRECTOR.scene) return;
  if (me) me.mesh.rotation.y = W.yaw - .55; if (elder && elder.mesh.visible) elder.mesh.rotation.y = W.yaw + .7;
}
function isPerson(o) { for (let p = o; p; p = p.parent) if (crowd.some(c => c.mesh === p)) return true; return false; }
// Keep Mr Mulenga and you in the open part of the screen: above the story panel on phones, left of it on wide screens.
function storyView(on) {
  if (photoMode) return; cam.clearViewOffset(); if (!on) return;
  const w = innerWidth, h = innerHeight, st = getComputedStyle($('story'));
  if (matchMedia('(min-width:1000px) and (orientation:landscape)').matches) { const pw = parseFloat(st.width) || 0; cam.setViewOffset(w, h, (pw + 16) / 2, 0, w, h); }
  else if (w < 760 || h > w) { const mh = parseFloat(st.maxHeight) || h * .58, free = Math.max(h * .3, h - mh - 10); cam.setViewOffset(w, h, 0, h / 2 - free * .5, w, h); }
}
// One tap, one step: a quick double tap on a story button counts once, and a button that already started something does not start it twice.
let lastTap = 0;
$('st-foot').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const t = performance.now(); if (t - lastTap < 250 || (b.hitAt && t - b.hitAt < 4000)) return e.stopPropagation(); lastTap = b.hitAt = t; }, true);
function slideIn() { const st = $('story'); st.classList.remove('in'); void st.offsetWidth; st.classList.add('in'); }
// The one way on from a chapter: to the next year, or to midnight after the last one.
const onLabel = n => { const nx = nextAfter(n); return nx < 0 ? 'To midnight' : 'Next: ' + STORY.chapters[nx].year; };
function onward(n) { const c = STORY.chapters[n], nx = nextAfter(n); if (c.president) shownPres[c.president] = 1; if (L) act(OP.chapter, ruleNo(n), 0, true); if (nx < 0) return newYearEnding(); liveBetween(n, nx); }
// Back into a chapter from the one after it: a chapter that was lived opens at its last words, with everything before them still there
// to go back through. It pays nothing a second time (the rules see to that), and the choices made in it stay until others are made.
const lastLine = sc => { const mine = chosen(); for (let j = sc ? sc.lines.length - 1 : 0; j > 0; j--) if (!sc.lines[j].choose && (!sc.lines[j].only || mine.has(sc.lines[j].only))) return j; return -1; };
function toChapter(n) {
  if (n < 0) return toOpening(); claim(); const c = STORY.chapters[n], seen = (store.get(LIVED) || []).includes(c.id), go = () => { startLine = seen ? lastLine(CONTENT.scenes[c.id]) : -1; playChapter(n); };
  if (c.year === eraNow) go(); else rewind(eraNow, c.year, go);
}
function toOpening() { claim(); const sc = CONTENT.trial || CONTENT.scenes.opening; rewind(eraNow, 2026, () => { startLine = lastLine(sc); saveStep({ chapter: -1, past: false, line: Math.max(0, startLine), mid: null }); startStory(-1); }); }
function beforeChapter(n) { const p = ui.route.indexOf(n), to = p > 0 ? ui.route[p - 1] : p === 0 ? -1 : n - 1; if (to < 0 && (store.get(ONB) || {}).back) return storyEnd(); toChapter(to); } // from daily life, the first page leads back to daily life
function playChapter(n, o = {}) {
  { const sc = CONTENT.scenes[STORY.chapters[n].id], c = STORY.chapters[n]; if (sc && !o.cards) { setUI({ chapter: n }); saveStep({ chapter: n, past: false, line: Math.max(0, startLine), mid: null });
    const route = ui.route, rp = route.indexOf(n);
    return playScene(sc, c.date + (rp >= 0 && route.length < STORY.chapters.length ? ` · ${rp + 1} of ${route.length}` : ''), () => {
      lived(c.id); if (L) act(OP.chapter, ruleNo(n), 0, true); saveStep({ chapter: n, past: true, line: 0 }); // this chapter is lived: coming back goes on from here, never through it again
      if (CH_PHOTO[c.id]) $('st-in').insertAdjacentHTML('beforeend', photoHTML(...CH_PHOTO[c.id])); // what it really looked like
      $('st-foot').innerHTML = `<button id="st-more">Real facts</button><button class="go" id="st-go">${onLabel(n)}</button>`;
      $('st-go').onclick = () => onward(n); $('st-more').onclick = () => playChapter(n, { cards: true });
      if (c.id === 'independence' || c.id === 'afcon2012') shareLine($('st-in'), LIZ.Shares.best(CONTENT.shares, chosen(), c.id));
      if ((store.get(ONB) || {}).back) { $('st-in').insertAdjacentHTML('beforeend', '<button class="act" id="st-life"><span>🏠 Back to my life in Lusaka<small>The other years wait for you under More</small></span><em>›</em></button>'); $('st-life').onclick = storyEnd; }
    }, () => beforeChapter(n)); } }
  if (!o.cards) DIRECTOR.stop();
  setUI({ chapter: n }); saveStep({ chapter: n, past: !!o.cards, line: 0 }); setTimeout(slideIn, 0); const c = STORY.chapters[n]; if (!o.cards) storyClock = { h: /independence|riots|gabon|darkhours/.test(c.id) ? 22 : [17.6, 16.2, 17.9][n % 3], out: c.id === 'darkhours' }; setEra(c.year);
  if (c.id === 'independence' && !o.cards) storyClock.h = 23.9;
  if (!o.cards) {
  const kap = c.id === 'tazara', at = kap ? new THREE.Vector3(KAPIRI.x + 10, 0, KAPIRI.z + 6) : PLACES[c.place] ? PLACES[c.place].b : PLACES[1].b; if (kap) me.mesh.position.set(KAPIRI.x + 2.6, 1, KAPIRI.z + 4); else me.mesh.position.set(at.x - 7, 0, Math.sign(at.z || 1) * 8.4); // on the pavement in front of the place, so the camera stands in the open road me.play('Idle_A');
  elder.mesh.position.set(me.mesh.position.x - 1.6, me.mesh.position.y, me.mesh.position.z + 1); elder.play('Idle_A');
  storyCam(me.mesh.position.x, me.mesh.position.z, at.z, { turn: [.38, -.3, .6][n % 3] }); if (kap) { W.yaw = -.45; W.lift = 1.6; W.zoom = 3.4; W.pitch = .45; unblockCam(); }
  }
  storyPrev = () => (o.cards ? toChapter(n) : beforeChapter(n)); const done = new Set(); let open = -1;
  const draw = () => {
    setUI({ storyPanel: true }); $('st-title').textContent = c.title; const route = ui.route, rp = route.indexOf(n); $('st-when').textContent = c.date + (rp >= 0 && route.length < STORY.chapters.length ? ` · ${rp + 1} of ${route.length}` : '');
    const extras = (c.president && !shownPres[c.president] ? presCard(c.president) : '') + (c.extra || []).map(cardHTML).join('') + (c.videos || []).map(v => `<a class="act vid" href="${esc(v.url)}" target="_blank" rel="noopener noreferrer"><span>Watch: ${esc(v.title)}<small>${esc(v.channel)} on YouTube</small></span><em>▶</em></a>`).join('');
    $('st-in').innerHTML = (CH_PHOTO[c.id] ? photoHTML(...CH_PHOTO[c.id]) : '') + `<p class="you">${esc(c.you)}</p>` + c.moments.map((m, i) => `<button class="mo ${done.has(i) ? 'done' : ''}" data-i="${i}"><i>${done.has(i) ? '✓' : momentPic(m.do)}</i><span>${esc(m.do)}</span>${open === i ? `<span class="open"><span>${esc(m.story)}</span>${src(m.fact)}</span>` : ''}</button>`).join('') + extras;
    $('st-foot').innerHTML = `<button id="st-list">All years</button><button class="go" id="st-go">${onLabel(n)}</button>`;
    $('st-go').onclick = () => onward(n);
    $('st-list').onclick = timeline;
  };
  $('st-in').onclick = e => { if (e.target.closest('a')) return; const b = e.target.closest('.mo'); if (!b) return; const i = +b.dataset.i; open = open === i ? -1 : i; if (!done.has(i)) done.add(i); if (open === i) { if (DIRECTOR.scene) { const beat = DIRECTOR.moment(c.moments[i].do); flat.holds = beat === 'read' ? 'paper' : /flag/i.test(c.moments[i].do) ? 'flag' : null; flat.holdsUntil = performance.now() + 6000; } else { me.play(['Talk', 'Cheering', 'Sit_Chair_Idle', 'Talk'][i % 4], .25, true); setTimeout(() => me.play('Idle_A'), 2600); } } draw(); };
  draw();
}
// ---------- life goes on: what happens between two chapters ----------
// One or two everyday moments picked at random from the ones whose years fit, each lived at most once, then a true story
// from the radio that the short road would otherwise skip, then the next chapter. Time only moves forward here.
const EVERYDAY = 'liz.everyday.v1';
function liveBetween(n, nx, mid) { // mid: the everyday moment a reload came back to
  const c = STORY.chapters[n], to = STORY.chapters[nx], on = () => rewind(eraNow, to.year, () => playChapter(nx), () => toChapter(n));
  saveStep({ chapter: n, past: true, line: 0, mid: null });
  // The radio never tells the future: a story is heard in the last year its own words name. And it never tells half of a dispute:
  // the two court rulings on what counts as a term (2018 and 2024, one each way) are only told side by side, in their own chapter.
  const radio = []; for (let i = n + 1; i < nx; i++) if (STORY.chapters[i].id !== 'eligible2018') for (const m of STORY.chapters[i].moments) radio.push([Math.max(STORY.chapters[i].year, ...(m.fact.text.match(/\b(19|20)\d\d\b/g) || []).map(Number)), m]);
  let place = (CONTENT.scenes[c.id] || {}).place, left = to.year - c.year >= 10 ? 2 : 1, year = Math.max(c.year, ...(String(c.date).match(/\b(19|20)\d\d\b/g) || []).map(Number).filter(y => y <= to.year)); // a chapter can run over a few years (2018 and 2020): life goes on from its last one
  const step = () => {
    const again = mid && CONTENT.everyday.find(x => x.file === mid.file); if (again) left = mid.left + 1;
    const pick = left-- > 0 ? again ? { scene: again, year: mid.year } : LIZ.pickEveryday(CONTENT.everyday, { from: c.year, to: Math.max(c.year, to.year - 1), after: year, avoid: place, seen: store.get(EVERYDAY) || [] }) : null;
    if (!pick) return on();
    mid = null; year = pick.year; place = pick.scene.place; store.set(EVERYDAY, [...new Set([...(store.get(EVERYDAY) || []), pick.scene.file])]); saveStep({ chapter: n, past: true, line: 0, mid: { nx, file: pick.scene.file, year, left } });
    const go = () => { const g = road; return (pick.scene.pack ? LIZ.Packs.story(pick.scene.pack) : Promise.resolve(pick.scene)).then(story => g === road && playScene(Object.assign({}, story, { year, everyday: true }), `${year} · Life goes on`, () => {
      const then = radio.filter(r => r[0] === year), near = then.length ? then : radio.filter(r => r[0] < year && r[0] > c.year), got = near.length ? near[Math.random() * near.length | 0] : null; if (got) radio.splice(radio.indexOf(got), 1);
      if (got) { $('st-in').insertAdjacentHTML('beforeend', `<div class="card mean"><span class="k">Meanwhile in Zambia</span>${src(got[1].fact)}</div>`); $('st-in').scrollTop = 1e6; }
      const more = left > 0 && LIZ.pickEveryday(CONTENT.everyday, { from: c.year, to: Math.max(c.year, to.year - 1), after: year, avoid: place, seen: store.get(EVERYDAY) || [] });
      $('st-foot').innerHTML = `<button class="go" id="st-next">${more ? 'Life goes on' : 'On to ' + to.year}</button>`; $('st-next').onclick = step;
    }, () => toChapter(n))).catch(e => { console.error('[everyday]', e); if (g === road) on(); }); };
    rewind(eraNow, year, go, () => toChapter(n));
  };
  step();
}
const moneyOf = y => CONTENT.money.find(m => y >= m.from && y <= m.to);
function timeline() {
  const seen = new Set(store.get(LIVED) || []), here = ui.screen === 'story' ? ui.chapter : -1;
  sheet('Choose a year', '<p class="note">Go to any year. Your life, your money and your choices stay as they are.</p>' + STORY.chapters.map((c, i) => `<button class="act${i === here ? ' here' : ''}" data-c="${i}"><span>${esc(c.title)}<small>${i === here ? 'You are here. Tap to start this year again' : esc(c.date) + (seen.has(c.id) ? ' · ✓ lived' : '')}</small></span><em>${c.year}</em></button>`).join('') + `<button class="act" data-c="end"><span>Skip to midnight, 31 December 2026<small>Jumps over all the years in between</small></span><em>2027</em></button>`);
  const at = $('s-in').querySelector('.here'); if (at && at.scrollIntoView) at.scrollIntoView({ block: 'center' });
  $('s-in').querySelectorAll('[data-c]').forEach(b => b.onclick = () => { closeSheet(); claim(); if (b.dataset.c === 'end') return newYearEnding(); const i = +b.dataset.c; rewind(eraNow, STORY.chapters[i].year, () => playChapter(i), () => toChapter(here)); });
}
function newYearEnding() {
  count('reach', 'midnight');
  const last = ui.chapter; rewind(eraNow, 2026, () => {
    const g = road; storyClock = { h: 23.98, out: false }; const at = PLACES[7].b; me.mesh.position.set(at.x - 7, 0, at.z - 6); elder.mesh.position.set(at.x - 8.5, 0, at.z - 5); storyCam(at.x - 7.5, at.z - 5.5, at.z, { zoom: 2.2, pitch: .3, lift: 3.2, turn: .2 }); newYear.big = true;
    if (!fireworks) forceFireworks();
    let n = 5; const yr = $('year'); setUI({ year: 'count' });
    (function count() { if (g !== road) return; yr.textContent = n > 0 ? n : '2027'; if (n-- > 0) setTimeout(count, 700); else { me.play('Cheering'); elder.play('Cheering'); setTimeout(() => { if (g !== road) return; setUI({ year: null }); W.zoom = 1.6; W.pitch = .4; W.lift = .3; askWish(); slideIn(); }, 2600); } })();
  }, () => toChapter(last));
}
// The years this life has not walked through yet, and the two ways back into the story.
const yearsLeft = () => { const seen = new Set(store.get(LIVED) || []); return STORY ? STORY.chapters.map((c, i) => i).filter(i => !seen.has(STORY.chapters[i].id)) : []; };
let away = null; // how much money this player had when they left daily life for the story
async function walkYears(route) {
  away = { cash: L ? L.get('cash') : 0 }; onboard('story', { chapter: route[0], route, back: true, cash: away.cash }); // back: this player already has a daily life to go back to
  setUI({ screen: 'story', storyPanel: false, route: makeRoute() }); newYear.big = false;
  const g = road; await ensureElder(); if (g !== road) return; showLabels(false); rewind(2026, STORY.chapters[route[0]].year, () => playChapter(route[0]), storyEnd);
}
function againStory() { store.del(LIVED); store.del(EVERYDAY); walkYears(QUICK.map(id => STORY.chapters.findIndex(c => c.id === id)).filter(i => i >= 0)); }
function openStory() {
  const left = yearsLeft(); if (!left.length) return againStory();
  sheet("Mr Mulenga's story", `<button class="act" id="os-more"><span>🕰️ See ${left.length} more ${left.length > 1 ? 'years' : 'year'}<small>Only the ones you have not lived yet. Each one pays you K150</small></span><em>›</em></button><button class="act" id="os-again"><span>Play the story again<small>From 1961 to midnight. You come back to the same day in Lusaka</small></span><em>›</em></button>`);
  $('os-more').onclick = () => { closeSheet(); walkYears(left); }; $('os-again').onclick = () => { closeSheet(); againStory(); };
}
function askWish() {
  count('reach', 'end');
  store.del(ONB); // the story is complete: Continue now opens daily life, never the story again
  const left = yearsLeft(), past = lifePath(); storyPrev = () => toChapter(ui.chapter);
  setUI({ storyPanel: true }); $('st-title').textContent = 'Happy New Year 2027!'; $('st-when').textContent = '00:00';
  $('st-in').innerHTML = `<div class="say"><b>Mr Mulenga</b>That is the whole story. You made it to 2027! Now live your own life in Lusaka.</div><div id="st-share" hidden></div>
   <label class="lbl" for="wish">What do you want for Zambia in 2027? (It stays on this phone and goes only on your picture)</label><input id="wish" maxlength="60" placeholder="Jobs for the youth">
   <button class="act" id="st-pic"><span>📷 Make my picture<small>Your street in 1964 and 2027, to share</small></span><em>›</em></button>${past.length ? `<div class="src road"><p><b>What you chose on the way</b></p>${past.map(([y, t]) => `<p><b>${y}</b> ${esc(t)}</p>`).join('')}</div>` : ''}`
   + (left.length ? `<button class="act" id="st-all"><span>🕰️ See ${left.length} more ${left.length > 1 ? 'years' : 'year'} of the story<small>Only the ones you have not lived yet</small></span><em>›</em></button>` : '')
   + `<button class="act" id="st-again"><span>Play the story again</span><em>›</em></button>` + (STORY.newyear || []).map(cardHTML).join('') + '<p class="note players" id="st-players" hidden></p>';
  if (LIZ.Players) LIZ.Players.line(playersEnv()).then(t => { const p = $('st-players'); if (t && p) { p.textContent = '👥 ' + t; p.hidden = false; } });
  $('st-foot').innerHTML = `<button class="go" id="st-live">Live my own life in Lusaka</button>`;
  $('st-in').scrollTop = 0;
  if (left.length) $('st-all').onclick = () => walkYears(left);
  $('st-again').onclick = againStory;
  $('st-pic').onclick = () => { const w = $('wish').value.replace(/[<>]/g, '').trim().slice(0, 60); openPhoto(w); };
  $('st-live').onclick = storyEnd;
  { const pick = LIZ.Shares.best(CONTENT.shares, chosen()); if (pick) { shareLine($('st-share'), pick); $('st-share').hidden = false; } }
}
function storyEnd() { DIRECTOR.stop(); store.del(ONB); storyView(false); newYear.big = false; W.pitch = 1; W.lift = 0; elderToMarket(); me.mesh.position.copy(PLACES[L.get('place')].at); W.zoom = 1; enterGame(); const got = away ? L.get('cash') - away.cash : 0, who = look.name ? ', ' + look.name : ''; toast(away ? `Welcome back${who}.${got > 0 ? ` +${K(got)} for the years you lived.` : ''}` : `Welcome to Lusaka${who}. Enjoy your day!`); away = null; }
async function elderToMarket() {
  try { if (!elder) { elder = await Humans.make('m3', { tall: .97 }); scene.add(elder.mesh); crowd.push(elder); } } catch (e) { return; }
  const at = PLACES[1].b; elder.mesh.visible = true; elder.mesh.position.set(at.x + 5, 0, at.z + (at.z > 0 ? -7 : 7)); elder.mesh.rotation.y = at.z > 0 ? 0 : Math.PI; elder.play('Idle_A');
}
function forceFireworks() { newYear.force = true; newYear(); }

$('d-map').onclick = openMap; if ($('firstday')) $('firstday').onclick = () => openHustle('first'); if ($('d-gift')) $('d-gift').onclick = () => openHustle(); $('needs').onclick = () => openMe('needs'); $('needs').style.cursor = 'pointer'; $('needs').style.pointerEvents = 'auto'; if ($('gowork')) $('gowork').onclick = () => openTrip(JOBAT[L.get('job')]); $('d-phone').onclick = openPhone; $('d-news').onclick = openNews; $('d-photo').onclick = () => openPhoto(''); $('d-menu').onclick = openMenu;
$('b-new').onclick = () => { if (!booted) return tooSoon('b-new'); askNewLife(true); };
// Pressed while the game is still on its way: the press is kept, and the game starts by itself as soon as it can.
let early = null; function tooSoon(id) { early = id; if (id === 'b-new') count('reach', 'play'); $(id).textContent = 'Starting…'; }
// A new life replaces the old one, so it always asks first.
function askNewLife(title) {
  const has = store.get(SAVE) || (store.get(ONB) && store.get(ONB).step !== 'done'); if (!has) return newLife();
  sheet('Start a new life?', '<p class="note">Your life so far on this phone goes, and you start again from the beginning.</p>', '<button class="go" id="nl-no">Keep my life</button><button id="nl-yes">Start a new life</button>');
  $('nl-no').onclick = () => { closeSheet(); if (title) resume(); }; $('nl-yes').onclick = () => { closeSheet(); newLife(); };
}
const newLife = () => { count('reach', 'play'); guest = null; ['liz.choices.v1', EVERYDAY, LIVED, 'liz.seen', 'liz.storyday'].forEach(k => store.del(k)); shownPres = {}; away = null; setUI({ startMode: 'story' }); showMaker(); };
if ($('b-live')) $('b-live').onclick = () => { setUI({ startMode: 'live' }); showMaker(); };
$('b-gfx').onclick = () => set3D(!is3D());
function set3D(on) { // the player's own choice always wins over the automatic one (graphics-rules/graphics.blood)
  if (on && !(VIEW && VIEW.webgl)) return toast('This device cannot draw 3D. The pictures have the whole story.'); pref.view = on ? '3d' : 'light'; store.set(PREF, pref); if (VIEW) VIEW.choose(pref.view); show3D(); closeSheet(); }
function show3D() { const on = is3D(); $('b-gfx').textContent = '3D: ' + (on ? 'on' : 'off'); $('b-gfx').setAttribute('aria-pressed', on); }
const is3D = () => !!(VIEW && VIEW.G.is3D);
// Continue: back to exactly where this phone left off, onboarding and story included.
async function resume() {
  guest = null;
  const o = store.get(ONB), s = store.get(SAVE);
  if (o && ['maker', 'family', 'home', 'yin'].includes(o.step)) {
    if (o.look && o.look.id) look = o.look; setUI({ startMode: o.startMode || 'story' }); showMaker(true);
    if (o.step === 'maker') return;
    showFamily(); setUI({ screen: 'lot' });
    if (o.step !== 'family') { showHomes(); const b = $('lt-card').querySelector(`.hm[data-h="${Number(o.homePick) || 0}"]`); if (b && !b.disabled) b.click(); }
    if (o.step === 'yin') $('lt-go').onclick();
    return;
  }
  if (!s) return;
  try { L = Z.replay(s.seed, s.settings, s.log); seed = s.seed; look = s.look && s.look.id ? s.look : { id: 'm1', name: '' }; saveLog = s.log; SETTINGS.values = s.settings; await placeMe();
    if (o && o.step === 'story') { away = o.back ? { cash: o.cash ?? L.get('cash') } : null; const ch = Number.isInteger(o.chapter) ? o.chapter : -1; setUI({ route: makeRoute(), chapter: ch }); const nx = o.past && ch >= 0 ? nextAfter(ch) : -1; if (o.past && ch >= 0 && nx < 0) { await ensureElder(); showLabels(false); setUI({ screen: 'story', storyPanel: false }); return newYearEnding(); } startLine = o.past ? -1 : o.line || -1; { const at = STORY.chapters[nx >= 0 ? nx : ch]; if (at) setEra(at.year); } if (nx >= 0 && o.mid && o.mid.nx === nx && CONTENT.everyday.some(x => x.file === o.mid.file)) { setEra(o.mid.year); await ensureElder(); showLabels(false); setUI({ screen: 'story', storyPanel: false }); return liveBetween(ch, nx, o.mid); } return startStory(nx >= 0 ? nx : ch); }
    enterGame(); elderToMarket();
  } catch (e) { console.error(e); toast('That save could not be read. Start a new life.'); }
}
// For testing the preview: forget this phone's life, the family roll and the story progress.
function resetPhone() {
  sheet('Start fresh on this phone?', `<p class="note">This forgets your saved life, your family roll and your story progress, on this phone only. It can't be undone.</p>`, '<button class="go" id="rs-yes">Forget and start fresh</button><button id="rs-no">Keep my life</button>');
  $('rs-no').onclick = closeSheet;
  $('rs-yes').onclick = () => { [SAVE, ONB, 'liz.storyday', 'liz.seen', 'liz.choices.v1', 'liz.everyday.v1', LIVED].forEach(k => store.del(k)); delete pref.lot; delete pref.fullStory; store.set(PREF, pref); closeSheet(); toast('Fresh start. Tap Play now.'); titleButtons(); };
}
function titleButtons() {
  const has = !!(store.get(SAVE) || (store.get(ONB) && store.get(ONB).step !== 'done'));
  $('b-cont').hidden = !has; $('b-new').disabled = false; $('b-new').textContent = has ? 'New life' : 'Play now'; $('b-new').classList.toggle('play', !has); $('b-cont').classList.toggle('play', has);
  if ($('b-reset')) $('b-reset').hidden = !has && !Number.isInteger(pref.lot);
  $('t-save').textContent = saver.kind === 'none' ? 'This browser can\'t save your progress here. Your life starts over when you reload.' : `Your progress saves in ${saver.kind}.`;
}
$('b-cont').onclick = () => { if (!booted) return tooSoon('b-cont'); count('mark', 'continue'); countPlayer(); resume(); };
if ($('b-reset')) $('b-reset').onclick = resetPhone;
$('b-cont').__old = async () => {
  const s = store.get(SAVE); try { L = Z.replay(s.seed, s.settings, s.log); seed = s.seed; look = s.look && s.look.id ? s.look : { id: 'm1', name: '' }; saveLog = s.log; SETTINGS.values = s.settings; await placeMe(); enterGame(); elderToMarket(); } catch (e) { console.error(e); toast('That save could not be read. Start a new life.'); }
};

// The title's photo half: real, freely licensed photos of Lusaka through the years, crossfading with a slow pan.
const TITLE_PHOTOS = [['tazara', 'TAZARA'], ['chilenje394', 'Chilenje House 394'], ['kaunda1970', 'President Kaunda, 1970'], ['kaunda1977', 'President Kaunda, 1977'], ['lusaka2002', 'Lusaka, 2002'], ['cairo2010', 'Cairo Road, 2010'], ['downtown', 'Lusaka today']];
function titlePhotos() {
  const box = $('t-photo'); if (!box || !PHOTOS.length) return; const gen = titlePhotos.gen = (titlePhotos.gen || 0) + 1;
  const order = TITLE_PHOTOS.map(([id, label]) => ({ p: PHOTOS.find(x => x.id === id), label })).filter(o => o.p); let i = 0;
  box.innerHTML = '<span></span>';
  const show = () => {
    if (ui.screen !== 'title' || gen !== titlePhotos.gen) return; const { p, label } = order[i++ % order.length], img = new Image();
    img.onload = () => { const old = [...box.querySelectorAll('img')]; box.insertBefore(img, box.firstChild.nextSibling || null); requestAnimationFrame(() => img.classList.add('on')); old.forEach(o => { o.classList.remove('on'); setTimeout(() => o.remove(), 2000); }); const cap = `${label} · real photo: ${p.artist}, ${p.licence}`; setTimeout(() => { if (img.isConnected && img.classList.contains('on')) box.querySelector('span').textContent = cap; }, old.length ? 900 : 0); if (!(self.LIZ_DEVICE && LIZ_DEVICE.saveData)) setTimeout(show, 8000); }; // the name changes halfway through the fade, and the next photo waits for this one
    img.onerror = () => { if (img.src.endsWith('.webp')) img.src = p.file; else setTimeout(show, 8000); }; img.alt = label; img.src = small(p);
  };
  show();
}
// the slow turn over the street while the title is up; it starts again when Back returns to the title
// keep the street in its half of the title: the left half on wide screens, below the photos on phones
function titleView() { if (photoMode) return; const w = innerWidth, h = innerHeight; cam.clearViewOffset(); if (PREVIEW) return; if (w > 900 && w > h) cam.setViewOffset(w, h, w * .24, 0, w, h); else cam.setViewOffset(w, h, 0, -h * .16, w, h); }
// ?character=role shows a character file (and an artist's own model) on the title street, cycling its movements.
let PREVIEW = null;
const NO3D = 'this browser cannot draw 3D. Turn on graphics (hardware) acceleration in its settings, or try another browser.';
// Says why a preview can't be shown, and leaves it on the screen: an artist may be looking away when it appears.
function noPreview(name, e) { const t = `Can't show ${name}: ${e.message}`; toast(t); setTimeout(() => { $('loadmsg').textContent = t; }, 0); }
async function previewCharacter(role) {
  try {
    if (FLAT) throw new Error(NO3D);
    await loadCharacter(role).catch(() => LIZ.Packs.character(role)); const c = CONTENT.characters[role]; if (!c) throw new Error('no such character');
    if (c.model) Humans.register('c:' + role, { url: c.model, g: /^woman$/i.test(c.body) ? 'f' : 'm', label: c.name });
    const p = await Humans.make(c.model ? 'c:' + role : c.look); p.mesh.position.set(W.tx, 0, W.tz); p.stage = true; scene.add(p.mesh); crowd.push(p); PREVIEW = p; W.lift = .9; W.pitch = .4; $('t-photo').hidden = true; const hero = document.querySelector('#title .hero'); if (hero) hero.style.opacity = .15; titleView();
    const moves = ['Idle_A', 'Walking_A', 'Talk', 'Cheering', 'Sit_Chair_Idle']; let k = 0; (function next() { if (PREVIEW !== p) return; p.play(moves[k++ % moves.length], .3); setTimeout(next, 2600); })();
    if (c.model) pictureButton(() => p.mesh, role);
    toast(`Previewing ${c.name}`);
  } catch (e) { noPreview(role, e); console.warn('[preview]', e); }
}
// In a preview, one button saves the picture that phones without 3D will show: the model alone, from the front, on nothing.
function pictureButton(get, name) {
  let b = $('pv-save'); if (!b) { b = document.createElement('button'); b.id = 'pv-save'; b.className = 'go'; b.style.cssText = 'position:fixed;left:16px;right:16px;bottom:16px;z-index:50'; document.body.appendChild(b); }
  b.textContent = 'Save its picture'; b.onclick = async () => {
    try {
      const o = get(), back = { parent: o.parent, p: o.position.clone(), r: o.rotation.y }, sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight('#ffffff', '#8a7355', .95)); const key = new THREE.DirectionalLight('#fff1d6', .75); key.position.set(-2, 3, 4); sc.add(key);
      o.position.set(0, 0, 0); o.rotation.y = .32; const tilt = new THREE.Group(); tilt.rotation.x = .24; tilt.add(o); sc.add(tilt); tilt.updateMatrixWorld(true); const box = LIZ.measure(THREE, tilt), h = box.max.y - box.min.y, w = box.max.x - box.min.x, H = 360, W0 = Math.max(24, Math.round(H * w / h));
      const c = new THREE.OrthographicCamera(box.min.x, box.max.x, box.max.y, box.min.y, .1, 100); c.position.z = 50; const rr = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); rr.setPixelRatio(1); rr.setSize(W0, H); rr.setClearColor(0, 0); rr.toneMapping = THREE.ACESFilmicToneMapping; rr.render(sc, c);
      const blob = await new Promise(ok => rr.domElement.toBlob(ok, 'image/webp', .82)); rr.dispose(); back.parent.add(o); o.position.copy(back.p); o.rotation.y = back.r;
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name + (blob.type === 'image/png' ? '.png' : '.webp'); a.click(); toast(`Saved ${a.download}. Put it next to your model and add a "picture:" line.`);
    } catch (e) { toast('Could not make the picture: ' + e.message); console.warn('[preview]', e); }
  };
}
// ?prop=mbaula shows an artist's prop on the title street, turning slowly, beside a person for size.
async function previewProp(id) {
  try {
    if (FLAT) throw new Error(NO3D);
    await loadProp(id).catch(() => LIZ.Packs.thing(id)); const p = CONTENT.props[id]; if (!p) throw new Error('no such prop');
    const m = await (p.model ? Humans.thing(p.model, p.height) : LIZ.Packs.board(id)), who = await Humans.make('f1'); m.position.set(W.tx, 0, W.tz); who.mesh.position.set(W.tx + .9 + p.height * .4, 0, W.tz); who.stage = true; who.play('Idle_A'); scene.add(m, who.mesh); crowd.push(who); PREVIEW = who;
    W.lift = .5; W.pitch = .4; $('t-photo').hidden = true; const hero = document.querySelector('#title .hero'); if (hero) hero.style.opacity = .15; titleView(); (function turn() { if (PREVIEW !== who) return; m.rotation.y += .008; requestAnimationFrame(turn); })();
    pictureButton(() => m, id);
    toast(`Previewing ${p.name}`);
  } catch (e) { noPreview(id, e); console.warn('[preview]', e); }
}
function titleSpin() { if (!scene) return; const gen = titleSpin.gen = (titleSpin.gen || 0) + 1; titleView(); (function spin(t) { if (ui.screen === 'title' && gen === titleSpin.gen) { W.yaw += .0006; W.zoom = PREVIEW ? 5 : 1.5 + .2 * Math.sin(t / 7000); requestAnimationFrame(spin); } else if (gen === titleSpin.gen && ui.screen !== 'story') cam.clearViewOffset(); })(0); }
function showLabels(on) { scene.traverse(o => { if (o.userData.label) o.visible = on; }); }
function titleCount() { const a = $('t-from'); if (!a || matchMedia('(prefers-reduced-motion: reduce)').matches) return; const t0 = performance.now() + 900; (function k(t) { const f = Math.max(0, Math.min(1, (t - t0) / 1800)), e = 1 - (1 - f) ** 3; a.textContent = Math.round(2026 - 65 * e); if (f < 1) requestAnimationFrame(k); })(t0); }
// ---------- how it is drawn ----------
// One machine, written in Blood, settles this for every screen (engine/graphics). If it cannot run, the flat pictures do, on every phone.
const graphicsRules = async () => { try { const r = await fetch('engine/graphics/graphics-rules.wasm'); if (!r.ok) throw new Error('status ' + r.status); let keep = null; try { keep = localStorage; } catch (e) { /* a private window */ } return await LIZ.Graphics.load(await r.arrayBuffer(), { store: keep }); } catch (e) { console.warn('[graphics]', e); return LIZ.Graphics.safe(); } };
let graphicsNow = null;
function openView(G) { graphicsNow = G; if (LIZ.Steps) LIZ.Steps.graphics = G; }
function startView() { // as soon as there is a canvas to draw on
  const G = graphicsNow, test = LIZ.graphicsTest(location.search), d = LIZ.Graphics.device(); VIEW = LIZ.View3D({ host: $('view'), flat: ren.domElement, veil: $('veil'), G, chip: d.chip, loadScript, looks: PIC.LOOKS, art: PIC.artOf, changed: show3D }); VIEW.webgl = d.webgl;
  G.begin({ ...d, force: test.force, people: test.people, trying: test.trying, choice: test.choice || pref.view || (pref.g3 ? '3d' : null) }); VIEW.start(); VIEWED.splice(0).forEach(fn => fn()); }
// ---------- boot ----------
renderScreens();
(async () => {
  const storeReady = openStore(); await storeReady;
  { const tapped = $('b-new').dataset.early; titleButtons(); if (tapped) tooSoon($('b-cont').hidden ? 'b-new' : 'b-cont'); } // the buttons work from the first moment (tooSoon)
  // pictures unless the player asked for 3D and this device can draw it
  // looking at an artist's own model (?character= or ?prop=) needs 3D too; the player's own setting stays as it was
  const PV = new URLSearchParams(location.search), looking = PV.has('character') || PV.has('prop') || PV.has('street'); // ?street: the older 3D street to walk about in
  FLAT = !(looking && !THREE.lite && can3D());
  if (FLAT) Object.assign(Humans, { init: async () => ({}), make: async id => flatPerson(id), register() {}, load: async () => ({}) }); else { await loadScript('vendor/three/GLTFLoader.js'); await loadScript('vendor/three/SkeletonUtils.js'); await loadScript('engine/people/fit-moves.js'); }
  // the buildings are the biggest file: fetched gzipped, with the progress on the button, and plain on old browsers
  const streetFile = async () => {
    if (typeof DecompressionStream === 'undefined') return got('assets/street/street-buildings.bin', 'buf');
    try {
      const r = await fetch('assets/street/street-buildings.bin.gz'); if (!r.ok) throw new Error('no packed street'); const size = +r.headers.get('content-length') || 620000; let have = 0;
      const count = new TransformStream({ transform(c, out) { have += c.byteLength; out.enqueue(c); } });
      const buf = await new Response(r.body.pipeThrough(count)).arrayBuffer(), u = new Uint8Array(buf); // some hosts unpack .gz files on the way, so look before unpacking
      return u[0] === 31 && u[1] === 139 ? await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : buf;
    } catch (e) { console.warn('[street]', e); return got('assets/street/street-buildings.bin', 'buf'); }
  };
  const got = async (f, kind) => { const r = await fetch(f); if (!r.ok) throw new Error(f); return kind === 'buf' ? r.arrayBuffer() : r.json(); };
  try {
    const [wasm, city, facts, settings, story, worldWasm, graphics] = await Promise.all([got('engine/life/life-rules.wasm', 'buf'), FLAT ? null : streetFile(), got('content/history/history-facts.json'), got('settings/game-settings.json'), got('content/history/history-chapters.json'), FLAT ? null : got('engine/world/world-sim.wasm', 'buf').catch(() => null), graphicsRules(), Humans.init('assets/characters/')]); try { PHOTOS = (await got('content/photos/photos.json')).photos || []; } catch (e) { PHOTOS = []; }
    await storeReady; Object.assign(pref, store.get(PREF) || {});
    openView(graphics);
    Z = await ZedLife.load(wasm);
    const e = (await WebAssembly.instantiate(wasm, {})).instance.exports; Z.lottery = s => e.life_lottery(s);
    FACTS = facts.facts; FACTS.checked = facts.checked; SETTINGS = settings; STORY = story;
    if (worldWasm) WORLD = await LIZWorld.load(worldWasm).catch(err => { console.warn('[world]', err); return null; });
    moveSave(); await loadContent();
    if (!FLAT) CITY = parseCity(city);
    startRenderer(); if (FLAT) startView(); else $('veil').classList.add('off'); buildCity(); controls(); setupStick(); newYear();
    storyClock = { h: 23.8, out: false };
    W.tx = PLACES[1].b.x; W.tz = 0; W.zoom = .7; frame();
    makeCrowd().catch(err => console.error(err)); showLabels(false); { const mk = PLACES[1].b; W.tx = mk.x - 6; W.tz = mk.z - Math.sign(mk.z) * 9; W.yaw = (mk.z > 0 ? Math.PI : 0) + .5; } W.follow = false; W.zoom = 1.5; W.pitch = .28; W.lift = 3.5; camSnap = true; titleCount();
    show3D();
    booted = true; count('reach', 'ready'); titleButtons(); if (early) $(early).click();
    { const role = new URLSearchParams(location.search).get('character'); if (role && /^[a-z]+(-[a-z]+)*$/.test(role)) previewCharacter(role); const thing = new URLSearchParams(location.search).get('prop'); if (thing && LIZ.NAME_RULES.prop.test(thing + '.prop')) previewProp(thing); }
    $('loadmsg').textContent = '';
    if (new URLSearchParams(location.search).get('pack')) { // trying a pack: straight to it, with no family to choose first
      if (CONTENT.trial) { look = look || { id: 'm1', name: '' }; L = Z.Life(); L.start(1, SETTINGS.values); await placeMe(); return startStory(-1); }
      if (LIZ.Packs.trialError) toast('This pack needs a fix first: ' + LIZ.Packs.trialError.split('\n')[0]);
    }
    { const hit = LIZ.Shares.open(CONTENT.shares, location.hash); if (hit) { history.replaceState(history.state, '', location.pathname + location.search); if (await openMoment(hit)) return; } }
    titleSpin(); titlePhotos(); // the photos come last, so they never slow down the game itself
  } catch (err) { count('sign', 'error'); $('b-new').textContent = 'Try again'; $('b-new').onclick = $('b-cont').onclick = () => location.reload(); $('loadmsg').textContent = 'The street could not load on this browser. Try another browser or turn on light graphics.'; console.error(err); }
})();
}
