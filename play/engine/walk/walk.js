// WALK: the world you walk in. It joins the journey (whose words come where), the place, the people and the camera.
// It draws with three.js and tells the page what to show through "ui": say, offer, rest, clock, arrow, bubble, big, hint, finish.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, f) => a + (b - a) * f, ease = f => f * f * (3 - 2 * f);
const turnTo = (a, b) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
// What each level of the graphics rules (engine/graphics) means here, 1 to 4. detailed: how many of the people near you are the
// detailed ones, and how far off (m). Nothing in this file chooses a level: the page gives it, and changes it only behind a dark picture.
const LEVELS = [null, { px: .65, stand: .35, people: 64 }, { px: .8, stand: .5, people: 90, detailed: 16, far: 18 }, { px: 1.2, stand: .85, people: 150, detailed: 24, far: 24 }, { px: 1.5, stand: 1, people: 190, detailed: 40, far: 32 }];

function Walk({ THREE, renderer, width, height, map, world, scene, picks = [], look = {}, ui, sound = null, sparks = null, level = 3, quality = 2, dpr = 1, seed = 1964, fine = null }) {
  const K = LIZ.WalkKit, U = K.Light(THREE), rnd = K.dice(seed), place = LIZ.WalkPlaces[world.place](THREE, K, U, { map, rnd, quality }), people = LIZ.WalkPeople(THREE, U, place.kinds), sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, width / height, .12, 700);
  sc.add(place.scene); sc.add(people.group); const fire = sparks && K.Sparks(THREE, sparks); if (fire) sc.add(fire.mesh);
  // Where the rules say so, the people near you are the detailed ones (engine/three-d/fine.js), from the first picture on; far off, where a
  // person is a few points high, the simple ones stand in for them.
  Object.assign(U, { uShade: { value: .3 } }); let detail = fine ? LIZ.FinePeople(THREE, U, fine) : null, close = [], sorted = 0, chosen = new Set(); if (detail) sc.add(detail.group);
  const warmAt = (x, z) => { let w = 0; for (const l of place.lamps) { const d = (l.x - x) ** 2 + (l.z - z) ** 2; if (d < 60) w += l.i * 1.15 / (1 + d * .3); } return Math.min(1.3, w); };
  const crowd = place.people.map(p => { const o = people.add(p); if (!p.warm) o.warm = warmAt(p.x, p.z); o.home = { act: o.act, yaw: o.yaw }; return o; });

  // ---------- you, and the people of the story ----------
  const fem = /^f|^v1/.test(look.id || ''), TOP = { m1: '#40648f', m2: '#3c7a5a', m3: '#f2eee2', m4: '#ef7d00', m5: '#2358ad', m6: '#8b877d', f1: '#25314f', f2: '#f4f4f0', f3: '#c8472b', f4: '#bfe0ea', v1: '#9a3fa6', v2: '#efe9da' };
  const me = people.add({ kind: fem ? 'youf' : 'youm', x: world.start.x, z: world.start.z, yaw: world.start.yaw, act: 'idle', skin: look.skin || '#5a3825', top: TOP[look.id] || '#f2eee2', bottom: fem ? TOP[look.id] || '#c8472b' : '#3a3a44', always: true, hold: null, tall: .98 });
  const DRESS = { elder: { skin: '#553321', top: '#37322f', bottom: '#37322f', accent: '#5a4734', tall: .99 }, uncle: { skin: '#4f3020', top: '#2358ad', bottom: '#2358ad', tall: 1.03 }, auntie: { skin: '#5c3926', top: '#25314f', bottom: '#25314f', accent: '#e07a24', print: '#f6e2b0', pattern: 2, tall: .96 } };
  const cast = {}; for (const s of world.stops) for (const [r, at] of Object.entries(s.people)) if (!cast[r]) cast[r] = people.add(Object.assign({ kind: place.kinds[r] ? r : 'man', x: at.x, z: at.z, yaw: 0, act: 'idle', always: true, role: 'cast', who: r }, DRESS[r]));

  // ---------- where you are in the story ----------
  const trip = LIZ.Journey(scene, world, picks); let state = 'start', step = null, spoken = 0, sayFor = 0, t = 0, show = null, want = null, pathHint = [], hold = 0, done = false, mood = 'party', moodT = 0, festive = 0, glance = 0;
  const S = { walk: 'walk', talk: 'talk', show: 'show', free: 'free' }, input = { x: 0, y: 0, run: 0 }, view = { yaw: world.start.yaw, pitch: .16, drag: 0, dist: 5.2 };
  const at = new THREE.Vector3(me.x, 3, me.z + 6), aim = new THREE.Vector3(me.x, 1.5, me.z - 4); let cut = true, panel = 0, panelGoal = 0;

  // The light on the grass that shows the next person: a ring, an arrow over the head and a dotted way there.
  const mark = markers(THREE, U); sc.add(mark.group);

  function route(ax, az, bx, bz) { const p = []; if (az > 57 && bz < 45) p.push([0, 57.6], [0, 44]); else if (az < 45 && bz > 57) p.push([0, 44], [0, 58.6]); else if (az >= 45 && az <= 57) p.push([0, bz < 45 ? 44 : 58.6]); p.push([bx, bz]); return p; }
  const spot = () => step && step.stop.you, first = () => step && Object.keys(step.stop.people).includes(step.line.who) ? step.line.who : step && Object.keys(step.stop.people)[0];

  function begin() { if (state !== 'start') return; state = S.walk; ui.clock(world.when, world.stops[0].clock); forward(); ui.hint(); if (sound) sound.start(); }
  // go to the next words; if they are said somewhere else, the people walk ahead and you follow
  function forward() {
    step = trip.next(); if (!step) return finish();
    if (step.moved && ui.cut) ui.cut();
    if (step.moved) { for (const [r, p] of Object.entries(step.stop.people)) send(cast[r], p.x, p.z); ui.rest(nameOf(first())); state = S.walk; panelGoal = 0; if (step.stop.clock) ui.clock(world.when, step.stop.clock); mark.to(step.stop.people[first()]); const a = route(me.x, me.z, spot().x, spot().z)[0]; view.want = Math.atan2(a[0] - me.x, a[1] - me.z); view.wantFor = 1.6; }
    else speak();
  }
  const nameOf = r => (ui.name ? ui.name(r) : r);
  function send(p, x, z, then) { p.goal = route(p.x, p.z, x, z); p.then = then || null; }
  function speak() {
    const l = step.line; state = S.talk; mark.hide(); input.x = input.y = 0; want = null; panelGoal = 1;
    for (const a of l.before || []) if (!(step.stop.on && `${a.who} ${a.verb}` === step.stop.on)) direct(a);
    if (step.stop.on && !step.stop.done && (l.before || []).some(a => `${a.who} ${a.verb}` === step.stop.on)) { step.stop.done = true; return midnight(); }
    say();
  }
  function say() {
    const l = step.line; state = S.talk; spoken = t;
    if (l.choose) { ui.offer(l.choose); return; }
    if (l.gesture === 'point' || (l.before || []).some(a => a.verb === 'hushes')) glance = t + (l.before && l.before.length ? 4.2 : 3.4); else glance = 0;
    const p = l.who === 'you' ? me : cast[l.who]; sayFor = Math.min(7, 1 + l.text.length * .045);
    for (const q of [me, ...Object.values(cast)]) if (!q.goal) q.act = 'idle'; if (p) { p.act = { talk: 'talk', point: 'point', cheer: 'cheer', laugh: 'laugh', wave: 'wave', shrug: 'talk', sit: 'idle', idle: 'idle' }[l.gesture] || 'talk'; p.saying = t; }
    const pk = trip.peek(); if (pk && pk.line.choose && !pk.moved) { ui.say(l, false); trip.next(); step.line = trip.line; ui.offer(trip.line.choose); } else ui.say(l, true);
  }
  function next() { if (state === S.show && show.t > 2.5 && show.t < 14) { show.t = Math.max(show.t, 13.6); return; } if (state !== S.talk || (trip.line && trip.line.choose) || t - spoken < .25) return; forward(); }
  function choose(tag) { if (state !== S.talk || !trip.choose(tag)) return; ui.chose(tag, trip.line.choose.map(o => o.tag)); if (/^gave/.test(tag)) { me.kind = fem ? 'youf0' : 'youm0'; const a = cast.auntie; if (a) { a.act = 'laugh'; } } forward(); }
  function finish() { state = S.free; panelGoal = 0; done = true; mark.hide(); for (const q of Object.values(cast)) if (!q.goal) q.act = 'cheer'; ui.finish(); }

  // ---------- stage directions: what the whole ground does ----------
  function direct(a) {
    const k = `${a.who} ${a.verb}`;
    if (k === 'crowd hushes') setMood('hush'); else if (k === 'crowd cheers') setMood('cheer'); else if (k === 'drums plays' || k === 'crowd dances') { if (mood === 'hush') setMood('party'); } else if (a.verb === 'walks' && cast[a.who]) { const d = Math.atan2(cast[a.who].x - me.x, cast[a.who].z - me.z); send(cast[a.who], me.x + Math.sin(d) * 1.25, me.z + Math.cos(d) * 1.25); }
  }
  // party: as they came. hush: still, looking at the flag. cheer: arms up. dark: still, looking up.
  function setMood(m) {
    mood = m; moodT = t; if (sound) sound.mood(m);
    for (const p of crowd) { if (['guard', 'platform', 'walker', 'seller'].includes(p.role)) { if (m === 'dark' && p.role === 'platform') p.act = 'stand', p.y = .7; if (m === 'joy' && p.role === 'guard') p.act = 'salute'; continue; }
      if (m === 'party') { p.act = p.home.act; p.turn = p.home.yaw; } else if (m === 'hush' || m === 'dark') { p.act = p.beat ? 'idle' : rnd() < .5 ? 'hush' : 'idle'; p.turn = Math.atan2((m === 'dark' ? 0 : -19) - p.x, -p.z); } else if (p.role === 'drummer') p.act = 'drum'; else if (p.role === 'dancer') p.act = p.home.act; else { p.act = /flag|boy/.test(p.kind) && rnd() < .5 ? 'flag' : 'cheer'; if (m === 'joy') p.turn = Math.atan2(-p.x, -p.z); } }
  }

  // ---------- midnight ----------
  // Dark. The old flag comes down. Dark again. The new one goes up. Then the lights, the roar and the fireworks.
  function midnight() { state = S.show; show = { t: 0, lit: U.uFlood.value.clone() }; ui.quiet(); panelGoal = 0; setMood('dark'); for (const q of [me, ...Object.values(cast)]) { q.act = 'hush'; q.turn = Math.atan2(-q.x, -q.z); } }
  function playMidnight(dt) {
    const s = show, was = s.t; s.t += dt; const f = (a, b) => clamp((s.t - a) / (b - a), 0, 1), hit = a => was < a && s.t >= a, { old, neu } = place.flags;
    const lights = s.t < 14 ? 1 - ease(f(.3, 1.7)) : 1; U.uFlood.value.copy(s.lit).multiplyScalar(lights * (s.t > 14 ? 1 + .5 * Math.exp(-(s.t - 14) * 1.6) : 1)); U.uLamp.value = s.t < 14 ? lerp(1, .3, ease(f(.5, 2))) : 1;
    const beam = s.t < 14 ? Math.min(f(2, 3), 1) * (1 - f(7.3, 7.9)) + f(8.5, 9.1) : 1 - f(14, 15); old.U.uSpot.value = clamp(beam, 0, 1) * .78; neu.U.uSpot.value = clamp(beam, 0, 1) * .45; /* a softer light, so its green stays the darker one of before 1996 */ mark.beam(clamp(beam, 0, 1));
    old.U.uWind.value = lerp(.6, .1, f(2.5, 7)); old.set(1 - ease(f(2.8, 7.3))); if (hit(7.9)) { old.mesh.visible = false; ui.clock(world.after || world.when, '00:00'); } if (hit(8.4)) { neu.mesh.visible = true; ui.clock(world.after || world.when, '00:01'); } neu.U.uWind.value = lerp(.12, .95, f(9.5, 14)); neu.set(ease(f(8.8, 14)));
    if (hit(2.6) && sound) sound.cue('wind'); if (hit(14)) { setMood('joy'); festive = 1; U.uCheer.value = 1; if (sound) sound.cue('roar'); for (const q of [me, ...Object.values(cast)]) q.act = 'cheer'; ui.big('ZAMBIA', world.after || ''); }
    if (s.t > 16.6) { show = { ...s, over: true }; ui.big(''); say(); }
  }

  // ---------- the five parts of the flag, one after the other, while somebody explains them ----------
  function flagTalk() { const l = trip.line, neu = place.flags.neu; let part = 0; if (state === S.talk && l && l.text && /green/i.test(l.text) && /eagle/i.test(l.text)) { const d = t - spoken - .8; part = d > 0 && d < 11 ? Math.min(5, 1 + (d / 2.2 | 0)) : 0; } neu.U.uPart.value = part; return part; }

  // ---------- feet ----------
  const can = (x, z) => place.free(x, z);
  function slide(p, dx, dz, r = .32) { let x = p.x + dx, z = p.z + dz; for (const [bx, bz, br] of place.blocks) { const d = Math.hypot(x - bx, z - bz), q = br + r; if (d < q) { const k = d || 1; x = bx + (x - bx) / k * q; z = bz + (z - bz) / k * q; } } if (can(x, z)) { p.x = x; p.z = z; } else if (can(x, p.z)) p.x = x; else if (can(p.x, z)) p.z = z; else return false; return true; }
  function follow(p, dt, pace) { const g = p.goal[0], dx = g[0] - p.x, dz = g[1] - p.z, d = Math.hypot(dx, dz), v = Math.min(pace, .8 + d * 2.2); if (d < .12 + (p.goal.length > 1 ? .7 : 0)) { p.goal.shift(); if (!p.goal.length) { p.goal = null; p.speed = 0; if (p.then) p.then(); } return; } p.yaw += turnTo(p.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-dt * 9)); p.speed = v; const ox = p.x, oz = p.z; slide(p, dx / d * v * dt, dz / d * v * dt, .2); if (Math.hypot(p.x - ox, p.z - oz) < v * dt * .2) { p.stuck = (p.stuck || 0) + dt; if (p.stuck > .5) { const s = p.stuck > 1.4 ? 2 : 1; slide(p, dz / d * v * dt * s, -dx / d * v * dt * s, .2); } if (p.stuck > 3) { p.x = g[0]; p.z = g[1]; p.stuck = 0; } } else p.stuck = 0; }
  function walkMe(dt) {
    const m = Math.hypot(input.x, input.y); me.speed = 0;
    if (m > .12 && (state === S.walk || state === S.free)) { want = null; const a = view.yaw + Math.atan2(-input.x, input.y), v = 4 * Math.min(1, m); me.yaw += turnTo(me.yaw, a) * (1 - Math.exp(-dt * 11)); slide(me, Math.sin(a) * v * dt, Math.cos(a) * v * dt); me.speed = v; for (const p of crowd) { if (!p.show || p.role === 'walker') continue; const dx = me.x - p.x, dz = me.z - p.z, d = Math.hypot(dx, dz); if (d < .62 && d > .01) slide(me, dx / d * (.62 - d), dz / d * (.62 - d)); } view.wantFor = 0; if (Math.abs(input.x) > .2 || t - view.drag > 1.2) view.yaw += turnTo(view.yaw, a) * dt * .95 * Math.min(1, m); ui.moved(); }
    else if (want) { me.goal = want; follow(me, dt, 4.2); want = me.goal; me.goal = null; if (me.speed && t - view.drag > 1.2) view.yaw += turnTo(view.yaw, me.yaw) * dt * 1.5; if (!want) me.speed = 0; }
    if (!me.speed && (state === S.walk || state === S.free) && me.act !== 'idle' && !done) me.act = 'idle';
  }
  // Close enough to the people of the story? Then they start to talk; nobody has to find a button.
  function arrive() { if (state !== S.walk || !step) return; const s = spot(), p = cast[first()], d = Math.hypot(me.x - s.x, me.z - s.z), dp = Math.hypot(me.x - p.x, me.z - p.z); if ((d < 1.3 || dp < 2.4) && !p.goal) { want = null; state = S.talk; me.goal = d > .4 ? [[s.x, s.z]] : null; speak(); } }

  // ---------- the camera ----------
  const A = new THREE.Vector3(), B = new THREE.Vector3();
  function camera(dt) {
    const tall = height > width; cam.fov += ((state === S.show ? (tall ? 74 : 58) : state === S.talk ? (tall ? 58 : 44) : tall ? 70 : 56) - cam.fov) * (1 - Math.exp(-dt * 2.5)); let k = 1 - Math.exp(-dt * 4);
    if (state === S.show) { const s = show.t, near = ease(clamp(s / 3, 0, 1)); A.set(me.x + 1.7 - near * 1.2, 1.5 + near * .35, me.z + 4.3 + near * .6); const h = s < 8.2 ? place.flags.old : place.flags.neu, y = 1.6 + 13 * h.up; B.set(.9, lerp(3.4, 2.2 + y * .62, near), 0); if (s > 14) B.y = lerp(B.y, 11.5, ease(clamp((s - 14) / 1.5, 0, 1))); k = 1 - Math.exp(-dt * 2.2); }
    else if (state === S.talk && step) {
      const l = step.line, sp = l.who && l.who !== 'you' && cast[l.who] ? cast[l.who] : cast[first()] || me, L = step.stop.look, part = place.flags.neu.U.uPart.value; if (part && place.flags.neu.up > .9) { A.set(me.x + .4, 1.9, me.z + 2.6); B.set(2.2, 13.4, 0); cam.fov += ((tall ? 34 : 24) - cam.fov) * (1 - Math.exp(-dt * 2.5)); }
      else if (glance > t) { const d = Math.hypot(L.x - me.x, L.z - me.z) || 1, ux = (L.x - me.x) / d, uz = (L.z - me.z) / d; A.set(me.x + ux * .3 + uz * 1.1, 2.5, me.z + uz * .3 - ux * 1.1); B.set(L.x, L.y, L.z); cam.fov += (clamp(Math.atan(5.5 / d) * 114 * (tall ? 1.5 : 1), tall ? 46 : 30, tall ? 66 : 50) - cam.fov) * (1 - Math.exp(-dt * 3)); } // see what they point at
      else { // over your shoulder, with the speaker's face clear of your back
        const dx = me.x - sp.x, dz = me.z - sp.z, d = Math.hypot(dx, dz) || 1, ux = sp === me ? Math.sin(me.yaw + Math.PI) : dx / d, uz = sp === me ? Math.cos(me.yaw + Math.PI) : dz / d, side = ((L.x - sp.x) * uz - (L.z - sp.z) * ux) > 0 ? 1 : -1, q = tall ? 1.15 : 1.25;
        if (l.who === 'you') { A.set(me.x - ux * 2.5 + uz * side * 1.1, 1.75, me.z - uz * 2.5 - ux * side * 1.1); B.set(me.x, 1.45, me.z); } // your own face when you speak
        else { A.set(me.x + ux * 1.5 - uz * side * q, 1.85, me.z + uz * 1.5 + ux * side * q); B.set(sp.x - ux * .3, 1.42 + .1, sp.z - uz * .3); }
        if (!place.open(A.x, A.z, A.y)) { A.x = lerp(A.x, me.x, .6); A.z = lerp(A.z, me.z, .6); } } k = 1 - Math.exp(-dt * 3.4);
    } else { if (view.wantFor > 0) { view.wantFor -= dt; view.yaw += turnTo(view.yaw, view.want) * (1 - Math.exp(-dt * 2.6)); } const d = view.dist * (tall ? 1.05 : 1), y = view.yaw; let q = d; const gx = -Math.sin(y), gz = -Math.cos(y), cy = 1.7 + Math.sin(view.pitch) * d; while (q > 1.2 && !place.open(me.x + gx * q, me.z + gz * q, cy * q / d)) q -= .25; A.set(me.x + gx * q, lerp(1.9, cy, q / d), me.z + gz * q); B.set(me.x - gx * 3, 1.45 + (tall ? .35 : .1), me.z - gz * 3); k = 1 - Math.exp(-dt * 9); }
    if (cut) { at.copy(A); aim.copy(B); cut = false; } at.lerp(A, k); aim.lerp(B, k); cam.position.copy(at); cam.lookAt(aim);
    panel += (panelGoal - panel) * (1 - Math.exp(-dt * 6)); const cover = ui.cover ? ui.cover() : { x: 0, y: 0 }; cam.aspect = width / height; if (panel > .01 && (cover.x || cover.y)) cam.setViewOffset(width, height, cover.x * panel * .5, cover.y * panel * .5, width, height); else cam.clearViewOffset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }

  // ---------- small kindnesses: people near you turn and greet ----------
  function greet(dt) { hold -= dt; for (const p of crowd) { if (p.turn != null) { p.yaw += turnTo(p.yaw, p.turn) * (1 - Math.exp(-dt * 4)); } if (p.role === 'walker' || p.role === 'guard' || p.role === 'platform') continue; const dx = me.x - p.x, dz = me.z - p.z, d = dx * dx + dz * dz; if (d < 9) { p.look = turnTo(p.yaw, Math.atan2(dx, dz)); if (hold < 0 && d < 5 && Math.abs(p.look) < 1.2 && (mood === 'party' || mood === 'joy') && (state === S.walk || state === S.free)) { hold = 6; const was = p.act; p.act = 'wave'; p.back = t + 1.8; p.was = was; ui.bubble(mood === 'joy' ? 'Zambia!' : 'Kwacha!', () => project(p.x, 2.05 * p.tall, p.z)); } } else p.look = 0; if (p.back && t > p.back) { p.act = p.was; p.back = 0; } } }
  const pv = new THREE.Vector3(); function project(x, y, z) { pv.set(x, y, z).project(cam); return { x: (pv.x + 1) / 2 * width, y: (1 - pv.y) / 2 * height, seen: pv.z < 1 && Math.abs(pv.x) < 1 && Math.abs(pv.y) < 1, behind: pv.z > 1 }; }

  // ---------- one picture ----------
  let lv = clamp(level, 1, LEVELS.length - 1), flash = 0;
  let n = 0; const who = p => { if (p.asKind !== p.kind) { p.asKind = p.kind; p.as = LIZ.fineWalker(p, look.id, p.nth ?? (p.nth = n++)); } return p.as; };
  function inDetail(dt) { for (const p of close) p.fine = false; const Q = LEVELS[lv], far = Q.far || 20;
    if ((sorted -= dt) < 0) { sorted = .2; const [fx, , fz] = cam.dir, cx = cam.position.x, cz = cam.position.z; for (const p of people.list) p.d2 = (p.x - cx) ** 2 + (p.z - cz) ** 2 - (p.always ? 300 : 0); close = people.list.filter(p => p.show && who(p) && p.d2 < (far * (chosen.has(p) ? 1.2 : 1)) ** 2 && (p.always || (p.x - cx) * fx + (p.z - cz) * fz > -1.2)).sort((a, b) => a.d2 - b.d2).slice(0, Q.detailed || 16); chosen = new Set(close); }
    detail.draw(dt, t, cam, close, far * 1.3); }
  function fit() { const q = LEVELS[lv]; renderer.setPixelRatio(Math.min(dpr, q.px)); renderer.setSize(width, height, false); place.stand.show(q.stand); place.sky.px.value = Math.min(dpr, q.px); if (fire) fire.mesh.material.uniforms.px.value = Math.min(dpr, q.px); } fit();
  // Draws one of each detailed person behind the loading picture, so that no model is sent to the chip while you walk.
  function warm(i) { const ids = Object.keys(LIZ.FINE_WHO); if (!detail || i >= ids.length) return false; camera(.016); const d = cam.dir, p = people.add({ kind: 'man', x: cam.position.x + d[0] * 5, z: cam.position.z + d[2] * 5, always: true }); p.as = { id: ids[i], wears: LIZ.FINE_WHO[ids[i]].g === 'f' ? ['wrap', 'scarf', 'baby', 'flag'] : ['hat', 'cane', 'flag'], cloth: '#25314f', print: '#f6e2b0', pattern: 2 }; detail.draw(.016, t, cam, [p], 99); people.remove(p); people.draw(.016, t, cam, 190); renderer.render(sc, cam); return true; }
  // The page calls this behind a dark picture, never while you look.
  function graphics(level, detailed) { lv = clamp(level, 1, LEVELS.length - 1); if (detail && !detailed) { detail.group.visible = false; for (const p of people.list) p.fine = false; detail = null; close = []; } fit(); }
  function update(dt) {
    t += dt; U.uTime.value = t; place.step(dt, t, me);
    for (const p of Object.values(cast)) { if (p.goal) { const far = Math.hypot(p.x - me.x, p.z - me.z), pace = state === S.walk && far > 11 ? 2.6 : 4.4; follow(p, dt, pace); } else { p.speed = 0; const look = state === S.talk || state === S.walk ? Math.atan2(me.x - p.x, me.z - p.z) : p.turn ?? p.yaw; let y = look; if (state === S.talk && step && step.line.who === p.who && step.line.gesture === 'point' && step.stop.look) { const g = Math.atan2(step.stop.look.x - p.x, step.stop.look.z - p.z); y = p.yaw + turnTo(p.yaw, look) * .0 + 0; y = look + turnTo(look, g) * .62; } p.yaw += turnTo(p.yaw, y) * (1 - Math.exp(-dt * 6)); } p.warm = warmAt(p.x, p.z); const talking = state === S.talk && p.saying && t - p.saying < sayFor && step && (step.line.who === p.who || step.line.choose); p.mouth = talking ? Math.abs(Math.sin(t * 9 + p.phase)) * .9 : 0; if (p.saying && t - p.saying > sayFor && ['talk', 'point', 'laugh', 'wave'].includes(p.act)) p.act = 'idle'; }
    if (state === S.talk && me.goal) { follow(me, dt, 3); } else if (state === S.talk && step) { me.speed = 0; const who = step.line.who && step.line.who !== 'you' ? cast[step.line.who] : cast[first()]; if (who) me.yaw += turnTo(me.yaw, Math.atan2(who.x - me.x, who.z - me.z)) * (1 - Math.exp(-dt * 7)); me.mouth = step.line.who === 'you' && t - spoken < sayFor ? Math.abs(Math.sin(t * 9)) * .9 : 0; if (step.line.who !== 'you') me.act = 'idle'; } else if (state !== S.show) walkMe(dt); else { me.speed = 0; me.yaw += turnTo(me.yaw, Math.atan2(-me.x, -me.z)) * (1 - Math.exp(-dt * 5)); } me.warm = warmAt(me.x, me.z);
    arrive(); if (state === S.show) playMidnight(dt); flagTalk(); greet(dt); if (mood === 'cheer' && t - moodT > 4) setMood('party');
    const cheerGoal = mood === 'joy' ? Math.max(.55, 1 - (t - moodT - 9) * .05) : mood === 'cheer' ? .85 : mood === 'party' ? .22 : 0; U.uCheer.value += (cheerGoal - U.uCheer.value) * (1 - Math.exp(-dt * 2.4));
    if (festive && fire) { const far = Math.hypot(aim.x - at.x, aim.z - at.z) || 1, c = fire.step(dt, { big: t - moodT < 14, frameMs: 12, spread: place.spark.spread, lift: place.spark.lift, x: at.x + (aim.x - at.x) / far * 62, z: at.z + (aim.z - at.z) / far * 62 }), g = .3 + .16 * Math.sin(t * 7.3) * Math.sin(t * 3.1); U.uFlash.value.set(c[0] * g, c[1] * g, c[2] * g); if (sound && (flash -= dt) < 0) { flash = .35 + rnd() * .9; sound.cue('pop'); } }
    camera(dt); if (state === S.walk && step) { const r = route(me.x, me.z, spot().x, spot().z); mark.path(me, r, t); const p = cast[first()]; mark.over(p.x, 2.2 * p.tall + (p.kind === 'elder' ? .1 : 0), p.z, t); ui.arrow(project(p.x, 2.1, p.z), Math.hypot(p.x - me.x, p.z - me.z)); } else ui.arrow(null);
    const q = LEVELS[lv]; if (detail) inDetail(dt); people.draw(dt, t, cam, q.people); if (sound) sound.at(me, view.yaw, { drums: [15.2, 30], cheer: U.uCheer.value });
  }
  return {
    begin, next, choose, input, view, cam, me, cast, U, place, people, trip, get state() { return state; }, get step() { return step; }, get t() { return t; }, get level() { return lv; }, get show() { return show; }, project, fit,
    graphics, warm, get detail() { return detail; }, frame(dt) { update(Math.min(.1, dt)); renderer.render(sc, cam); },
    resize(w, h) { width = w; height = h; fit(); },
    // tap the ground, or the next person: you walk there
    go(px, py) { if (state !== S.walk && state !== S.free) return; A.set(px / width * 2 - 1, 1 - py / height * 2, .5).unproject(cam).sub(cam.position); if (A.y > -.002) return state === S.walk ? follow_() : undefined; const d = -cam.position.y / A.y, x = cam.position.x + A.x * d, z = cam.position.z + A.z * d; if (step && state === S.walk) { const p = cast[first()], q = project(p.x, 1, p.z); if (Math.hypot(q.x - px, q.y - py) < 60) return follow_(); } want = route(me.x, me.z, x, z); },
    take() { follow_(); }, turn(dx, dy) { view.yaw -= dx; view.pitch = clamp(view.pitch + dy, -.05, .7); view.drag = t; view.wantFor = 0; },
    stop() { state = 'gone'; },
  };
  function follow_() { if (state === S.walk && step) { want = route(me.x, me.z, spot().x, spot().z); view.drag = -9; } }
}

// The ring, the arrow, the dotted way and the beam on the flag. All simple shapes that glow.
function markers(THREE, U) {
  const g = new THREE.Group(), add = (geo, frag, o = {}) => { const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: o.solid ? THREE.NormalBlending : THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, k: { value: 1 } }, vertexShader: 'varying vec2 v; varying vec3 n; varying float side; void main(){ v = uv; n = normal; vec4 w = modelMatrix * vec4(position, 1.); side = abs(dot(normalize((modelMatrix * vec4(normal, 0.)).xyz), normalize(w.xyz - cameraPosition))); gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: 'precision highp float; varying vec2 v; varying vec3 n; varying float side; uniform float uTime, k; void main(){ ' + frag + ' }' })); m.frustumCulled = false; m.renderOrder = o.order || 4; g.add(m); return m; };
  const flat = new THREE.PlaneGeometry(1, 1); flat.rotateX(-Math.PI / 2);
  const ring = add(flat, 'float r = length(v - .5) * 2., w = fract(uTime * .6); float a = smoothstep(.1, 0., abs(r - .78)) + smoothstep(.12, 0., abs(r - w)) * (1. - w) * .8; gl_FragColor = vec4(vec3(1., .72, .2) * a * k, 1.);'); ring.scale.set(2.6, 1, 2.6);
  const arrow = add(new THREE.ConeGeometry(.17, .34, 4), 'gl_FragColor = vec4(mix(vec3(.94, .46, .02), vec3(1., .82, .3), n.x * .5 + .5), 1.);', { solid: 1, order: 8 }); arrow.scale.y = -1; arrow.material.transparent = false; arrow.material.depthWrite = true;
  const dots = []; for (let i = 0; i < 16; i++) { const d = add(flat, 'float r = length(v - .5) * 2.; gl_FragColor = vec4(vec3(1., .74, .28) * smoothstep(1., .35, r) * k, 1.);'); d.scale.set(.34, 1, .34); dots.push(d); }
  const beam = add(new THREE.BeamGeometry([-20, .6, 24], [1.6, 9.5, 0], 3.2, 20), 'gl_FragColor = vec4(vec3(.75, .82, 1.) * .16 * k * side * side * pow(v.y, 1.4), 1.);'); beam.visible = false;
  const on = v => { ring.visible = arrow.visible = v; for (const d of dots) d.visible = v; }; on(false);
  return { group: g, hide() { on(false); }, to(p) { on(true); ring.position.set(p.x, .05, p.z); }, beam(k) { beam.visible = k > .01; beam.material.uniforms.k.value = k; },
    over(x, y, z, t) { ring.position.set(x, .05, z); arrow.position.set(x, y + .2 + Math.abs(Math.sin(t * 3)) * .16, z); arrow.rotation.y = t * 2; },
    path(me, route, t) { let x = me.x, z = me.z, i = 0, left = 1.1 + (1 - (t * 1.1) % 1) * 1.2; for (const [gx, gz] of route) { const d = Math.hypot(gx - x, gz - z); let q = left; while (q < d && i < dots.length) { const e = dots[i++]; e.visible = true; e.position.set(x + (gx - x) * q / d, .045, z + (gz - z) * q / d); e.material.uniforms.k.value = (1 - i / dots.length) * .75; q += 1.2; } left = q - d; x = gx; z = gz; } for (; i < dots.length; i++) dots[i].visible = false; } };
}
Object.assign(LIZ, { Walk, WALK_LEVELS: LEVELS });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
