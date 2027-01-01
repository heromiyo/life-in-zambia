// Draws the home-screen icons for manifest.webmanifest with the game's own font and flag colours.
// Writes play/assets/icons/icon-192.png, icon-512.png and icon-maskable-512.png (content kept inside the safe circle).
// Usage: node make-icons.cjs <puppeteer node_modules> <play dir>. Nothing leaves this machine.
const path = require('path'), http = require('http'), fs = require('fs');
const [NM, PLAY] = process.argv.slice(2), OUT = path.join(PLAY, 'assets/icons');
const chromium = require(path.join(NM, '@sparticuz/chromium')), puppeteer = require(path.join(NM, 'puppeteer-core'));
const page = (size, pad) => `<!doctype html><style>
@font-face{font-family:Rowdies;font-weight:700;src:url(/assets/fonts/rowdies-700-latin.woff2) format('woff2')}
html,body{margin:0;width:${size}px;height:${size}px;background:#0d1410;overflow:hidden}
.w{position:absolute;inset:${pad}px;display:grid;place-content:center;justify-items:center;gap:${size * .04}px}
.t{font:700 ${size * (pad ? .30 : .38)}px/1 Rowdies,sans-serif;color:#f3f6ef;text-shadow:0 ${size * .02}px 0 #06331a;letter-spacing:-.02em}
.t span{color:#ef7d00}.f{display:flex;width:${size * (pad ? .46 : .6)}px;height:${size * .055}px;border-radius:${size * .03}px;overflow:hidden}.f i{flex:1}
</style><div class=w><div class=t>Li<span>Z</span></div><div class=f><i style="background:#198a00"></i><i style="background:#de2010"></i><i style="background:#000"></i><i style="background:#ef7d00"></i></div></div>`;
const srv = http.createServer((q, r) => {
  const u = decodeURIComponent(q.url.split('?')[0]), m = /^\/icon\/(\d+)\/(\d+)$/.exec(u);
  if (m) { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(page(+m[1], +m[2])); }
  const f = path.join(PLAY, u); if (!f.startsWith(path.resolve(PLAY)) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': 'font/woff2' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true });
  for (const [name, size, pad] of [['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['icon-maskable-512.png', 512, 80]]) {
    const p = await b.newPage(); await p.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    await p.goto(`http://127.0.0.1:${srv.address().port}/icon/${size}/${pad}`, { waitUntil: 'load' }); await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: path.join(OUT, name) }); await p.close(); console.log(name, fs.statSync(path.join(OUT, name)).size, 'bytes');
  }
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
