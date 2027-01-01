#!/usr/bin/env node
// Checks the packs in play/packs and writes the list the game reads (play/packs/packs.json). No installs needed.
//   node tools/check-packs.js                 check every pack
//   node tools/check-packs.js my-pack         check one pack
//   node tools/check-packs.js --write         check every pack, then write the list (do this after adding or merging a pack)
//   node tools/check-packs.js --strict        also fail if the list is out of date (GitHub runs this on main)
// It prints each problem in plain English with how to fix it, and exits with 1 if anything must be fixed.
'use strict';
const fs = require('fs'), path = require('path');
const PLAY = path.join(__dirname, '..', 'play'), DIR = path.join(PLAY, 'packs'), C = path.join(PLAY, 'content');
const LIZ = require(path.join(PLAY, 'engine/packs/check.js')), P = LIZ.Packs, read = f => fs.readFileSync(f, 'utf8');

// What the game already has, so a pack can use it and can't take its name.
function game() {
  const looks = Object.keys(JSON.parse(read(path.join(PLAY, 'assets/characters/looks.json'))).avatars), { places } = LIZ.parsePlaces(read(path.join(C, 'places/places.txt')));
  const characters = Object.fromEntries(fs.readdirSync(path.join(C, 'characters')).filter(f => f.endsWith('.character')).map(f => { const { character } = LIZ.parseCharacter(read(path.join(C, 'characters', f)), f); return [character.role, character]; }));
  const PD = path.join(C, 'props'), props = Object.fromEntries((fs.existsSync(PD) ? fs.readdirSync(PD) : []).filter(f => f.endsWith('.prop')).map(f => { const { prop } = LIZ.parseProp(read(path.join(PD, f)), f); return [prop.id, prop]; }));
  const scenes = ['chapters', 'everyday'].flatMap(d => fs.readdirSync(path.join(C, d)).filter(f => f.endsWith('.scene')).map(f => LIZ.parseScene(read(path.join(C, d, f)), f).scene));
  return { looks, places, characters, props, tags: scenes.flatMap(s => s.lines.filter(l => l.choose).flatMap(l => l.choose.map(o => o.tag))), ids: [...looks, ...Object.keys(places), ...Object.keys(characters), ...Object.keys(LIZ.PROPS), ...Object.keys(props)] };
}
// A pack folder as { id, files }. Words as text, everything else as bytes. Folders, links and hidden files are refused, not opened.
function open(dir) {
  const id = path.basename(dir), files = {}, odd = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { if (!e.isFile()) { odd.push(`${id}/${e.name}: a pack is one folder of ordinary files, with no folders or shortcuts inside it.`); continue; } const b = fs.readFileSync(path.join(dir, e.name)); files[e.name] = P.TEXT_FILES.includes(e.name) ? b.toString('utf8') : new Uint8Array(b); }
  return { id, files, odd };
}
// The same safety, sources and politics rules the public story server uses, so there is one set of rules.
async function rules() { const s = await import('../server/stories/checks.js'), { STORY_DEFAULTS } = await import('../server/stories/settings.js'); return { s, settings: STORY_DEFAULTS }; }
function checkRules({ s, settings }, { id, files, pack }) {
  const errors = [], people = [], f = `${id}/story.scene`, story = pack && pack.kind === 'story' && files['story.scene'];
  const scene = story ? LIZ.parseScene(files['story.scene'], f).scene : { title: pack ? pack.name || '' : '', lines: [] }, all = P.TEXT_FILES.filter(n => files[n] && n !== 'sources.txt').map(n => files[n]).join('\n');
  const who = pack && pack.kind === 'character' ? [{ role: id, text: all, character: { name: pack.name || '' } }] : [];
  const safe = s.checkSafety(scene, all, who, [], settings); errors.push(...safe.rejects.map(r => `${id}: ${r.replace('The story', 'The pack')}`));
  for (const m of safe.flags) { const q = /^Line (\d+) may put words in (.+?)'s mouth/.exec(m), line = q && scene.lines.find(l => l.at.endsWith(`line ${q[1]}`)); if (line && line.fact == null) errors.push(`${f}, line ${q[1]}: this puts words in ${q[2]}'s mouth. Real people only appear through facts with sources. Say what happened, end the line with [fact N], and let your made-up people do the talking.`); else people.push(m.replace('The panel checks', 'Check')); }
  for (const c of s.claimLines(scene, settings)) errors.push(`${f}, line ${c.line}: "${c.text.slice(0, 60)}${c.text.length > 60 ? '...' : ''}" says something about history, a real person or an amount. Add its two sources to sources.txt and end the line with [fact N], or leave the date, the number or the name out.`);
  const pol = s.checkPolitics(scene, [], settings); if (pol.political) { errors.push(...pol.flags.map(() => `${f}: this story touches politics (${pol.topics.slice(0, 4).join(', ')}) and shows only one side. The game never takes a side. Let someone give the other view, or tell the day without it.`)); people.push('It touches politics, so a second person reads it: each side is fair, and nobody is asked to vote, sign, join or share.'); }
  return { errors, people };
}
const entry = ({ id, files, pack }) => {
  const e = { id, kind: pack.kind, name: pack.name, about: pack.about, credit: pack.credit, licence: pack.licence, still: files['still.webp'] ? 'still.webp' : 'still.jpg', kb: Math.ceil(Object.values(files).reduce((n, b) => n + Buffer.byteLength(b), 0) / 1024) };
  if (pack.kind === 'story') { const s = LIZ.parseScene(files['story.scene']).scene; e.years = files['sources.txt'] ? [s.year, s.year] : s.years; }
  if (/^no$/i.test(pack['in-play'] || '')) e.off = true;
  if (files['picture.webp']) e.art = true;
  if (pack.kind === 'character') { e.years = P.parseYears(pack.years); e.drawn = Object.fromEntries(['body', 'skin', 'hair', 'headwrap', 'hat', 'top', 'shirt', 'tie', 'trousers', 'shorts', 'skirt', 'pattern', 'number'].filter(k => pack[k]).map(k => [k, pack[k]])); }
  if (pack.kind === 'sound') Object.assign(e, { years: P.parseYears(pack.years), where: pack.where.split(',').map(x => x.trim()).filter(Boolean), caption: pack.caption });
  if (pack.kind === 'language') Object.assign(e, { own: pack['own-name'], code: pack.code, ready: P.yes(pack['checked-by-speaker']) });
  return e;
};
async function checkAll(dir = DIR, only = null) {
  const G = game(), R = await rules(), folders = fs.existsSync(dir) ? fs.readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).sort() : [], opened = folders.map(n => open(path.join(dir, n)));
  const packs = Object.fromEntries(opened.map(o => [o.id, P.parsePack(o.files['pack.txt'] || '', o.id).pack.kind]));
  return opened.filter(o => !only || only.includes(o.id)).map(o => {
    const r = P.checkPack(o, { ...G, packs }); let errors = [...o.odd, ...r.errors], people = [...r.people];
    if (o.files['model.glb'] && r.pack && ['character', 'prop'].includes(r.pack.kind)) { const m = require('./check-model.js')[r.pack.kind === 'prop' ? 'checkProp' : 'check'](path.join(dir, o.id, 'model.glb')); errors.push(...m.errors.map(x => `${o.id}/${x}`)); r.tips.push(...m.warn.map(x => `${o.id}/${x}`)); }
    try { const s = checkRules(R, { ...o, pack: r.pack }); errors.push(...s.errors); people = [...s.people, ...people]; } catch (e) { errors.push(`${o.id}: the safety check could not read this pack (${e.message}).`); }
    return { id: o.id, kind: r.pack && r.pack.kind, name: r.pack && r.pack.name, errors: [...new Set(errors)], tips: r.tips, people, entry: errors.length ? null : entry({ ...o, pack: r.pack }) };
  });
}
// What a writer can use, for the "Add to the game" page. Players never download this one.
const writersText = () => { const G = game(); return JSON.stringify({ note: 'Written by tools/check-packs.js --write. Do not edit by hand.', looks: G.looks, places: Object.values(G.places), characters: Object.values(G.characters).map(c => ({ role: c.role, name: c.name, look: c.look })), ids: G.ids }, null, 1) + '\n'; };
const listText = res => JSON.stringify({ note: 'Written by tools/check-packs.js --write. Do not edit by hand.', packs: res.map(r => r.entry).filter(Boolean) }, null, 1) + '\n';
if (require.main === module) (async () => {
  const args = process.argv.slice(2), only = args.filter(x => !x.startsWith('--')).map(x => path.basename(x)), res = await checkAll(DIR, only.length ? only : null); let bad = 0;
  for (const id of only) if (!res.some(r => r.id === id)) { console.log(`There is no folder play/packs/${id}. Make one with: node tools/new-pack.js story ${id}`); bad++; }
  for (const r of res) {
    console.log(`\n${r.errors.length ? '✗' : '✓'} ${r.name || r.id} (${r.kind || 'no kind yet'}, play/packs/${r.id})`); bad += r.errors.length;
    r.errors.forEach((e, i) => console.log(`  ${i + 1}. Fix: ${e}`)); r.tips.forEach(t => console.log(`  Tip: ${t}`));
    if (!r.errors.length && only.length) { console.log('  For the person who reviews it:'); r.people.forEach(p => console.log(`  [ ] ${p}`)); }
  }
  console.log(bad ? `\n${bad} thing${bad > 1 ? 's' : ''} to fix. Nothing is broken in the game: a pack only goes in when this says it's ready.` : `\nReady: ${res.length} pack${res.length === 1 ? '' : 's'} checked.`);
  if (!only.length) { const f = path.join(DIR, 'packs.json'), now = listText(res), w = path.join(DIR, 'for-writers.json'), same = fs.existsSync(f) && read(f) === now && fs.existsSync(w) && read(w) === writersText(); if (args.includes('--write') && !bad) { fs.writeFileSync(f, now); fs.writeFileSync(path.join(DIR, 'for-writers.json'), writersText()); console.log('Wrote play/packs/packs.json, the list the game reads, and for-writers.json, for the "Add to the game" page.'); } else if (!same && !bad) { console.log('The list the game reads is out of date. Whoever merges this runs: node tools/check-packs.js --write'); if (args.includes('--strict')) bad++; } }
  process.exit(bad ? 1 : 0);
})();
module.exports = { checkAll, checkRules, rules, game, open, entry, listText };
