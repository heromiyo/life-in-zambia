// JOURNEY: turns a story scene into a walk. It knows which words belong to which spot, and nothing about drawing.
// It runs in the browser and in Node (tools/test-walk.js plays every road through it).
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};

// Reads a .world file (content/worlds). Every mistake is told in plain words.
function parseWorld(text, file = 'world') {
  const w = { file, stops: [], sources: [], guesses: [], start: null }, errors = [];
  String(text).replace(/\r/g, '').split('\n').forEach((raw, i) => {
    const t = raw.trim(), at = `${file}, line ${i + 1}`; if (!t || t.startsWith('#')) return;
    const m = /^([a-z]+)\s*:\s*(.+)$/i.exec(t); if (!m) return errors.push(`${at}: write each line as "key: value".`);
    const k = m[1].toLowerCase(), v = m[2].trim(), cells = v.split('|').map(s => s.trim());
    if (k === 'stop') {
      const s = { id: cells[0], people: {}, you: null, look: null, clock: '', on: '' };
      for (const c of cells.slice(1)) { const nums = c.split(/\s+/).slice(1).map(Number);
        if (/^you\b/.test(c)) s.you = { x: nums[0], z: nums[1] }; else if (/^look\b/.test(c)) s.look = { x: nums[0], y: nums[1], z: nums[2] }; else if (/^clock\b/.test(c)) s.clock = c.slice(6).trim(); else if (/^on\b/.test(c)) s.on = c.slice(3).trim();
        else for (const p of c.split(',')) { const q = /^\s*([a-z-]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*$/.exec(p); if (!q) errors.push(`${at}: I can't read "${p.trim()}". Write who stands there and where, for example "elder 1.5 38.6".`); else s.people[q[1]] = { x: +q[2], z: +q[3] }; } }
      if (!Object.keys(s.people).length) errors.push(`${at}: say who stands at "${s.id}".`); if (!s.you || [s.you.x, s.you.z].some(Number.isNaN)) errors.push(`${at}: say where the player stops, for example "you 0 41".`); if (!s.look || [s.look.x, s.look.y, s.look.z].some(Number.isNaN)) errors.push(`${at}: say what they look at, for example "look 0 4 0".`);
      w.stops.push(s);
    } else if (k === 'start') { const q = v.split(/\s+/); w.start = { x: +q[0], z: +q[1], yaw: { north: Math.PI, south: 0, east: Math.PI / 2, west: -Math.PI / 2 }[q[2]] ?? Math.PI }; }
    else if (k === 'source') w.sources.push({ text: cells[0], from: cells[1] || '', url: cells[2] || '' }); else if (k === 'guess') w.guesses.push(v);
    else if (['scene', 'place', 'when', 'after'].includes(k)) w[k] = v; else errors.push(`${at}: I don't know "${k}". Use scene, place, when, after, start, stop, source or guess.`);
  });
  for (const k of ['scene', 'place', 'start']) if (!w[k]) errors.push(`${file}: add "${k}:".`); if (!w.stops.length) errors.push(`${file}: add at least one "stop:".`); if (!w.sources.length) errors.push(`${file}: add a "source:" for what the place looked like.`);
  return { world: w, errors };
}

// Where are these words said? Stay at this stop while its people speak; otherwise go on to the next stop that has the speaker.
// A stop with "on flag rises" opens only with that stage direction. Nobody is ever sent back, and nobody is ever left without a place.
function stopFor(line, stops, now) {
  const act = (line.before || []).map(a => `${a.who} ${a.verb}`);
  const waits = stops.findIndex((s, i) => i >= now && s.on && act.includes(s.on)); if (waits >= 0) return waits;
  if (line.choose || line.who === 'you' || now < 0) return Math.max(0, now); if (stops[now].people[line.who]) return now;
  for (let i = now + 1; i < stops.length; i++) if (!stops[i].on && stops[i].people[line.who]) return i; return now;
}

// The player's way through. picks: the choices already made in this life (never changed here; the game keeps them).
function Journey(scene, world, picks = []) {
  const made = new Set(picks), stops = world.stops; let k = -1, stop = -1; const fits = l => !l.only || made.has(l.only);
  const after = i => { let j = i + 1; while (j < scene.lines.length && !fits(scene.lines[j])) j++; return j; };
  return {
    get stop() { return stop; }, get k() { return k; }, get line() { return scene.lines[k] || null; }, picked: [],
    // the next step: { line, stop, moved } or null at the end
    next() { k = after(k); const line = scene.lines[k]; if (!line) return null; const s = stopFor(line, stops, stop), moved = s !== stop; stop = s; return { line, stop: stops[s], index: s, moved }; },
    peek() { const line = scene.lines[after(k)]; return line ? { line, moved: stopFor(line, stops, stop) !== stop } : null; },
    choose(tag) { const l = scene.lines[k]; if (!l || !l.choose) return false; for (const o of l.choose) made.delete(o.tag); made.add(tag); this.picked.push({ tag, others: l.choose.map(o => o.tag) }); return true; },
  };
}
Object.assign(LIZ, { parseWorld, stopFor, Journey });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
})(typeof self !== 'undefined' ? self : globalThis);
