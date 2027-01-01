// LESSONS: lesson guides for teachers. Reads the plain text files in content/lessons/ and checks them.
// The reader and the checker run in the browser and in Node (tools/check-lessons.js uses them).
// The page part runs only on teachers.html. It keeps nothing about the visitor and sends nothing:
// it only reads the game's own files from the same site.
//
// A lesson file (content/lessons/YEAR-words.lesson, one per chapter) looks like this:
//
//   # A line that starts with # is a note for writers and is not shown.
//   chapter: chachacha           <- the chapter id in content/history/history-chapters.json
//   title: A dance becomes a campaign
//   grades: Grades 8 to 10
//   minutes: 40                  <- how long the lesson takes, 10 to 120
//   facts: 1, 3, 4               <- optional: which of the chapter's moments to show as key facts (default: all)
//   by: Your name or your school <- optional: who wrote the guide
//
//   summary:
//   A few sentences built only from the chapter's facts. Say that the people in the game are made up
//   and that every fact comes with its source.
//
//   questions:
//   - 3 to 5 open questions, one per line starting with "- ", each with a "?"
//
//   activity:
//   What the class does. Lines starting with "- " become steps.
//
//   notes:
//   Optional tips for the teacher.
//
// The key facts and their sources are never typed into a lesson file. The page takes them from
// history-chapters.json, where every fact was cleared by two sources.
'use strict';
(function (root) {
const LIZ = root.LIZ = root.LIZ || {};

const HEADERS = {
  chapter: 'the chapter id from content/history/history-chapters.json',
  title: 'the title of the lesson',
  grades: 'the grades it suits, for example "Grades 10 to 12"',
  minutes: 'how many minutes the lesson takes',
  facts: 'which moments of the chapter to show as key facts, for example "1, 3, 4"',
  by: 'who wrote the guide (optional)',
};
const SECTIONS = { summary: 'text', questions: 'list', activity: 'text', notes: 'text' };
const REQUIRED = ['chapter', 'title', 'grades', 'minutes'];
const NAME = /^(\d{4})-[a-z0-9]+(-[a-z0-9]+)*\.lesson$/;
// Chapters about who holds power and for how long. Their questions must ask students to weigh more than one side.
const POLITICAL = ['oneparty', 'multiparty1991', 'thirdterm2001', 'pf2011', 'eligible2018', 'handover2021', 'termlimits2026'];
// Words that show a question asks students to weigh more than one side.
const BALANCE = /\b(both sides|each side|two sides|other side|opposing|for and against|supporters and critics|critics and supporters|arguments? for|case for|weigh|more than one (side|view|point of view)|different views|each view|both views|other view)\b/i;
// Wording that pushes students towards one answer.
const LEADING = [
  /\bdon'?t you (agree|think)\b/i, /\bisn'?t it (true|clear|obvious)\b/i, /\bwasn'?t it\b/i, /\baren'?t they\b/i,
  /\bobviously\b/i, /\bclearly\b/i, /\bsurely\b/i, /\bhow (wrong|right|bad|good) was\b/i,
  /\bwhy (was|were|is|are) .{1,60}\b(wrong|right|good|bad|evil|heroes?|villains?)\b/i, /\bprove that\b/i,
  /\bwho was to blame\b/i, /\bwhy should (we|zambia|zambians) support\b/i,
];
const MADE_UP = /\b(made[ -]up|invented|fictional|not real people)\b/i;
const SOURCED = /\bsources?\b/i;

const splitLines = text => String(text).replace(/\r/g, '').split('\n');

// ---------- reader ----------
function parseLesson(text, file = 'lesson') {
  const errors = [], lesson = { file, headers: {}, sections: {}, unknown: [] };
  let section = null, blocks = null, item = false, seenSection = false;
  const addText = (t) => {
    const last = blocks[blocks.length - 1];
    if (/^-\s+/.test(t)) {
      const words = t.replace(/^-\s+/, '');
      if (last && last.type === 'list') last.items.push(words); else blocks.push({ type: 'list', items: [words] });
      item = true; return;
    }
    if (item && last && last.type === 'list') { last.items[last.items.length - 1] += ' ' + t; return; }
    if (last && last.type === 'p' && !last.closed) last.text += ' ' + t; else blocks.push({ type: 'p', text: t });
  };
  splitLines(text).forEach((raw, i) => {
    const at = `${file}, line ${i + 1}`;
    const t = raw.trim();
    if (t.startsWith('#')) return;
    if (!t) { if (blocks) { const last = blocks[blocks.length - 1]; if (last) last.closed = true; item = false; } return; }
    const m = /^([a-z][a-z -]*?)\s*:\s*(.*)$/i.exec(t);
    const key = m && !/^-/.test(t) ? m[1].toLowerCase() : null;
    // A section starts with its name and a colon at the start of a line.
    if (key && SECTIONS[key]) {
      if (lesson.sections[key]) errors.push(`${at}: "${key}:" appears twice. Keep one "${key}:" section and put all its lines under it.`);
      section = key; blocks = lesson.sections[key] = []; item = false; seenSection = true;
      if (m[2].trim()) addText(m[2].trim());
      return;
    }
    if (!seenSection) {
      if (!key) return errors.push(`${at}: I can't read this line. At the top, write "key: value", for example "grades: Grades 10 to 12". Then start a section such as "summary:".`);
      if (!HEADERS[key]) { lesson.unknown.push(key); return errors.push(`${at}: "${key}" is not a key I know. Use one of: ${Object.keys(HEADERS).join(', ')}. Sections are: ${Object.keys(SECTIONS).join(', ')}.`); }
      if (lesson.headers[key] != null) errors.push(`${at}: "${key}:" appears twice. Keep one.`);
      lesson.headers[key] = m[2].trim();
      return;
    }
    // Inside a section, a line that is only "word:" looks like a section name I don't know.
    if (key && !m[2].trim() && !/\s/.test(key)) { lesson.unknown.push(key); return errors.push(`${at}: "${key}:" is not a section I know. Use one of: ${Object.keys(SECTIONS).join(', ')}.`); }
    addText(t);
  });
  for (const k of Object.keys(lesson.sections)) for (const b of lesson.sections[k]) delete b.closed;
  // Questions are a list: take every line of the section as a question.
  if (lesson.sections.questions) {
    lesson.questions = lesson.sections.questions.flatMap(b => b.type === 'list' ? b.items : [b.text]);
    lesson.looseQuestions = lesson.sections.questions.some(b => b.type !== 'list');
  } else lesson.questions = [];
  const h = lesson.headers;
  lesson.chapter = (h.chapter || '').trim();
  lesson.title = h.title || '';
  lesson.grades = h.grades || '';
  lesson.minutes = h.minutes != null && /^\d+$/.test(h.minutes) ? +h.minutes : null;
  lesson.facts = h.facts ? h.facts.split(/[ ,]+/).filter(Boolean).map(Number) : null;
  lesson.by = h.by || '';
  return { lesson, errors };
}

const textOf = blocks => (blocks || []).map(b => b.type === 'list' ? b.items.join(' ') : b.text).join(' ');

// ---------- checker ----------
// chapters: { id: chapter } from history-chapters.json. Returns a list of problems in plain English.
function checkLesson(lesson, { chapters } = {}) {
  const e = [], f = lesson.file, h = lesson.headers;
  for (const k of REQUIRED) if (!h[k]) e.push(`${f}: add "${k}: ..." at the top. It is ${HEADERS[k]}.`);
  const ch = chapters && lesson.chapter ? chapters[lesson.chapter] : null;
  if (lesson.chapter && chapters && !ch) {
    const ids = Object.keys(chapters), near = ids.filter(id => id.startsWith(lesson.chapter.slice(0, 3)) || lesson.chapter.includes(id.slice(0, 4)));
    e.push(`${f}: there is no chapter called "${lesson.chapter}". ${near.length ? `Did you mean ${near.join(' or ')}? ` : ''}The chapter ids are: ${ids.join(', ')}.`);
  }
  const nm = /([^/\\]+)$/.exec(f)[1], name = NAME.exec(nm);
  if (/\.lesson$/.test(nm) && !name) e.push(`${f}: name lesson files as the year, then words joined by hyphens, all lowercase. For example "1964-independence-night.lesson".`);
  if (name && ch && +name[1] !== ch.year) e.push(`${f}: the file name starts with ${name[1]} but the chapter "${ch.id}" is in ${ch.year}. Start the file name with ${ch.year}.`);
  if (h.minutes != null && (lesson.minutes == null || lesson.minutes < 10 || lesson.minutes > 120)) e.push(`${f}: "minutes:" should be a number from 10 to 120, for example "minutes: 40".`);
  if (h.title && h.title.length > 90) e.push(`${f}: the title has ${h.title.length} letters. Keep it under 90 so it fits on one line in print.`);
  if (lesson.facts) {
    if (lesson.facts.some(n => !Number.isInteger(n) || n < 1)) e.push(`${f}: "facts:" should list moment numbers, for example "facts: 1, 3, 4".`);
    else if (ch) for (const n of lesson.facts) if (!ch.moments[n - 1]) e.push(`${f}: "facts:" asks for moment ${n}, but the chapter "${ch.id}" has ${ch.moments.length} moments.`);
  }
  // Summary
  const summary = textOf(lesson.sections.summary);
  if (!summary) e.push(`${f}: add a "summary:" section: a few sentences built only from the chapter's facts.`);
  else {
    if (!MADE_UP.test(summary)) e.push(`${f}: the summary should say that the people in the game are made up, for example "The people you meet in the game are made up."`);
    if (!SOURCED.test(summary)) e.push(`${f}: the summary should say that every fact comes with its source.`);
    if (summary.length > 900) e.push(`${f}: the summary has ${summary.length} letters. Keep it under 900 so the guide prints on one or two pages.`);
  }
  // Questions
  const q = lesson.questions;
  if (!lesson.sections.questions || !q.length) e.push(`${f}: add a "questions:" section with 3 to 5 questions, each on its own line starting with "- ".`);
  else {
    if (q.length < 3) e.push(`${f}: there ${q.length === 1 ? 'is 1 question' : `are ${q.length} questions`}. Write at least 3.`);
    if (q.length > 5) e.push(`${f}: there are ${q.length} questions. Keep the best 5 so the guide fits on two pages.`);
    if (lesson.looseQuestions) e.push(`${f}: start every question with "- " so the page can number them.`);
    q.forEach((x, i) => {
      if (!/\?/.test(x)) e.push(`${f}: question ${i + 1} has no question mark. Write it as a question.`);
      if (x.length > 320) e.push(`${f}: question ${i + 1} has ${x.length} letters. Keep each under 320.`);
      const lead = LEADING.find(re => re.test(x));
      if (lead) e.push(`${f}: question ${i + 1} may push students to one answer ("${x.match(lead)[0]}"). Ask it openly, so students decide from the facts.`);
      if (/^(did|was|were|is|are|do|does|has|have)\b/i.test(x) && !/\b(why|how|what|which)\b/i.test(x)) e.push(`${f}: question ${i + 1} can be answered with yes or no. Ask "why", "how" or "what" so students explain.`);
    });
    if (POLITICAL.includes(lesson.chapter) && !q.some(x => BALANCE.test(x))) e.push(`${f}: this chapter is about who holds power. At least one question must ask students to weigh more than one side using the facts, for example "What did supporters and critics each argue, and which facts back each side?"`);
  }
  if (!textOf(lesson.sections.activity)) e.push(`${f}: add an "activity:" section that says what the class does.`);
  return e;
}

// Every lesson file is named properly and listed in lessons.txt; every listed file exists; one guide per chapter.
function checkLessonNames({ files = [], listed = [], lessons = [] }) {
  const e = [];
  for (const n of files) {
    if (!n.endsWith('.lesson')) { e.push(`content/lessons/${n}: only .lesson files and lessons.txt go in this folder.`); continue; }
    if (!NAME.test(n)) e.push(`content/lessons/${n}: name lesson files as the year, then words joined by hyphens, all lowercase. For example "1991-the-hour-has-come.lesson".`);
    if (!listed.includes(n)) e.push(`content/lessons/${n}: add this file name to content/lessons/lessons.txt so the teachers' page shows it.`);
  }
  for (const n of listed) if (!files.includes(n)) e.push(`content/lessons/lessons.txt lists "${n}", but there is no such file in content/lessons/.`);
  const seen = {};
  for (const l of lessons) if (l.chapter) { if (seen[l.chapter]) e.push(`${l.file}: the chapter "${l.chapter}" already has a guide in ${seen[l.chapter]}. Improve that file instead, or pick another chapter.`); else seen[l.chapter] = l.file; }
  return e;
}

const listOf = text => splitLines(text).map(s => s.trim()).filter(s => s && !s.startsWith('#'));

// ---------- the teachers' page ----------
function startPage(doc, win) {
  const app = doc.getElementById('lessons-app'); if (!app) return;
  const base = 'content/';
  const el = (tag, attrs, ...kids) => {
    const n = doc.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else if (k.startsWith('on')) n.addEventListener(k.slice(2), v); else n.setAttribute(k, v);
    }
    for (const k of kids.flat()) if (k != null && k !== false) n.append(k.nodeType ? k : doc.createTextNode(String(k)));
    return n;
  };
  // Only web links to sources: never anything that is not http or https.
  const safeUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' || x.protocol === 'http:' ? x.href : null; } catch (err) { return null; } };
  const out = (href, text, cls) => { const u = safeUrl(href); return u ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer', class: cls }, text) : el('span', { class: cls }, text); };
  const status = doc.getElementById('lessons-status');
  const say = t => { if (status) status.textContent = t; };
  const get = async (path, kind) => { const r = await fetch(base + path, { credentials: 'same-origin', cache: 'no-cache' }); if (!r.ok) throw new Error(path); return kind === 'json' ? r.json() : r.text(); };

  let history = null, chapters = {}, presidents = {}, lessonsByChapter = {}, era = 'all';

  function eraLabel(id, list) {
    if (/^\d{4}s$/.test(id)) return 'The ' + id;
    const ys = list.map(c => c.year), lo = Math.min(...ys), hi = Math.max(...ys);
    return lo === hi ? String(lo) : `${lo} to ${hi}`;
  }
  function eras() {
    const out = [];
    for (const c of history.chapters) { let g = out.find(x => x.id === c.era); if (!g) out.push(g = { id: c.era, chapters: [] }); g.chapters.push(c); }
    for (const g of out) g.label = eraLabel(g.id, g.chapters);
    return out;
  }
  const blocksTo = (blocks, listTag = 'ul') => (blocks || []).map(b => b.type === 'list' ? el(listTag, {}, b.items.map(x => el('li', {}, x))) : el('p', {}, b.text));

  function renderList() {
    doc.title = 'Zambian history lesson guides for teachers, 1961 to 2026 · Life in Zambia';
    const groups = eras();
    const chips = el('div', { class: 'chips', role: 'group', 'aria-label': 'Show an era' },
      [{ id: 'all', label: 'All eras' }, ...groups].map(g => el('button', { type: 'button', 'aria-pressed': String(era === g.id), onclick: () => { era = g.id; render(); } }, g.label)));
    const sections = groups.filter(g => era === 'all' || era === g.id).map(g => el('section', { class: 'era', 'aria-labelledby': 'era-' + g.id },
      el('h2', { id: 'era-' + g.id }, g.label),
      el('div', { class: 'grid' }, g.chapters.map(c => {
        const l = lessonsByChapter[c.id];
        return el('article', { class: 'chap' },
          el('div', { class: 'yr', 'aria-hidden': 'true' }, String(c.year)),
          el('h3', {}, l ? l.title : c.title),
          el('p', { class: 'sub' }, `${c.date} · ${c.title}`),
          l ? el('p', { class: 'meta' }, `${l.grades} · ${l.minutes} minutes`) : el('p', { class: 'meta' }, 'No guide yet'),
          l ? el('a', { class: 'btn go', href: '#lesson/' + encodeURIComponent(c.id) }, el('span', { class: 'sr' }, `${c.year}: `), 'Open the lesson')
            : el('a', { class: 'btn', href: '#write' }, 'Write this guide'));
      }))));
    app.replaceChildren(
      el('section', { class: 'intro' },
        el('p', { class: 'kicker' }, 'For teachers'),
        el('h1', {}, 'Zambian history lessons, ', el('span', {}, '1961 to 2026')),
        el('p', { class: 'lead' }, `${history.chapters.length} chapters of the game, each with a lesson guide: a summary, key facts with their sources, discussion questions and a class activity. The people in the game are made up. Every fact was checked against two sources and links to them.`),
        el('p', { class: 'safe' }, 'Free. No sign-in. This page keeps nothing about you and sends nothing anywhere.')),
      el('nav', { class: 'eras', 'aria-label': 'Eras' }, chips),
      ...sections,
      writeSection());
  }

  function writeSection() {
    return el('section', { class: 'write', id: 'write', 'aria-labelledby': 'write-h' },
      el('h2', { id: 'write-h' }, 'Write or improve a guide'),
      el('p', {}, 'A guide is a short text file anyone can write, with a phone or any AI helper. Use only the facts already in the chapter, keep questions open, and on political chapters ask students to weigh more than one side. Every guide is checked and reviewed before it appears.'),
      el('pre', {}, 'chapter: independence\ntitle: Kwacha! The night Zambia was born\ngrades: Grades 8 to 10\nminutes: 40\n\nsummary:\nA few sentences from the chapter\'s facts. The people in the game\nare made up; every fact comes with its source.\n\nquestions:\n- What did the new flag\'s colours stand for?\n- ...\n\nactivity:\nWhat the class does.'),
      el('p', { class: 'note' }, 'Files live in play/content/lessons/, one per chapter, named like 1964-independence-night.lesson. Check them with: node tools/check-lessons.js'));
  }

  function factItem(fact, n) {
    const more = (fact.more || []).filter(x => safeUrl(x.url));
    return el('li', {},
      el('p', {}, fact.text),
      el('p', { class: 'cite' }, 'Source: ', out(fact.url, fact.publisher, 'src'), fact.date && fact.date !== 'n.d.' ? ` (${fact.date})` : '',
        more.length ? el('span', { class: 'more' }, ' · Also: ', ...more.flatMap((x, i) => [i ? ', ' : '', out(x.url, x.publisher.replace(/\s*\(.*$/, ''), 'src2')])) : ''));
  }

  function renderGuide(id) {
    const c = chapters[id], l = lessonsByChapter[id];
    if (!c || !l) { win.location.hash = ''; return renderList(); }
    doc.title = `${l.title} · Lesson guide · Life in Zambia`;
    const pres = c.president && presidents[c.president];
    const facts = (l.facts ? l.facts.map(n => c.moments[n - 1]).filter(Boolean) : c.moments).map(m => m.fact);
    const videos = (c.videos || []).filter(v => safeUrl(v.url));
    const h = el('h2', { tabindex: '-1', id: 'g-title' }, l.title);
    app.replaceChildren(el('article', { class: 'guide', 'aria-labelledby': 'g-title' },
      el('div', { class: 'tools noprint' },
        el('a', { class: 'btn', href: '#' }, '‹ All chapters'),
        el('button', { type: 'button', class: 'go', onclick: () => win.print() }, 'Print'),
        el('a', { class: 'btn', href: 'index.html?chapter=' + encodeURIComponent(c.id) }, 'Play this chapter')),
      el('p', { class: 'kicker' }, `Lesson guide · ${c.year}`),
      h,
      el('ul', { class: 'facts-row' },
        el('li', {}, el('b', {}, 'When: '), c.date),
        el('li', {}, el('b', {}, 'Grades: '), l.grades),
        el('li', {}, el('b', {}, 'Time: '), `${l.minutes} minutes`),
        pres ? el('li', {}, el('b', {}, 'President: '), `${pres.name} (${pres.years})`) : null),
      el('section', {}, el('h3', {}, 'Summary'), blocksTo(l.sections.summary)),
      c.you ? el('aside', { class: 'scene' }, el('b', {}, 'In the game (a made-up scene): '), c.you) : null,
      el('section', {}, el('h3', {}, 'Key facts and sources'), el('ol', { class: 'kf' }, facts.map(factItem))),
      el('section', {}, el('h3', {}, 'Discussion questions'), el('ol', { class: 'qs' }, l.questions.map(q => el('li', {}, q)))),
      el('section', {}, el('h3', {}, 'Activity'), blocksTo(l.sections.activity, 'ol')),
      l.sections.notes ? el('section', { class: 'notes' }, el('h3', {}, 'Notes for the teacher'), blocksTo(l.sections.notes)) : null,
      videos.length ? el('section', { class: 'vids' }, el('h3', {}, 'To watch'), el('ul', {}, videos.map(v => el('li', {}, out(v.url, v.title), v.channel ? ` (${v.channel})` : '')))) : null,
      el('p', { class: 'foot' }, `Life in Zambia · lifeinzambia.com · Guide file: content/lessons/${/[^/]+$/.exec(l.file)[0]}${l.by ? ' · Written by ' + l.by : ''}`)));
    win.scrollTo(0, 0); h.focus({ preventScroll: true });
  }

  function render() {
    const m = /^#lesson\/([a-z0-9-]+)$/.exec(win.location.hash);
    if (m) renderGuide(decodeURIComponent(m[1])); else { renderList(); if (win.location.hash === '#write') { const w = doc.getElementById('write'); if (w) w.scrollIntoView(); } }
  }

  (async () => {
    try {
      say('Loading the chapters…');
      history = await get('history/history-chapters.json', 'json');
      chapters = Object.fromEntries(history.chapters.map(c => [c.id, c]));
      presidents = Object.fromEntries((history.presidents || []).map(p => [p.id, p]));
      const files = listOf(await get('lessons/lessons.txt'));
      const got = await Promise.all(files.map(async f => { try { return parseLesson(await get('lessons/' + f), 'content/lessons/' + f).lesson; } catch (err) { return null; } }));
      for (const l of got) if (l && chapters[l.chapter] && !lessonsByChapter[l.chapter]) lessonsByChapter[l.chapter] = l;
      say('');
      win.addEventListener('hashchange', render);
      render();
    } catch (err) {
      say('The lessons could not load. Open this page from the game\'s web address, or run a small local server in the play folder (for example: python3 -m http.server) and open http://localhost:8000/teachers.html.');
    }
  })();
}

Object.assign(LIZ, { LESSON: { HEADERS, SECTIONS, REQUIRED, NAME, POLITICAL }, parseLesson, checkLesson, checkLessonNames, lessonList: listOf });
if (typeof module === 'object' && module.exports) module.exports = LIZ;
if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => startPage(document, window)); else startPage(document, window);
}
})(typeof self !== 'undefined' ? self : globalThis);
