// Checks offline play: first visit online (title, then the first story scene), then the phone goes offline,
// the page reloads, and the title and the first story scene must still work. Prints requests that failed.
// Usage: node offline-check.cjs <puppeteer node_modules> <web dir> <out dir>
// The page is opened with ?offline because device.js skips the service worker on localhost otherwise.
const path = require('path'), http = require('http'), fs = require('fs');
const [NM, WEB0, OUT] = process.argv.slice(2), WEB = path.resolve(WEB0);
const chromium = require(path.join(NM, '@sparticuz/chromium')), puppeteer = require(path.join(NM, 'puppeteer-core'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.scene': 'text/plain; charset=utf-8', '.character': 'text/plain; charset=utf-8' };
let served = 0, down = false, tried = 0;
// When down, the server drops every connection: the page and the service worker both see no network.
const srv = http.createServer((q, r) => { if (down) { tried++; return r.destroy(); } const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); if (!f.startsWith(WEB) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } served++; r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(0, '127.0.0.1');
const sl = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true, protocolTimeout: 120000 });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const errs = [], failed = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('requestfailed', q => failed.push(q.url().replace(/^http:\/\/127\.0\.0\.1:\d+/, '') + ' ' + (q.failure() || {}).errorText));
  const url = `http://127.0.0.1:${srv.address().port}/?offline`, tap = sel => p.evaluate(q => document.querySelector(q).click(), sel);
  const toStory = async tag => {
    await p.waitForFunction(() => document.getElementById('loadmsg') && document.getElementById('loadmsg').textContent === '', { timeout: 60000, polling: 250 }).catch(() => console.log(tag, 'title did not finish loading'));
    console.log(tag, 'title load message:', JSON.stringify(await p.evaluate(() => document.getElementById('loadmsg').textContent)));
    await sl(3000); await p.screenshot({ path: `${OUT}/offline-${tag}-title.png` });
    await tap('#b-new'); await sl(3000); await tap('#mk-next'); await sl(1000); await tap('#lt-go'); await sl(500); await tap('#lt-go'); await sl(700); await tap('#yi-go');
    const ok = await p.waitForFunction(() => { const s = document.getElementById('story'); return s && !s.hidden && document.getElementById('st-next'); }, { timeout: 60000, polling: 250 }).then(() => true, () => false);
    await sl(4000); await p.screenshot({ path: `${OUT}/offline-${tag}-scene1.png` });
    console.log(tag, 'first story scene shown:', ok, '| line:', JSON.stringify(await p.evaluate(() => (document.querySelector('#st-in .say') || {}).textContent || '')));
  };
  await p.goto(url, { waitUntil: 'load' });
  await toStory('online');
  console.log('service worker controls the page:', await p.evaluate(() => !!navigator.serviceWorker.controller));
  await sl(8000); // the page hands its early files to the worker 5 s after load
  console.log('files in the offline cache:', await p.evaluate(async () => { const n = []; for (const k of await caches.keys()) n.push(k + ' ' + (await (await caches.open(k)).keys()).length); return n.join(', '); }));
  await p.setOfflineMode(true); down = true; served = 0; failed.length = 0; errs.length = 0;
  await p.reload({ waitUntil: 'load' });
  await toStory('offline');
  console.log('requests the game tried while offline (dropped):', tried, '| failed in the page:', failed.length ? failed.slice(0, 12).join(' | ') : 'none');
  console.log(errs.length ? 'errors: ' + errs.slice(0, 5).join(' | ') : 'no errors');
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
