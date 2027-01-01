// The last step of the "Add to the game" page: fills in the public GitHub form for a pack, and packs its files into one .zip.
// It sends nothing. It only makes a web address and a file; the person opens the form, reads it, and presses GitHub's own button.
'use strict';
(g => {
const P = g.LIZ.Packs, LONGEST = 7600; // GitHub turns away addresses longer than about 8,000 letters, and for somebody who has to sign in first it wraps this one inside another
const NAMES = { story: 'story', character: 'person', place: 'place', prop: 'thing', sound: 'sound', language: 'language' };
const fence = t => { let f = '```'; while (t.includes(f)) f += '`'; return `${f}text\n${t.trim()}\n${f}`; };
const address = (repo, q) => `https://github.com/${repo}/issues/new?` + Object.entries(q).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');

// repo: "owner/name". pack: { id, files }. know: { characters: [{ role, name }], places: [{ id, name }] }. attach: names of files to add by hand.
// GitHub fills in the boxes you type in, but not the lists you pick from or the promises you tick: those stay the person's own.
// Answers { url, whole }. whole is false when the words were too long for an address, so the form asks for the file instead.
function form(repo, { id, files }, know = {}, attach = []) {
  const { pack } = P.parsePack(files['pack.txt'] || '', id), words = P.joinBundle(id, files), zip = `${id}.zip`, name = pack.name || id;
  const more = attach.length ? `\n\nPlease also drop the file ${zip} here. It holds the ${attach.join(' and the ')}.` : '', late = `The words are too long to fit here, so please drop the file ${zip} here.`;
  const make = body => {
    if (pack.kind !== 'story') return address(repo, { title: `New ${NAMES[pack.kind] || 'pack'}: ${name}`, body: `${pack.about || ''}\n\nMade with the game's "Add to the game" page. Everything here is public.\n\n${body}` });
    const s = g.LIZ.parseScene(files['story.scene'] || '', id).scene || {}, facts = files['sources.txt'] ? P.parseSources(files['sources.txt'], id).facts : [], span = s.years && s.years.length === 2 && s.years[0] !== s.years[1];
    const at = (know.places || []).find(p => p.id === s.place), who = (s.cast || []).filter(r => r !== 'you').map(r => `${((know.characters || []).find(c => c.role === r) || {}).name || r.replace(/-/g, ' ')}: made up`);
    return address(repo, { template: 'add-your-story.yml', title: `Story: ${name}`,
      year: facts.length || !span ? String(s.year || '') : `Any year from ${s.years[0]} to ${s.years[1]}`,
      what: `${pack.about || ''}${at ? `\nPlace: ${at.name}` : ''}\n\n${body}`, who: [...who, 'The player'].join('\n'),
      sources: facts.length ? facts.map(f => `${f.from.map(x => x.url).join('\n')}\n(${f.text})`).join('\n\n') : 'This is a made-up moment from ordinary life. It states no facts about history.' });
  };
  const url = make(fence(words) + more); return encodeURIComponent(url).length <= LONGEST ? { url, whole: true } : { url: make(late), whole: false };
}

// One .zip holding the pack's folder, so it can go on a form, in an email or on a memory card. Nothing is squeezed: the files are small already.
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
function zip(id, files) { // files: { name: text or bytes }
  const out = [], list = []; let at = 0;
  const head = (sig, parts) => { const size = parts.reduce((n, [, w]) => n + w, 4), b = new Uint8Array(size), v = new DataView(b.buffer); v.setUint32(0, sig, true); let o = 4; for (const [n, w] of parts) { w === 4 ? v.setUint32(o, n, true) : v.setUint16(o, n, true); o += w; } return b; };
  for (const [file, what] of Object.entries(files)) {
    const data = typeof what === 'string' ? new TextEncoder().encode(what) : new Uint8Array(what), name = new TextEncoder().encode(`${id}/${file}`), same = [[0x0800, 2], [0, 2], [0, 2], [0x5C21, 2], [crc(data), 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = head(0x04034b50, [[20, 2], ...same]); out.push(local, name, data); list.push(head(0x02014b50, [[20, 2], [20, 2], ...same, [0, 2], [0, 2], [0, 2], [0, 4], [at, 4]]), name); at += local.length + name.length + data.length;
  }
  const size = list.reduce((n, b) => n + b.length, 0), all = [...out, ...list, head(0x06054b50, [[0, 2], [0, 2], [list.length / 2, 2], [list.length / 2, 2], [size, 4], [at, 4], [0, 2]])], done = new Uint8Array(all.reduce((n, b) => n + b.length, 0));
  let o = 0; for (const b of all) { done.set(b, o); o += b.length; } return done;
}
Object.assign(P, { form, zip });
})(typeof self !== 'undefined' ? self : globalThis);
