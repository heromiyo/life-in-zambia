// PACKS, part 4: draws the small still picture of a pack from its own words.
// Used by add.html (live, as you type) and by tools/make-pack-stills.cjs. The game itself does not load this file.
'use strict';
(function (root) {
const LIZ = root.LIZ, P = LIZ.Packs;
// pack: { id, files }. know: { looks: { role: look id }, places, others: { id: files } } so a story can show other packs.
P.still = function (g, w, h, pack, know = {}, t = 1.3) {
  const S = LIZ.Pictures, others = { ...(know.others || {}), [pack.id]: pack.files }, kindOf = id => (others[id] ? P.parsePack(others[id]['pack.txt'] || '', id).pack : {});
  const look = r => { const p = kindOf(r); if (p.kind === 'character') { S.LOOKS[r] = P.parseLook(p).look; return r; } return (know.looks || {})[r] || (r === 'you' ? 'f1' : 'm1'); };
  const shapes = id => P.parseDrawing((others[id] || {})['drawing.txt'] || '').shapes, art = id => { const sh = shapes(id); S.PLACE_ART[id] = (gg, U, c, y, o) => P.paint(gg, sh, c, y, U, { t: o.t, night: o.night }); return id; }, make = know.canvas || ((a, b) => { const c = document.createElement('canvas'); c.width = a; c.height = b; return c; }), thing = (id, i = 0) => { const a = P.asPicture(shapes(id), make); S.art('prop:' + id, a.canvas); return { thing: 'prop:' + id, tall: a.tall, x: [1.7, -1.7, 2.4][i % 3], d: 1.2 }; };
  const p = kindOf(pack.id), o = { w, h, vw: w, vh: h, t, hour: 15, year: 2026, place: 'market', people: [], span: 2.6 }, years = P.parseYears(p.years); if (years) o.year = Math.min(2026, years[0]);
  const stand = (id, x, pose, face, d = -.7) => o.people.push({ look: id, x, d, pose, face, elder: id === 'm3' && pose === 'wave' });
  if (p.kind === 'story') {
    const sc = LIZ.parseScene(pack.files['story.scene'] || '').scene; o.year = sc.year || 2026; o.hour = sc.time ? LIZ.hourOf(sc.time) : 15; o.place = kindOf(sc.place).kind === 'place' ? art(sc.place) : S.PLACE_ART[sc.place] || sc.place === 'homeroom' ? sc.place : 'market';
    const first = sc.lines.find(l => l.gesture && l.gesture !== 'talk'), n = Math.min(3, sc.cast.length); sc.cast.slice(0, 3).forEach((r, i) => stand(look(r), (i - (n - 1) / 2) * 1.25, first && first.who === r ? ({ laugh: 'cheer', point: 'talk' }[first.gesture] || first.gesture) : i ? 'idle' : 'talk', i < n - 1 ? 1 : -1, i === 1 ? .3 : -.7)); o.span = n;
    for (let i = 0; i < Math.min(5, sc.crowd.size); i++) stand(['f3', 'm1', 'f1', 'm5', 'm4'][i], (i - 2) * 1.3, 'idle', i % 2 ? 1 : -1, 4 + i % 3);
    o.radio = sc.props.includes('radio'); o.stage = sc.props.includes('stage'); if (sc.props.includes('drums')) o.drums = 0; if (sc.props.includes('flagpole')) o.flag = 1; o.things = sc.props.filter(x => kindOf(x).kind === 'prop' && shapes(x).length).map(thing);
  } else if (p.kind === 'character') { look(pack.id); o.place = 'home'; stand(pack.id, 0, 'wave', 1); o.span = 1; }
  else if (p.kind === 'place') { o.place = art(pack.id); stand('f3', -.5, 'talk', 1); stand('m1', .6, 'idle', -1, -.2); }
  else if (p.kind === 'prop') { if (shapes(pack.id).length) o.things = [{ ...thing(pack.id), x: .6, d: -.2 }]; o.place = 'farm'; stand('f3', -.9, 'talk', 1, .4); o.span = 2; }
  else if (p.kind === 'sound') { const at = (p.where || '').split(',')[0].trim(); o.place = kindOf(at).kind === 'place' ? art(at) : at === 'homeroom' || S.PLACE_ART[at] ? at : 'home'; stand('m1', 0, 'idle', 1, .2); }
  else { o.place = 'school'; o.hour = 10; stand('f1', -.6, 'talk', 1); stand('m2', .6, 'idle', -1, -.3); }
  S.picture(g, o);
  const tag = { sound: '🔈', language: p['own-name'] || p.name }[p.kind]; if (tag) { g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(0, h * .04, w, h * .1); g.fillStyle = '#ffd45e'; g.textAlign = 'center'; g.textBaseline = 'middle'; let z = h * .055; g.font = `800 ${z}px sans-serif`; const m = g.measureText(tag).width; if (m > w * .9) g.font = `800 ${z * w * .9 / m}px sans-serif`; g.fillText(tag, w / 2, h * .09); g.textBaseline = 'alphabetic'; }
};
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
