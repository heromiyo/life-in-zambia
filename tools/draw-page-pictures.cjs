// Draws the picture at the top of each chapter's plain page, with the game's own drawing code.
// What is in each picture is the "art" part of tools/pages/chapter-pages.json.
// Usage: node tools/draw-page-pictures.cjs <node_modules folder that holds @napi-rs/canvas> [slug]
const fs = require('fs'), path = require('path');
const { createCanvas } = require(path.join(path.resolve(process.argv[2]), '@napi-rs/canvas'));
const P = require('../play/engine/pictures/pictures.js').Pictures, OUT = path.join(__dirname, '../play/history/pictures');
const words = JSON.parse(fs.readFileSync(path.join(__dirname, 'pages/chapter-pages.json'), 'utf8')), only = process.argv[3];
fs.mkdirSync(OUT, { recursive: true });
let bytes = 0;
for (const p of words.pages) {
  if (only && p.slug !== only) continue;
  const a = p.art, W = 1200, H = 630, year = +p.slug.slice(0, 4), looks = a.people.split(' '), n = looks.length, c = createCanvas(W, H), g = c.getContext('2d');
  const people = looks.map((look, i) => a.queue
    ? { look: look === 'elder' ? 'v2' : look, elder: look === 'elder', x: -2.9 + i * 1.15, d: 0, pose: i === 1 ? 'talk' : 'idle', face: 1, talk: false }
    : { look: look === 'elder' ? 'v2' : look, elder: look === 'elder', x: (i - (n - 1) / 2) * 1.45, d: i % 2 ? .9 : -.3, pose: a.pose || (i === 0 ? 'talk' : 'idle'), face: i < n / 2 ? 1 : -1, talk: !a.pose && i === 0, holds: a.holds && i % 2 ? a.holds : null });
  // outdoors, a strip of extra sky on top keeps roofs, signs and the flag inside this wide shape
  const sky = a.place === 'homeroom' ? 0 : 76, h = H - sky;
  const draw = () => { g.save(); g.translate(0, sky); P.picture(g, { w: W, h, vw: W, vh: h, t: 1.3, age: 9, place: a.place, year, hour: a.hour, flag: a.flag != null ? a.flag : null, drums: a.drums != null ? a.drums : null, radio: a.radio, cheer: a.cheer, feel: a.feel || 'glad', span: 7, people }); g.restore(); };
  draw(); if (sky) { const [r, gr, b] = g.getImageData(260, sky + 1, 1, 1).data; g.clearRect(0, 0, W, H); g.fillStyle = `rgb(${r},${gr},${b})`; g.fillRect(0, 0, W, sky + 2); draw(); }
  const s = createCanvas(480, 252), sg = s.getContext('2d'); sg.imageSmoothingQuality = 'high'; sg.drawImage(c, 0, 0, 480, 252);
  for (const [cv, f, q] of [[c, `${p.slug}.jpg`, 76], [s, `${p.slug}-small.jpg`, 70]]) { const b = cv.toBuffer('image/jpeg', q); bytes += b.length; fs.writeFileSync(path.join(OUT, f), b); }
}
console.log(`Drawn. ${Math.round(bytes / 1024)} KB in all.`);
