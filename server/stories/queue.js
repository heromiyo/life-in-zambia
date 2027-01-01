// The review queue: a story goes auto_checked -> public_review -> fact_check -> approved -> merged,
// or rejected at any point before it is merged. Nothing here stores who wrote, voted or reported:
// no names, phones, emails, accounts or IP addresses. Votes only add to counters.
import { loadContent, validateScene } from './content.js';
import { checkSources, checkSafety, checkPolitics, checkDuplicates, aiCheck, normaliseForCompare, sha256hex } from './checks.js';
import { preparePullRequest, openPullRequest } from './pull-request.js';

export const STATUSES = ['auto_checked', 'public_review', 'fact_check', 'approved', 'rejected', 'merged'];
export const PUBLIC_STATUSES = ['public_review', 'fact_check', 'approved', 'merged'];
const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 letters: no 0/o, 1/l
export const ID_RE = /^[a-km-np-z2-9]{16}$/;

export function newId() {
  const b = crypto.getRandomValues(new Uint8Array(16)); let s = '';
  for (const x of b) s += ALPHABET[x % 32]; // 256 is a multiple of 32, so every letter is equally likely
  return s;
}
const clean = s => String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

// Runs every automatic check. { network: false } skips opening the source links (used by validate_scene).
export async function runChecks(env, settings, input, { network = true, fetchImpl } = {}) {
  const content = await loadContent(env, settings);
  const text = typeof input.text === 'string' ? input.text.replace(/\r\n?/g, '\n') : '';
  const v = validateScene(content, text, input.characters, settings);
  const report = { problems: [...v.problems], flags: [], notes: [], political: false, topics: [], sources: [], scene: v.scene, characters: v.characters, fileName: v.fileName, text };
  if (!v.scene) return report;
  const src = await checkSources(input.sources, v.scene, settings, { fetchImpl, network: network && !v.problems.length });
  report.problems.push(...src.problems); report.notes.push(...src.notes); report.sources = src.sources;
  const safety = checkSafety(v.scene, text, v.characters, src.sources, settings);
  report.problems.push(...safety.rejects); report.flags.push(...safety.flags);
  const pol = checkPolitics(v.scene, src.sources, settings);
  Object.assign(report, { political: pol.political, topics: pol.topics }); report.flags.push(...pol.flags); report.notes.push(...pol.notes);
  return report;
}

async function openCount(env) {
  const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM story_submissions WHERE status IN ('auto_checked','public_review','fact_check')").first();
  return r ? Number(r.n) : 0;
}

export async function submit(env, settings, input, origin, { fetchImpl } = {}) {
  if (!settings.story_submissions_open) return { ok: false, problems: ['New stories are paused for now. Please try again later.'] };
  if (await openCount(env) >= settings.story_max_open_submissions) return { ok: false, problems: ['The review queue is full right now. Please try again in a few days.'] };
  const report = await runChecks(env, settings, input, { network: true, fetchImpl });
  if (report.problems.length) return { ok: false, problems: report.problems };
  const content = await loadContent(env, settings);
  const fingerprint = await sha256hex(normaliseForCompare(report.text));
  if (await env.DB.prepare("SELECT id FROM story_submissions WHERE fingerprint = ? AND status != 'rejected'").bind(fingerprint).first()) return { ok: false, problems: ['This story is already in the review queue.'] };
  const queued = settings.story_duplicate_scan_limit ? ((await env.DB.prepare("SELECT id, scene FROM story_submissions WHERE status != 'rejected' ORDER BY created DESC LIMIT ?").bind(settings.story_duplicate_scan_limit).all()).results || []) : [];
  const dup = checkDuplicates(report.text, [...content.scenes.map(s => ({ label: `the game's scene ${s.file}`, text: s.text })), ...queued.map(q => ({ label: `submission ${q.id}`, text: q.scene }))], settings);
  if (dup.exact) return { ok: false, problems: [`This story is the same as ${dup.exact}. Write your own family's moment instead.`] };
  for (const n of dup.near) report.flags.push(`Very like ${n.label} (${Math.round(n.score * 100)}% the same). The panel checks it is not a copy.`);
  const ai = await aiCheck(env, report.text, settings);
  if (ai.hold) report.flags.push(`AI check: ${ai.concern || 'a person should read this first'}`);
  const issue = Number.isInteger(input.github_issue) && input.github_issue > 0 && input.github_issue < 1e9 ? input.github_issue : null;
  const status = !report.flags.length && settings.story_open_unflagged_to_public ? 'public_review' : 'auto_checked';
  const id = newId(), now = Date.now(), sc = report.scene;
  const checks = { notes: report.notes, topics: report.topics, ai: ai.engine, near: dup.near };
  await env.DB.prepare(`INSERT INTO story_submissions (id, status, title, year, place, chapter, scene, characters, sources, checks, flags, fingerprint, political, github_issue, file_name, created, updated)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).bind(id, status, clean(sc.title).slice(0, 120), sc.year, sc.place, sc.chapter || null, report.text,
    JSON.stringify(report.characters.map(c => ({ role: c.role, text: c.text }))), JSON.stringify(report.sources), JSON.stringify(checks), JSON.stringify(report.flags),
    fingerprint, report.political ? 1 : 0, issue, report.fileName, now, now).run();
  return { ok: true, id, status, link: `${origin}/review/${id}`, flags: report.flags, notes: report.notes };
}

export async function getSubmission(env, id) {
  if (!ID_RE.test(String(id || ''))) return null;
  const r = await env.DB.prepare('SELECT * FROM story_submissions WHERE id = ?').bind(id).first();
  if (!r) return null;
  return { ...r, characters: parse(r.characters, []), sources: parse(r.sources, []), checks: parse(r.checks, {}), flags: parse(r.flags, []), pr: parse(r.pr, null) };
}

export async function listPublic(env, settings, page = 1) {
  const size = settings.story_review_page_size, p = Math.max(1, Math.min(1000, page | 0));
  const rows = (await env.DB.prepare(`SELECT id, status, title, year, place, political, useful, problems, created FROM story_submissions
    WHERE status IN ('public_review','fact_check','approved','merged') AND hidden = 0 ORDER BY (status IN ('public_review','fact_check')) DESC, (useful - problems) DESC, created DESC LIMIT ? OFFSET ?`)
    .bind(size + 1, (p - 1) * size).all()).results || [];
  return { rows: rows.slice(0, size), more: rows.length > size, page: p };
}

// Anyone can vote, with no sign-in. Votes only rank and flag; the rate limiter (in worker.js) stops floods.
export async function vote(env, settings, id, kind, reason, note) {
  const s = await getSubmission(env, id);
  if (!s || !['public_review', 'fact_check'].includes(s.status) || s.hidden) return { ok: false, message: 'Votes are closed for this story.' };
  if (kind === 'useful') { await env.DB.prepare('UPDATE story_submissions SET useful = useful + 1 WHERE id = ?').bind(id).run(); return { ok: true, message: 'Thank you. Your vote is counted.' }; }
  if (kind !== 'problem') return { ok: false, message: 'Choose useful or problem.' };
  if (!settings.story_problem_reasons.includes(reason)) return { ok: false, message: 'Pick a reason from the list.' };
  let n = clean(note).slice(0, 300);
  // A note is shown only to the panel, and never if it carries contact details or other blocked content.
  for (const r of settings.story_safety_rules) { try { if (r.action === 'reject' && new RegExp(r.pattern, 'iu').test(n)) { n = ''; break; } } catch {} }
  await env.DB.prepare('INSERT INTO story_problem_reports (submission_id, reason, note, at) VALUES (?, ?, ?, ?)').bind(id, reason, n || null, Date.now()).run();
  await env.DB.prepare('UPDATE story_submissions SET problems = problems + 1, hidden = CASE WHEN problems + 1 >= ? THEN 1 ELSE hidden END WHERE id = ?').bind(settings.story_hide_after_problem_reports, id).run();
  return { ok: true, message: 'Thank you. The panel will look at the problem you found.' };
}

// ---------- the review panel ----------
const te = new TextEncoder();
async function sameSecret(a, b) { // compares two strings in constant time by hashing both
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', te.encode(a)), crypto.subtle.digest('SHA-256', te.encode(b))]);
  const X = new Uint8Array(x), Y = new Uint8Array(y); let d = 0; for (let i = 0; i < X.length; i++) d |= X[i] ^ Y[i]; return d === 0;
}
export const secretNameFor = memberId => 'PANEL_TOKEN_' + memberId.toUpperCase().replace(/-/g, '_');

// A panel token is either a Worker secret named PANEL_TOKEN_<SEAT ID> (for example PANEL_TOKEN_HISTORIAN_1),
// or a token the admin issued in the portal, of which only the SHA-256 hash is stored.
export async function panelMember(env, settings, token) {
  if (typeof token !== 'string' || token.length < 32 || token.length > 200) return null;
  const hash = await sha256hex(token);
  for (const m of settings.story_panel) {
    const secret = env[secretNameFor(m.id)];
    let ok = typeof secret === 'string' && secret.length >= 32 && await sameSecret(secret, token);
    if (!ok) { const row = await env.DB.prepare('SELECT token_hash FROM panel_tokens WHERE member_id = ? AND revoked IS NULL').bind(m.id).first(); ok = !!row && await sameSecret(row.token_hash, hash); }
    if (ok) return m.name.trim() ? m : { ...m, unnamed: true };
  }
  return null;
}

export async function issuePanelToken(env, settings, memberId) {
  if (!settings.story_panel.some(m => m.id === memberId)) return null;
  const b = crypto.getRandomValues(new Uint8Array(32)), token = 'liz_' + [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  await env.DB.prepare('INSERT INTO panel_tokens (member_id, token_hash, created, revoked) VALUES (?, ?, ?, NULL) ON CONFLICT(member_id) DO UPDATE SET token_hash = excluded.token_hash, created = excluded.created, revoked = NULL')
    .bind(memberId, await sha256hex(token), Date.now()).run();
  return token; // shown to the admin once; only the hash is kept
}
export const revokePanelToken = (env, memberId) => env.DB.prepare('UPDATE panel_tokens SET revoked = ? WHERE member_id = ?').bind(Date.now(), memberId).run();

const ACTIONS = {
  public_review: { from: ['auto_checked', 'public_review'], say: 'opened it for public review' },
  fact_check: { from: ['auto_checked', 'public_review'], say: 'moved it to fact check' },
  approve: { from: ['fact_check'], say: 'approved it' },
  reject: { from: ['auto_checked', 'public_review', 'fact_check', 'approved'], say: 'rejected it' },
  merged: { from: ['approved'], say: 'marked it merged', roles: ['maintainer'] },
};

// One panel action. Returns { ok, message, status?, pullRequest? }.
export async function panelAction(env, settings, member, { id, action, reason }, { fetchImpl, content } = {}) {
  if (!member) return { ok: false, code: 401, message: 'That panel token is not valid.' };
  if (member.unnamed) return { ok: false, code: 403, message: `The seat ${member.id} has no name yet. The owner adds the name in the admin settings before this seat can act.` };
  const a = ACTIONS[action]; if (!a) return { ok: false, code: 400, message: `Unknown action. Use one of: ${Object.keys(ACTIONS).join(', ')}.` };
  if (a.roles && !a.roles.includes(member.role)) return { ok: false, code: 403, message: `Only a ${a.roles.join(' or ')} can do that.` };
  const s = await getSubmission(env, id); if (!s) return { ok: false, code: 404, message: 'No submission with that id.' };
  let from = a.from; if (action === 'approve' && !settings.story_require_fact_check_before_approve) from = ['public_review', 'fact_check'];
  if (!from.includes(s.status)) return { ok: false, code: 409, message: `It is "${s.status}" now, so "${action}" is not possible. "${action}" works from: ${from.join(', ')}.` };
  const why = clean(reason).slice(0, 500);
  if (action === 'reject' && why.length < settings.story_reject_reason_min_chars) return { ok: false, code: 400, message: `Give a reason of at least ${settings.story_reject_reason_min_chars} letters. It is shown on the public page.` };
  const now = Date.now();
  await env.DB.prepare('INSERT INTO story_signoffs (submission_id, member_id, role, name, action, reason, at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, member.id, member.role, member.name.trim(), action, why || null, now).run();
  let status = s.status;
  if (action === 'public_review') status = 'public_review';
  if (action === 'fact_check') status = 'fact_check';
  if (action === 'reject') status = 'rejected';
  if (action === 'merged') status = 'merged';
  let pullRequest = null, message = `${member.name} (${member.role}) ${a.say}.`;
  if (action === 'approve') {
    const signoffs = (await env.DB.prepare("SELECT member_id, role, name, at FROM story_signoffs WHERE submission_id = ? AND action = 'approve' ORDER BY at").bind(id).all()).results || [];
    const members = new Map(signoffs.map(x => [x.member_id, x])), roles = new Set([...members.values()].map(x => x.role));
    const need = [...new Set([...settings.story_approval_roles_required, ...(s.political ? settings.story_political_roles_required : [])])];
    const missing = need.filter(r => !roles.has(r)), short = settings.story_approvals_needed - members.size;
    if (short > 0 || missing.length) message += ` It needs ${short > 0 ? `${short} more approval${short > 1 ? 's' : ''}` : ''}${short > 0 && missing.length ? ' and ' : ''}${missing.length ? `a sign-off from: ${missing.join(', ')}` : ''}.`;
    else {
      status = 'approved';
      const c = content || await loadContent(env, settings);
      const prep = preparePullRequest({ ...s, status }, [...members.values()], settings, c);
      pullRequest = await openPullRequest(prep, env, settings, fetchImpl);
      message += ' The panel has approved it. ' + (pullRequest.url ? `Pull request: ${pullRequest.url}` : 'The pull request is prepared and waits for a GitHub token.');
      await env.DB.prepare('UPDATE story_submissions SET pr = ?, pr_url = ?, file_name = ? WHERE id = ?').bind(JSON.stringify(pullRequest), pullRequest.url || null, prep.fileName, id).run();
    }
  }
  await env.DB.prepare('UPDATE story_submissions SET status = ?, reason = CASE WHEN ? THEN ? ELSE reason END, hidden = CASE WHEN ? THEN 0 ELSE hidden END, updated = ? WHERE id = ?')
    .bind(status, action === 'reject' ? 1 : 0, why, action === 'public_review' ? 1 : 0, now, id).run();
  await env.DB.prepare('INSERT INTO audit (at, who, what) VALUES (?, ?, ?)').bind(now, `panel:${member.id}`, `story ${id} ${action}${why ? ': ' + why.slice(0, 200) : ''}`).run();
  return { ok: true, message, status, pullRequest };
}

export async function panelView(env, id) {
  const s = await getSubmission(env, id); if (!s) return null;
  const reports = (await env.DB.prepare('SELECT reason, note, at FROM story_problem_reports WHERE submission_id = ? ORDER BY at DESC LIMIT 200').bind(id).all()).results || [];
  const signoffs = (await env.DB.prepare('SELECT member_id, role, name, action, reason, at FROM story_signoffs WHERE submission_id = ? ORDER BY at').bind(id).all()).results || [];
  return { ...s, reports, signoffs };
}
