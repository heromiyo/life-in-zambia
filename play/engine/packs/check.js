// PACKS, part 2: the checker. It says in plain English what is wrong with a pack, where, and how to fix it.
// Used by tools/check-packs.js, by the "Add to the game" page, and by anyone's AI. The game itself does not load this file.
//
// It answers with three lists:
//   errors  these must be fixed before the pack can go in
//   tips    it works, but this would make it better
//   people  things no program can judge, for the person who reviews the pack
'use strict';
(function (root) {
const LIZ = typeof require === 'function' && typeof module === 'object' ? require('./format.js') : root.LIZ;
if (typeof require === 'function' && typeof module === 'object' && !LIZ.parseScene) Object.assign(LIZ, require('../story/story.js'));
const P = LIZ.Packs, text = v => (typeof v === 'string' ? v : v ? new TextDecoder().decode(v) : ''), size = v => (typeof v === 'string' ? new TextEncoder().encode(v).length : v.length);
const a = k => (/^[aeiou]/.test(k) ? 'an ' : 'a ') + k;
const has = (b, s, from = 0, to = b.length) => { const c = [...s].map(x => x.charCodeAt(0)); for (let i = from; i < Math.min(to, b.length) - c.length; i++) if (c.every((v, k) => b[i + k] === v)) return true; return false; };

// Width and height of a WebP or JPEG, read from its first bytes. null means it is not that kind of picture.
function pictureSize(b) {
  const at = i => b[i] | 0;
  if (has(b, 'RIFF', 0, 5) && has(b, 'WEBP', 8, 13)) {
    if (has(b, 'VP8X', 12, 17)) return [1 + at(24) + (at(25) << 8) + (at(26) << 16), 1 + at(27) + (at(28) << 8) + (at(29) << 16)];
    if (has(b, 'VP8L', 12, 17)) { const n = at(21) | at(22) << 8 | at(23) << 16 | at(24) << 24; return [(n & 0x3fff) + 1, ((n >> 14) & 0x3fff) + 1]; }
    return [(at(26) | at(27) << 8) & 0x3fff, (at(28) | at(29) << 8) & 0x3fff];
  }
  if (at(0) === 0xff && at(1) === 0xd8) { let i = 2; while (i < b.length - 9) { if (at(i) !== 0xff) { i++; continue; } const m = at(i + 1); if (m >= 0xc0 && m <= 0xc3) return [at(i + 7) << 8 | at(i + 8), at(i + 5) << 8 | at(i + 6)]; i += 2 + (at(i + 2) << 8 | at(i + 3)); } }
  return null;
}

// pack: { id, files: { 'pack.txt': text, 'still.webp': bytes, ... } }
// ctx: what the game already has: { characters, places, looks, ids: [ids of things in the game], packs: { id: kind }, tags }
function checkPack({ id, files }, ctx = {}) {
  const errors = [], tips = [], people = [], names = Object.keys(files), f = n => `${id}/${n}`;
  const { characters = {}, places = {}, looks = [], packs = {} } = ctx;
  if (!P.ID.test(id) || id.length > 40) errors.push(`${id}: name the folder in lowercase words joined by hyphens, under 40 letters, for example "the-canoe-to-school".`);
  if (!files['pack.txt']) return { errors: [`${id}: add a file called pack.txt that says what the pack is. Start with "kind: story" and "name: ...".`], tips, people, pack: null };
  const { pack, errors: pe } = P.parsePack(text(files['pack.txt']), id); errors.push(...pe);
  const K = Object.prototype.hasOwnProperty.call(P.KINDS, pack.kind || '') ? P.KINDS[pack.kind] : null; if (!K) return { errors, tips, people, pack };

  // ---------- the files ----------
  const allowed = [...P.ALWAYS, ...K.needs, ...K.may];
  for (const n of names) {
    if (!allowed.includes(n)) { errors.push(/\.(js|mjs|cjs|html?|svg|wasm|exe|sh|py|php|json)$/i.test(n) ? `${f(n)}: packs are words, pictures, sounds and models, never code. Take this file out.` : `${f(n)}: ${a(pack.kind)} pack doesn't use this file. It can have: ${allowed.join(', ')}.`); continue; }
    const kb = size(files[n]) / 1024; if (kb > P.MAX_KB[n]) errors.push(`${f(n)}: this file is ${Math.ceil(kb)} KB. Keep it under ${P.MAX_KB[n]} KB, because many players pay for every megabyte.`);
  }
  for (const n of K.needs) if (!files[n]) errors.push(`${id}: ${a(pack.kind)} pack needs a file called ${n}.`);

  // ---------- who made it, and may we share it ----------
  if (!pack.name) errors.push(`${f('pack.txt')}: add a name people will see, for example "name: The canoe to school".`); else if (pack.name.length > 40) errors.push(`${f('pack.txt')}: keep the name under 40 letters, so it fits on a small phone.`);
  if (!pack.about) errors.push(`${f('pack.txt')}: add one sentence that says what it is, for example "about: A girl crosses the river to school."`); else if (pack.about.length > 200) errors.push(`${f('pack.txt')}: keep "about:" under 200 letters.`);
  if (pack['in-play'] && !/^(yes|no)$/i.test(pack['in-play'])) errors.push(`${f('pack.txt')}: "in-play:" is yes or no. "no" keeps the pack out of players' games for now.`);
  if (!pack.credit) errors.push(`${f('pack.txt')}: add who made it: "credit: " and any name you like. A nickname or "Anonymous" is fine. Everyone who plays can see it.`); else if (pack.credit.length > 60) errors.push(`${f('pack.txt')}: keep "credit:" under 60 letters.`);
  if (!P.LICENCES.includes(pack.licence)) errors.push(`${f('pack.txt')}: say how it may be shared: "licence: MIT" is what the game uses. It can also be ${P.LICENCES.slice(1).join(', ')}.`);

  // ---------- the small still picture ----------
  const sn = files['still.webp'] ? 'still.webp' : files['still.jpg'] ? 'still.jpg' : null;
  if (!sn) errors.push(`${id}: add a small picture called still.webp, so phones without 3D have something to show. The "Add to the game" page makes one for you.`);
  else {
    const b = files[sn], d = typeof b === 'string' ? null : pictureSize(b), webp = d && b[0] === 0x52;
    if (!d || webp !== sn.endsWith('.webp')) errors.push(`${f(sn)}: this is not a real ${sn.endsWith('.webp') ? 'WebP' : 'JPEG'} picture. Save it again from a picture app; changing the file's name isn't enough.`);
    else { if (d[0] > 720 || d[1] > 1200) errors.push(`${f(sn)}: the picture is ${d[0]} by ${d[1]}. Make it 480 by 800 or smaller.`); if (d[0] < 120 || d[1] < 120) errors.push(`${f(sn)}: the picture is only ${d[0]} by ${d[1]}. Make it about 480 by 800.`); if (has(b, 'Exif') || has(b, 'EXIF')) errors.push(`${f(sn)}: the picture carries hidden details from the camera, which can include the place it was taken. Save a clean copy (a screenshot of it works).`); }
    people.push('The picture shows no real private person, no child who can be recognised, no brand, and no red cross (the emblem is protected by law in Zambia).');
  }

  // ---------- each kind ----------
  const yearsOK = (k, need) => { if (!pack[k]) { if (need) errors.push(`${f('pack.txt')}: add the years it belongs to, for example "years: 1950-1979".`); return null; } const y = P.parseYears(pack[k]); if (!y || y[0] < 1900 || y[1] > 2100) errors.push(`${f('pack.txt')}: write years as "years: 1950-1979".`); return y; };
  const taken = pack.kind !== 'story' && pack.kind !== 'sound' && pack.kind !== 'language' && ((ctx.ids || []).includes(id) || id === 'you' || id === 'crowd' || id === 'everyone');
  if (taken) errors.push(`${id}: the game already has something called "${id}". Pick another folder name.`);
  const model = files['model.glb'];
  if (model) { const g = glbFacts(model); if (g.error) errors.push(`${f('model.glb')}: ${g.error}`); else if (pack.kind !== 'character') { if (g.tris > 4000) errors.push(`${f('model.glb')}: ${g.tris} triangles is too many for a cheap phone. Keep a thing under 4000.`); if (size(model) > 300 * 1024) errors.push(`${f('model.glb')}: keep a thing's model under 300 KB. Smaller textures usually fix it.`); } }

  if (pack.kind === 'character') {
    errors.push(...P.parseLook(pack).errors); yearsOK('years', true);
    if (!P.yes(pack['made-up'])) errors.push(`${f('pack.txt')}: people in packs are always made up. Add "made-up: yes", and don't use a real person's name or face.`);
    if (pack.look && looks.length && !looks.includes(pack.look)) errors.push(`${f('pack.txt')}: "look: ${pack.look}" is the built-in person who stands in when the game is in 3D. Use one of: ${looks.join(', ')}.`);
    if (!pack.look && !model) tips.push(`${f('pack.txt')}: add "look:" with the closest built-in person (${looks.join(', ')}), for players who turn 3D on.`);
    people.push('The name and the face belong to nobody real, and the clothes fit the years.');
  }
  if (pack.kind === 'place' || pack.kind === 'prop') {
    const { errors: de } = P.parseDrawing(text(files['drawing.txt']), f('drawing.txt')); if (files['drawing.txt']) errors.push(...de);
    if (pack.kind === 'place' && !(places[pack.near] && !places[pack.near].room)) errors.push(`${f('pack.txt')}: add "near:" with the built-in place it is most like, where the scene stands when the game is in 3D. Use one of: ${Object.values(places).filter(p => !p.room).map(p => p.id).join(', ')}.`);
    people.push('The drawing looks like the place or thing it says it is, in the years it is used.');
  }
  if (pack.kind === 'prop') {
    if (!files['drawing.txt'] && !files['picture.webp']) errors.push(`${id}: draw it in drawing.txt, or add picture.webp, a picture of it from the front on a see-through background. Most phones play in pictures.`);
    if (files['drawing.txt'] && files['picture.webp']) errors.push(`${id}: it has a drawing and a picture. Keep the one you like best.`);
    const h = parseFloat(pack.height); if ((model || !files['drawing.txt']) && !(h >= .05 && h <= 12)) errors.push(`${f('pack.txt')}: add how tall it is in metres, for example "height: 0.42". A market table is about 0.95.`);
    if (files['drawing.txt'] && !model && pack.height) tips.push(`${f('pack.txt')}: "height:" isn't needed with a drawing, where 1 is as tall as a person.`);
    if (pack.where && !LIZ.WHERE[pack.where]) errors.push(`${f('pack.txt')}: "where:" is one of: ${Object.keys(LIZ.WHERE).join(', ')}.`); yearsOK('years', false);
  }
  if (files['picture.webp']) { const d = typeof files['picture.webp'] === 'string' ? null : pictureSize(files['picture.webp']); if (!d || files['picture.webp'][0] !== 0x52) errors.push(`${f('picture.webp')}: this is not a real WebP picture. The game's 3D preview has a button that saves one.`); else if (Math.max(...d) > 800) errors.push(`${f('picture.webp')}: the picture is ${d[0]} by ${d[1]}. Keep it under 800.`); }
  if (pack.kind === 'sound') {
    yearsOK('years', true);
    const b = files['sound.mp3']; if (b && (typeof b === 'string' || !(has(b, 'ID3', 0, 4) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)))) errors.push(`${f('sound.mp3')}: this is not a real MP3. Most sound apps can save or convert to MP3.`);
    const where = (pack.where || '').split(',').map(s => s.trim()).filter(Boolean); if (!where.length) errors.push(`${f('pack.txt')}: say where it can be heard, for example "where: home, market".`);
    for (const w of where) if (!places[w] && packs[w] !== 'place') errors.push(`${f('pack.txt')}: "${w}" is not a place in the game. Use: ${Object.keys(places).join(', ')}, or the id of a place pack.`);
    if (!pack.caption) errors.push(`${f('pack.txt')}: add "caption:" with what can be heard, for example "caption: Rain on an iron roof". It is for players who can't hear, or have the sound off.`); else if (pack.caption.length > 50) errors.push(`${f('pack.txt')}: keep the caption under 50 letters.`);
    people.push('It is the contributor\'s own recording, or free to share. No songs, no radio or TV, and no private person\'s voice without their permission.');
  }
  if (pack.kind === 'language') {
    const w = P.parseWords(text(files['words.txt']), f('words.txt')); if (files['words.txt']) errors.push(...w.errors);
    if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})?$/i.test(pack.code || '')) errors.push(`${f('pack.txt')}: add the language's short code, for example "code: bem" for Bemba, "nya" for Nyanja, "toi" for Tonga, "loz" for Lozi.`);
    if (!pack['own-name']) errors.push(`${f('pack.txt')}: add what speakers call the language, for example "own-name: Ichibemba". Players pick it from a list.`);
    if (w.todo) tips.push(`${f('words.txt')}: ${w.todo} line${w.todo > 1 ? 's are' : ' is'} still empty. That's fine; players see English there until someone fills ${w.todo > 1 ? 'them' : 'it'} in.`);
    if (!P.yes(pack['checked-by-speaker'])) tips.push(`${f('pack.txt')}: this language stays hidden from players until a speaker has read it and the pack says "checked-by-speaker: yes".`);
    people.push('Someone who speaks the language, and didn\'t write the pack, has read every line.');
  }
  if (pack.kind === 'story' && files['story.scene']) {
    const { scene, errors: se } = LIZ.parseScene(text(files['story.scene']), f('story.scene')); errors.push(...se);
    const src = files['sources.txt'] ? P.parseSources(text(files['sources.txt']), f('sources.txt')) : { facts: [], errors: [] }; errors.push(...src.errors);
    if (scene.chapter) errors.push(`${f('story.scene')}: take out "chapter:". A story pack stands on its own, and the game finds the right time for it from "years:".`);
    const cast = { ...characters }, where = { ...places }, props = {};
    for (const r of scene.cast) if (packs[r] === 'character') cast[r] = { role: r, model: 'pack' };
    if (packs[scene.place] === 'place') where[scene.place] = { id: scene.place };
    for (const pr of scene.props) props[pr] = packs[pr] === 'prop' ? { from: 0, to: 9999 } : (ctx.props || {})[pr]; for (const k of Object.keys(props)) if (!props[k]) delete props[k];
    const say = LIZ.checkScene({ ...scene, chapter: src.facts.length ? 'its-sources' : undefined }, { characters: cast, places: where, looks, chapters: { 'its-sources': { moments: src.facts } }, props, tags: ctx.tags || [] });
    errors.push(...say.map(m => m.replace(/there is no file content\/characters\/([a-z0-9-]+)\.character\. Make one with a name and a look\./, 'nobody in the game or in the packs is called "$1". Make a character pack with that id, or use one of: ' + Object.keys(characters).join(', ') + '.')
      .replace(/is not a prop I know\. Use one of: (.*?)\. To bring your own.*$/, 'is not a thing in the game or in the packs. Use one of: $1, or make a prop pack with that id.').replace(/is not in content\/places\/places\.txt\./, 'is not a place in the game or in the packs.').replace(/The chapter has (\d+) moments\./, 'sources.txt has $1.').replace(/points to a moment this chapter does not have/, 'has no matching line in sources.txt')));
    const used = new Set(scene.lines.filter(l => l.fact != null).map(l => l.fact));
    if (src.facts.length) {
      src.facts.forEach((x, i) => { const hosts = new Set(x.from.map(s => s.host)); if (hosts.size < 2) errors.push(`${f('sources.txt')}: fact ${i + 1} needs two sources that don't belong to each other. The game only shows history that two sources agree on.`); if (!used.has(i + 1)) tips.push(`${f('sources.txt')}: no line in the story uses fact ${i + 1}. End a line with [fact ${i + 1}], or take it out.`); });
      if (scene.years && scene.year && (scene.years[0] !== scene.year || scene.years[1] !== scene.year)) errors.push(`${f('story.scene')}: a story with sources happens in its own year. Take out "years:", or write "years: ${scene.year}-${scene.year}".`);
      people.push('Open every link. Each source says what the fact says, and the line in the story says no more than that.');
    } else if (!scene.years) errors.push(`${f('story.scene')}: add the years this moment could happen in, for example "years: 1980-2026". If it is about one true day, add its sources in sources.txt instead.`);
    if (!scene.lines.some(l => l.choose)) tips.push(`${f('story.scene')}: give the player a choice, for example "choose: 🛶 Help paddle -> paddled | 👋 Sit and wave -> waved". It makes the moment theirs.`);
    const plain = scene.lines.filter(l => l.choose).flatMap(l => l.choose).filter(o => !/^\p{Extended_Pictographic}/u.test(o.text)); if (plain.length) tips.push(`${f('story.scene')}: start each choice with a picture, for example "🛶 ${plain[0].text}", so a child can choose before reading.`);
    const long = scene.lines.filter(l => l.text && l.text.length > 110); if (long.length) tips.push(`${long[0].at}: this line has ${long[0].text.length} letters. Under 110 is easier to read on a small phone.`);
    if (scene.lines.length > 16) errors.push(`${f('story.scene')}: ${scene.lines.length} lines is long for a moment between chapters. Keep it to 16 or fewer, or make two packs.`);
    people.push('A child could follow it from the pictures. It insults nobody, asks nobody to take a side, and no real person is given words they didn\'t say.');
  }
  return { errors: [...new Set(errors)], tips, people, pack };
}

// A quick look inside a .glb: is it whole, and does it stay inside its own file?
function glbFacts(b) {
  if (typeof b === 'string' || !has(b, 'glTF', 0, 5)) return { error: 'this is not a .glb file. In Blender use File > Export > glTF 2.0 and pick "glTF Binary (.glb)".' };
  let j; try { const v = new DataView(b.buffer, b.byteOffset, b.byteLength); j = JSON.parse(new TextDecoder().decode(b.subarray(20, 20 + v.getUint32(12, true)))); } catch (e) { return { error: 'the file is broken. Export it again.' }; }
  if ([...(j.buffers || []), ...(j.images || [])].some(x => x.uri)) return { error: 'the model asks for another file or a web address. Export as "glTF Binary (.glb)" so everything is packed inside.' };
  const bad = (j.extensionsRequired || []).filter(x => !['EXT_meshopt_compression', 'KHR_mesh_quantization', 'KHR_materials_unlit', 'KHR_texture_transform'].includes(x)); if (bad.length) return { error: `the game can't open ${bad.join(', ')}. Export without compression.` };
  let tris = 0; for (const m of j.meshes || []) for (const p of m.primitives || []) { const x = (j.accessors || [])[p.indices != null ? p.indices : (p.attributes || {}).POSITION]; tris += x ? x.count / 3 : 0; }
  return { tris: Math.round(tris), json: j };
}

Object.assign(P, { checkPack, pictureSize, glbFacts });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
