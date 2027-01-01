#!/usr/bin/env node
// Writes play/assets/characters/moves/rest-pose.json: the pose the game's own man and woman were made in.
// engine/people/fit-moves.js needs it to fit the shared movements to an artist's model.
// Run it again only if m1.glb, f1.glb or the moves change: node tools/make-rest-pose.js
'use strict';
const fs = require('fs'), path = require('path'), P = path.join(__dirname, '../play');
const { THREE, loadGlb } = require('./open-glb.js'), LIZ = require(path.join(P, 'engine/people/fit-moves.js'));
(async () => {
  const out = { about: 'Where each body part of the game\'s man and woman is in the pose they were made in (metres, then the turn as x y z w). Made by tools/make-rest-pose.js.' };
  for (const [key, file] of [['m', 'm1.glb'], ['f', 'f1.glb']]) {
    const { scene } = await loadGlb(path.join(P, 'assets/characters', file)), found = LIZ.findBones([...LIZ.walkBones(scene)]);
    const rest = LIZ.restOf(THREE, scene, Object.fromEntries(Object.entries(found).map(([k, n]) => [k, scene.getObjectByName(n)])));
    out[key] = Object.fromEntries(Object.entries(rest).map(([k, v]) => [k, { p: v.p.map(x => +x.toFixed(4)), q: v.q.map(x => +x.toFixed(5)) }]));
  }
  fs.writeFileSync(path.join(P, 'assets/characters/moves/rest-pose.json'), JSON.stringify(out)); console.log('wrote rest-pose.json,', Object.keys(out.m).length, 'body parts');
})();
