#!/usr/bin/env node
// Tests for the real things in the game: the server's two lists (worker/real.js) and the pages (play/engine/services/services.js).
// Usage: node tools/test-services.js
'use strict';
const assert = require('assert'), fs = require('fs'), os = require('os'), path = require('path');
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'real-')); fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}'); const fresh = async () => { const f = path.join(dir, `real${Math.random()}.js`); fs.copyFileSync(path.join(__dirname, '../worker/real.js'), f); return import('file://' + f); };
  // ---------- the server ----------
  const house = { id: 'a1b2c3d4e5f6', headline: 'HOUSE', propertyName: 'A house', organizationName: 'A landlord', location: 'Kabwata', listingType: 'rent', bedrooms: 3, price: 15000, currency: 'ZMW', imageUrls: ['a', 'b'], geo: { lat: 1, lng: 2 }, agentName: 'X', description: 'long' };
  const shop = { slug: 'a-shop-1a2b', name: 'A Shop', category: 'shops', categoryLabel: 'Shops and retail', tagline: 'A Shop: sells <b>things</b>', town: null, hours: 'always', chatUrl: 'https://wa.me/260970000000?text=Hi%20A%20Shop%2C%20I%20found%20you%20on%20Mesa', bookings: true, mobileMoney: false, logoUrl: 'https://elsewhere.example/x.png' };
  let asked = [], up = true, clock = 1e12; const answers = { homes: { listings: [house, { ...house, id: 'x', propertyName: 'Flat (sample)' }, { ...house, id: '../admin' }, { ...house, id: 'a-home-on-hold' }] }, biz: [{ items: [shop, { ...shop, slug: 'desk', name: 'Mesa demo desk' }, { ...shop, slug: 'bad', chatUrl: 'https://wa.me.evil.example/260970000000' }], sponsored: [shop], pages: 2 }, { items: [{ ...shop, slug: 'b-solar', name: "B's Solar", category: 'solar', chatUrl: "https://wa.me/260970000001?text=Hi%20B's%20Solar" }], pages: 2 }] };
  const realNow = Date.now; Date.now = () => clock; const realFetch = globalThis.fetch;
  globalThis.fetch = async (u, o) => { asked.push([String(u), o]); if (!up) throw new Error('down'); const url = new URL(u); if (url.pathname.includes('/image/')) return new Response('bytes', { headers: { 'Content-Type': url.pathname.endsWith('9') ? 'image/svg+xml' : 'image/webp' } }); return Response.json(url.host.startsWith('mesa') ? answers.biz[url.searchParams.get('page') - 1] : answers.homes); };
  let { real } = await fresh(); const call = (p, o = {}) => real(new Request('https://lifeinzambia.com' + p, { headers: { 'User-Agent': 'a phone', 'CF-Connecting-IP': '203.0.113.7', Referer: 'https://lifeinzambia.com/', Cookie: 'a=1' }, ...o }), new URL('https://lifeinzambia.com' + p));
  let r = await call('/api/homes'), d = await r.json(); assert.strictEqual(r.status, 200);
  assert.deepStrictEqual(d.items, [{ id: house.id, area: 'Kabwata', beds: 3, baths: 0, price: 15000, currency: 'ZMW', offer: 'rent', from: '', photos: 2 }], 'only the real home, and only the fields we show');
  const names = (await (await call('/api/businesses')).json()).items; assert.deepStrictEqual(names.map(b => b.slug), ['a-shop-1a2b', 'b-solar'], 'both pages, no demo, no wrong link, nobody twice'); assert.strictEqual(names[0].about, 'Sells b things /b'); assert.ok(!('logoUrl' in names[0]));
  assert.ok(!JSON.stringify(asked).match(/203\.0|a phone|Cookie|lifeinzambia\.com\//), 'nothing about the player goes along'); const n = asked.length; await call('/api/homes'); assert.strictEqual(asked.length, n, 'kept for five minutes');
  clock += 6 * 6e4; up = false; assert.strictEqual((await call('/api/homes')).status, 200, 'the last good answer serves for a while'); clock += 61 * 6e4; assert.strictEqual((await call('/api/homes')).status, 503, 'then it is an error, not an old list'); up = true;
  assert.strictEqual((await call('/api/homes/photo/abc/0')).headers.get('Content-Type'), 'image/webp'); for (const p of ['/api/homes/photo/abc/9', '/api/homes/photo/abc/0-huge', '/api/homes/photo/..%2fadmin/0', '/api/homes/x', '/api/businesses/toString']) assert.strictEqual((await call(p)).status, 404, p); assert.strictEqual((await call('/api/homes', { method: 'POST', body: 'x' })).status, 405);
  answers.homes = { oops: 1 }; ({ real } = await fresh()); assert.strictEqual((await call('/api/homes')).status, 503, 'a strange answer is trouble');
  Date.now = realNow;

  // ---------- the pages ----------
  const S = require('../play/engine/services/services.js').Services; let shown = null, counts = [], lists = { homes: [d.items[0]], businesses: names }; const nobody = { querySelector: () => null, querySelectorAll: () => [], parentNode: { querySelector: () => null, querySelectorAll: () => [] } };
  S.start({ sheet: (t, h, f) => { shown = { t, h, f }; }, body: () => nobody, open: t => shown && shown.t === t, picture() {}, count: w => counts.push(w) });
  globalThis.fetch = async u => { if (!lists) throw new Error('down'); return Response.json({ items: lists[u.split('/')[2]] }); };
  const again = async f => { for (const k in S._.kept) delete S._.kept[k]; await f(); return shown.h + shown.f; };
  let t = await again(S.homes); assert.match(t, /1 home from PropertyLink/); assert.match(t, /No single rooms yet/); assert.match(t, /K15,000 a month/); assert.match(t, /real and for adults/);
  const opened = () => counts.filter(c => c.endsWith('-open')).length, was = opened(); await S.homes(0); await S.businesses(0, 120); assert.strictEqual(opened(), was, 'coming back to a list is not another visit');
  lists.homes = []; t = await again(S.homes); assert.match(t, /No homes to show here yet/); assert.ok(!/class="rs"/.test(t), 'an empty list stays empty');
  t = await again(() => S.businesses(6)); assert.match(t, /A Shop/); assert.match(t, /B&#39;s Solar|B's Solar/); assert.ok(!/href="[^"]*[<>]/.test(t)); t = await again(() => S.businesses(5)); assert.match(t, /None here yet/); t = await again(() => S.businesses(0)); assert.match(t, /SMS with Zambox/); assert.match(t, /WhatsApp with Mesa/);
  lists.homes = [{ id: 'a', area: '<img src=x onerror=alert(1)>', beds: 1, price: 800, currency: 'ZMW', offer: 'rent', photos: 0 }]; t = await again(S.homes); assert.ok(!/<img src=x/.test(t)); assert.match(t, /One bedroom/); assert.ok(!/No single rooms/.test(t));
  for (const k in S._.kept) delete S._.kept[k]; assert.strictEqual(S.near(1, () => {}), 0); await new Promise(ok => setTimeout(ok, 20)); assert.strictEqual(S.near(1), 1); assert.strictEqual(S.near(5), 0); assert.strictEqual(S.near(7), 0);
  lists = null; t = await again(S.homes); assert.match(t, /can't reach PropertyLink/); t = await again(() => S.businesses(1)); assert.match(t, /can't reach Mesa/);
  for (const a of t.match(/<a [^>]*>/g)) { assert.match(a, /target="_blank" rel="noopener noreferrer"/); assert.match(a, /href="https:\/\/(propertylink|mesa)\.zambrite\.com\//); } assert.ok(counts.every(c => /^(homes|business)-[a-z]+$/.test(c)));
  globalThis.fetch = realFetch; console.log('All good: real homes and businesses only, marked as real, nothing about the player sent, and the game goes on without them.');
})().catch(e => { console.error(e); process.exit(1); });
