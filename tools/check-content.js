#!/usr/bin/env node
// Checks every story, character, place and era file in play/content, and the names of the files.
// Usage: node tools/check-content.js            (from the repo root; no installs needed)
// It prints each problem in plain English with the file and line, and exits with 1 if anything needs fixing.
'use strict';
const fs = require('fs'), path = require('path');
const PLAY = path.join(__dirname, '..', 'play'), C = path.join(PLAY, 'content');
const LIZ = require(path.join(PLAY, 'engine/story/story.js'));
try { Object.assign(LIZ, require(path.join(PLAY, 'engine/pictures/moments.js'))); } catch (e) { /* only the story files were copied here: the events are checked in the full project */ }
const read = f => fs.readFileSync(f, 'utf8');
const problems = [], note = (...m) => problems.push(...m);

const looks = Object.keys(JSON.parse(read(path.join(PLAY, 'assets/characters/looks.json'))).avatars);
const history = JSON.parse(read(path.join(C, 'history/history-chapters.json')));
const chapters = Object.fromEntries(history.chapters.map(c => [c.id, c]));
const { places, errors: pe } = LIZ.parsePlaces(read(path.join(C, 'places/places.txt')), 'content/places/places.txt'); note(...pe);
const { eras, errors: ee } = LIZ.parseEras(read(path.join(C, 'eras/eras.txt')), 'content/eras/eras.txt'); note(...ee);
for (const e of eras) for (const l of e.looks) if (!looks.includes(l)) note(`content/eras/eras.txt: the look "${l}" in ${e.from}-${e.to} is not in assets/characters/looks.json.`);

const characterFiles = fs.readdirSync(path.join(C, 'characters')).filter(f => !f.startsWith('.'));
const characters = {};
const checkPicture = (pic, where) => { if (!pic) return; const pf = path.join(PLAY, pic); if (!fs.existsSync(pf)) note(`${where}: the picture ${pic} is not there yet. Open the preview in a browser with 3D and press "Save its picture".`); else if (fs.statSync(pf).size > 60 * 1024) note(`${where}: the picture ${pic} is ${Math.round(fs.statSync(pf).size / 1024)} KB. Keep it under 60 KB, so phones on slow data see it quickly.`); };
for (const f of characterFiles) {
  if (!f.endsWith('.character')) { note(`content/characters/${f}: only .character files go in this folder.`); continue; }
  const { character, errors } = LIZ.parseCharacter(read(path.join(C, 'characters', f)), 'content/characters/' + f); note(...errors); characters[character.role] = character;
  checkPicture(character.picture, 'content/characters/' + f);
  if (character.model) { const mf = path.join(PLAY, character.model); if (!fs.existsSync(mf)) note(`content/characters/${f}: the model ${character.model} is not there yet. Put your .glb in play/assets/characters/contrib/.`); else note(...require('./check-model.js').check(mf).errors); }
}
const props = {}, PD = path.join(C, 'props');
for (const f of fs.existsSync(PD) ? fs.readdirSync(PD).filter(x => !x.startsWith('.') && x !== 'README.md') : []) {
  if (!LIZ.NAME_RULES.prop.test(f)) { note(`content/props/${f}: name prop files in lowercase words joined by hyphens, for example "market-table.prop".`); continue; }
  const { prop, errors } = LIZ.parseProp(read(path.join(PD, f)), 'content/props/' + f); note(...errors); props[prop.id] = prop;
  if (LIZ.PROPS[prop.id]) note(`content/props/${f}: the game already has a "${prop.id}". Pick another name.`);
  checkPicture(prop.picture, 'content/props/' + f);
  if (prop.model) { const mf = path.join(PLAY, prop.model); if (!fs.existsSync(mf)) note(`content/props/${f}: the model ${prop.model} is not there yet. Put your .glb in play/assets/props/.`); else note(...require('./check-model.js').checkProp(mf).errors); }
}
const sceneFiles = fs.readdirSync(path.join(C, 'chapters')).filter(f => f.endsWith('.scene'));
const listed = read(path.join(C, 'chapters/chapters.txt')).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
for (const f of fs.readdirSync(path.join(C, 'chapters'))) if (!f.endsWith('.scene') && f !== 'chapters.txt' && !f.startsWith('.')) note(`content/chapters/${f}: only .scene files and chapters.txt go in this folder.`);
note(...LIZ.checkNames({ sceneFiles, listed, characterFiles: characterFiles.filter(f => f.endsWith('.character')) }));
let lines = 0;
const parsed = sceneFiles.map(f => [f, LIZ.parseScene(read(path.join(C, 'chapters', f)), 'content/chapters/' + f)]);
// everyday moments that fill the time between chapters
const everydayFiles = fs.readdirSync(path.join(C, 'everyday')).filter(f => f.endsWith('.scene')), everydayListed = read(path.join(C, 'everyday/everyday.txt')).split('\n').map(s => s.trim()).filter(s => s && !s.startsWith('#'));
note(...LIZ.checkNames({ sceneFiles: everydayFiles, listed: everydayListed }).map(e => e.replace(/content\/chapters\/chapters\.txt/g, 'content/everyday/everyday.txt').replace(/content\/chapters/g, 'content/everyday')));
for (const f of everydayFiles) {
  const p = LIZ.parseScene(read(path.join(C, 'everyday', f)), 'content/everyday/' + f); parsed.push([f, p]);
  if (!p.scene.years) note(`content/everyday/${f}: add the years this moment could happen in, for example "years: 1961-1967".`);
  if (p.scene.lines.some(l => l.fact != null)) note(`content/everyday/${f}: everyday moments are made up, so they carry no [fact]. Put history in a chapter.`);
}
note(...LIZ.parseMoney(read(path.join(C, 'eras/money-and-news.txt')), 'content/eras/money-and-news.txt').errors);
const tags = parsed.flatMap(([, p]) => p.scene.lines.filter(l => l.choose).flatMap(l => l.choose.map(o => o.tag)));
for (const [f, { scene, errors }] of parsed) {
  note(...errors);
  note(...LIZ.checkScene(scene, { characters, places, looks, chapters, props, tags })); lines += scene.lines.length;
  // emoji from after 2018 show as an empty box on older phones and computers
  const late = read(path.join(C, everydayFiles.includes(f) ? 'everyday' : 'chapters', f)).match(/[\u{1F6D5}-\u{1F6DF}\u{1F6FA}-\u{1F6FF}\u{1F7E0}-\u{1F7FF}\u{1F90C}-\u{1F90F}\u{1F971}-\u{1F972}\u{1F977}-\u{1F979}\u{1F9A3}-\u{1F9AD}\u{1F9CB}-\u{1F9CF}\u{1FA70}-\u{1FAFF}]/u); if (late) note(`${f}: ${late[0]} is a new emoji, and many phones show it as an empty box. Use an older one.`);
  const m = /^(\d{4})/.exec(f); if (m && scene.year && +m[1] !== scene.year) note(`${f}: the file name starts with ${m[1]} but the scene says "year: ${scene.year}". Make them match.`);
}
if (problems.length) { console.log(`Found ${problems.length} thing${problems.length > 1 ? 's' : ''} to fix:\n`); problems.forEach((p, i) => console.log(`${i + 1}. ${p}`)); process.exit(1); }
console.log(`All good: ${sceneFiles.length} chapters and ${everydayFiles.length} everyday moments (${lines} lines), ${Object.keys(characters).length} characters, ${Object.keys(places).length} places, ${Object.keys(props).length} props, ${eras.length} eras.`);
