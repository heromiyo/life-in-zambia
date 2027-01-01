# Writing a lesson guide

Teachers use `play/teachers.html` to teach Zambian history with the game. Each chapter has one lesson guide, a plain text file anyone can write or improve: a teacher, a student, a parent. You can write it by hand, on a phone, or with ChatGPT or any other AI helper. Every guide is checked by a program and reviewed by people before it goes live.

## Where the files are

- `play/content/lessons/YEAR-words.lesson`, one per chapter, for example `1991-the-hour-has-come.lesson`. Lowercase words joined by hyphens, starting with the chapter's year.
- `play/content/lessons/lessons.txt` lists the files the page shows. Add your file name there.
- The chapters and their facts are in `play/content/history/history-chapters.json`. The chapter ids are: chachacha, independence, unza, kwacha1968, oneparty, tazara, riots1986, riots1990, multiparty1991, gabon1993, thirdterm2001, hipc2005, pf2011, afcon2012, rebase2013, eligible2018, handover2021, darkhours, termlimits2026.

## The format

```
# Lines starting with # are notes for writers. They are not shown.
chapter: multiparty1991
title: The hour has come: the 1991 election
grades: Grades 10 to 12
minutes: 40
facts: 1, 2, 3, 5
by: Your name or your school

summary:
A few sentences built only from the chapter's facts.
The people you meet in the game are made up. Every fact below comes with its source.

questions:
- What makes an election "multiparty", and why did it matter that this was the first since 1968?
- ...

activity:
What the class does, with the time it takes.
- Lines starting with "- " become numbered steps.

notes:
Optional tips for the teacher.
```

| Key | Needed | What it is |
| --- | --- | --- |
| `chapter` | yes | The chapter id. |
| `title` | yes | Under 90 letters. |
| `grades` | yes | For example `Grades 10 to 12`. |
| `minutes` | yes | 10 to 120. One period is usually 40. |
| `facts` | no | Which of the chapter's moments to show as key facts, by number. Leave it out to show all. |
| `by` | no | Who wrote the guide. |

| Section | Needed | Rules |
| --- | --- | --- |
| `summary:` | yes | Only facts from the chapter. Must say the people in the game are made up and that facts come with sources. Under 900 letters. |
| `questions:` | yes | 3 to 5, each on a line starting with `- `, each with a `?`. Open questions, not yes or no. |
| `activity:` | yes | What students do. |
| `notes:` | no | Tips for the teacher. |

You never type facts or links into a guide. The page shows the chapter's own facts with their sources, each cleared by two sources.

## Fair questions

- Ask "why", "how" and "what", so students explain.
- Do not lead. "Why was the one-party state wrong?" tells students the answer. "What did supporters and critics each argue, and which facts back each side?" lets them decide.
- On chapters about who holds power (oneparty, multiparty1991, thirdterm2001, pf2011, eligible2018, handover2021, termlimits2026), at least one question must ask students to weigh more than one side using the facts. The checker enforces this.
- Never ask students which party they or their families support, or how they would vote.

## Check your guide

From the game folder:

```
node tools/check-lessons.js                      # every guide
node tools/check-lessons.js path/to/my.lesson    # one file, before you add it
```

It prints each problem in plain English, for example: `question 2 may push students to one answer ("Isn't it true"). Ask it openly, so students decide from the facts.`

## Writing one with ChatGPT or another AI

Paste the chapter's facts (from the teachers' page, or from history-chapters.json) and this request into your AI helper:

> Write a lesson guide for Zambian secondary school history in the exact format below. Use only the facts I pasted; do not add any other facts, dates, names or numbers. The summary must say that the people in the game are made up and that every fact comes with its source. Write 3 to 5 open discussion questions that do not lead students to one view; if the chapter is about politics or who holds power, include a question asking students to weigh more than one side using the facts. Add a short class activity. Use plain English.
> (then paste the format block from this page)

Then check every sentence of the result against the facts yourself, run the checker, and send it in. You are responsible for what you send, not the AI.
