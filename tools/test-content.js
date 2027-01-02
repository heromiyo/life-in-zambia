#!/usr/bin/env node
// Tests for the story reader, the checker and the crowd placement. Node only, no installs: node tools/test-content.js
'use strict';
const path = require('path'), assert = require('assert');
const LIZ = require(path.join(__dirname, '../play/engine/story/story.js'));
require(path.join(__dirname, '../play/engine/visual/visual.js'));
let ok = 0; const t = (name, fn) => { fn(); ok++; console.log('ok', name); };
const places = { market: { id: 'market', spot: 1 } }, characters = { elder: { role: 'elder', look: 'm3' } }, looks = ['m3'];
const good = `title: Test\nplace: market\nyear: 2026\ntime: 23:52\ncrowd: 25 celebrating\ncast: elder, you\n\n> elder walks to you\nelder (wave): The whole of Lusaka is out tonight.\nyou: Eh!`;

t('reads a scene', () => {
  const { scene, errors } = LIZ.parseScene(good, 'x.scene');
  assert.deepStrictEqual(errors, []); assert.strictEqual(scene.lines.length, 2); assert.strictEqual(scene.lines[0].gesture, 'wave');
  assert.strictEqual(scene.lines[0].before[0].verb, 'walks'); assert.strictEqual(scene.lines[0].before[0].target, 'you'); assert.strictEqual(scene.crowd.size, 25);
});
t('a good scene passes the check', () => assert.deepStrictEqual(LIZ.checkScene(LIZ.parseScene(good, 'x').scene, { places, characters, looks }), []));
t('words that promise a crowd need a crowd', () => {
  const e = LIZ.checkScene(LIZ.parseScene(good.replace('25 celebrating', '3 quiet'), 'x').scene, { places, characters, looks });
  assert.ok(e.some(m => /promise a big crowd/.test(m)), e.join('\n'));
});
t('words that say night need a night time', () => {
  const e = LIZ.checkScene(LIZ.parseScene(good.replace('23:52', '10:00'), 'x').scene, { places, characters, looks });
  assert.ok(e.some(m => /says? it is night/.test(m)), e.join('\n'));
});
t('a speaker must be in the cast', () => {
  const e = LIZ.checkScene(LIZ.parseScene(good + '\nuncle: Hello', 'x').scene, { places, characters, looks });
  assert.ok(e.some(m => /"uncle" speaks but is not in the cast/.test(m)));
});
t('unknown place, gesture and character are explained', () => {
  const e = LIZ.checkScene(LIZ.parseScene(good.replace('market', 'moon').replace('(wave)', '(fly)').replace('cast: elder', 'cast: elder, chief'), 'x').scene, { places, characters, looks });
  assert.ok(e.some(m => /not in content\/places/.test(m)) && e.some(m => /not a gesture/.test(m)) && e.some(m => /no file content\/characters\/chief.character/.test(m)), e.join('\n'));
});
t('a bad stage direction is explained', () => assert.ok(LIZ.parseScene(good + '\n> elder flies away', 'x').errors[0].includes("don't know the stage direction")));
t('[fact N] must point to a real moment', () => {
  const sc = LIZ.parseScene(good.replace('title: Test', 'title: Test\nchapter: c1') + ' [fact 9]', 'x').scene;
  const e = LIZ.checkScene(sc, { places, characters, looks, chapters: { c1: { moments: [{}, {}] } } });
  assert.ok(e.some(m => /\[fact 9\] points to a moment/.test(m)), e.join('\n'));
});
t('file names follow the rules', () => {
  const e = LIZ.checkNames({ sceneFiles: ['1964-independence-night.scene', 'My Scene.scene'], listed: ['1964-independence-night.scene', 'gone.scene'], characterFiles: ['Ba_Mulenga.character'] });
  assert.strictEqual(e.length, 4, e.join('\n'));
});
t('characters and places read', () => {
  assert.strictEqual(LIZ.parseCharacter('name: Mr Mulenga\nlook: m3\nmade-up: yes', 'content/characters/elder.character').character.role, 'elder');
  assert.strictEqual(LIZ.parsePlaces('market: Soweto Market | spot 1\nkapiri: Kapiri | station').places.kapiri.spot, -1);
});
t('crowd never stands between the camera and the cast', () => {
  let s = 1; const rng = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const centre = { x: 0, z: 8 }, cam = { x: 0, z: -4 };
  const spots = LIZ.crowdSpots(40, { centre, side: 1, cast: [{ x: -.8, z: 8 }, { x: .8, z: 8 }], cams: [cam], rng });
  assert.ok(spots.length >= 30); assert.ok(spots.every(p => !LIZ.inWedge(p, cam, centre, 2.5)));
  assert.ok(spots.every((p, i) => spots.every((q, j) => i === j || Math.hypot(p.x - q.x, p.z - q.z) >= 1.1)));
});
t('choices read, and lines can depend on them', () => {
  const { scene, errors } = LIZ.parseScene(good + '\nchoose: Dance -> danced | Go home -> home\n@danced elder (cheer): Eh, you can dance!\n@home > elder waves', 'x');
  assert.deepStrictEqual(errors, []); const c = scene.lines[2]; assert.strictEqual(c.choose[1].tag, 'home'); assert.strictEqual(scene.lines[3].only, 'danced'); assert.strictEqual(scene.after[0].only, 'home');
  assert.deepStrictEqual(LIZ.checkScene(scene, { places, characters, looks }), []);
  const bad = LIZ.parseScene(good + '\n@flew elder: Hi', 'x').scene; assert.ok(LIZ.checkScene(bad, { places, characters, looks }).some(m => /"@flew" is not a choice/.test(m)));
  assert.ok(LIZ.parseScene(good + '\nchoose: only one', 'x').errors.length === 1);
});
// ---------- respect: nobody cheers at a loss, whatever the player taps ----------
require(path.join(__dirname, '../play/engine/coordination/coordination.js'));
const fs = require('fs'), CH = path.join(__dirname, '../play/content/chapters/');
function streetFor(file) { // a stand-in street that writes down every movement the crowd and the player are given
  const V = (x = 0, z = 0) => ({ x, y: 0, z, clone() { return V(this.x, this.z); }, add(o) { this.x += o.x; this.z += o.z; return this; }, sub(o) { this.x -= o.x; this.z -= o.z; return this; }, setLength() { return this; }, distanceTo(o) { return Math.hypot(this.x - o.x, this.z - o.z); } });
  const acts = [], person = (who, x) => ({ mesh: { visible: true, position: V(x, 0), rotation: { y: 0 } }, play: n => acts.push(who + ':' + n) });
  const sc = LIZ.parseScene(fs.readFileSync(CH + file, 'utf8'), file).scene, me = person('you', 0), cast = {}; sc.cast.forEach((r, i) => { cast[r] = r === 'you' ? me : person(r, i * 2); });
  const stage = { build: async () => {}, clear() {}, who: r => cast[r], extras: Array.from({ length: 8 }, (_, i) => person('crowd', 3 + i)), cast, centre: V(), side: 1, props: {} };
  return { sc, acts, d: LIZ.Director({ frame() {}, player: () => me, onScreen: () => true }, stage) };
}
const later = []; const ta = (name, fn) => later.push([name, fn]);
ta('standing still for the first president stays still', async () => {
  const s = streetFor('2021-a-third-handover.scene'); await s.d.play(s.sc); assert.strictEqual(s.d.moment('Stand still for the first president'), 'still');
  await new Promise(r => setTimeout(r, 2000)); assert.ok(!s.acts.some(a => /Cheering/.test(a)), s.acts.join(' '));
});
ta('nobody cheers in the 1993 scene, and other scenes still do', async () => {
  const a = streetFor('1993-the-day-the-music-stopped.scene'), b = streetFor('2012-chipolopolo-in-libreville.scene'); await a.d.play(a.sc); await b.d.play(b.sc);
  for (const m of ['Hear the news on the radio', 'Visit the graves at the stadium', 'Watch the rebuilt team in the 1994 final', 'Cheer third place in 1996']) a.d.moment(m); b.d.moment('Watch the final with the whole street');
  for (let i = 0; i < a.sc.lines.length; i++) if (!a.sc.lines[i].choose && a.sc.lines[i].gesture === 'laugh') { a.sc.lines[i].before = []; await a.d.say(i); }
  await new Promise(r => setTimeout(r, 2000)); assert.ok(!a.acts.some(x => /Cheering/.test(x)), a.acts.join(' ')); assert.ok(b.acts.some(x => x === 'crowd:Cheering'));
});
t('the checker refuses a cheer in a scene in mourning', () => {
  const e = LIZ.checkScene(LIZ.parseScene(good.replace('cast: elder, you', 'cast: elder, you\ntone: mourning') + '\n> crowd cheers', 'x').scene, { places, characters, looks });
  assert.ok(e.some(m => /nobody cheers in a scene in mourning/.test(m)) && e.some(m => /cannot have a celebrating crowd/.test(m)), e.join('\n'));
});
// things artists make for the street (content/props)
const PROP = 'name: Mbaula\nmodel: assets/props/mbaula.glb\npicture: assets/props/mbaula.webp\nheight: 0.39\nwhere: beside\nera: 1964-2026\nlicence: CC0\ncredit: Mutale';
t('a prop file is read, and every mistake in one is explained', () => {
  const { prop, errors } = LIZ.parseProp(PROP, 'content/props/mbaula.prop'); assert.deepStrictEqual(errors, []); assert.strictEqual(prop.id, 'mbaula'); assert.strictEqual(prop.height, .39);
  const bad = LIZ.parseProp('name: X\nmodel: ../secret.glb\npicture: https://x.y/z.png\nheight: 900\nwhere: sky\nlicence: mine', 'content/props/x.prop').errors.join('\n');
  for (const want of [/put your model in assets\/props/, /put the picture next to the model/, /height is in metres/, /"where:" is one of/, /add the licence/, /add who made the model/]) assert.ok(want.test(bad), want + '\n' + bad);
});
t('a scene can use an artist\'s prop only in the years it was in use', () => {
  const props = { mbaula: LIZ.parseProp(PROP.replace('1964-2026', '1990-2026'), 'content/props/mbaula.prop').prop }, sc = y => LIZ.checkScene(Object.assign(LIZ.parseScene(good.replace('cast: elder, you', 'cast: elder, you\nprops: mbaula'), 'x').scene, { year: y }), { places, characters, looks, props });
  assert.ok(!sc(2000).some(m => /mbaula/.test(m)), sc(2000).join('\n')); assert.ok(sc(1970).some(m => /in use from 1990/.test(m)));
  assert.ok(LIZ.checkScene(LIZ.parseScene(good.replace('cast: elder, you', 'cast: elder, you\nprops: spaceship'), 'x').scene, { places, characters, looks }).some(m => /make content\/props\/spaceship\.prop/.test(m)));
});
(async () => { for (const [n, f] of later) { await f(); ok++; console.log('ok', n); } console.log(`\n${ok} tests passed`); process.exit(0); })().catch(e => { console.error(e); process.exit(1); });
