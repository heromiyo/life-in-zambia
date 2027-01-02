// Life in Zambia offline helper. After the first visit the game opens and plays without data.
// It only keeps copies of the game's own files in this browser. It sends nothing anywhere, adds no
// identifiers, and never touches the server's routes (/api, /mcp, /review, /admin).
//
// How files are kept:
//   pictures, 3D models, fonts, wasm, photos   cache first: fetched once, then served from the phone
//   the page, engine JS, manifest              network first, the phone's copy when offline or slow (4 s), so the
//                                              page, the code and the story always belong to the same version
//   content/, packs/ and settings/ text        network first, the phone's copy when offline or slow (4 s)
//
// Release: change VERSION (tools/stamp-service-worker.cjs does it from the files' contents). A new VERSION
// empties the old cache, so changed models, photos and fonts are fetched again.
'use strict';
const VERSION = '1996a0cd700a';
const CACHE = 'liz2-' + VERSION;
const STATIC = /\.(html|js|json|wasm|bin|glb|jpe?g|png|webp|svg|woff2|txt|scene|character|prop|world|webmanifest|css|mp3|webm)$/i;
const CODE = /(\.(html|js|css|webmanifest)|graphics-rules\.wasm)$/i; // the graphics rules change together with the code that asks them
const FRESH = /\/(content|settings|packs)\/.+\.(txt|scene|character|prop|world|json)$/i;
const SERVER = /^\/(api|mcp|review|admin)(\/|$)|^\/admin\.html$/;
const SCOPE = new URL(self.registration.scope).pathname;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil((async () => {
  let first = false; // the launch-night copies ('liz-') showed old code for one more visit: open the page again, once, on the new one
  for (const k of await caches.keys()) if (/^liz2?-(?!voice)/.test(k) && k !== CACHE) { /* the recordings, 'liz-voice-3', stay */ if (k.startsWith('liz-')) first = true; await caches.delete(k); }
  await self.clients.claim();
  if (first) for (const c of await self.clients.matchAll({ type: 'window' })) { try { const u = new URL(c.url); if (u.hash) u.searchParams.set('again', '1'); /* with a # the same address would not load again */ c.navigate(u.href).catch(() => {}); /* never wait for it here: the page waits for this worker, and both would wait for ever */ } catch (e) {} }
})()));

const mine = url => url.origin === self.location.origin && url.pathname.startsWith(SCOPE) && !SERVER.test(url.pathname);
const keepable = res => res && res.ok && res.status === 200 && res.type === 'basic';
// A response that came through a redirect (the host may send /index.html to /) cannot answer a page load; copy it.
const clean = res => res.redirected ? res.blob().then(b => new Response(b, { status: res.status, statusText: res.statusText, headers: res.headers })) : res;
async function put(req, res) { try { if (keepable(res)) await (await caches.open(CACHE)).put(req, await clean(res)); } catch (e) {} }

async function cacheFirst(req) {
  const hit = await caches.match(req, { cacheName: CACHE });
  if (hit) return hit;
  const res = await fetch(req); put(req, res.clone()); return res;
}
async function networkFirst(req, fallback) {
  const net = fetch(req).then(res => { put(req, res.clone()); return res; });
  const slow = new Promise(ok => setTimeout(ok, 4000));
  try {
    const first = await Promise.race([net, slow]);
    if (first) return first;
    const hit = await caches.match(req, { cacheName: CACHE }) || (fallback && await caches.match(fallback, { cacheName: CACHE }));
    return hit || await net;
  } catch (err) {
    const hit = await caches.match(req, { cacheName: CACHE }) || (fallback && await caches.match(fallback, { cacheName: CACHE }));
    if (hit) return hit;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || req.headers.has('range')) return;
  const url = new URL(req.url);
  if (!mine(url)) return;
  if (url.pathname.startsWith(SCOPE + 'assets/voice/') && !url.pathname.endsWith('list.txt')) return; // engine/story/read-aloud.js keeps the recordings itself, in a place a new version does not empty
  if (req.mode === 'navigate') {
    // the game page: phone copy first so the game opens offline, refreshed in the background
    if (url.pathname === SCOPE || url.pathname === SCOPE + 'index.html') e.respondWith(networkFirst(new Request(SCOPE)).then(clean).catch(() => fetch(req)));
    return;
  }
  if (!STATIC.test(url.pathname)) return;
  if (FRESH.test(url.pathname)) e.respondWith(networkFirst(req));
  else if (CODE.test(url.pathname)) e.respondWith(networkFirst(req));
  else e.respondWith(cacheFirst(req));
});

// The page lists the files it fetched before this worker took over; keep the ones not kept yet.
// 'force-cache' takes them from the browser's HTTP cache when they are there, so nothing downloads twice.
self.addEventListener('message', e => {
  const d = e.data;
  if (!d || d.type !== 'keep' || !Array.isArray(d.urls)) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE), list = [];
    for (const u of d.urls.slice(0, 400)) {
      let url; try { url = new URL(u); } catch (err) { continue; }
      if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE) || SERVER.test(url.pathname)) continue;
      const isPage = url.pathname === SCOPE || url.pathname === SCOPE + 'index.html';
      if (!isPage && !STATIC.test(url.pathname)) continue;
      const key = isPage ? SCOPE : url.pathname + url.search;
      if (!list.includes(key) && !(await cache.match(key))) list.push(key);
    }
    for (let i = 0; i < list.length; i += 4) await Promise.all(list.slice(i, i + 4).map(async key => {
      try { const res = await fetch(key, { cache: 'force-cache', credentials: 'same-origin' }); if (keepable(res)) await cache.put(key, await clean(res)); } catch (err) {}
    }));
  })());
});
