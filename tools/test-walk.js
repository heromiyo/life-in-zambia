// Walks every road through every place you can walk in (content/worlds/*.world) and checks that the player hears exactly the
// words of the scene, in order, meets each speaker where they stand, and passes every stop. node tools/test-walk.js
'use strict';
const fs = require('fs'), path = require('path'), WEB = path.join(__dirname, '../play'); global.self = global; let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.error('  NO ' + m); } };
require(WEB + '/engine/story/story.js'); require(WEB + '/engine/walk/journey.js'); let roads = 0;
for (const f of fs.readdirSync(WEB + '/content/worlds')) {
  const { world, errors } = LIZ.parseWorld(fs.readFileSync(`${WEB}/content/worlds/${f}`, 'utf8'), f); for (const e of errors) ok(false, e); if (errors.length) continue; ok(fs.existsSync(`${WEB}/engine/walk/places/${world.place}.js`), `${f}: the place ${world.place} is built`);
  const { scene, errors: wrong } = LIZ.parseScene(fs.readFileSync(`${WEB}/${world.scene}`, 'utf8'), world.scene); ok(!wrong.length, `${world.scene} reads`); const before = [...new Set(scene.lines.map(l => l.only).filter(Boolean))], own = new Set(scene.lines.flatMap(l => (l.choose || []).map(o => o.tag)));
  const go = (picks, answers) => { const j = LIZ.Journey(scene, world, picks), seen = new Set(), heard = []; let s, n = 0; while ((s = j.next())) { if (++n > 200) return ok(false, `${f}: never ends`); seen.add(s.index); heard.push(s.line); ok(s.stop, `${f}: "${(s.line.text || 'a choice').slice(0, 40)}" is said somewhere`); if (s.line.who && s.line.who !== 'you') ok(s.stop.people[s.line.who], `${f}: ${s.line.who} stands at ${s.stop.name} to say "${s.line.text.slice(0, 40)}"`);
      if (s.line.choose) { if (!answers.length) { for (const o of s.line.choose) go(picks, [o.tag]); return; } j.choose(answers[0]); answers = [...answers.slice(1), ...(answers.length === 1 ? [] : [])]; if (!answers.length) answers = [s.line.choose[0].tag]; } }
    roads++; const made = new Set([...picks, ...j.picked.map(p => p.tag)]); for (const p of j.picked) for (const o of p.others) if (o !== p.tag) made.delete(o); const must = scene.lines.filter(l => !l.only || made.has(l.only)); ok(heard.length === must.length && heard.every((l, i) => l === must[i]), `${f}: the same words as the scene, none lost (${heard.length} of ${must.length})`); ok(seen.size === world.stops.length, `${f}: every stop is passed (${seen.size} of ${world.stops.length})`); };
  const olds = before.filter(t => !own.has(t)); for (let m = 0; m < 1 << Math.min(6, olds.length); m++) go(olds.filter((_, i) => m >> i & 1), []);
}
console.log(bad ? `${bad} WRONG` : `All good: ${roads} roads through the places you can walk in, with every word of the story.`); process.exit(bad ? 1 : 0);
