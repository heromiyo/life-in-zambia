#!/usr/bin/env node
// Checks every lesson guide in play/content/lessons and the list in lessons.txt.
// Usage: node tools/check-lessons.js            (from the game folder; no installs needed)
//        node tools/check-lessons.js my.lesson  (check one file anywhere, before you add it)
// It prints each problem in plain English with the file name, and exits with 1 if anything needs fixing.
'use strict';
const fs = require('fs'), path = require('path');
const PLAY = path.join(__dirname, '..', 'play'), DIR = path.join(PLAY, 'content', 'lessons');
const LIZ = require(path.join(PLAY, 'engine/lessons/lessons.js'));
const read = f => fs.readFileSync(f, 'utf8');
const problems = [], note = (...m) => problems.push(...m);

const history = JSON.parse(read(path.join(PLAY, 'content/history/history-chapters.json')));
const chapters = Object.fromEntries(history.chapters.map(c => [c.id, c]));

const one = process.argv.slice(2);
if (one.length) {
  for (const f of one) {
    if (!fs.existsSync(f)) { note(`${f}: I can't find this file.`); continue; }
    const { lesson, errors } = LIZ.parseLesson(read(f), f);
    note(...errors, ...LIZ.checkLesson(lesson, { chapters }));
  }
} else {
  const files = fs.readdirSync(DIR).filter(f => !f.startsWith('.') && f !== 'lessons.txt');
  const listed = LIZ.lessonList(read(path.join(DIR, 'lessons.txt')));
  const lessons = [];
  for (const f of files.filter(f => f.endsWith('.lesson'))) {
    const { lesson, errors } = LIZ.parseLesson(read(path.join(DIR, f)), 'content/lessons/' + f);
    note(...errors, ...LIZ.checkLesson(lesson, { chapters })); lessons.push(lesson);
  }
  note(...LIZ.checkLessonNames({ files, listed, lessons }));
  const covered = new Set(lessons.map(l => l.chapter));
  const missing = history.chapters.filter(c => !covered.has(c.id));
  if (missing.length) console.log(`Chapters with no guide yet (not an error): ${missing.map(c => `${c.id} (${c.year})`).join(', ')}\n`);
  if (!problems.length) console.log(`All good: ${lessons.length} lesson guides for ${history.chapters.length} chapters, ${lessons.reduce((n, l) => n + l.questions.length, 0)} questions.`);
}
if (problems.length) { console.log(`Found ${problems.length} thing${problems.length > 1 ? 's' : ''} to fix:\n`); problems.forEach((p, i) => console.log(`${i + 1}. ${p}`)); process.exit(1); }
if (one.length) console.log(`All good: ${one.length} file${one.length > 1 ? 's' : ''} checked.`);
