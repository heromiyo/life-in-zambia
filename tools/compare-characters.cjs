// Renders every character from two folders side by side (same pose, light and camera) so a slimmer
// version can be checked against the original by eye: a full-body shot and a close-up of the face.
// Usage: node compare-characters.cjs <puppeteer node_modules> <web dir> <folder A> <folder B> <out png>
//   <web dir> gives vendor/three (GLTFLoader.js carries the meshopt decoder). Folders hold *.glb and moves/*.glb. Nothing leaves this machine.
const path = require('path'), http = require('http'), fs = require('fs');
const [NM, WEB, A, B, OUT] = process.argv.slice(2);
const chromium = require(path.join(NM, '@sparticuz/chromium')), puppeteer = require(path.join(NM, 'puppeteer-core'));
const page = `<!doctype html><body style="margin:0;background:#222"><canvas id=c></canvas>
<script src="/web/vendor/three/three.min.js"></script><script src="/web/vendor/three/GLTFLoader.js"></script>
<script src="/web/vendor/three/SkeletonUtils.js"></script>
<script>
const ids = ['m1','m2','m3','m4','m5','m6','f1','f2','f3','f4','v1','v2'], W = 150, H = 300;
const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(1); r.setSize(W * ids.length, H * 4); r.setScissorTest(true); r.outputEncoding = THREE.sRGBEncoding;
const L = new THREE.GLTFLoader(); if (typeof MeshoptDecoder !== 'undefined') L.setMeshoptDecoder(MeshoptDecoder);
const get = u => new Promise((ok, no) => L.load(u, ok, undefined, no));
window.run = async () => {
  for (const [row, dir] of [[0, '/a/'], [2, '/b/']]) for (const [i, id] of ids.entries()) {
    const s = new THREE.Scene(); s.background = new THREE.Color(0x30343a);
    s.add(new THREE.HemisphereLight(0xffffff, 0x445566, 0.9)); const d = new THREE.DirectionalLight(0xffffff, 0.9); d.position.set(1, 2, 3); s.add(d);
    const gl = await get(dir + id + '.glb'), body = THREE.SkeletonUtils.clone(gl.scene);
    body.traverse(o => { if (o.isMesh) { o.frustumCulled = false; if (o.material.map) o.material.map.encoding = THREE.LinearEncoding; o.material.metalness = 0; o.material.roughness = .85; } });
    const g = id[0] === 'f' || id === 'v1' ? 'women' : 'men', mv = await get(dir + 'moves/' + g + '-idle.glb');
    const mix = new THREE.AnimationMixer(body); mix.clipAction(mv.animations[0]).play(); mix.update(0.5);
    s.add(body); body.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(body), h = box.max.y - box.min.y;
    const cam = new THREE.PerspectiveCamera(30, W / H, 0.01, 50);
    cam.position.set(0, box.min.y + h * .55, h * 2.2); cam.lookAt(0, box.min.y + h * .5, 0);
    r.setViewport(i * W, (3 - row) * H, W, H); r.setScissor(i * W, (3 - row) * H, W, H); r.render(s, cam);
    const face = new THREE.PerspectiveCamera(30, W / H, 0.01, 50); face.position.set(0, box.min.y + h * .9, h * .45); face.lookAt(0, box.min.y + h * .88, 0);
    r.setViewport(i * W, (2 - row) * H, W, H); r.setScissor(i * W, (2 - row) * H, W, H); r.render(s, face);
  }
  return 'ok';
};
</script>`;
const srv = http.createServer((q, res) => {
  const u = decodeURIComponent(q.url.split('?')[0]);
  if (u === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(page); }
  const f = u.startsWith('/web/') ? path.join(WEB, u.slice(5)) : u.startsWith('/a/') ? path.join(A, u.slice(3)) : u.startsWith('/b/') ? path.join(B, u.slice(3)) : '';
  if (!f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(0, '127.0.0.1');
(async () => {
  const b = await puppeteer.launch({ executablePath: await chromium.executablePath(), args: [...chromium.args, '--no-proxy-server'], headless: 'shell', pipe: true, protocolTimeout: 180000 });
  const p = await b.newPage(); await p.setViewport({ width: 1800, height: 1200 }); p.on('pageerror', e => console.log('page error', e.message));
  await p.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'load' });
  console.log(await p.evaluate(() => window.run()));
  const c = await p.$('#c'); await c.screenshot({ path: OUT }); console.log('top two rows: folder A, bottom two rows: folder B ->', OUT);
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
