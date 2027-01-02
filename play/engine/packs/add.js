// The "Add to the game" page: asks simple questions, shows the picture as you type, checks the pack in plain English,
// and lets you play it, copy it or share it. Everything stays on this phone until the person sends it themselves.
'use strict';
(() => {
const P = LIZ.Packs, $ = id => document.getElementById(id), FORM = 'liz.draft.form';
const ICON = { story: '📖', character: '🙂', place: '🏞️', prop: '🛶', sound: '🔈', language: '💬' }, SAY = { story: ['A story', 'A moment from ordinary life, or a true day'], character: ['A person', 'Someone made up, in the clothes you choose'], place: ['A place', 'A village, a river, your old school'], prop: ['A thing', 'Something that stands in a story'], sound: ['A sound', 'Rain on the roof, a market, a train'], language: ['Your language', 'Translate the game, one line at a time'] };
const HOW = { talk: 'talking', wave: 'waving', point: 'pointing', laugh: 'laughing', cheer: 'cheering', sit: 'sitting', idle: 'standing still', shrug: 'shrugging' }, TIME = { '06:30': 'Early morning', '10:00': 'Morning', '13:00': 'Midday', '16:30': 'Afternoon', '18:30': 'Sunset', '20:30': 'Night' }, CROWD = { '0 quiet': 'Nobody else', '4 quiet': 'A few people', '12 busy': 'A busy street', '8 queue': 'A queue', '20 gathering': 'A crowd', '30 celebrating': 'A big celebration' };
const SHAPE = { hut: 'hut clay at 0,0 size 1.6x1.5', box: 'box cream at 0,0 size 2x1.1', roof: 'roof iron at 0,1.1 size 2.3x0.6', window: 'window navy at 0.5,0.4 size 0.4x0.4', tree: 'tree dark green at -2,0 size 1.6x2.2', water: 'water water at 0,0 size 14x0.5', grass: 'grass green at 2,0 size 2x0.5', round: 'round gold at 0,0.5 size 0.4x0.4', canoe: 'canoe brown at 0,0.1 size 1.6x0.25', line: 'line brown from 0,0 to 0,1.2 wide 0.08', sign: 'sign "SCHOOL" black at 0,0.8 size 1x0.25' };
let know = { looks: [], places: [], characters: [], ids: [] }, packs = [], send = {}, D = null, sound = null, words = [], others = {};

// ---------- small helpers ----------
function el(tag, props = {}, ...kids) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k === 'on') for (const [n, f] of Object.entries(v)) e.addEventListener(n, f); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v); } e.append(...kids.filter(k => k != null)); return e; }
const toast = m => { $('toast').textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => ($('toast').textContent = ''), 4500); };
const get = async (f, as = 'json') => { const r = await fetch(f); if (!r.ok) throw new Error(f); return r[as](); };
const keep = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); return true; } catch (e) { return false; } }, kept = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const choose = (obj, k, options, after) => el('select', { on: { change: e => { obj[k] = e.target.value; after ? after() : changed(); } } }, ...options.map(([v, t]) => el('option', { value: v, selected: String(obj[k]) === String(v) }, t)));
const type = (obj, k, props = {}) => el(props.rows ? 'textarea' : 'input', { value: obj[k] == null ? '' : obj[k], ...props, on: props.on || { input: e => { obj[k] = e.target.value; changed(); } } });
const ask = (words, field, small) => el('label', {}, words, small ? el('small', {}, small) : null, field);
const colours = (none, set = P.COLOURS) => [...(none ? [['', none]] : []), ...Object.keys(set).map(c => [c, c[0].toUpperCase() + c.slice(1)])];
const people = () => [['you', 'The player'], ...know.characters.map(c => [c.role, c.name]), ...packs.filter(p => p.kind === 'character').map(p => [p.id, p.name])];
const places = () => [...know.places.map(p => [p.id, p.name[0].toUpperCase() + p.name.slice(1)]), ...packs.filter(p => p.kind === 'place').map(p => [p.id, p.name])];

// ---------- a new one of each kind ----------
const NEW = {
  story: () => ({ place: 'home', year: 1995, from: 1980, to: 2026, time: '16:30', crowd: '4 quiet', true: false, facts: [], say: [{ t: 'line', who: 'neighbour', how: 'wave', text: '' }, { t: 'line', who: 'you', how: 'talk', text: '' }, { t: 'choice', a: { pic: '🧹', text: '', who: 'neighbour', say: '' }, b: { pic: '🍲', text: '', who: 'neighbour', say: '' } }] }),
  character: () => ({ body: 'woman', from: 1980, to: 2026, skin: 'dark brown', hair: 'short', top: 'red', bottom: 'skirt', bottomColour: 'green', headwrap: 'yellow', hat: '', pattern: '', shirt: '', number: '' }),
  place: () => ({ near: 'home', drawing: '' }), prop: () => ({ drawing: '' }),
  sound: () => ({ where: 'home', from: 1961, to: 2026, caption: '' }), language: () => ({ code: '', own: '', done: {}, at: 0 }),
};
const FIRST = { place: 'tree dark green at -1.7,0 size 1.4x2\nhut clay at -0.6,0 size 1.5x1.4\nbox cream at 1.1,0 size 1.7x1\nroof iron at 1.1,1 size 2x0.5\nwindow navy at 0.8,0.4 size 0.35x0.35', prop: 'box brown at 0,0 size 0.8x0.5\nround gold at 0,0.5 size 0.35x0.25' };

// ---------- from the answers to the files of a pack ----------
const clean = s => String(s || '').replace(/[\r\n|]+/g, ' ').replace(/\s+/g, ' ').trim();
function files() {
  if (D.raw) return D.raw; const d = D.d, out = {}, L = [`kind: ${D.kind}`, `name: ${clean(D.name)}`, `about: ${clean(D.about)}`, `credit: ${clean(D.credit) || 'Anonymous'}`, 'licence: MIT'];
  if (D.kind === 'character') { L.push('made-up: yes', `years: ${d.from}-${d.to}`, `body: ${d.body}`, `look: ${d.body === 'man' ? 'm1' : 'f3'}`, `skin: ${d.skin}`, `hair: ${d.hair}`); for (const k of ['headwrap', 'hat', 'top', 'shirt', 'pattern', 'number']) if (clean(d[k])) L.push(`${k}: ${clean(d[k])}`); L.push(`${d.bottom}: ${d.bottomColour}`); }
  if (D.kind === 'place') L.push(`near: ${d.near}`); if (D.kind === 'sound') L.push(`where: ${d.where}`, `years: ${d.from}-${d.to}`, `caption: ${clean(d.caption)}`); if (D.kind === 'language') L.push(`code: ${clean(d.code).toLowerCase()}`, `own-name: ${clean(d.own)}`, 'checked-by-speaker: no');
  out['pack.txt'] = L.join('\n') + '\n'; if (d.drawing != null) out['drawing.txt'] = d.drawing.trim() + '\n';
  if (D.kind === 'language') out['words.txt'] = Object.entries(d.done).filter(([, v]) => clean(v)).map(([k, v]) => `${k} = ${clean(v)}`).join('\n') + '\n';
  if (D.kind === 'story') {
    const S = [], cast = new Set(), tag = n => `choice${n}`; let n = 0;
    for (const x of d.say) { if (x.t === 'line') { if (!clean(x.text)) continue; cast.add(x.who); S.push(`${x.who} (${x.how}): ${clean(x.text)}${d.true && x.fact ? ` [fact ${x.fact}]` : ''}`); } else { if (!clean(x.a.text) && !clean(x.b.text)) continue; n++; S.push(`choose: ${clean(x.a.pic)} ${clean(x.a.text)} -> ${tag(n)}a | ${clean(x.b.pic)} ${clean(x.b.text)} -> ${tag(n)}b`); for (const k of ['a', 'b']) if (clean(x[k].say)) { cast.add(x[k].who); S.push(`@${tag(n)}${k} ${x[k].who}: ${clean(x[k].say)}`); } } }
    cast.delete('you'); out['story.scene'] = [`title: ${clean(D.name)}`, `place: ${d.place}`, `year: ${d.year}`, ...(d.true ? [] : [`years: ${d.from}-${d.to}`]), `time: ${d.time}`, `crowd: ${d.crowd}`, `cast: ${[...cast, 'you'].join(', ')}`, '', ...S].join('\n') + '\n';
    if (d.true) out['sources.txt'] = d.facts.map((f, i) => `${i + 1}: ${clean(f.text)} | ${clean(f.p1)} | ${clean(f.u1)} | ${clean(f.p2)} | ${clean(f.u2)}`).join('\n') + '\n';
  }
  return out;
}
const id = () => D.id || P.idFrom(D.raw ? P.parsePack(D.raw['pack.txt'] || '').pack.name : D.name) || 'my-pack';

// ---------- the questions ----------
function form() {
  const d = D.d, F = []; if (D.raw) { for (const n of Object.keys(D.raw)) F.push(ask(n, type(D.raw, n, { rows: n === 'pack.txt' ? 7 : 14, spellcheck: false }))); return $('form').replaceChildren(...F); }
  const years = () => el('div', { className: 'row' }, ask('From year', type(d, 'from', { inputMode: 'numeric', maxLength: 4 })), ask('To year', type(d, 'to', { inputMode: 'numeric', maxLength: 4 })));
  F.push(ask({ story: 'What is the story called?', character: 'What is this person\'s name?', place: 'What is this place called?', prop: 'What is it?', sound: 'What is the sound called?', language: 'Which language, in English?' }[D.kind], type(D, 'name', { maxLength: 40 }), D.kind === 'character' ? 'Make one up. Please don\'t use a real person\'s name.' : null));
  if (D.kind === 'story') {
    F.push(el('div', { className: 'row' }, ask('Where are we?', choose(d, 'place', places())), ask('What time of day?', choose(d, 'time', Object.entries(TIME)))), ask('Who else is around?', choose(d, 'crowd', Object.entries(CROWD))));
    F.push(ask('Is it about a true day in history?', choose(d, 'true', [[false, 'No, it is made up, like ordinary life'], [true, 'Yes, and I can show where I learned it']], () => { d.true = d.true === 'true'; if (d.true && !d.facts.length) d.facts.push({}); again(); })));
    F.push(d.true ? ask('Which year?', type(d, 'year', { inputMode: 'numeric', maxLength: 4 })) : el('div', { className: 'row' }, ask('It could happen from', type(d, 'from', { inputMode: 'numeric', maxLength: 4, on: { input: e => { d.from = d.year = e.target.value; changed(); } } })), ask('until', type(d, 'to', { inputMode: 'numeric', maxLength: 4 }))));
    if (d.true) { d.facts.forEach((f, i) => F.push(el('div', { className: 'line' }, ask(`Fact ${i + 1}: what is true?`, type(f, 'text')), el('div', { className: 'row' }, ask('Who says so?', type(f, 'p1', { placeholder: 'Times of Zambia' })), ask('Link', type(f, 'u1', { placeholder: 'https://', inputMode: 'url' }))), el('div', { className: 'row' }, ask('Who else says so?', type(f, 'p2')), ask('Link', type(f, 'u2', { placeholder: 'https://', inputMode: 'url' }))), d.facts.length > 1 ? el('button', { className: 'x', type: 'button', on: { click: () => { d.facts.splice(i, 1); again(); } } }, 'Take this out') : null))); F.push(el('div', { className: 'adds' }, el('button', { type: 'button', on: { click: () => { d.facts.push({}); again(); } } }, '＋ Another fact'))); }
    d.say.forEach((x, i) => { const out = el('button', { className: 'x', type: 'button', on: { click: () => { d.say.splice(i, 1); again(); } } }, 'Take this out');
      if (x.t === 'line') F.push(el('div', { className: 'line' }, el('div', { className: 'row' }, choose(x, 'who', people()), choose(x, 'how', Object.entries(HOW))), type(x, 'text', { placeholder: x.who === 'you' ? 'What does the player say?' : 'What do they say?', maxLength: 200, 'aria-label': 'What they say' }), d.true ? ask('Does this line say something about history?', choose(x, 'fact', [['', 'No'], ...d.facts.map((f, k) => [k + 1, `Yes, fact ${k + 1}`])])) : null, d.say.length > 1 ? out : null));
      else F.push(el('div', { className: 'line' }, el('b', {}, 'The player chooses'), ...['a', 'b'].map(k => el('div', {}, el('div', { className: 'pair' }, type(x[k], 'pic', { maxLength: 8, 'aria-label': 'A picture (emoji)' }), type(x[k], 'text', { placeholder: k === 'a' ? 'Sweep the yard' : 'Cook for everyone', maxLength: 50, 'aria-label': 'What the player can do' })), el('div', { className: 'pair' }, el('span', {}, '↳ then'), el('div', { className: 'row' }, choose(x[k], 'who', people()), type(x[k], 'say', { placeholder: 'says what?', maxLength: 200, 'aria-label': 'What they say after that' }))))), out)); });
    F.push(el('div', { className: 'adds' }, el('button', { type: 'button', on: { click: () => { d.say.push({ t: 'line', who: 'neighbour', how: 'talk', text: '' }); again(); } } }, '＋ Someone speaks'), el('button', { type: 'button', on: { click: () => { d.say.push({ t: 'choice', a: { pic: '👍', text: '', who: 'neighbour', say: '' }, b: { pic: '👋', text: '', who: 'neighbour', say: '' } }); again(); } } }, '＋ The player chooses')));
  }
  if (D.kind === 'character') F.push(el('div', { className: 'row' }, ask('Body', choose(d, 'body', [['woman', 'Woman'], ['man', 'Man']])), ask('Skin', choose(d, 'skin', colours(null, P.SKINS)))), el('div', { className: 'row' }, ask('Hair', choose(d, 'hair', [['short', 'Short'], ['afro', 'Afro'], ['bun', 'Tied up']])), ask('Headwrap', choose(d, 'headwrap', colours('None')))), el('div', { className: 'row' }, ask('Top', choose(d, 'top', colours())), ask('Shirt under it', choose(d, 'shirt', colours('None')))), el('div', { className: 'row' }, ask('Wearing', choose(d, 'bottom', [['skirt', 'A skirt or a wrapped cloth'], ['trousers', 'Trousers'], ['shorts', 'Shorts']])), ask('Its colour', choose(d, 'bottomColour', colours()))), el('div', { className: 'row' }, ask('Pattern on the cloth', choose(d, 'pattern', colours('None'))), ask('Hat', choose(d, 'hat', [['', 'None'], ['helmet', 'Work helmet'], ['cap', 'Cap'], ['hood', 'Hood']]))), ask('Number on the shirt', type(d, 'number', { inputMode: 'numeric', maxLength: 2 }), 'Only for a football shirt.'), years());
  if (D.kind === 'place' || D.kind === 'prop') {
    const box = type(d, 'drawing', { rows: 10, spellcheck: false });
    F.push(D.kind === 'place' ? ask('Which place in the game is it most like?', choose(d, 'near', know.places.filter(p => !p.room).map(p => [p.id, p.name])), 'Players with 3D on see that one until somebody builds yours.') : null, el('b', {}, 'Tap to add a shape, then change its numbers'), el('div', { className: 'adds' }, ...Object.keys(SHAPE).map(k => el('button', { type: 'button', on: { click: () => { d.drawing = (d.drawing.trim() + '\n' + SHAPE[k]).trim(); box.value = d.drawing; changed(); } } }, '＋ ' + k))), ask('The drawing', box, '"at left,up" is where a shape stands. 0,0 is the ground in the middle, and 1 is as tall as a person. Later lines sit in front.'));
  }
  if (D.kind === 'sound') F.push(ask('The sound, as an MP3 under 150 KB', el('input', { type: 'file', accept: '.mp3,audio/mpeg', on: { change: async e => { const f = e.target.files[0]; sound = f ? { name: f.name, bytes: new Uint8Array(await f.arrayBuffer()), url: URL.createObjectURL(f) } : null; again(); } } }), 'Your own recording, 10 to 25 seconds. No songs, radio or TV.'), sound ? el('audio', { controls: true, src: sound.url }) : null, ask('What can be heard?', type(d, 'caption', { maxLength: 50, placeholder: 'Rain on an iron roof' }), 'For people who can\'t hear, or have the sound off.'), ask('Where is it heard?', choose(d, 'where', places())), years());
  if (D.kind === 'language') {
    const n = words.length, k = words[d.at] || '', done = Object.values(d.done).filter(clean).length, go = s => { d.at = (d.at + s + n) % n; again(); const i = $('form').querySelector('.to'); if (i) i.focus(); };
    F.push(el('div', { className: 'row' }, ask('What do speakers call it?', type(d, 'own', { placeholder: 'Ichibemba' })), ask('Short code', type(d, 'code', { placeholder: 'bem, nya, toi, loz', maxLength: 11 }))));
    F.push(n ? el('div', {}, el('p', { className: 'small' }, `Line ${d.at + 1} of ${n}. You have done ${done}. Stop whenever you like; it's kept on this phone.`), el('p', { className: 'say' }, k), ask('In your language', el('input', { className: 'to', value: d.done[k] || '', on: { input: e => { d.done[k] = e.target.value; changed(); }, keydown: e => { if (e.key === 'Enter') go(1); } } }), /\{\}/.test(k) ? 'Keep {} where the number goes.' : null), el('div', { className: 'acts' }, el('button', { type: 'button', on: { click: () => go(-1) } }, 'Back'), el('button', { type: 'button', on: { click: () => go(1) } }, d.done[k] ? 'Next' : 'Skip'))) : el('p', {}, 'The list of words could not be loaded. Check your connection and open this page again.'));
  }
  F.push(ask(D.kind === 'character' ? 'Who are they, in one sentence?' : 'What is it about, in one sentence?', type(D, 'about', { maxLength: 200 })), ask('Who should get the credit?', type(D, 'credit', { maxLength: 60, placeholder: 'Anonymous' }), 'Everyone who plays can see this. A nickname is fine.'), el('button', { type: 'button', className: 'link', on: { click: () => { D.raw = files(); again(); } } }, 'Edit the files myself'));
  $('form').replaceChildren(...F.filter(Boolean));
}
function again() { form(); changed(); }

// ---------- the check, in plain English ----------
function check() {
  const f = { ...files() }; if (sound) f['sound.mp3'] = sound.bytes; const kinds = Object.fromEntries(packs.map(p => [p.id, p.kind]));
  const r = P.checkPack({ id: id(), files: f }, { places: Object.fromEntries(know.places.map(p => [p.id, p])), looks: know.looks, characters: Object.fromEntries(know.characters.map(c => [c.role, c])), ids: [...know.ids, ...packs.map(p => p.id)], packs: kinds });
  return { ...r, files: f, errors: r.errors.filter(e => !/still\.webp/.test(e)) }; // this page makes the picture itself
}
// On the form nobody has seen a file yet, so the commonest advice is said in the form's own words.
const PLAINLY = [[/add a name people will see|add a title, for example/, 'Give it a name.'], [/add one sentence that says what it is/, 'Say what it is in one sentence, near the bottom.'], [/can't read this line|scene has no lines yet/, 'Write what somebody says.'], [/write a choice as/, 'Fill in both things the player can choose, or take the choice out.'], [/needs a file called sound\.mp3/, 'Add the sound.'], [/add "caption:"/, 'Say what can be heard.'], [/add the language's short code/, 'Add the short code: bem for Bemba, nya for Nyanja, toi for Tonga, loz for Lozi.'], [/add what speakers call the language/, 'Add what speakers call the language.'], [/(write years as|year: 1964|add the years|write years)/, 'Write each year as four numbers, like 1985.'], [/needs two sources/, 'Give two different places that say so. History needs both.'], [/is not a page a reader can open|write a source as|each source is a name/, 'For each fact, write what is true, who says so, and a link that starts with https://, twice.'], [/says? it is night/, 'The words say it is night. Change the time of day, or the words.'], [/the words promise/, 'The words talk about a crowd or a queue. Change who else is around, or the words.']];
const advice = all => [...new Set(all.map(m => (!D.raw && (PLAINLY.find(([re]) => re.test(m)) || [])[1]) || soft(m)))];
const soft = m => m.replace(/^[a-z0-9-]+\/(pack\.txt|story\.scene|drawing\.txt|words\.txt|sources\.txt)(, line \d+)?: /, (_, f, l) => (D.raw || f === 'drawing.txt') && l ? `Line ${l.slice(7)}: ` : '').replace(/^[a-z0-9-]+: /, '').replace(/^./, c => c.toUpperCase());
function changed() {
  const r = check(), box = $('check'), list = (tag, a) => el(tag, {}, ...a.map(x => el('li', {}, x))), todo = advice(r.errors); box.className = r.errors.length ? '' : 'ready';
  box.replaceChildren(...(r.errors.length ? [el('b', {}, todo.length === 1 ? 'One thing left to do' : `${todo.length} things left to do`), list('ol', todo.slice(0, 6))] : [el('b', {}, 'Ready to play and send.'), el('p', { className: 'tip' }, 'After you send it, a person checks the names, the sources and that it\'s fair to everyone.')]), ...(r.tips.length && !r.errors.length ? [el('div', { className: 'tip' }, 'To make it better:', list('ul', advice(r.tips)))] : []));
  for (const b of $('make').querySelectorAll('[data-ready]')) b.disabled = !!r.errors.length;
  keep(P.DRAFT || 'liz.draft.v1', P.joinBundle(id(), files())); keep(FORM, JSON.stringify(D)); draw.due = true;
}

// ---------- the picture ----------
function draw(t) {
  requestAnimationFrame(draw); if (!D || document.hidden || (!draw.due && t - (draw.last || 0) < 120)) return; draw.due = false; draw.last = t;
  const c = $('picture'); try { P.still(c.getContext('2d'), c.width, c.height, { id: id(), files: files() }, { looks: Object.fromEntries(know.characters.map(x => [x.role, x.look])), places: {}, others }, t / 1000); } catch (e) {}
}
async function stillFile() {
  const c = document.createElement('canvas'); c.width = 480; c.height = 800; P.still(c.getContext('2d'), 480, 800, { id: id(), files: files() }, { looks: Object.fromEntries(know.characters.map(x => [x.role, x.look])), places: {}, others });
  const to = (type, q) => new Promise(ok => c.toBlob(ok, type, q)), w = await to('image/webp', .72); if (w && w.type === 'image/webp') return new File([w], 'still.webp', { type: w.type }); // some iPhones can't make WebP
  const j = await to('image/jpeg', .7); return new File([j], 'still.jpg', { type: 'image/jpeg' });
}

// ---------- playing it and sending it ----------
const bundle = () => P.joinBundle(id(), files());
async function copy(text, said) { try { await navigator.clipboard.writeText(text); toast(said); } catch (e) { const a = el('textarea', { value: text }); document.body.append(a); a.select(); const ok = document.execCommand && document.execCommand('copy'); a.remove(); toast(ok ? said : 'Your browser didn\'t let me copy. Use "Edit the files myself" and copy from there.'); } }
function actions() {
  const B = (t, click, more = {}) => el('button', { type: 'button', on: { click }, ...more }, t), ready = { 'data-ready': '1' }, A = [];
  if (D.kind !== 'sound') A.push(B('▶ Play it in the game', () => { location.href = 'index.html?pack=draft'; }, { className: 'go', ...ready }));
  A.push(B('Copy the words', () => copy(bundle(), 'Copied. Paste it wherever you want to keep it or send it.'), ready), B('Save the picture', async () => { const f = await stillFile(), a = el('a', { href: URL.createObjectURL(f), download: f.name }); document.body.append(a); a.click(); a.remove(); }));
  if (navigator.share) A.push(B('Share', async () => { const f = [await stillFile(), ...(sound ? [new File([sound.bytes], 'sound.mp3', { type: 'audio/mpeg' })] : [])], x = { title: id(), text: bundle() }; try { await navigator.share(navigator.canShare && navigator.canShare({ files: f }) ? { ...x, files: f } : x); } catch (e) {} }, ready));
  $('acts').replaceChildren(...A); sending();
}
// The last step. GitHub's form opens in a new tab with the words in it, and the person presses GitHub's own button, or doesn't.
function sending() {
  const box = $('send'), repo = /^[\w.-]+\/[\w.-]+$/.test(send.github || '') ? send.github : '', mail = /^[^\s@?&]+@[^\s@?&]+$/.test(send.email || '') ? send.email : '', ready = { 'data-ready': '1' };
  const save = async () => { const pic = await stillFile(), all = { ...files(), [pic.name]: await pic.arrayBuffer(), ...(sound ? { 'sound.mp3': sound.bytes } : {}) }, a = el('a', { href: URL.createObjectURL(new Blob([P.zip(id(), all)], { type: 'application/zip' })), download: `${id()}.zip` }); document.body.append(a); a.click(); a.remove(); toast(`Saved ${id()}.zip on this phone.`); };
  const open = () => { const f = P.form(repo, { id: id(), files: files() }, { characters: [...know.characters, ...packs.filter(p => p.kind === 'character').map(p => ({ role: p.id, name: p.name }))], places: places().map(([id, name]) => ({ id, name })) }, sound ? ['sound'] : []); if (!f.whole || sound) save(); window.open(f.url, '_blank', 'noopener'); };
  box.replaceChildren(el('h2', {}, 'Send it'),
    ...(repo ? [el('p', {}, el('b', {}, 'Everything you send is public. '), 'The button opens a form on GitHub, where the game is made, with your words already in it. Anyone can read what you send, with your GitHub username next to it. So leave out real names, phone numbers and addresses.'),
      el('p', {}, (D.kind === 'story' ? 'On the form, pick the era and the place from the lists, and read the four promises before you tick them. ' : '') + 'Nothing is sent until you press GitHub\'s own button, "Create".'), el('button', { type: 'button', className: 'go', ...ready, on: { click: open } }, 'Open the form on GitHub')] : []),
    ...(mail ? [el('button', { type: 'button', ...ready, on: { click: () => { location.href = `mailto:${mail}?subject=${encodeURIComponent('New pack: ' + id())}&body=${encodeURIComponent(bundle())}`; } } }, 'Send by email')] : []),
    el('p', {}, repo ? 'No GitHub account? Save it as one file. Somebody you trust who has an account can send it for you: a teacher, a cousin, a friend.' : 'Sending isn\'t open yet. Save it as one file and keep it somewhere safe until it is.'),
    el('button', { type: 'button', ...ready, on: { click: save } }, 'Save it as one file'));
  for (const b of box.querySelectorAll('[data-ready]')) b.disabled = !!check().errors.length;
}

// ---------- opening and closing ----------
function show() { $('pick').hidden = true; $('have').hidden = true; $('make').hidden = false; $('title').textContent = D.raw ? 'Your pack' : SAY[D.kind][0]; actions(); again(); scrollTo(0, 0); if (!(history.state && history.state.make)) history.pushState({ make: 1 }, ''); }
async function begin(kind, from) {
  D = from || { kind, name: '', about: '', credit: '', d: NEW[kind]() }; sound = null;
  if (!from && FIRST[kind]) D.d.drawing = FIRST[kind];
  if (kind === 'language' && !words.length) try { words = [...(await get('packs/words-to-translate.txt', 'text')).split('\n').filter(x => x && !x.startsWith('#') && x.includes(' =')).map(x => x.slice(0, x.indexOf(' =')).trim())]; } catch (e) {}
  show();
}
// The browser's own Back does the same as the button: one step back to the list. What was written is kept, and "Carry on with" opens it again.
const toList = () => { $('make').hidden = true; $('pick').hidden = false; $('have').hidden = false; D = null; kinds(); };
$('back').onclick = () => { if (history.state && history.state.make) history.back(); else toList(); }; addEventListener('popstate', () => { if (!$('make').hidden) toList(); });
$('open').onclick = () => { const b = P.splitBundle($('paste').value.replace(/^```.*$/gm, '')); if (b.errors.length) return toast(b.errors[0]); const k = P.parsePack(b.files['pack.txt']).pack.kind; begin(k, { kind: Object.prototype.hasOwnProperty.call(NEW, k || '') ? k : 'story', id: b.id, raw: b.files }); };
$('guide').onclick = async () => {
  try { const g = await get('packs/README.md', 'text');
    copy(`I want to add something to Life in Zambia, a free game about Zambia's history. Help me write one pack, following the guide below.\n\n- Ask me about my story first, one question at a time, in simple words. Use my memories and my way of speaking.\n- Write a story in plain English, without greetings or words from Zambian languages, because a voice reads it aloud. (A language pack is the place for those words.)\n- Don't invent facts, sources or links. If I say something about history, ask me where I learned it. If I don't know, leave it out.\n- Never give a real person words to say. Use made-up names for private people.\n- When we're done, give me the whole pack as one piece of text, as the guide shows under "Sending a pack as a message", and nothing else.\n\nPeople already in the game: ${know.characters.map(c => `${c.role} (${c.name})`).join(', ')}.\nPlaces already in the game: ${places().map(([i, n]) => `${i} (${n})`).join(', ')}.\n\n---\n\n${g}`, 'Copied. Paste it to your AI and tell it your story.');
  } catch (e) { toast('The guide could not be loaded. Check your connection and try again.'); }
};
function kinds() {
  const old = (() => { try { return JSON.parse(kept(FORM)); } catch (e) { return null; } })(), has = old && Object.prototype.hasOwnProperty.call(NEW, old.kind || '') && (old.name || old.raw || (old.d && old.d.done && Object.keys(old.d.done).length));
  $('kinds').replaceChildren(...(has ? [el('button', { type: 'button', className: 'go', on: { click: () => begin(old.kind, old) } }, el('i', {}, '✏️'), `Carry on with ${old.name || 'your pack'}`)] : []), ...Object.keys(SAY).map(k => el('button', { type: 'button', on: { click: () => begin(k) } }, el('i', {}, ICON[k]), SAY[k][0], el('small', {}, SAY[k][1]))));
}
(async () => {
  kinds(); requestAnimationFrame(draw);
  [know, packs, send] = await Promise.all([get('packs/for-writers.json').catch(() => know), get('packs/packs.json').then(x => x.packs).catch(() => []), get('settings/contribute.json').catch(() => ({}))]);
  $('list').replaceChildren(...packs.map(p => el('a', { href: `index.html?pack=${p.id}` }, el('img', { src: `packs/${p.id}/${p.still}`, alt: '', loading: 'lazy', width: 360, height: 600 }), el('span', {}, `${ICON[p.kind]} ${p.name}`, el('small', {}, `by ${p.credit}`)))));
  // drawings and looks of other packs, so a story can show them in its picture
  for (const p of packs.filter(x => ['character', 'place', 'prop'].includes(x.kind))) Promise.all([get(`packs/${p.id}/pack.txt`, 'text'), p.kind === 'character' ? '' : get(`packs/${p.id}/drawing.txt`, 'text')]).then(([a, b]) => { others[p.id] = { 'pack.txt': a, 'drawing.txt': b }; }).catch(() => {});
  if (D) again();
})();
self.LIZ_ADD = { get state() { return D; }, begin, files, check, bundle }; // read by the tests
})();
