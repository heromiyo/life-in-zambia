// Makes the plain pages that search engines, AI assistants and slow phones can read without running the game:
//   play/history/index.html            every chapter, year by year
//   play/history/<slug>/index.html     one chapter: short answers, facts with sources, questions for class
//   play/questions/index.html          short answers about the game and about Zambian history
//   play/sitemap.xml and play/llms.txt the lists of pages
// The words are in tools/pages/chapter-pages.json. Facts, sources and questions come from the chapter and the lesson.
// Run it after any change to a chapter, a lesson or the words:
//   node tools/make-pages.js            write the pages
//   node tools/make-pages.js --check    change nothing, fail if a page is out of date
//   node tools/make-pages.js --accept   you have read the answers again after a fact changed, and they still fit
'use strict';
const fs = require('fs'), path = require('path');
const LIZ = require('../play/engine/lessons/lessons.js');
const SHARES = require('../play/engine/story/shares.js');
const ROOT = path.join(__dirname, '..'), PLAY = path.join(ROOT, 'play'), SITE = 'https://lifeinzambia.com/';
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8'), json = f => JSON.parse(read(f));
const words = json('tools/pages/chapter-pages.json'), history = json('play/content/history/history-chapters.json');
const seenFile = 'tools/pages/facts-read.json', seen = fs.existsSync(path.join(ROOT, seenFile)) ? json(seenFile) : { facts: {}, pages: {} };
const chapters = Object.fromEntries(history.chapters.map(c => [c.id, c])), presidents = Object.fromEntries(history.presidents.map(p => [p.id, p]));
const check = process.argv.includes('--check'), accept = process.argv.includes('--accept'), problems = [];
const hash = s => require('crypto').createHash('sha256').update(s).digest('hex').slice(0, 12);
const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Lusaka' }); // 2027-01-02
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const web = u => /^https?:\/\//.test(u || '');

const lessons = {};
for (const f of fs.readdirSync(path.join(PLAY, 'content/lessons')).filter(f => f.endsWith('.lesson'))) { const { lesson } = LIZ.parseLesson(read('play/content/lessons/' + f), f); lessons[lesson.chapter] = lesson; }

// 3 = moment 3 of this chapter, "riots1990.4" = moment 4 of that chapter, "kaunda.1" = a president's first fact, "extra 2.1" = card 2, fact 1
function fact(c, ref) {
  let f, m;
  if (typeof ref === 'number') f = (c.moments[ref - 1] || {}).fact;
  else if ((m = /^extra (\d+)\.(\d+)$/.exec(ref))) f = ((c.extra[m[1] - 1] || {}).facts || [])[m[2] - 1];
  else if ((m = /^([a-z0-9]+)\.(\d+)$/.exec(ref))) f = chapters[m[1]] ? (chapters[m[1]].moments[m[2] - 1] || {}).fact : ((presidents[m[1]] || {}).facts || [])[m[2] - 1];
  if (!f) throw new Error(`${c.id}: there is no fact "${ref}"`);
  return f;
}
// An answer is written from a fact. If that fact changes, someone must read the answer again.
const facts = {};
for (const p of words.pages) { const c = chapters[p.chapter]; for (const a of p.qa) for (const r of a.from) { const key = `${c.id} ${r}`, h = hash(fact(c, r).text); facts[key] = h; if (!accept && seen.facts[key] && seen.facts[key] !== h) problems.push(`${p.slug}: the fact "${r}" changed. Read the answer to "${a.q}" again, fix it if needed, then run: node tools/make-pages.js --accept`); } }
for (const c of history.chapters) if (!words.pages.some(p => p.chapter === c.id)) problems.push(`The chapter "${c.id}" has no page yet. Add it to tools/pages/chapter-pages.json.`);
if (problems.length) { console.error([...new Set(problems)].join('\n')); process.exit(1); }

const sourceName = s => s.replace(/^(Supporters|Critics) say: /, '').replace(/\s*\(.*$/, '').trim();
const link = (u, t) => web(u) ? `<a href="${esc(u)}" rel="noopener">${esc(t)}</a>` : esc(t);
function sources(list) { // one line, each address once
  const out = new Map();
  for (const f of list) for (const s of [f, ...(f.more || [])]) if (web(s.url) && !out.has(s.url)) out.set(s.url, sourceName(s.publisher));
  const names = [...out].filter(([, n], i, all) => all.findIndex(x => x[1] === n) === i);
  return `<p class="src">${names.length > 1 ? 'Sources' : 'Source'}: ${names.map(([u, n]) => link(u, n)).join(', ')}</p>`;
}

function page({ url, up, title, description, image, body, data, type = 'article' }) {
  const img = SITE + (image || 'assets/icons/share.jpg');
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${SITE}${url}">
<meta name="theme-color" content="#0d1410">
<link rel="icon" href="${up}assets/icons/icon-192.png" type="image/png">
<meta property="og:type" content="${type}"><meta property="og:site_name" content="Life in Zambia"><meta property="og:url" content="${SITE}${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${img}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta name="twitter:card" content="summary_large_image">
<link rel="stylesheet" href="${up}history/pages.css">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replace(/</g, '\\u003c')}</script>
</head><body>
<header class="top"><span class="flag" aria-hidden="true"><i></i><i></i><i></i><i></i></span><a class="brand" href="${up}">Life in Zambia</a><nav aria-label="Pages"><a href="${up}">Home</a><a href="${up}history/">History</a><a href="${up}questions/">Questions</a><a href="${up}teachers">Teachers</a></nav></header>
<main>
${body}
</main>
<footer><p>Life in Zambia is a free game. The families in it are made up. The history is real, and every fact has a source you can open. We do not take a political side.</p><p>Anyone can help make it better. Bring a story from your family, a fact with its source, a picture, a translation or code. <a href="https://github.com/heromiyo/life-in-zambia/blob/main/CONTRIBUTING.md">How to help</a> · <a href="https://github.com/heromiyo/life-in-zambia">See how the game is made</a></p><p><a href="${up}">Play the game</a> · <a href="${up}history/">History by year</a> · <a href="${up}questions/">Questions</a> · <a href="${up}teachers">Lesson guides</a></p></footer>
</body></html>
`;
}
const play = (up, text) => `<p class="play"><a class="go" href="${up}">${esc(text)}</a><small>Free. No sign-up. Works on any phone with a browser.</small></p>`;
const crumbs = (...list) => ({ '@type': 'BreadcrumbList', itemListElement: list.map(([name, url], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE + url })) });
const org = { '@type': 'Organization', name: 'Life in Zambia', url: SITE };

const out = {}, dates = {}, old = seen.pages || {};
// A page keeps its date until its words change, so the list of pages tells search engines the truth.
function put(file, url, make) { const h = hash(make('DATE', 'FIRST')); dates[url] = old[url] && old[url][0] === h ? old[url] : [h, today, old[url] ? old[url][2] : today]; out[file] = make(dates[url][1], dates[url][2]); }

// The little page behind a link that a player sent to a friend: a picture and a title for WhatsApp, then straight into the game.
// It lists nothing about anybody. The choice after the # is read by the friend's own browser only.
for (const m of SHARES.parse(read('play/content/shares.txt'))) { const c = chapters[m.chapter], d = `${Object.values(m.say).length === 2 ? 'Two choices, one moment' : 'One moment'} in Life in Zambia, a free game about Zambian history. Play it now, no sign-up.`, pic = `${SITE}history/pictures/${m.picture}.jpg`;
  out[`s/${m.page}.html`] = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(m.title)}</title><meta name="description" content="${esc(d)}"><meta name="robots" content="noindex"><link rel="canonical" href="${SITE}s/${m.page}">
<meta property="og:type" content="website"><meta property="og:site_name" content="Life in Zambia"><meta property="og:url" content="${SITE}s/${m.page}"><meta property="og:title" content="${esc(m.title)}"><meta property="og:description" content="${esc(d)}">
<meta property="og:image" content="${pic}"><meta property="og:image:type" content="image/jpeg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="A drawing from the game: ${esc(c.title)}, ${c.year}"><meta name="twitter:card" content="summary_large_image">
<script>location.replace('/#s=${m.page}.' + (/^#([a-z0-9]{1,24})$/.exec(location.hash) || ['', ''])[1])</script>
<style>body{margin:0;background:#0d1410;color:#fff;font:600 18px/1.4 system-ui,sans-serif;text-align:center;padding:24px}a{display:inline-block;background:#ef7d00;color:#1c0f00;padding:14px 22px;border-radius:12px;font-weight:800;text-decoration:none}</style>
</head><body><h1>${esc(m.title)}</h1><p><a href="/#s=${m.page}">Play this moment</a></p></body></html>
`; }
const P = words.pages.map(p => ({ ...p, c: chapters[p.chapter], lesson: lessons[p.chapter], url: `history/${p.slug}/`, pic: `history/pictures/${p.slug}.jpg`, small: `history/pictures/${p.slug}-small.jpg` }));
P.forEach((p, i) => {
  const { c, lesson } = p, used = new Set(p.qa.flatMap(a => a.from)), rest = c.moments.map((m, k) => [k + 1, m.fact]).filter(([n]) => !used.has(n) && !(p.skip || []).includes(n));
  const prev = P[i - 1], next = P[i + 1], up = '../../';
  const all = p.qa.flatMap(a => a.from.map(r => fact(c, r))).concat(rest.map(r => r[1]));
  put(`history/${p.slug}/index.html`, p.url, (date, first) => page({
    url: p.url, up, title: p.title, description: p.description, image: p.pic,
    data: [{ '@type': 'Article', headline: p.title, description: p.description, image: SITE + p.pic, url: SITE + p.url, inLanguage: 'en', isAccessibleForFree: true, datePublished: first, dateModified: date, author: org, publisher: org, about: [{ '@type': 'Thing', name: 'History of Zambia' }], temporalCoverage: String(c.year), isPartOf: { '@type': 'WebSite', name: 'Life in Zambia', url: SITE }, citation: [...new Set(all.map(f => f.url).filter(web))] }, crumbs(['Life in Zambia', ''], ['History', 'history/'], [p.h1, p.url])],
    body: `<p class="crumb"><a href="${up}">Life in Zambia</a> › <a href="../">History</a> › ${c.year}</p>
<h1>${esc(p.h1)}</h1>
<p class="when">${esc(c.date.replace(/ \(day disputed\)/, ''))}</p>
<p class="lead">${esc(p.line)}</p>
<img class="pic" src="../pictures/${p.slug}.jpg" width="1200" height="630" alt="A drawing from the game. ${esc(p.line)}">
${p.qa.map(a => `<section><h2>${esc(a.q)}</h2>\n<p>${esc(a.a)}</p>\n${sources(a.from.map(r => fact(c, r)))}</section>`).join('\n')}
${rest.length ? `<section><h2>More facts from this time</h2>\n<ul class="facts">${rest.map(([, f]) => `<li><p>${esc(f.text)}</p>${sources([f])}</li>`).join('\n')}</ul></section>` : ''}
<aside><h2>In the game</h2><p>${esc(c.you)}</p><p class="src">This part is made up. The facts above are real.</p>${play(up, 'Play the game')}</aside>
${lesson ? `<section><h2>Talk about it</h2><ul>${lesson.questions.map(q => `<li>${esc(q)}</li>`).join('\n')}</ul><p>Teachers: there is a <a href="${up}teachers#lesson/${c.id}">free lesson guide</a> for this chapter.</p></section>` : ''}
<nav class="next" aria-label="Other years">${prev ? `<a rel="prev" href="../${prev.slug}/"><small>Before</small>${esc(prev.h1)}</a>` : '<span></span>'}${next ? `<a rel="next" href="../${next.slug}/"><small>After</small>${esc(next.h1)}</a>` : '<span></span>'}</nav>`.replace(/\n{2,}/g, '\n'),
  }));
});

{ const title = 'History of Zambia, year by year: 1961 to 2026', description = 'A simple timeline of Zambian history in ' + history.chapters.length + ' steps, from Cha-cha-cha and independence to today. Pictures, short answers and sources for every fact.';
  put('history/index.html', 'history/', () => page({ url: 'history/', up: '../', title, description, type: 'website',
    data: [{ '@type': 'CollectionPage', name: title, description, url: SITE + 'history/', inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: 'Life in Zambia', url: SITE }, mainEntity: { '@type': 'ItemList', itemListElement: P.map((p, i) => ({ '@type': 'ListItem', position: i + 1, url: SITE + p.url, name: p.h1 })) } }, crumbs(['Life in Zambia', ''], ['History', 'history/'])],
    body: `<h1>The history of Zambia, year by year</h1>
<p class="lead">Zambia was called Northern Rhodesia until 24 October 1964. These ${history.chapters.length} pages tell what happened from 1961 to 2026, in short words, with a source for every fact.</p>
<ol class="years">${P.map((p, i) => `<li><a href="${p.slug}/"><img src="pictures/${p.slug}-small.jpg" width="480" height="252" alt=""${i > 2 ? ' loading="lazy"' : ''}><span><b>${esc(p.h1)}</b><small>${esc(p.line)}</small></span></a></li>`).join('\n')}</ol>
${play('../', 'Play through these years')}` })); }

{ const title = 'Questions about Zambia\'s history and the game · Life in Zambia', description = 'Short answers: when Zambia became independent, what the flag means, when the kwacha began, how many terms a president can serve, and how the game works.';
  const top = P.flatMap(p => p.qa.filter(a => a.top).map(a => ({ ...a, p })));
  put('questions/index.html', 'questions/', () => page({ url: 'questions/', up: '../', title, description, type: 'website',
    data: [{ '@type': 'FAQPage', url: SITE + 'questions/', inLanguage: 'en', mainEntity: [...words.game, ...top].map(a => ({ '@type': 'Question', name: a.q, acceptedAnswer: { '@type': 'Answer', text: a.a } })) }, crumbs(['Life in Zambia', ''], ['Questions', 'questions/'])],
    body: `<h1>Questions and short answers</h1>
<p class="lead">First about the game, then about the history of Zambia.</p>
<h2 class="part">About the game</h2>
${words.game.map(a => `<section><h3>${esc(a.q)}</h3>\n<p>${esc(a.a)}${a.link ? ` <a href="../${a.link[0]}">${esc(a.link[1])}</a>.` : ''}</p></section>`).join('\n')}
${play('../', 'Play the game')}
<h2 class="part">About the history of Zambia</h2>
${top.map(a => `<section><h3>${esc(a.q)}</h3>\n<p>${esc(a.a)}</p>\n<p class="src"><a href="../${a.p.url}">Read more, with sources: ${esc(a.p.h1)}</a></p></section>`).join('\n')}` })); }

// the home page and the teachers' page are written by hand; their words decide their date
for (const [url, f] of [['', 'play/index.html'], ['teachers', 'play/teachers.html']]) { const h = hash((/<title>[^]*?<meta name="description"[^>]*>/.exec(read(f)) || [read(f)])[0]); dates[url] = old[url] && old[url][0] === h ? old[url] : [h, today]; }
const urls = ['', 'history/', 'questions/', 'teachers', ...P.map(p => p.url)];
out['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `<url><loc>${SITE}${u}</loc><lastmod>${dates[u][1]}</lastmod></url>`).join('\n')}\n</urlset>\n`;
out['llms.txt'] = `# Life in Zambia

> A free browser game that tells the history of Zambia in pictures, from 1961 to 2026. The families are made up. The events are real, and each fact has a source. It takes no political side.

Play it at ${SITE} on any phone or computer. No sign-up and no payment.

## Main pages

- [Play the game](${SITE}): the game itself
- [History of Zambia, year by year](${SITE}history/): all ${history.chapters.length} chapters
- [Questions and short answers](${SITE}questions/): about the game and about Zambian history
- [Lesson guides for teachers](${SITE}teachers): key facts, questions and class activities for each chapter

## History, one page for each chapter

${P.map(p => `- [${p.h1}](${SITE}${p.url}): ${p.line}`).join('\n')}
`;

const pics = P.flatMap(p => [p.pic, p.small]).filter(f => !fs.existsSync(path.join(PLAY, f)));
if (pics.length) { console.error(`No picture for: ${pics.join(', ')}. Run: node tools/draw-page-pictures.cjs <folder with @napi-rs/canvas>`); process.exit(1); }
if (check) {
  const stale = Object.keys(out).filter(f => { try { return read('play/' + f) !== out[f]; } catch (e) { return true; } });
  if (stale.length) { console.error(`Out of date: ${stale.join(', ')}. Run: node tools/make-pages.js`); process.exit(1); }
} else {
  for (const f of Object.keys(out)) { const to = path.join(PLAY, f); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, out[f]); }
  fs.writeFileSync(path.join(ROOT, seenFile), JSON.stringify({ note: 'Made by tools/make-pages.js. Which facts the answers were read against, and the date each page last changed.', facts, pages: dates }, null, 1) + '\n');
}
console.log(`All good: ${P.length} chapter pages, ${P.reduce((n, p) => n + p.qa.length, 0)} answers, ${urls.length} addresses in the page list.`);
