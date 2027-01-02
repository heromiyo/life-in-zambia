// Listen: a calm voice reads the story and the choices in English, for a player who reads slowly or not yet.
// It is on from the first tap, and the player is asked once whether they would rather read. Their answer is kept on the phone.
// With Data Saver on it starts with reading, and asks. The words stay on the screen either way.
// The recordings (made by tools/voice/make-voice.py with a computer's voice) come one small file at a time: this page and the
// next few lines, never twice, and never before the player has started. A line without a recording is
// read by the phone's own English voice, and only for a player who asked to listen. Slow or no connection: the words are there
// and the story goes on. Nothing is ever sent.
(function () {
'use strict';
const LIZ = window.LIZ = window.LIZ || {}, KEY = 'liz.read.v1', VOICE = 'assets/voice/2/', KEPT = 'liz-voice-2'; // recorded again? raise both numbers, so phones fetch the new ones

// The name of a line's recording, from who says it and the words. Change a word and the old recording is never used.
function key(who, text) {
  let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of `${who}|${String(text).replace(/\s+/g, ' ').trim()}`) { const n = c.codePointAt(0); a = Math.imul(a ^ n, 2654435761); b = Math.imul(b ^ n, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36).padStart(11, '0');
}
// What the phone's own voice should say for the words on the screen: no little pictures, and money in full.
const clean = s => String(s).replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, ' ').replace(/\bK\s?(\d[\d,.]*\d|\d)( (?:thousand|million|billion))?/g, '$1$2 kwacha').replace(/\s+/g, ' ').trim();
const full = s => (/[.!?:"”]$/.test(s) ? s : s + '.');
// The story panel as a list of { who, text }, in the order a person would read it: the words, then what the player can choose.
function words(panel) {
  const out = [], add = (who, s, extra) => { const text = String(s).replace(/\s+/g, ' ').trim(); if (clean(text)) out.push({ who, text, ...extra }); };
  for (const el of panel.querySelectorAll('#st-in > .say, #st-in > .you, #st-in .mo, #st-in .act, #st-in > .mean')) {
    const copy = el.cloneNode(true); copy.querySelectorAll('small, a, i, em, button, details').forEach(x => x.remove());
    if (el.classList.contains('say')) { const b = copy.querySelector('b'), who = b ? b.textContent.trim() : ''; if (b) b.remove(); add(who, copy.textContent); }
    else if (el.classList.contains('act')) add('', clean(copy.textContent), { button: true });
    else if (el.classList.contains('mean')) { add('', (copy.querySelector('.k') || copy).textContent); copy.querySelectorAll('p').forEach(p => add('', p.textContent)); }
    else if (el.classList.contains('mo')) { const open = copy.querySelector('.open'); if (open) open.remove(); add('', copy.textContent); if (open) open.querySelectorAll('.open > span, p').forEach(x => add('', x.textContent)); }
    else add('', copy.textContent);
  }
  const picks = [...panel.querySelectorAll('#st-foot .chz')];
  if (picks.length) { add('', 'What do you do?'); picks.forEach((b, i) => { if (i) add('', 'Or'); add('', (b.querySelector('span') || b).textContent); }); }
  return out;
}
// The best English voice the phone has by itself. Close to home first, and the clearer kind before the plain one.
const LIKE = ['en-ZM', 'en-ZA', 'en-KE', 'en-NG', 'en-GB'], CLEAR = /natural|neural|premium|enhanced|siri/i, PLAIN = /compact|espeak|eloquence|novelty/i;
function pickVoice(all) {
  const mine = all.filter(v => v.localService && /^en/i.test(v.lang)), tag = v => v.lang.replace('_', '-').toLowerCase();
  const rank = v => { const i = LIKE.findIndex(l => tag(v).startsWith(l.toLowerCase())); return (i < 0 ? LIKE.length : i) + (CLEAR.test(v.name) ? -10 : 0) + (PLAIN.test(v.name) ? 10 : 0); };
  return mine.sort((a, b) => rank(a) - rank(b) || (b.default === true) - (a.default === true))[0] || null;
}
LIZ.ReadAloud = { words, clean, pickVoice, key, VOICE, KEPT, ahead() {}, DATA: '2 MB' /* a first play of ten chapters: 1.4 MB in Opus, 1.95 MB in MP3; all 21 chapters with the everyday moments: 3.2 or 4.4 MB */ };
const synth = window.speechSynthesis && typeof window.SpeechSynthesisUtterance === 'function' ? window.speechSynthesis : null, canPlay = typeof window.Audio === 'function' && typeof window.fetch === 'function';
if (!window.document || (!synth && !canPlay)) return;

// '1' read to me, '0' I'd rather read, nothing: not asked yet
const answer = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } }, put = v => { try { localStorage.setItem(KEY, v ? '1' : '0'); } catch (e) { /* a phone that keeps nothing still reads */ } }, saver = !!(window.LIZ_DEVICE && window.LIZ_DEVICE.saveData);
let asked = answer() != null, unlocked = false, on = asked ? answer() === '1' : !saver, voice = null, said = '', timer = 0, turn = 0, list = null, player = null, held = '';
const panel = document.getElementById('story'), head = panel.querySelector('header'), b = document.createElement('button');
b.id = 'st-read'; b.type = 'button'; head.appendChild(b); head.classList.add('can-read');
const face = () => { b.textContent = on ? '🔇 Mute' : '🔊 Listen'; b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Stop reading to me' : 'Listen: read the story to me'); };
const usable = () => canPlay || voice; // no way to make a sound: no button
const show = () => { b.hidden = !usable(); head.classList.toggle('can-read', !b.hidden); };

// ---------- recordings: fetched only while listening is on, and kept on the phone ----------
const kept = async () => { try { return await caches.open(KEPT); } catch (e) { return null; } };
// Opus is half the size of MP3 and nearly every phone plays it. The others, older iPhones above all, get the MP3.
let kind = canPlay && (() => { try { return new Audio().canPlayType('audio/webm; codecs="opus"') ? '.webm' : '.mp3'; } catch (e) { return '.mp3'; } })();
const coming = new Map(); // a line on its way, or one of the last thirty, is never asked for a second time, also on a phone that keeps nothing
const file = name => { const f = name + kind, had = coming.get(f); if (had) { coming.delete(f); coming.set(f, had); return had; } const p = load(f); coming.set(f, p); p.catch(() => coming.delete(f)); if (coming.size > 30) coming.delete(coming.keys().next().value); return p; };
async function load(name) { // a Blob, from the phone if it has it
  const url = new URL(VOICE + name, document.baseURI).href, box = await kept(), had = box && await box.match(url).catch(() => null); if (had) return had.blob();
  const r = await fetch(url, { priority: 'low' }); if (!r.ok) throw new Error('no ' + name); if (box) await box.put(url, r.clone()).catch(() => {}); return r.blob();
}
const recordings = () => list || (list = (async () => { if (!canPlay) return new Set(); try { const r = await fetch(new URL(VOICE + 'list.txt', document.baseURI).href); return new Set(r.ok ? (await r.text()).split('\n').filter(Boolean) : []); } catch (e) { list = null; return new Set(); } })());
// A phone lets a page make a sound only after a tap, and only on the same player. So one player is woken inside the tap and used for every line.
const SILENCE = 'data:audio/wav;base64,UklGRiUAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQEAAACA';
function wake() { if (!canPlay || player) return; player = new Audio(); player.preload = 'auto'; player.src = SILENCE; try { const p = player.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* the phone's own voice reads instead */ } }
function play(blob, mine) { // true when the line was heard to its end
  return new Promise(ok => {
    if (!player) wake(); if (!player || mine !== turn) return ok(false); if (held) URL.revokeObjectURL(held); held = URL.createObjectURL(new Blob([blob], { type: kind === '.webm' ? 'audio/webm' : 'audio/mpeg' }));
    const now = player, end = v => { now.onended = now.onerror = now.onpause = null; ok(v); }; now.onended = () => end(true); now.onerror = () => { if (kind === '.webm') kind = '.mp3'; end(false); }; now.src = held;
    now.onpause = () => { if (mine !== turn) end(true); }; const p = now.play(); if (p && p.catch) p.catch(e => { if (e && e.name === 'NotAllowedError' && mine === turn) { said = ''; turn++; player = null; unlocked = false; /* the next tap opens the way again */ } end(false); });
  });
}
const speak = (text, mine) => new Promise(ok => { // the phone's own voice: a calm pace, one line at a time
  if (!synth || !voice || mine !== turn) return ok(false); const u = new SpeechSynthesisUtterance(full(clean(text))); u.voice = voice; u.lang = voice.lang; u.rate = .88; u.onend = () => ok(true); u.onerror = () => ok(false); synth.speak(u);
});
const rest = ms => new Promise(ok => setTimeout(ok, ms));

// ---------- reading ----------
const hush = () => { turn++; if (synth) synth.cancel(); if (player) { try { player.pause(); } catch (e) { /* nothing was playing */ } } };
async function read(again) {
  if (!on || !unlocked || !usable() || panel.hidden || document.hidden || LIZ.ReadAloud.away) return hush(); // never a sound before the player has tapped
  const all = words(panel), now = all.map(x => x.who + '|' + x.text), was = said ? said.split('\n') : []; if (!all.length || (now.join('\n') === said && !again)) return;
  const more = was.length && !again && was.every((x, i) => x === now[i]); said = now.join('\n'); if (more) { queue.push(...all.slice(was.length)); if (running !== turn) go(); return; } // the same page with more on it: read only what is new
  hush(); queue = all.slice(); go();
}
let queue = [], running = -1;
async function go() {
  const mine = running = turn, have = await recordings(); let last = null;
  while (queue.length && mine === turn) {
    const x = queue.shift(), k = key(x.who, x.text), recorded = have.has(k); if (x.button && !recorded) continue;
    if (last) await rest(last.who === x.who ? 220 : 380); if (mine !== turn) return;
    const next = queue[0] && key(queue[0].who, queue[0].text);
    // one calm voice reads everybody, so the name comes first when somebody else speaks
    const mineFile = recorded ? file(k) : null; if (mineFile) mineFile.catch(() => {}); // on its way while the name is read
    const name = x.who && x.who !== 'You' && (!last || last.who !== x.who) ? key('', x.who + '.') : ''; if (recorded && have.has(name)) { try { await play(await file(name), mine); await rest(160); } catch (e) { /* the words still come */ } if (mine !== turn) return; }
    if (recorded) { try { const f = await mineFile; if (next && have.has(next)) file(next).catch(() => {}); await play(f, mine); } catch (e) { /* no connection: the words are on the screen, and the story goes on */ } }
    else if (answer() === '1') { if (x.who && x.who !== 'You' && (!last || last.who !== x.who)) await speak(x.who, mine); await speak(x.text, mine); }
    last = x;
  }
  if (running === mine) running = -1;
}
// The story tells which lines come next, so they are on the phone before the player taps Next.
LIZ.ReadAloud.ahead = async next => { if (!on || !unlocked) return; const have = await recordings(); for (const x of next) for (const k of [key('', x.who + '.'), key(x.who, x.text)]) { if (!on) return; if (have.has(k)) await file(k).catch(() => {}); } };

const soon = () => { clearTimeout(timer); timer = setTimeout(read, 180); }; // the page is drawn in a few steps; read it once, when it is whole
const turnTo = v => { on = v; put(v); asked = true; if (ask) { ask.remove(); ask = null; } face(); said = ''; if (!on) return hush(); unlocked = true; wake(); read(true); };
b.onclick = () => turnTo(!on);
// The question, once: one line, two answers, the voice first and bigger.
let ask = null, pages = 0;
function question() {
  if (asked || !usable() || panel.hidden) return; if (ask) { if (++pages > 24) { ask.remove(); ask = null; asked = true; } return; } // nobody answers for long? then it stays as it is, and the button is still there
  ask = document.createElement('div'); ask.id = 'st-ask'; ask.setAttribute('role', 'group'); ask.setAttribute('aria-label', 'Shall I read it to you?');
  ask.innerHTML = `<button type="button" class="go" id="st-hear">🔊 Read to me<small>a computer's voice, about ${LIZ.ReadAloud.DATA}</small></button><button type="button" id="st-self">I'd rather read</button>`; head.appendChild(ask);
  ask.querySelector('#st-hear').onclick = () => { if (on && unlocked && said) { put(true); asked = true; ask.remove(); ask = null; } else turnTo(true); }; ask.querySelector('#st-self').onclick = () => turnTo(false);
}
const voices = () => { if (synth) voice = pickVoice(synth.getVoices()); show(); question(); if (on) soon(); };
face(); voices(); if (synth) { if (synth.addEventListener) synth.addEventListener('voiceschanged', voices); else synth.onvoiceschanged = voices; }
// Phones only allow sound after a tap. The first tap anywhere, Play now or Continue most of the time, opens the way for the whole visit.
document.addEventListener('click', e => { if (unlocked) return; unlocked = true; if (on && !(e.target.closest && e.target.closest('#st-self, #st-read'))) { wake(); soon(); } }, { capture: true });
const look = new MutationObserver(() => { question(); if (!on) return; if (panel.hidden) { said = ''; return hush(); } soon(); });
look.observe(panel, { attributes: true, attributeFilter: ['hidden'] }); for (const id of ['st-in', 'st-foot']) look.observe(document.getElementById(id), { childList: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) hush(); else { said = ''; soon(); } });
if (self.caches) caches.delete('liz-voice-1').catch(() => {}); // the first recordings, no longer used
addEventListener('pagehide', hush);
LIZ.ReadAloud.leave = v => { LIZ.ReadAloud.away = v; said = ''; if (v) hush(); else soon(); }; // while the player walks in a place, the page behind is quiet
})();
