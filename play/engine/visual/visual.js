// VISUAL: turns a scene into something you can see.
// It reads what a scene asks for (place, year, time, crowd, cast) and sets up the street:
// the era, the light, the cast standing face to face on the pavement, and a crowd in era clothes doing what the mood says.
// It never decides what happens next; the coordination piece does that.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};

// What each crowd mood looks like on the street.
const MOOD_LOOK = {
  celebrating: { face: 'around', acts: ['Cheering', 'Cheering', 'Talk', 'Idle_A'] },
  gathering: { face: 'speaker', acts: ['Idle_A', 'Talk', 'Idle_A'] },
  watching: { face: 'speaker', acts: ['Idle_A'] },
  queue: { face: 'line', acts: ['Idle_A'] },
  angry: { face: 'speaker', acts: ['Cheering', 'Talk'] },
  busy: { face: 'walk', acts: ['Walking_A'] },
  quiet: { face: 'speaker', acts: ['Idle_A', 'Talk'] },
};
const yawTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
// Is point p inside the strip between the camera and the cast? Anyone standing there would block the view.
function inWedge(p, cam, target, width) {
  const dx = target.x - cam.x, dz = target.z - cam.z, L2 = dx * dx + dz * dz || 1, t = ((p.x - cam.x) * dx + (p.z - cam.z) * dz) / L2;
  if (t < -.05 || t > 1.1) return false;
  return Math.hypot(p.x - (cam.x + dx * t), p.z - (cam.z + dz * t)) < width;
}
// Spots for the crowd: around the cast, not on top of anyone, never between the camera and the cast.
function crowdSpots(n, { centre, side, cast = [], cams = [], rng = Math.random, band = [-3, 7.6], area = null, keep = [] }) {
  const out = [];
  for (let t = 0; t < n * 40 && out.length < n; t++) {
    const p = area ? { x: area.x0 + rng() * (area.x1 - area.x0), z: area.z0 + rng() * (area.z1 - area.z0) } : { x: centre.x + (rng() * 2 - 1) * 10, z: side * (band[0] + rng() * (band[1] - band[0])) };
    if (keep.some(k => Math.hypot(k.x - p.x, k.z - p.z) < k.r)) continue;
    if (cast.some(c => Math.hypot(c.x - p.x, c.z - p.z) < 1.6)) continue;
    if (cams.some(c => inWedge(p, c, centre, 2.6))) continue;
    if (out.some(q => Math.hypot(q.x - p.x, q.z - p.z) < 1.1)) continue;
    out.push(p);
  }
  // nearest first, so a light phone that shows fewer still shows the ones close to the story
  return out.sort((a, b) => Math.hypot(a.x - centre.x, a.z - centre.z) - Math.hypot(b.x - centre.x, b.z - centre.z));
}

// Where an artist's prop stands: beside the people, behind them by the building, or between them and the road.
function propSpot(i, where, centre, side) {
  const step = Math.floor(i / 2) * 1.5, left = i % 2 ? -1 : 1;
  if (where === 'behind') return { x: centre.x + left * (1.2 + step), z: centre.z + side * 2.6 };
  if (where === 'front') return { x: centre.x + left * (2.6 + step), z: centre.z - side * 1.6 };
  return { x: centre.x + left * (2.9 + step), z: centre.z + side * .9 };
}

// g is what the street lends: THREE, the scene, Humans, the player, the elder, anchors for places, era and light.
function Stage(g) {
  const cast = {}, pool = {};
  let extras = [], scene = null, centre = null, side = 1, props = {}, open = false, room = false;
  const who = r => (r === 'you' ? g.player() : cast[r]);
  async function actor(role) {
    if (cast[role]) return cast[role];
    const c = g.characters[role], shared = g.shared && g.shared(role);
    if (c.model && !shared) g.Humans.register('c:' + role, { url: c.model, g: /^woman$/i.test(c.body) ? 'f' : 'm', label: c.name });
    const p = shared || await g.Humans.make(c.model ? 'c:' + role : c.look, { tall: c.tall || .97 });
    if (!shared) { g.scene.add(p.mesh); g.crowd.push(p); }
    p.stage = true; p.role = role; cast[role] = p; return p;
  }
  async function build(sc) {
    scene = sc; const a = g.anchor(sc.place); side = a.side; centre = { x: a.x, z: a.z }; open = !!a.open; room = !!a.room;
    g.setEra(sc.year); g.setTime(LIZ.hourOf(sc.time)); g.ambient(false, sc.crowd.size >= 10);
    // the cast: in a loose half circle on the pavement, facing each other
    const roles = sc.cast, spots = roles.map((r, i) => ({ x: a.x + (i - (roles.length - 1) / 2) * 1.6, z: a.z + (i % 2 ? side * .9 : 0) }));
    for (const [i, r] of roles.entries()) {
      const p = r === 'you' ? g.player() : await actor(r);
      p.mesh.visible = true; p.path = null; p.walk = null; p.mesh.position.set(spots[i].x, a.y || 0, spots[i].z); p.play('Idle_A');
    }
    for (const r of Object.keys(cast)) if (!roles.includes(r)) cast[r].mesh.visible = false;
    for (const [i, r] of roles.entries()) { const p = who(r), o = who(roles[i === 0 ? 1 : 0]); if (p && o && p !== o) p.mesh.rotation.y = p.face = yawTo(p.mesh.position, o.mesh.position); }
    // the crowd: era clothes, placed around the cast, doing what the mood says
    const look = MOOD_LOOK[sc.crowd.mood] || MOOD_LOOK.quiet;
    const ownProps = (sc.props || []).filter(k => g.props && g.props[k]), ownSpots = ownProps.map((k, i) => propSpot(i, g.props[k].where, centre, side));
    const want = Math.min(sc.crowd.size, g.light ? 14 : 28);
    const places = crowdSpots(want, { centre, side, cast: spots, cams: g.shotsFor(centre, side, spots, a), area: a.area, keep: [...(a.keep || []), ...ownSpots.map(s => ({ ...s, r: 1.3 }))] });
    const looks = LIZ.looksFor(g.eras, sc.year).filter(l => l !== g.playerLook() && !Object.values(g.characters).some(c => c.look === l && sc.cast.includes(c.role)));
    for (const list of Object.values(pool)) for (const p of list) { p.mesh.visible = false; p.path = null; p.walk = null; }
    const used = {}; extras = [];
    for (let i = 0; i < places.length; i++) {
      const l = looks[i % looks.length] || 'm1', list = pool[l] = pool[l] || [], k = used[l] = (used[l] || 0) + 1;
      if (list.length < k) { const p = await g.Humans.make(l, { tall: .92 + Math.random() * .14 }); p.stage = true; p.extra = true; p.look = l; g.scene.add(p.mesh); g.crowd.push(p); list.push(p); }
      const p = list[k - 1]; p.mesh.visible = true; extras.push(p);
    }
    extras.forEach((p, i) => {
      const s = places[i]; p.mesh.position.set(s.x, a.y || 0, s.z);
      p.play(look.acts[i % look.acts.length]); p.mix.update(Math.random() * 3);
      if (look.face === 'walk') { p.path = [new g.THREE.Vector3(s.x - 16, 0, s.z), new g.THREE.Vector3(s.x + 16, 0, s.z)]; if (i % 2) p.path.reverse(); p.t = Math.random(); p.speed = 1 + Math.random() * .5; p.lens = null; p.face = null; }
      else if (look.face === 'around') p.face = yawTo(s, centre) + (Math.random() - .5) * 2.4;
      else p.face = yawTo(s, centre) + (Math.random() - .5) * .6;
      if (p.face != null) p.mesh.rotation.y = p.face;
    });
    if (look.face === 'line') extras.forEach((p, i) => { p.mesh.position.set(centre.x + 2.5 + i * .8, 0, centre.z + side * 2); p.mesh.rotation.y = p.face = -Math.PI / 2; });
    // props: the street lends the drawing of each one; the stage only says where
    for (const p of Object.values(props)) p.remove(); props = {};
    for (const kind of sc.props || []) props[kind] = g.prop(kind, { ...a, centre, side, year: sc.year, spot: ownSpots[ownProps.indexOf(kind)] });
    return { centre, side };
  }
  function clear() { for (const p of Object.values(props)) p.remove(); props = {}; for (const list of Object.values(pool)) for (const p of list) { p.mesh.visible = false; p.path = null; } for (const p of Object.values(cast)) if (!p.keep) p.mesh.visible = false; scene = null; g.ambient(true, false); }
  return { build, clear, who, get extras() { return extras; }, get cast() { return cast; }, get centre() { return centre; }, get side() { return side; }, get scene() { return scene; }, get props() { return props; }, get open() { return open; }, get room() { return room; } };
}

Object.assign(LIZ, { MOOD_LOOK, propSpot, crowdSpots, inWedge, yawTo, Stage });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
