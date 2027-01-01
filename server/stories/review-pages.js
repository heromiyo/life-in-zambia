// The public review pages: plain HTML made on the server, no scripts, every value escaped.
// Anyone can read a story, vote it useful or report a problem, with no sign-in.
import { LIZ } from './content.js';

export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeHref = u => { try { const x = new URL(u); return x.protocol === 'https:' ? x.toString() : null; } catch { return null; } };
const day = ms => new Date(ms).toISOString().slice(0, 10);

const STATUS = {
  auto_checked: ['Waiting for the panel', 'The automatic checks asked a panel member to read this first. It opens for public review after that.'],
  public_review: ['Open for review', 'Read it, then vote it useful or report a problem. The panel sees every report.'],
  fact_check: ['Being fact checked', 'The panel is checking the facts and sources. You can still vote or report a problem.'],
  approved: ['Approved', 'The panel approved this story. It is being added to the game.'],
  rejected: ['Not accepted', 'The panel did not accept this story.'],
  merged: ['In the game', 'This story is now part of Life in Zambia.'],
};
const DONE = { voted: 'Thank you. Your vote is counted.', reported: 'Thank you. The panel will look at the problem you found.', closed: 'Votes are closed for this story.', slow: 'Too many votes from here in the last minute. Please wait a minute.', bad: 'That did not work. Pick a reason from the list and try again.', panel: 'The panel action is saved.' };

const CSS = `*{box-sizing:border-box}body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#1d1d1b;background:#faf7f0}
header{background:#198a00;color:#fff;padding:14px 16px;border-bottom:6px solid #de2010}header a{color:#fff;text-decoration:none;font-weight:700}
header small{display:block;opacity:.9;font-weight:400}main{max-width:760px;margin:0 auto;padding:16px}
h1{font-size:1.5rem;line-height:1.25;margin:.4em 0}h2{font-size:1.15rem;margin:1.6em 0 .5em}
.card{background:#fff;border:1px solid #e5dfd0;border-radius:12px;padding:14px;margin:10px 0}.card a{color:#1d1d1b}
.badge{display:inline-block;font-size:.8rem;font-weight:700;padding:2px 10px;border-radius:99px;background:#ef7d00;color:#1d1d1b}
.badge.ok{background:#198a00;color:#fff}.badge.no{background:#1d1d1b;color:#fff}.muted{color:#5d594f;font-size:.92rem}
.script p{margin:.35em 0}.who{font-weight:700}.dir{font-style:italic;color:#5d594f}.choice{margin:.3em 0 .3em 1em}
.notice{background:#fff4d6;border-left:5px solid #ef7d00;padding:10px 12px;border-radius:6px;margin:12px 0}
form{margin:0}button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:12px 16px;min-height:48px;cursor:pointer}
.useful{background:#198a00;color:#fff;width:100%}.report{background:#1d1d1b;color:#fff}select,input,textarea{font:inherit;width:100%;padding:10px;border:1px solid #c9c2b0;border-radius:8px;margin:6px 0 10px;background:#fff}
details{margin-top:10px}summary{cursor:pointer;font-weight:700;min-height:44px;display:flex;align-items:center}ol.src li{margin:.4em 0;word-break:break-word}
nav.pages{display:flex;justify-content:space-between;margin:16px 0}footer{max-width:760px;margin:0 auto;padding:16px;color:#5d594f;font-size:.85rem}`;

export function layout(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(title)} · Life in Zambia</title><style>${CSS}</style></head><body>
<header><a href="/review">Life in Zambia: stories from the public<small>Zambians add their family's moments in history. Everyone checks them.</small></a></header>
<main>${body}</main><footer>No sign-in, and nothing about you is stored: no names, phone numbers, emails or IP addresses. Votes only rank stories and flag problems for the review panel. A named panel (historian, educator, journalist, maintainer) makes the final decision.</footer></body></html>`;
}

const badge = st => `<span class="badge${st === 'approved' || st === 'merged' ? ' ok' : st === 'rejected' ? ' no' : ''}">${esc(STATUS[st]?.[0] || st)}</span>`;

export function listPage({ rows, more, page }, content) {
  const items = rows.map(r => `<div class="card"><a href="/review/${esc(r.id)}"><strong>${esc(r.title)}</strong></a><br>
<span class="muted">${esc(r.year)} · ${esc(content.places[r.place]?.name || r.place)}${r.political ? ' · politics' : ''}</span><br>${badge(r.status)} <span class="muted">${esc(r.useful)} useful · ${esc(r.problems)} problems reported</span></div>`).join('');
  return layout('Stories waiting for review', `<h1>Stories waiting for review</h1>
<p>These are moments written by Zambians, often with help from an AI assistant. Each one passed automatic checks for sources, safety and both sides on politics. Read them and help the panel: vote useful, or report a problem.</p>
<div class="notice">Want to add your own family's story? Ask your AI assistant to connect to the Life in Zambia story server, or fill in the "Add your story" form on the game's GitHub page. The guide on the game's website explains both.</div>
${items || '<p class="muted">No stories are open for review yet.</p>'}
<nav class="pages">${page > 1 ? `<a href="/review?page=${page - 1}">Newer</a>` : '<span></span>'}${more ? `<a href="/review?page=${page + 1}">Older</a>` : ''}</nav>`);
}

function renderScene(sub, content) {
  const { scene } = LIZ.parseScene(sub.scene, 'scene');
  const names = { you: 'You', crowd: 'The crowd', everyone: 'Everyone' };
  for (const [r, c] of Object.entries(content.characters)) names[r] = c.name;
  for (const c of sub.characters || []) names[c.role] = LIZ.parseCharacter(c.text, c.role).character.name || c.role;
  const ch = scene.chapter ? content.chapters[scene.chapter] : null;
  const act = a => `<p class="dir">${esc(names[a.who] || a.who)} ${esc(a.who === 'you' ? a.verb.replace(/s$/, '') : a.verb)}${a.target ? ' to ' + esc(names[a.target] || a.target) : ''}${a.only ? ` <span class="muted">(if you chose "${esc(a.only)}")</span>` : ''}</p>`;
  const out = [];
  for (const l of scene.lines) {
    out.push(...l.before.map(act));
    if (l.choose) { out.push(`<p class="dir">You choose:</p>${l.choose.map(o => `<p class="choice">• ${esc(o.text)}</p>`).join('')}`); continue; }
    const f = l.fact != null && ch?.moments[l.fact - 1]?.fact, href = f && safeHref(f.url);
    out.push(`<p>${l.only ? `<span class="muted">(if you chose "${esc(l.only)}")</span> ` : ''}<span class="who">${esc(names[l.who] || l.who)}</span>${l.gesture !== 'talk' ? ` <span class="muted">(${esc(l.gesture)})</span>` : ''}: ${esc(l.text)}${f ? ` <a href="${esc(href || '#')}" rel="nofollow noopener noreferrer" target="_blank">[fact ${esc(l.fact)}: ${esc(f.publisher)}]</a>` : ''}</p>`);
  }
  out.push(...scene.after.map(act));
  return { html: out.join('\n'), scene, chapter: ch };
}

export function submissionPage(sub, content, { done, panelMessage } = {}, settings) {
  const [label, explain] = STATUS[sub.status] || [sub.status, ''];
  const msg = done && DONE[done] ? `<div class="notice">${esc(DONE[done])}</div>` : panelMessage ? `<div class="notice">${esc(panelMessage)}</div>` : '';
  const signoffs = (sub.signoffs || []).map(s => `<li>${esc(s.name)} (${esc(s.role)}): ${esc(s.action.replace('_', ' '))} on ${esc(day(s.at))}${s.reason ? `. "${esc(s.reason)}"` : ''}</li>`).join('');
  const panelForm = `<details><summary>For the review panel</summary>
<form method="post" action="/review/${esc(sub.id)}/panel"><label>Panel token<input type="password" name="token" autocomplete="off" required minlength="32" maxlength="200"></label>
<label>Action<select name="action"><option value="public_review">Open for public review</option><option value="fact_check">Move to fact check</option><option value="approve">Approve</option><option value="reject">Reject</option><option value="merged">Mark merged (maintainer)</option></select></label>
<label>Reason (needed to reject; shown on this page)<textarea name="reason" maxlength="500" rows="3"></textarea></label><button class="report" type="submit">Save panel action</button></form></details>`;
  const head = `<p>${badge(sub.status)}</p><h1>${esc(sub.title)}</h1><p class="muted">${esc(sub.year)} · ${esc(content.places[sub.place]?.name || sub.place)} · submission ${esc(sub.id)}</p>${msg}<p>${esc(explain)}</p>`;
  if (sub.status === 'rejected') return layout(sub.title, `${head}${sub.reason ? `<div class="card"><strong>The panel's reason:</strong> ${esc(sub.reason)}</div>` : ''}${signoffs ? `<h2>Panel</h2><ul>${signoffs}</ul>` : ''}`);
  if (sub.status === 'auto_checked' || sub.hidden) return layout(sub.title, `${head}${sub.hidden ? '<div class="notice">Readers reported problems with this story, so it is held until the panel reads it.</div>' : ''}${signoffs ? `<h2>Panel</h2><ul>${signoffs}</ul>` : ''}${panelForm}`);
  const { html, chapter } = renderScene(sub, content);
  const sources = (sub.sources || []).map(s => { const h = safeHref(s.url); return h ? `<li><a href="${esc(h)}" rel="nofollow noopener noreferrer ugc" target="_blank">${esc(s.publisher || new URL(h).hostname)}</a><br><span class="muted">${esc(h)}${s.lines?.length ? ` · backs up line${s.lines.length > 1 ? 's' : ''} ${esc(s.lines.join(', '))}` : ''}${s.check === 'unsure' ? ' · the site blocks automatic checks; the panel opens it by hand' : ''}</span></li>` : ''; }).join('');
  const people = (sub.characters || []).map(c => { const p = LIZ.parseCharacter(c.text, c.role).character; return `<li><strong>${esc(p.name)}</strong> (made up): ${esc(p.about)}</li>`; }).join('');
  const notes = [...(sub.flags || []).map(f => `Read by the panel first: ${f}`), ...(sub.checks?.notes || [])].map(n => `<li>${esc(n)}</li>`).join('');
  const canVote = ['public_review', 'fact_check'].includes(sub.status);
  const votes = canVote ? `<h2>Is this story right?</h2><div class="card"><form method="post" action="/review/${esc(sub.id)}/vote"><input type="hidden" name="kind" value="useful"><button class="useful" type="submit">Useful: this should be in the game (${esc(sub.useful)})</button></form>
<details><summary>Report a problem (${esc(sub.problems)} so far)</summary><form method="post" action="/review/${esc(sub.id)}/vote"><input type="hidden" name="kind" value="problem">
<label>What is wrong?<select name="reason" required>${settings.story_problem_reasons.map(r => `<option>${esc(r)}</option>`).join('')}</select></label>
<label>Tell the panel more (optional, only the panel sees it; do not write your name or number)<textarea name="note" maxlength="300" rows="3"></textarea></label><button class="report" type="submit">Send the report</button></form></details></div>` : `<p class="muted">${esc(sub.useful)} useful votes · ${esc(sub.problems)} problems reported</p>`;
  return layout(sub.title, `${head}
${chapter ? `<p class="muted">History chapter: ${esc(chapter.title)} (${esc(chapter.date)})</p>` : ''}
<div class="card script">${html}</div>
${people ? `<h2>Made-up people in this story</h2><ul>${people}</ul>` : ''}
<h2>Sources</h2>${sources ? `<ol class="src">${sources}</ol>` : '<p class="muted">The history in this story comes from the game\'s own checked facts, linked above.</p>'}
${notes ? `<h2>Automatic check notes</h2><ul>${notes}</ul>` : ''}
${votes}
${sub.pr_url && safeHref(sub.pr_url) ? `<p><a href="${esc(safeHref(sub.pr_url))}" rel="noopener noreferrer" target="_blank">See the change on GitHub</a></p>` : ''}
${signoffs ? `<h2>Panel</h2><ul>${signoffs}</ul>` : ''}
${sub.status === 'merged' ? '' : panelForm}`);
}

export const notFoundPage = () => layout('Not found', '<h1>No story with that id</h1><p><a href="/review">See the stories waiting for review</a></p>');
