// Plays the road through history thousands of times without a browser, and fails on any loop or dead end:
//   - the years only move forward, on the short road and on the full one
//   - no chapter and no everyday moment is lived twice in one life
//   - every scene reaches its end whatever the player chooses, now or in earlier chapters
//   - no everyday moment happens outside its own years
// Usage: node tools/test-story-road.js [lives]
'use strict';
const fs = require('fs'), path = require('path'), C = path.join(__dirname, '../play/content');
const LIZ = require('../play/engine/story/story.js'), read = f => fs.readFileSync(path.join(C, f), 'utf8');
const names = f => read(f).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
const chapters = JSON.parse(read('history/history-chapters.json')).chapters;
const byId = Object.fromEntries(names('chapters/chapters.txt').map(f => LIZ.parseScene(read('chapters/' + f), f).scene).map(s => [s.chapter, s]));
const everyday = names('everyday/everyday.txt').map(f => LIZ.parseScene(read('everyday/' + f), f).scene);
const street = fs.readFileSync(path.join(__dirname, '../play/engine/street/street.js'), 'utf8');
const quickIds = /const QUICK = \[([^\]]+)\]/.exec(street)[1].match(/\w+/g), quick = quickIds.map(id => chapters.findIndex(c => c.id === id));
const fail = m => { console.error('ROAD FAILED: ' + m); process.exit(1); };
if (quick.includes(-1)) fail('the short road names a chapter that does not exist');
let seed = 1964; const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// Walk a scene the way the story panel does: the next line that fits, until there is none.
function playScene(sc, chosen) {
  let k = -1, steps = 0, shown = 0;
  for (;;) {
    if (++steps > sc.lines.length + 1) fail(`${sc.file} never ends`);
    k++; while (k < sc.lines.length && sc.lines[k].only && !chosen.has(sc.lines[k].only)) k++;
    const l = sc.lines[k]; if (!l) break;
    if (l.choose) { for (const o of l.choose) chosen.delete(o.tag); chosen.add(l.choose[rng() * l.choose.length | 0].tag); } else shown++;
  }
  if (!shown) fail(`${sc.file} shows no words`);
}
const lives = +process.argv[2] || 2000, used = new Set(); let moments = 0;
for (let n = 0; n < lives; n++) {
  const route = n % 2 ? chapters.map((c, i) => i) : quick, chosen = new Set(), seen = [], lived = new Set(); let year = 0;
  playScene(byId.opening, chosen);
  route.forEach((ci, r) => {
    const c = chapters[ci]; if (c.year < year) fail(`${c.id} (${c.year}) comes after ${year}`); if (lived.has(ci)) fail(`${c.id} plays twice`); lived.add(ci); year = c.year;
    if (byId[c.id]) playScene(byId[c.id], chosen); if (!c.moments.length) fail(`${c.id} has nothing to live, so Next never opens`);
    const to = chapters[route[r + 1]]; if (!to) return;
    for (let left = to.year - c.year >= 10 ? 2 : 1; left > 0; left--) {
      const p = LIZ.pickEveryday(everyday, { from: c.year, to: Math.max(c.year, to.year - 1), after: year, seen, rng }); if (!p) break; if (p.year <= year) fail(`${p.scene.file} (${p.year}) does not come after ${year}`);
      if (seen.includes(p.scene.file)) fail(`${p.scene.file} happens twice`);
      if (p.year < year || p.year > to.year) fail(`${p.scene.file} moves time from ${year} to ${p.year}, before ${to.year}`);
      if (p.year < p.scene.years[0] || p.year > p.scene.years[1]) fail(`${p.scene.file} happens in ${p.year}, outside its years`);
      seen.push(p.scene.file); used.add(p.scene.file); year = p.year; playScene(p.scene, chosen); moments++;
    }
  });
  if (lived.size !== route.length) fail('a life ended before midnight');
}
const never = everyday.filter(s => !used.has(s.file)); if (never.length) fail('never happens in any life: ' + never.map(s => s.file).join(', '));
console.log(`ROAD OK: ${lives} lives from ${chapters[quick[0]].year} to midnight, ${moments} everyday moments, no loop, no repeat, no dead end`);
