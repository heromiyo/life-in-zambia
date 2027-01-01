#!/usr/bin/env node
// Checks a 3D character (.glb) before it goes in the game, in plain English. No installs: node tools/check-model.js <file.glb> [more.glb]
// Budgets are for cheap Android phones (see docs/character-pack-spec.md). It reads the file only; it changes nothing.
'use strict';
const fs = require('fs'), path = require('path'), RIG = require(path.join(__dirname, '../play/engine/people/fit-moves.js'));
const PROP = { tris: 4000, trisTarget: 2000, kb: 300, kbTarget: 100, texture: 512, materials: 2 }; // one thing on the street, not a person
const BUDGET = { tris: 10000, trisTarget: 8000, kb: 1024, kbTarget: 700, texture: 1024, materials: 3, minHeight: 1.0, maxHeight: 2.3 };
const MOVES = [['walk', /walk/i], ['idle', /idle|stand|breath/i], ['talk', /talk|speak|gest|wave/i], ['cheer', /cheer|clap|dance|celebr/i], ['sit', /sit/i]];

function readGlb(file) {
  const b = fs.readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546C67) throw new Error('this is not a .glb file. In Blender use File > Export > glTF 2.0 and pick "glTF Binary (.glb)".');
  const jl = b.readUInt32LE(12), json = JSON.parse(b.slice(20, 20 + jl).toString('utf8')), bin = b.slice(20 + jl + 8);
  return { json, bin, bytes: b.length };
}
function imageSize(buf) {
  if (buf[0] === 0x89 && buf[1] === 0x50) return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
  if (buf[0] === 0xff && buf[1] === 0xd8) { let i = 2; while (i < buf.length) { if (buf[i] !== 0xff) { i++; continue; } const m = buf[i + 1], len = buf.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc3) return [buf.readUInt16BE(i + 7), buf.readUInt16BE(i + 5)]; i += 2 + len; } }
  return null;
}
function check(file) {
  const out = [], warn = [], name = path.basename(file);
  let g; try { g = readGlb(file); } catch (e) { return { errors: [`${name}: ${e.message}`], warn, facts: {} }; }
  const j = g.json, acc = j.accessors || [];
  let tris = 0; for (const m of j.meshes || []) for (const p of m.primitives || []) tris += p.indices != null ? acc[p.indices].count / 3 : (acc[p.attributes.POSITION] || { count: 0 }).count / 3;
  tris = Math.round(tris);
  const kb = Math.round(g.bytes / 1024), mats = (j.materials || []).length;
  if ([...(j.buffers || []), ...(j.images || [])].some(x => x.uri)) out.push(`${name}: the model asks for another file or a web address. Export as "glTF Binary (.glb)" so everything is packed inside.`);
  let maxTex = 0; for (const im of j.images || []) { if (im.bufferView == null) { out.push(`${name}: a texture is a separate file. Export as "glTF Binary (.glb)" so textures are packed inside.`); continue; } const bv = j.bufferViews[im.bufferView], sz = imageSize(g.bin.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)); if (sz) maxTex = Math.max(maxTex, ...sz); }
  let height = 0; for (const m of j.meshes || []) for (const p of m.primitives || []) { const a = acc[p.attributes.POSITION]; if (a && a.min && a.max) height = Math.max(height, a.max[1] - a.min[1]); }
  const nodes = j.nodes || [], skinned = (j.skins || []).length > 0, bones = skinned ? j.skins[0].joints.map(i => nodes[i].name || '') : [];
  const bip = bones.some(n => /^Bip01/.test(n)), clips = (j.animations || []).map(a => a.name || ''), has = MOVES.filter(([, re]) => clips.some(c => re.test(c))).map(([k]) => k);
  if (!skinned) out.push(`${name}: the model has no skeleton, so it can't move. Rig it (for example with Mixamo, or Rigify in Blender) and export with "Include > Skinning" ticked.`);
  // Any standard skeleton learns the game's movements by itself (engine/people/fit-moves.js). Only an unusual one needs its own.
  const missing = skinned ? RIG.missingBones(RIG.findBones(bones.map(b => ({ name: b })))) : [], known = skinned && !bip && !missing.length;
  if (skinned && !bip && !known && !has.includes('idle')) out.push(`${name}: I can't find these body parts in the skeleton: ${missing.join(', ')}. Rig it with Mixamo, Rigify, Unreal, Unity, Godot or VRM bone names and the game teaches it to walk and talk. Or add your own actions named idle, walk, talk and cheer, and export with "Animation" ticked.`);
  if (skinned && !bip && !known && has.length && has.length < 4) warn.push(`${name}: it has ${has.join(', ')}. Add ${['idle', 'walk', 'talk', 'cheer'].filter(k => !has.includes(k)).join(', ')} so it can do everything in a scene.`);
  if (tris > BUDGET.tris) out.push(`${name}: ${tris} triangles is too many for cheap phones. Keep it under ${BUDGET.tris} (aim for ${BUDGET.trisTarget}). In Blender, a Decimate modifier helps.`);
  else if (tris > BUDGET.trisTarget) warn.push(`${name}: ${tris} triangles works, but ${BUDGET.trisTarget} or fewer is kinder to cheap phones.`);
  if (maxTex > BUDGET.texture) out.push(`${name}: a texture is ${maxTex} pixels wide. Keep textures at ${BUDGET.texture} or smaller.`);
  if (mats > BUDGET.materials) out.push(`${name}: ${mats} materials. Use ${BUDGET.materials} or fewer (join textures into one atlas).`);
  if (kb > BUDGET.kb) out.push(`${name}: the file is ${kb} KB. Keep it under ${BUDGET.kb} KB (aim for ${BUDGET.kbTarget}): smaller textures usually fix it. tools/slim-characters.py can pack it further.`);
  else if (kb > BUDGET.kbTarget) warn.push(`${name}: ${kb} KB works; ${BUDGET.kbTarget} KB or less costs players less data.`);
  if (height && (height < BUDGET.minHeight * 0.01 || height > 300)) warn.push(`${name}: the model's height (${height.toFixed(2)} units) looks off; the game scales every person to 1.72 m, so this is fine unless parts look stretched.`);
  return { errors: out, warn, facts: { triangles: tris, kb, materials: mats, biggestTexture: maxTex, skeleton: bip ? 'shared (Bip01)' : known ? 'standard, understood' : skinned ? 'its own' : 'none', movements: bip ? 'shared' : known ? `the game's${has.length ? ', and its own ' + has.join(', ') : ''}` : has.join(', ') || 'none' } };
}
// A thing for the street (a .prop file): no skeleton needed, and a smaller budget than a person.
function checkProp(file) {
  const r = check(file), f = r.facts, name = path.basename(file); if (!f.kb && f.kb !== 0) return r;
  const errors = r.errors.filter(e => /separate file|not a \.glb/.test(e)), warn = [];
  const over = (v, max, aim, what, fix) => { if (v > max) errors.push(`${name}: ${v} ${what} is too much for one thing on the street. Keep it under ${max}${aim ? ` (aim for ${aim})` : ''}. ${fix}`); else if (aim && v > aim) warn.push(`${name}: ${v} ${what} works; ${aim} or less is kinder to cheap phones.`); };
  over(f.triangles, PROP.tris, PROP.trisTarget, 'triangles', 'In Blender, a Decimate modifier helps.'); over(f.kb, PROP.kb, PROP.kbTarget, 'KB', 'Smaller pictures usually fix it.');
  over(f.materials, PROP.materials, 0, 'materials', 'Join them into one.'); over(f.biggestTexture, PROP.texture, 0, 'pixels wide for a picture', 'Make the picture smaller.');
  return { errors, warn, facts: { triangles: f.triangles, kb: f.kb, materials: f.materials, biggestTexture: f.biggestTexture } };
}
if (require.main === module) {
  const files = process.argv.slice(2); if (!files.length) { console.log('Usage: node tools/check-model.js <file.glb> [more.glb]'); process.exit(2); }
  let bad = 0;
  for (const f of files) { const r = check(f); console.log(`\n${path.basename(f)}: ${Object.entries(r.facts).map(([k, v]) => `${k} ${v}`).join(', ')}`); r.errors.forEach(e => console.log('  fix: ' + e)); r.warn.forEach(w => console.log('  tip: ' + w)); if (!r.errors.length) console.log('  All good.'); bad += r.errors.length; }
  process.exit(bad ? 1 : 0);
}
module.exports = { check, checkProp, BUDGET, PROP };
