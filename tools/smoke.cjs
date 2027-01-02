// Headless smoke test: runs the page in jsdom with a stand-in WebGL renderer,
// then plays through the maker, lottery, a few actions and every panel.
// Usage: node smoke.cjs <path to jsdom node_modules> <web dir>
const path = require('path'), fs = require('fs');
const { JSDOM } = require(path.join(process.argv[2], 'jsdom'));
const WEB = process.argv[3];
const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').replace(/<script src="[^"]+"><\/script>/g, '');
const dom = new JSDOM(html, { runScripts: 'outside-only', pretendToBeVisual: true, url: 'https://lifeinzambia.com/' });
const w = dom.window, errors = [];
w.addEventListener('error', e => errors.push(e.message));
const ctx = new Proxy({}, { get: (t, k) => /Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : k === 'measureText' ? () => ({ width: 10 }) : k === 'createImageData' ? (a, b) => ({ data: new Uint8ClampedArray(a * b * 4) }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : typeof k === 'string' ? (t[k] ?? (() => {})) : undefined, set: (t, k, v) => (t[k] = v, true) });
w.HTMLCanvasElement.prototype.getContext = () => ctx;
w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,';
w.fetch = async f => { const b = fs.readFileSync(path.join(WEB, f)); return { ok: true, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), json: async () => JSON.parse(b), text: async () => b.toString('utf8') }; };
w.WebAssembly = WebAssembly; w.TextDecoder = TextDecoder; w.crypto = require('crypto').webcrypto; w.matchMedia = () => ({ matches: false });
w.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 16);
w.console.error = (...a) => errors.push(a.map(String).join(' '));
w.eval(fs.readFileSync(path.join(WEB, 'vendor/three/three.min.js'), 'utf8'));
w.URL.createObjectURL = () => 'blob:x'; w.URL.revokeObjectURL = () => {};
w.THREE.FileLoader.prototype.load = function (url, onLoad, onP, onErr) { try { const b = fs.readFileSync(path.join(WEB, url.replace(/^https:\/\/lifeinzambia.com\//, ''))); setTimeout(() => onLoad(this.responseType === 'arraybuffer' ? b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) : b.toString()), 0); } catch (e) { onErr && onErr(e); } };
w.THREE.ImageLoader.prototype.load = function (url, onLoad) { const im = w.document.createElement('img'); setTimeout(() => onLoad && onLoad(im), 0); return im; };
// stand-in renderer
w.THREE.WebGLRenderer = class { constructor() { this.domElement = w.document.createElement('canvas'); this.shadowMap = {}; } setPixelRatio() {} setSize() {} render(s, c) { this.n = (this.n || 0) + 1; } setRenderTarget() {} readRenderTargetPixels() {} };
// the page itself says which pieces it loads, in which order
const pieces = [...fs.readFileSync(path.join(WEB, 'index.html'), 'utf8').matchAll(/<script src="(engine\/[^"?]+)/g)].map(m => m[1]).filter(f => !/device\.js$/.test(f));
w.eval(['vendor/three/GLTFLoader.js', 'vendor/three/SkeletonUtils.js', ...pieces].map(f => fs.readFileSync(path.join(WEB, f), 'utf8')).join('\n;\n'));
const $ = id => w.document.getElementById(id), click = id => $(id).dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  await wait(2500);
  console.log('load message:', JSON.stringify($('loadmsg').textContent));
  click('b-new'); await wait(1500); console.log('maker shown', !$('maker').hidden, 'avatars', $('mk-opts').querySelectorAll('[data-id]').length);
  $('mk-opts').querySelectorAll('[data-id]')[5].click(); await wait(800);
  click('mk-next'); await wait(50); console.log('lottery:', $('lt-card').textContent.replace(/\s+/g,' ').slice(0,400));
  click('lt-go'); await wait(100); console.log('homes', [...$('lt-card').querySelectorAll('.hm')].map(b => (b.disabled ? 'x ' : '') + b.textContent.slice(0, 70)).join(' / ')); const hb = [...$('lt-card').querySelectorAll('.hm:not([disabled])')]; hb[0].click(); click('lt-go'); await wait(100); console.log('yin', !$('yin').hidden, $('yi-cash').textContent, $('yi-home').textContent, $('yi-skill').textContent); click('yi-go'); await wait(1500); console.log('story:', $('st-title').textContent, '|', $('st-in').textContent.slice(0, 80));
  // a scene: tap Next until its last line, then return the label of the button that ends it
  const scene = async () => { for (let i = 0; i < 60; i++) { const ch = $('st-foot').querySelector('[data-tag]'); if (ch) { ch.click(); await wait(300); continue; } const b = $('st-next'); if (b && !b.disabled && b.textContent === 'Next') b.click(); else if (b && !b.disabled) return b.textContent; await wait(300); } return 'stuck'; };
  console.log('opening lines end with:', await scene(), '|', [...$('st-in').querySelectorAll('.say b')].map(b => b.textContent).join(', ')); click('st-next'); await wait(2600);
  // the whole road: chapters, everyday moments and choices, until the ending asks for a wish
  const seen = new Set(); for (const end = Date.now() + 100000; !$('wish') && Date.now() < end;) {
    const t = $('st-title').textContent; if (t && !seen.has(t)) { seen.add(t); console.log('part', t, '| sources', $('st-in').querySelectorAll('.src a, .said-src a').length); }
    const ch = $('st-foot').querySelector('[data-tag]'), mo = $('st-in').querySelector('.mo:not(.done)'), go = $('st-go') || $('st-next'); if (ch) ch.click(); else if (mo && !mo.dataset.tried) { mo.dataset.tried = 1; mo.click(); } else if (go && !go.disabled) go.click(); await wait(120);
  }
  console.log('ending:', $('st-title').textContent, '| parts', seen.size);
  $('wish').value = 'Jobs for the youth'; click('st-pic'); await wait(2500); console.log('picture:', $('s-in').querySelector('img') ? 'made' : $('s-in').textContent.slice(0, 60)); click('s-x');
  click('st-live'); await wait(50); console.log('hud shown', !$('hud').hidden, '|', $('c-time').textContent, '|', $('w-cash').textContent, '|', $('h-name').textContent);
  const acts = () => [...$('acts').querySelectorAll('.act')].map(b => b.textContent.trim().slice(0, 40));
  console.log('home actions', acts().length);
  click('d-map'); await wait(20); console.log('map sheet', $('s-title').textContent); 
  $('minimap').dispatchEvent(new w.MouseEvent('click', { clientX: 0, clientY: 0 }));
  // go to the market by minibus via openTrip path: click map at the market
  click('s-x'); click('d-phone'); await wait(20); console.log('phone apps', $('s-in').querySelectorAll('.ph-app').length); $('s-in').querySelector('[data-app="0"]').click(); await wait(20); console.log('jobs app rows', $('s-in').querySelectorAll('[data-j]').length, 'back shown', !$('s-back').hidden); click('s-back'); await wait(10); $('s-in').querySelector('[data-app="1"]').click(); await wait(10); console.log('wallet', $('s-in').textContent.slice(0, 40)); click('s-x');
  click('d-news'); await wait(20); console.log('news sources', $('s-in').querySelectorAll('.src a').length); click('s-x');
  click('d-menu'); await wait(20); click('s-x');
  click('d-photo'); await wait(300); console.log('photo sheet', $('s-in').querySelector('img') ? 'image made' : $('s-in').textContent.slice(0, 80));
  click('s-x');
  // play a little: eat, work at the market
  [...$('acts').querySelectorAll('.act')][0].click(); await wait(20);
  console.log('after eat', $('c-time').textContent, $('needs').textContent.replace(/\s+/g, ' '));
  // ride a minibus to the market, take a job, work
  click('d-map'); await wait(20); const mm = $('minimap'); mm.getBoundingClientRect = () => ({ left: 0, top: 0, width: 760, height: 400 });
  mm.dispatchEvent(new w.MouseEvent('click', { clientX: 380 + (-104 + 12) * 2.2, clientY: 200 + 64 * 2.2 }));
  await wait(20); console.log('trip sheet', $('s-title').textContent, [...$('s-in').querySelectorAll('[data-m]')].map(b => b.textContent).join(' | '));
  click('t-go'); await wait(3000); console.log('at', $('h-name').textContent, $('c-time').textContent, $('w-cash').textContent);
  const find = t => [...$('acts').querySelectorAll('.act')].find(b => b.textContent.includes(t));
  find('Ask for a job')?.click(); await wait(20); find('Work a shift')?.click(); await wait(20);
  console.log('after work', $('w-cash').textContent, $('c-time').textContent, 'event open', !$('sheet').hidden ? $('s-title').textContent : 'no');
  console.log('saved', !!w.localStorage.getItem('liz.save.v2'));
  if (!$('sheet').hidden) click('s-x');
  console.log('gift dot', $('d-gift').classList.contains('dot')); click('d-gift'); await wait(50); click('s-in'); const tb = $('s-in').querySelector('[data-t="today"]'); tb.click(); await wait(50);
  console.log('hustle:', $('s-in').textContent.replace(/\s+/g, ' ').slice(0, 300)); const c0 = $('w-cash').textContent; $('hu-ci').click(); await wait(50); $('s-in').querySelector('[data-t="wish"]').click(); await wait(50); console.log('wishes:', $('s-in').textContent.replace(/\s+/g, ' ').slice(0, 260)); console.log('check-in', c0, '->', $('w-cash').textContent, '| ci again button', !!$('hu-ci'));
  if (!$('sheet').hidden) click('s-x');
  const sd = [...$('acts').querySelectorAll('.act')].find(b => /Mr Mulenga/.test(b.textContent)); console.log('story of day action:', sd ? sd.textContent.trim().slice(0, 80) : 'not here (not at the market)');
  if (sd) { sd.click(); await wait(50); console.log('story sheet:', $('s-title').textContent, '| sources', $('s-in').querySelectorAll('.src a').length); const c1 = $('w-cash').textContent; click('sd-ok'); await wait(50); const sd2 = [...$('acts').querySelectorAll('.act')].find(b => /Mr Mulenga/.test(b.textContent)); console.log('after story', c1, '->', $('w-cash').textContent, '|', sd2 && sd2.textContent.trim().slice(0, 60)); }
  console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
  process.exit(errors.length ? 1 : 0);
})();
