// COORDINATION: plays a scene line by line and keeps words, people and camera in step.
// For each line it: runs the stage directions first (people walk, turn, cheer) and waits for them,
// then the speaker gestures, the listeners and the people nearby turn to face the speaker,
// the camera frames the speaker (a wide shot when the words talk about a crowd),
// and a check confirms the picture keeps the promises the words make.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};
const GESTURE_MOVE = { talk: 'Talk', wave: 'Waving', point: 'Talk', cheer: 'Cheering', laugh: 'Cheering', sit: 'Sit_Chair_Idle', idle: 'Idle_A', shrug: 'Talk' };
const WALK_SPEED = 1.5, STOP_AT = 1.3;

function Director(g, stage) {
  let sc = null, line = -1, token = 0;
  const log = root.LIZ_CHECKS = root.LIZ_CHECKS || [];
  const yawTo = LIZ.yawTo;
  // In a scene in mourning nobody throws their arms up: cheers and laughs become quiet talk or standing still.
  const solemn = () => !!sc && sc.tone === 'mourning';
  const calm = (move, still = 'Talk') => (solemn() && move === 'Cheering' ? still : move);
  async function play(scene) { sc = scene; line = -1; token++; await stage.build(scene); g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open, cut: true }); return scene; }
  const near = (p, r) => stage.extras.filter(x => x.mesh.visible && !x.path && x.mesh.position.distanceTo(p.mesh.position) < r);
  // One stage direction. Returns a promise that ends when the movement is done.
  function direct(a) {
    const p = stage.who(a.who), t = a.target ? stage.who(a.target) : null;
    if (a.who === 'flag' && a.verb === 'rises' && stage.props.flagpole) { const fp = stage.props.flagpole; g.frame({ kind: 'look', at: fp.top, side: stage.side }); fp.raise(); for (const x of stage.extras) { x.face = yawTo(x.mesh.position, fp.top); x.play('Idle_A', .4); } return wait(3200).then(() => { for (const x of stage.extras) x.play('Cheering', .3); }); }
    if ((a.who === 'drums' || a.who === 'radio') && stage.props[a.who === 'drums' ? 'drums' : 'radio']) { stage.props[a.who === 'drums' ? 'drums' : 'radio'].play(); return wait(600); }
    if (a.verb === 'hushes') { const focus = stage.props.stage ? stage.props.stage.front : stage.centre; for (const x of stage.extras) if (!x.path) { x.play('Idle_A', .5); x.face = yawTo(x.mesh.position, focus); } if (stage.props.stage) g.frame({ kind: 'look', at: stage.props.stage.front, side: stage.side }); return wait(1800); }
    if (a.who === 'crowd' || a.who === 'everyone') {
      if (a.verb === 'dances') for (const x of stage.extras) if (!x.path) x.play(Math.random() < .6 ? 'Cheering' : 'Talk', .3);
      if (a.verb === 'looks' && t) for (const x of near(t, 14)) x.face = yawTo(x.mesh.position, t.mesh.position);
      if (a.verb === 'cheers' || a.verb === 'waves') for (const x of stage.extras) if (!x.path) x.play(a.verb === 'cheers' ? 'Cheering' : 'Waving', .3, true);
      return Promise.resolve();
    }
    if (!p) return Promise.resolve();
    if (a.verb === 'walks' && t) return walkTo(p, t);
    if (a.verb === 'turns' && t) { p.face = yawTo(p.mesh.position, t.mesh.position); return wait(400); }
    if (a.verb === 'looks' && t) { p.face = yawTo(p.mesh.position, t.mesh.position); return wait(300); }
    p.play({ cheers: 'Cheering', waves: 'Waving', points: 'Talk', laughs: 'Cheering', sits: 'Sit_Chair_Idle' }[a.verb] || 'Idle_A', .25, a.verb !== 'sits');
    return wait(700);
  }
  const wait = ms => new Promise(ok => setTimeout(ok, ms));
  function walkTo(p, t) {
    const from = p.mesh.position, to = t.mesh.position, d = from.distanceTo(to);
    if (d <= STOP_AT + .05) { p.face = yawTo(from, to); return wait(200); }
    const goal = to.clone().add(from.clone().sub(to).setLength(STOP_AT));
    return new Promise(ok => { p.walk = { goal, t, done: ok, until: performance.now() + 6000 }; p.play('Walking_A', .2); });
  }
  // Show line i. Resolves with the line once the people are in place and the camera has its shot.
  async function say(i) {
    if (!sc || !sc.lines[i]) return null;
    const my = token; line = i; const l = sc.lines[i];
    if (l.before.length) { try { g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open }); await Promise.race([Promise.all(l.before.map(a => { try { return direct(a); } catch (e) { console.error(e); } })), wait(7000)]); } catch (e) { console.error(e); } }
    if (!sc || my !== token || line !== i) return l; // the player has read on: leave the picture to the newer line
    // The words always get shown: a person who failed to load, or a camera that cannot find its shot, never stops the story.
    const sp = stage.who(l.who), listeners = sc.cast.filter(r => r !== l.who).map(stage.who).filter(p => p && p.mesh && p.mesh.visible);
    const main = sp ? listeners.slice().sort((a, b) => a.mesh.position.distanceTo(sp.mesh.position) - b.mesh.position.distanceTo(sp.mesh.position))[0] : listeners[0];
    try {
    if (sp) { sp.play(calm(GESTURE_MOVE[l.gesture] || 'Talk'), .2, l.gesture !== 'sit'); if (main) sp.face = yawTo(sp.mesh.position, main.mesh.position); }
    for (const p of listeners) if (sp) p.face = yawTo(p.mesh.position, sp.mesh.position);
    const mood = LIZ.MOOD_LOOK[sc.crowd.mood] || {};
    if (sp && mood.face !== 'around' && mood.face !== 'line') for (const x of near(sp, 10)) x.face = yawTo(x.mesh.position, sp.mesh.position);
    const claims = LIZ.claimsOf(l.text);
    g.frame(claims.crowd ? { kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open, on: sp, cut: i === 0 } : { kind: 'two', speaker: sp, listener: main, side: stage.side, cut: i === 0 });
    } catch (e) { console.error('[story] line', i + 1, 'shown without its picture:', e); }
    setTimeout(() => { if (my === token) check(l); }, 1400);
    return l;
  }
  // The check: speaker on screen, crowd as big as the words say, night when the words say night.
  function check(l) {
    const sp = stage.who(l.who), issues = [], c = LIZ.claimsOf(l.text);
    if (!sp || !sp.mesh.visible || !g.onScreen(sp.mesh)) issues.push(`${l.who} speaks but is not on screen`);
    const seen = stage.extras.filter(p => p.mesh.visible && g.onScreen(p.mesh)).length;
    if (c.crowd && seen < (g.light ? 5 : 10)) issues.push(`the words promise ${c.why.join(', ')}, but only ${seen} people in the crowd are on screen`);
    if (c.night && !LIZ.isNight(sc.time)) issues.push('the words say night, but the scene is set in daylight');
    const rec = { scene: sc.file, line: line + 1, ok: !issues.length, issues, seen };
    log.push(rec); if (log.length > 300) log.shift();
    if (issues.length) console.warn('[story check]', sc.file, 'line', line + 1 + ':', issues.join('; '));
    return rec;
  }
  function end() { return Promise.all((sc ? sc.after : []).map(direct)); }
  // Every frame: walkers move, everyone else turns smoothly to the way they should face.
  let beatT = 0, drift = 0, hush = 0; // hush: seconds of quiet in which nobody in the crowd starts anything new
  const MOOD_ACTS = { celebrating: ['Cheering', 'Talk', 'Cheering', 'Idle_A'], gathering: ['Talk', 'Idle_A'], watching: ['Idle_A'], queue: ['Idle_A', 'Talk'], angry: ['Cheering', 'Talk'], busy: ['Walking_A'], quiet: ['Idle_A', 'Talk'] };
  function update(dt) {
    if (!sc) return;
    // ambient beats: every so often a few people in the crowd change what they are doing, within the scene's mood,
    // and the camera drifts a little, so the street never freezes while someone reads
    beatT -= dt; drift += dt; hush = Math.max(0, hush - dt);
    if (beatT <= 0 && !hush) { beatT = g.light ? 2.6 : 1.4; const acts = MOOD_ACTS[sc.crowd.mood] || MOOD_ACTS.quiet, pick = stage.extras.filter(x => !x.path && !x.walk); for (let k = 0; k < Math.min(3, pick.length); k++) { const x = pick[(Math.random() * pick.length) | 0]; x.play(acts[(Math.random() * acts.length) | 0], .4); } }
    g.drift && g.drift(Math.sin(drift * .25) * .0009);
    const k = 1 - Math.exp(-dt * 7);
    for (const p of [...stage.extras, ...Object.values(stage.cast), g.player()]) {
      if (!p || !p.mesh.visible || p.path) continue;
      if (p.walk) {
        const w = p.walk, pos = p.mesh.position, d = w.goal.clone().sub(pos); d.y = 0; const len = d.length();
        if (len < .08 || performance.now() > w.until) { p.walk = null; p.play('Idle_A', .25); p.face = yawTo(pos, w.t.mesh.position); w.done(); }
        else { pos.addScaledVector(d.normalize(), Math.min(len, WALK_SPEED * dt)); p.face = Math.atan2(d.x, d.z); }
      }
      if (p.face == null) continue;
      let a = p.face - p.mesh.rotation.y; a = Math.atan2(Math.sin(a), Math.cos(a)); p.mesh.rotation.y += a * k;
    }
  }
  // A moment card's verb ("Watch the handover", "Dance with the crowd", "Ask why...") becomes something the scene does,
  // while the card's text stays on screen. Contributors get this for free by starting a moment with one of these verbs.
  const VERB_BEAT = { watch: 'watch', see: 'watch', look: 'watch', dance: 'dance', celebrate: 'dance', cheer: 'dance', sing: 'dance', join: 'dance',
    ask: 'talk', hear: 'talk', learn: 'talk', find: 'talk', meet: 'talk', count: 'talk', listen: 'talk', read: 'read', check: 'read',
    queue: 'queue', wait: 'queue', line: 'queue', vote: 'vote', chant: 'dance', honk: 'dance', laugh: 'dance', stand: 'watch', walk: 'walk', go: 'walk', follow: 'walk', visit: 'walk', buy: 'walk', pay: 'walk', ride: 'walk' };
  VERB_BEAT.stand = 'still'; VERB_BEAT.mourn = 'still'; VERB_BEAT.remember = 'still'; VERB_BEAT.pray = 'still'; VERB_BEAT.light = 'still'; // respect: the street goes quiet and stays quiet
  function moment(text) {
    if (!sc) return 'none';
    const verb = String(text || '').trim().split(/\s+/)[0].toLowerCase().replace(/[^a-z]/g, ''), asked = VERB_BEAT[verb] || 'talk', wanted = stage.room && ['walk', 'vote', 'queue'].includes(asked) ? 'talk' : asked, beat = solemn() && (wanted === 'watch' || wanted === 'dance') ? 'still' : wanted; // nobody walks through the walls of a home
    const me = g.player(), guide = stage.who(sc.cast.find(r => r !== 'you')), crowd = stage.extras.filter(x => !x.path);
    token++; // a new beat replaces any unfinished one
    if (beat === 'watch') { g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open }); const focus = stage.props.stage ? stage.props.stage.front : stage.centre; for (const x of crowd) { x.play('Idle_A', .5); x.face = yawTo(x.mesh.position, focus); } if (me) me.face = yawTo(me.mesh.position, focus); const my = token; setTimeout(() => { if (my !== token) return; for (const x of crowd) x.play('Cheering', .3); if (me) me.play('Cheering', .3, true); }, 1800); }
    else if (beat === 'still') { const focus = guide ? guide.mesh.position : stage.centre; for (const x of crowd) { x.play('Idle_A', .6); x.face = yawTo(x.mesh.position, focus); } if (me) { me.play('Idle_A', .4); if (guide) me.face = yawTo(me.mesh.position, focus); } hush = 6; g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open, on: me }); }
    else if (beat === 'dance') { if (stage.props.drums) stage.props.drums.play(); for (const x of crowd) x.play(Math.random() < .7 ? 'Cheering' : 'Talk', .3); if (me) me.play('Cheering', .3); g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open, on: me }); }
    else if (beat === 'read') { if (me) { me.play('Idle_A', .3); if (guide) { me.face = yawTo(me.mesh.position, guide.mesh.position); g.frame({ kind: 'two', speaker: me, listener: guide, side: stage.side }); } } }
    else if (beat === 'queue') { crowd.slice(0, 8).forEach((x, i) => { x.walk = null; const spot = x.mesh.position.clone(); spot.x = stage.centre.x + 2.5 + i * .85; spot.z = stage.centre.z + stage.side * 2; walkTo(x, { mesh: { position: spot.clone().add(new (spot.constructor)(-1, 0, 0)) } }); }); if (me) me.face = -Math.PI / 2; g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open }); }
    else if (beat === 'vote' || beat === 'walk') { if (me) { const to = me.mesh.position.clone(); to.x += beat === 'vote' ? 3 : 4; to.z += stage.side * (beat === 'vote' ? 1.5 : 0); walkTo(me, { mesh: { position: to } }).then(() => { if (guide) me.face = yawTo(me.mesh.position, guide.mesh.position); }); } g.frame({ kind: 'wide', centre: stage.centre, side: stage.side, open: stage.open, on: me }); }
    else { if (guide && me) { guide.play('Talk', .2, true); guide.face = yawTo(guide.mesh.position, me.mesh.position); me.face = yawTo(me.mesh.position, guide.mesh.position); g.frame({ kind: 'two', speaker: guide, listener: me, side: stage.side }); } }
    return beat;
  }
  function stop() { token++; sc = null; stage.clear(); }
  return { play, say, check, end, update, stop, moment, VERB_BEAT, get scene() { return sc; }, get line() { return line; } };
}

Object.assign(LIZ, { GESTURE_MOVE, Director });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
