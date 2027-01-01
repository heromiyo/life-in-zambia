// Real renders of the 3D street, headless: jsdom + headless-gl + @napi-rs/canvas.
// Usage: xvfb-run -a node shoot.cjs <jsdom node_modules> <gl+canvas node_modules> <web dir> <out dir> [w h]
const path = require('path'), fs = require('fs');
const { JSDOM } = require(path.join(process.argv[2], 'jsdom'));
const NM = process.argv[3], WEB = process.argv[4], OUT = process.argv[5], W = +(process.argv[6] || 960), H = +(process.argv[7] || 540);
const GL = require(path.join(NM, 'gl')), { createCanvas, loadImage } = require(path.join(NM, '@napi-rs/canvas')), { PNG } = require(path.join(NM, 'pngjs'));
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://lifeinzambia.com/' });
const w = dom.window, errors = [];
Object.defineProperty(w, 'innerWidth', { value: W }); Object.defineProperty(w, 'innerHeight', { value: H }); Object.defineProperty(w, 'devicePixelRatio', { value: 1 });
w.console.error = (...a) => errors.push(a.map(x => (x && x.stack) || String(x)).join(' ')); w.addEventListener('error', e => errors.push(e.message));
const C = w.HTMLCanvasElement.prototype;
const nap = el => { const cw = el.width || 300, ch = el.height || 150; if (!el._c || el._c.width !== cw || el._c.height !== ch) el._c = createCanvas(cw, ch); return el._c; };
C.getContext = function (t) { if (t !== '2d') return null; const g = nap(this).getContext('2d'); if (!g._wrapped) { const di = g.drawImage.bind(g); g.drawImage = (img, ...r) => di(img && img._c ? img._c : (img && img.tagName === 'CANVAS' ? nap(img) : img), ...r); g._wrapped = true; } return g; };
C.toDataURL = function (type, q) { return nap(this).toDataURL(type || 'image/png', q); };
w.fetch = async f => { const b = fs.readFileSync(path.join(WEB, f)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), json: async () => JSON.parse(b), text: async () => b.toString('utf8') }; };
for (const k of ['ArrayBuffer','DataView','Float32Array','Float64Array','Int8Array','Int16Array','Int32Array','Uint8Array','Uint8ClampedArray','Uint16Array','Uint32Array']) w[k] = globalThis[k];
w.Blob = Blob; w.WebAssembly = WebAssembly; w.TextDecoder = TextDecoder; w.crypto = require('crypto').webcrypto; w.matchMedia = () => ({ matches: false });
w.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 33);
w.eval(fs.readFileSync(path.join(WEB, 'vendor/three/three.min.js'), 'utf8'));
const blobs = new Map(); let nb = 0;
w.URL.createObjectURL = b => { const u = 'blob:' + (++nb); blobs.set(u, b); return u; }; w.URL.revokeObjectURL = () => {};
w.THREE.FileLoader.prototype.load = function (url, onLoad, onP, onErr) { try { const b = fs.readFileSync(path.join(WEB, url.replace(/^https:\/\/lifeinzambia.com\//, ''))); setTimeout(() => onLoad(this.responseType === 'arraybuffer' ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.toString()), 0); } catch (e) { onErr && onErr(e); } };
w.THREE.ImageLoader.prototype.load = function (url, onLoad, onP, onErr) {
  const im = w.document.createElement('img');
  (async () => { let buf; if (blobs.has(url)) buf = Buffer.from(await blobs.get(url).arrayBuffer()); else buf = fs.readFileSync(path.join(WEB, url.replace(/^https:\/\/lifeinzambia.com\//, '')));
    const i = await loadImage(buf), c = createCanvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); im._c = c; Object.defineProperty(im, 'width', { value: i.width }); Object.defineProperty(im, 'height', { value: i.height }); onLoad && onLoad(im); })().catch(e => { errors.push('img ' + e.message); onErr && onErr(e); });
  return im;
};
const gl = GL(W, H, { preserveDrawingBuffer: true, antialias: true });
let flipY = false; const ps = gl.pixelStorei.bind(gl); gl.pixelStorei = (p, v) => { if (p === gl.UNPACK_FLIP_Y_WEBGL) flipY = !!v; return ps(p, v); };
const px = src => { const c = src._c || (src.tagName === 'CANVAS' ? nap(src) : null); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let a = new Uint8Array(d.buffer.slice(0)); return { a, w: c.width, h: c.height }; };
const ti = gl.texImage2D.bind(gl); gl.texImage2D = (...g) => { if (g.length === 6 && g[5] && typeof g[5] === 'object' && !ArrayBuffer.isView(g[5])) { const p = px(g[5]); (globalThis.TEX = globalThis.TEX || []).push(p ? p.w + 'x' + p.h : 'none:' + (g[5].tagName || typeof g[5])); if (p) { let d = p.a; if (g[3] === gl.RGB) { d = new Uint8Array(p.w * p.h * 3); for (let i = 0, j = 0; i < p.a.length; i += 4, j += 3) { d[j] = p.a[i]; d[j + 1] = p.a[i + 1]; d[j + 2] = p.a[i + 2]; } } return ti(g[0], g[1], g[2], p.w, p.h, 0, g[3], g[4], d); } } return ti(...g); };
const Orig = w.THREE.WebGLRenderer;
w.THREE.WebGLRenderer = class extends Orig { constructor(o = {}) { const cv = w.document.createElement('canvas'); cv.width = W; cv.height = H; cv.addEventListener = () => {}; gl.canvas = cv; super({ ...o, canvas: cv, context: gl }); } setPixelRatio() {} };
w.eval(['vendor/three/GLTFLoader.js', 'vendor/three/SkeletonUtils.js', 'engine/people/fit-moves.js', 'engine/people/people.js', 'engine/life/life.js', 'engine/story/story.js', 'engine/visual/visual.js', 'engine/coordination/coordination.js', 'engine/world/world.js', 'engine/analytics/analytics.js', 'engine/street/street.js'].map(f => fs.readFileSync(path.join(WEB, f), 'utf8')).join('\n;\n'));
const $ = id => w.document.getElementById(id), click = id => $(id).dispatchEvent(new w.MouseEvent('click', { bubbles: true })), wait = ms => new Promise(r => setTimeout(r, ms));
const snap = name => { const p = new Uint8Array(W * H * 4); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, p); const png = new PNG({ width: W, height: H }); for (let y = 0; y < H; y++) png.data.set(p.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); fs.writeFileSync(path.join(OUT, name + '.png'), PNG.sync.write(png)); console.log('shot', name); };
(async () => {
  await wait(6000); snap('01-title'); console.log('early errors', errors.slice(0,5)); setTimeout(() => console.log('TEX', JSON.stringify(globalThis.TEX)), 4000);
  click('b-new'); await wait(3000); if (process.env.AVS) { for (const id of process.env.AVS.split(',')) { const b = $('mk-opts').querySelector('[data-id="' + id + '"]'); if (b) { b.click(); await wait(2500); snap('02-maker-' + id); } } if (process.env.ONLY_MAKER) process.exit(0); } snap('02-maker');
  click('mk-next'); await wait(50); click('lt-go'); await wait(4000); snap('03-opening');
  click('st-next'); click('st-next'); await wait(30); click('st-next'); await wait(900); snap('04-rewind'); await wait(3500); snap('05-1961');
  for (let n = 0; n < 24; n++) { if (process.env.FAST && ![0,2,5,15,16,18].includes(n)) { if (!$('st-go')) break; click('st-go'); await wait(3600); continue; } const t = $('st-title').textContent; $('st-in').querySelectorAll('.mo')[0]?.click(); await wait(20); if ([2, 5, 15, 16].includes(n)) { await wait(1500); snap('06-ch' + n + '-' + t.replace(/\W+/g, '_').slice(0, 24)); } if (!$('st-go')) break; click('st-go'); await wait(3600); }
  await wait(5000); snap('07-countdown'); await wait(4000); snap('08-midnight');
  if ($('wish')) { $('wish').value = 'Jobs for the youth'; click('st-pic'); await wait(5000); const im = $('shot'); console.log('share sheet:', ($('s-in').textContent || '').slice(0, 120), 'foot:', $('st-foot').innerHTML.slice(0, 120)); if (im) { fs.writeFileSync(path.join(OUT, '10-share.jpg'), Buffer.from(im.src.split(',')[1], 'base64')); console.log('shot 10-share'); } click('s-x'); }
  if ($('st-live')) click('st-live'); await wait(4000); snap('09-today');
  console.log(errors.length ? 'ERRORS:\n' + [...new Set(errors)].slice(0, 15).join('\n') : 'no errors'); process.exit(0);
})();
