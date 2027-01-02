// Release step for offline play: sets VERSION in play/service-worker.js to a short hash of every file the game
// serves, so players' phones drop old copies and fetch what changed. Same files, same VERSION: run it as often
// as you like. Contributors do not need it while working; run it before publishing.
// Usage: node stamp-service-worker.cjs <play dir>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const PLAY = path.resolve(process.argv[2] || path.join(__dirname, '../play')), SW = path.join(PLAY, 'service-worker.js');
// first, all the story's text files in one (the game reads content/all.json, so a phone asks once instead of sixty times)
const all = {}, texts = d => fs.readdirSync(path.join(PLAY, d), { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)
  .forEach(e => { const f = d + '/' + e.name; if (e.isDirectory()) texts(f); else if (/\.(txt|scene|character|prop)$/.test(f) && !f.startsWith('content/lessons/')) all[f] = fs.readFileSync(path.join(PLAY, f), 'utf8'); });
texts('content'); fs.writeFileSync(path.join(PLAY, 'content/all.json'), JSON.stringify(all));
const h = crypto.createHash('sha256'), walk = d => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : 1)
  .forEach(e => { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (f !== SW) { h.update(path.relative(PLAY, f)); h.update(fs.readFileSync(f)); } });
walk(PLAY);
const v = h.digest('hex').slice(0, 12), src = fs.readFileSync(SW, 'utf8'), out = src.replace(/^const VERSION = '[^']*';/m, `const VERSION = '${v}';`);
if (out === src && !src.includes(`'${v}'`)) { console.error('VERSION line not found in', SW); process.exit(1); }
fs.writeFileSync(SW, out); console.log('service-worker.js VERSION =', v);
