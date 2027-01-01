// Measures what a phone downloads: every request up to the title screen, then through to the first story scene.
// Prints each file with its raw size and its size after gzip (level 6) and brotli (quality 4, what a CDN does on the fly,
// and quality 11, the best precompressed), and marks which files a CDN like Cloudflare would not compress by content type.
// Usage: node measure-load.cjs <puppeteer node_modules> <web dir> <out dir> [label]
// It runs its own local server on a free port (PORT=... to pick one) so it does not clash with browser.cjs. Nothing leaves this machine.
const path = require('path'), http = require('http'), fs = require('fs'), zlib = require('zlib');
const NM = process.argv[2], WEB = path.resolve(process.argv[3]), OUT = process.argv[4], LABEL = process.argv[5] || 'run';
const chromium = require(path.join(NM, '@sparticuz/chromium')), puppeteer = require(path.join(NM, 'puppeteer-core'));
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.wasm': 'application/wasm', '.bin': 'application/octet-stream', '.glb': 'model/gltf-binary', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.scene': 'text/plain; charset=utf-8', '.character': 'text/plain; charset=utf-8', '.css': 'text/css' };
// Cloudflare compresses text-like types only; images, fonts in woff2, .glb and application/octet-stream go as they are.
const cdnCompresses = t => /^(text\/|application\/(javascript|json|wasm|manifest\+json|xml)|image\/svg)/.test(t);
const srv = http.createServer((q, r) => { const f = path.join(WEB, decodeURIComponent(q.url.split('?')[0]).replace(/^\/$/, '/index.html')); if (!f.startsWith(WEB) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(+process.env.PORT || 0, '127.0.0.1');
let ORIGIN = '';
const sizes = f => { const b = fs.readFileSync(f); return { raw: b.length, gz: zlib.gzipSync(b, { level: 6 }).length, br4: zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }).length, br11: zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } }).length }; };
const sl = ms => new Promise(r => setTimeout(r, ms));
function table(name, reqs) {
  const rows = [], tot = { raw: 0, gz: 0, br4: 0, br11: 0, wire: 0 }, ext = [];
  for (const u of reqs) {
    if (u.startsWith('blob:') || u.startsWith('data:')) continue; if (!u.startsWith(ORIGIN)) { ext.push(u); continue; }
    const rel = decodeURIComponent(u.slice(ORIGIN.length).split('?')[0]) || 'index.html', f = path.join(WEB, rel);
    if (!fs.existsSync(f)) { rows.push([rel, 'missing']); continue; }
    const s = sizes(f), t = types[path.extname(f)] || 'application/octet-stream', cdn = cdnCompresses(t), wire = cdn ? s.br4 : s.raw;
    rows.push([rel, s.raw, s.gz, s.br4, s.br11, cdn ? 'yes' : 'no', wire]); for (const k of ['raw', 'gz', 'br4', 'br11']) tot[k] += s[k]; tot.wire += wire;
  }
  rows.sort((a, b) => (b[1] || 0) - (a[1] || 0));
  const kb = n => typeof n === 'number' ? (n / 1024).toFixed(1) : n;
  let out = `\n== ${name}: ${rows.length} local files ==\nfile | raw KB | gzip KB | br4 KB | br11 KB | CDN compresses | on the wire KB\n`;
  for (const r of rows) out += r.map((v, i) => i ? kb(v) : v).join(' | ') + '\n';
  out += `TOTAL | ${kb(tot.raw)} | ${kb(tot.gz)} | ${kb(tot.br4)} | ${kb(tot.br11)} | | ${kb(tot.wire)}\n`;
  if (ext.length) out += 'other sites asked for: ' + [...new Set(ext)].join(' , ') + '\n';
  return { out, tot };
}
(async () => {
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true, protocolTimeout: 120000 });
  const p = await b.newPage(); await p.setViewport({ width: 360, height: 800, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  // same crowd and same choices every run, so before/after screenshots can be compared
  // LIGHT=1 measures with the game's light graphics preference on (what low-end phones will get by default)
  await p.evaluateOnNewDocument(light => { try { localStorage.clear(); if (light) localStorage.setItem('liz.pref.v1', JSON.stringify({ light: true })); } catch (e) {} let s = 12345; Math.random = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648); }, !!process.env.LIGHT);
  const reqs = [], errs = []; let phase = reqs;
  p.on('request', q => phase.push(q.url())); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  ORIGIN = `http://127.0.0.1:${srv.address().port}/`;
  await p.goto(ORIGIN, { waitUntil: 'load' });
  await p.waitForFunction(() => document.getElementById('loadmsg') && document.getElementById('loadmsg').textContent === '', { timeout: 90000, polling: 250 }).catch(() => {});
  await sl(9000); await p.screenshot({ path: `${OUT}/${LABEL}-title.png` });
  const title = [...new Set(reqs)];
  const later = []; phase = later;
  const tap = async sel => { await p.evaluate(q => document.querySelector(q).click(), sel); };
  await tap('#b-new'); await sl(4000); await tap('#mk-next'); await sl(1200); await tap('#lt-go'); await sl(600); await tap('#lt-go'); await sl(800); await tap('#yi-go');
  await p.waitForFunction(() => { const s = document.getElementById('story'); return s && !s.hidden; }, { timeout: 60000, polling: 250 }).catch(() => console.log('story did not show'));
  await sl(6000); await p.screenshot({ path: `${OUT}/${LABEL}-scene1.png` });
  const scene = [...new Set([...title, ...later])];
  const a = table('up to the title screen', title), c = table('up to the first story scene (cumulative)', scene);
  const txt = a.out + c.out + `\nerrors: ${errs.length ? errs.slice(0, 5).join(' | ') : 'none'}\n`;
  console.log(txt); fs.writeFileSync(`${OUT}/${LABEL}-sizes.txt`, txt);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
