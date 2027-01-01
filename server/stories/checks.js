// The automatic checks every story passes before any person sees it:
// sources, safety, duplicates, and the both-sides rule for politics.
// All word lists, patterns and thresholds come from the admin settings (stories/settings.js).
import { lineNo } from './content.js';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const clean = s => String(s ?? '').normalize('NFKC').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
// Whole-word matcher for a list of words or phrases, without case.
const anyWord = list => list.length ? new RegExp(`(?<![\\p{L}\\p{N}])(${list.map(w => esc(w.trim())).filter(Boolean).join('|')})(?![\\p{L}\\p{N}])`, 'iu') : null;
const hits = (re, text) => (re ? text.match(new RegExp(re.source, 'giu')) || [] : []);

export async function sha256hex(s) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// ---------- which lines state history ----------
const MONTHS = 'january|february|march|april|may|june|july|august|september|october|november|december';
const CLAIM_RE = new RegExp(`\\b(1[89]\\d\\d|20\\d\\d)\\b|\\b\\d{1,2}(st|nd|rd|th)? (of )?(${MONTHS})\\b|\\b(${MONTHS}) \\d{1,2}\\b|\\bK\\s?\\d|\\b\\d[\\d,.]*\\s?(%|percent|per cent|kwacha|ngwee|dollars|people|seats|votes|km|kilometres|tonnes|million|billion|thousand)\\b`, 'i');
// A line states history when it has a year, a date, an amount or a count, or names a politician or public figure.
// Opinions spoken by made-up characters ("supporters say...") are not claims; the both-sides rule covers them.
export function claimLines(scene, settings) {
  const people = anyWord(settings.story_public_figures);
  return scene.lines.filter(l => !l.choose && l.fact == null && (CLAIM_RE.test(l.text) || (people && people.test(l.text))))
    .map(l => ({ line: lineNo(l.at), text: l.text }));
}

// ---------- sources ----------
const PRIVATE_HOST = /^(localhost|.*\.(local|localhost|internal|lan|home|corp|intranet|invalid|test|example))$/i;
export function checkSourceUrl(raw, settings) {
  const s = String(raw ?? '').trim();
  if (!s) return { error: 'A source has no link.' };
  if (s.length > 500) return { error: 'A source link is longer than 500 letters. Use the page\u2019s normal address.' };
  let u; try { u = new URL(s); } catch { return { error: `"${s.slice(0, 80)}" is not a web address. A source must start with https://` }; }
  if (u.protocol !== 'https:') return { error: `${s.slice(0, 80)}: sources must start with https:// so readers can open them safely.` };
  if (u.username || u.password) return { error: `${s.slice(0, 80)}: remove the user name or password from the link.` };
  if (u.port && u.port !== '443') return { error: `${s.slice(0, 80)}: use the normal address without a port number.` };
  const h = u.hostname.toLowerCase().replace(/\.$/, '');
  if (/^[\d.]+$/.test(h) || h.includes(':') || h.startsWith('[') || !h.includes('.') || PRIVATE_HOST.test(h)) return { error: `${s.slice(0, 80)}: use a public website address, not a number or a private network name.` };
  if (settings.story_blocked_source_hosts.some(b => h === b.toLowerCase() || h.endsWith('.' + b.toLowerCase()))) return { error: `${s.slice(0, 80)}: short links hide where they go. Use the full address of the page.` };
  u.hash = '';
  return { url: u.toString(), host: h };
}

// Opens the link (HEAD, then GET when a site refuses HEAD) with a time limit, following redirects by hand so a
// redirect to a non-https page or a private address fails. Nothing from the page is kept.
export async function checkReachable(url, settings, fetchImpl = (u, o) => fetch(u, o)) {
  let current = url;
  for (let hop = 0; hop <= settings.story_source_max_redirects; hop++) {
    let res = null;
    for (const method of ['HEAD', 'GET']) {
      const ac = new AbortController(), timer = setTimeout(() => ac.abort(), settings.story_source_timeout_ms);
      try {
        res = await fetchImpl(current, { method, redirect: 'manual', signal: ac.signal, headers: { 'user-agent': 'LifeInZambia-SourceCheck/1.0', accept: 'text/html,application/pdf,*/*;q=0.5' } });
        if (method === 'GET') try { await res.body?.cancel(); } catch {}
      } catch (e) {
        clearTimeout(timer);
        if (method === 'HEAD') continue;
        return { ok: false, note: ac.signal.aborted ? `did not answer within ${Math.round(settings.story_source_timeout_ms / 1000)} seconds` : 'could not be opened' };
      }
      clearTimeout(timer);
      if (method === 'HEAD' && [400, 403, 404, 405, 406, 429, 500, 501, 503].includes(res.status)) continue; // many sites refuse HEAD; try GET
      break;
    }
    if (!res) return { ok: false, note: 'could not be opened' };
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location'); if (!loc) return { ok: false, note: `redirects (${res.status}) without saying where` };
      let next; try { next = new URL(loc, current); } catch { return { ok: false, note: 'redirects to an address that is not valid' }; }
      if (next.protocol !== 'https:') return { ok: false, note: 'redirects to a page that is not https' };
      const c = checkSourceUrl(next.toString(), settings); if (c.error) return { ok: false, note: 'redirects to an address that is not allowed' };
      current = c.url; continue;
    }
    if (res.status >= 200 && res.status < 300) return { ok: true, note: current === url ? 'opens' : `opens (moves to ${new URL(current).hostname})` };
    if ([401, 403, 429].includes(res.status)) return { ok: 'unsure', note: `the site blocks automatic checks (${res.status}); the panel opens it by hand` };
    return { ok: false, note: `answers ${res.status}${res.status === 404 || res.status === 410 ? ' (page not found)' : ''}` };
  }
  return { ok: false, note: `redirects more than ${settings.story_source_max_redirects} times` };
}

// sources: [{ url, publisher?, lines?: [line numbers this source backs up] }] or plain link strings.
export async function checkSources(rawSources, scene, settings, { fetchImpl, network = true } = {}) {
  const problems = [], notes = [], sources = [];
  if (rawSources != null && !Array.isArray(rawSources)) return { problems: ['"sources" must be a list.'], notes, sources };
  const list = rawSources || [];
  if (list.length > settings.story_max_sources) problems.push(`Give at most ${settings.story_max_sources} sources. Pick the strongest ones.`);
  const textLines = new Set(scene.lines.map(l => lineNo(l.at)));
  for (const raw of list.slice(0, settings.story_max_sources)) {
    const item = typeof raw === 'string' ? { url: raw } : raw && typeof raw === 'object' ? raw : {};
    const c = checkSourceUrl(item.url, settings); if (c.error) { problems.push(c.error); continue; }
    const lines = Array.isArray(item.lines) ? item.lines.filter(n => Number.isInteger(n) && n > 0 && n < 10000).slice(0, 100) : [];
    for (const n of lines) if (!textLines.has(n)) problems.push(`The source ${c.url.slice(0, 80)} says it backs up line ${n}, but line ${n} of the scene is not a line someone says.`);
    sources.push({ url: c.url, host: c.host, publisher: clean(item.publisher).slice(0, 200), lines });
  }
  const claims = claimLines(scene, settings), factLines = scene.lines.filter(l => l.fact != null).length;
  for (const cl of claims) if (!sources.some(s => s.lines.includes(cl.line))) problems.push(`Line ${cl.line} states something about history ("${cl.text.slice(0, 60)}${cl.text.length > 60 ? '...' : ''}"). End it with [fact N] from the chapter, or add a source with "lines": [${cl.line}].`);
  if (settings.story_require_any_source && !sources.length && !factLines) problems.push('Add at least one source (an https link to where the history comes from), or link a fact from the chapter with [fact N].');
  if (problems.length || !network) return { problems: [...new Set(problems)], notes, sources };
  const results = await Promise.all(sources.map(s => checkReachable(s.url, settings, fetchImpl || undefined)));
  sources.forEach((s, i) => {
    s.check = results[i].ok === true ? 'ok' : results[i].ok === 'unsure' ? 'unsure' : 'failed'; s.note = results[i].note;
    if (s.check === 'failed') problems.push(`The source ${s.url.slice(0, 100)} ${results[i].note}. Check the link, or use another source.`);
    if (s.check === 'unsure') notes.push(`Source ${s.url.slice(0, 100)}: ${results[i].note}.`);
  });
  return { problems, notes, sources };
}

// ---------- safety ----------
// Returns { rejects: [reason], flags: [reason] }. Rejects go back to the writer and nothing is stored.
export function checkSafety(scene, text, newCharacters, sources, settings) {
  const rejects = [], flags = [];
  const all = clean([text, ...newCharacters.map(c => c.text), ...sources.map(s => s.publisher)].join('\n'));
  for (const r of settings.story_safety_rules) {
    let re; try { re = new RegExp(r.pattern, 'iu'); } catch { continue; }
    if (re.test(all)) (r.action === 'reject' ? rejects : flags).push(r.reason);
  }
  const blocked = anyWord(settings.story_blocked_words), b = hits(blocked, all);
  if (b.length) rejects.push(`Remove the word "${b[0]}". It is on the list of words the game does not allow.`);
  const people = anyWord(settings.story_public_figures), accuse = anyWord(settings.story_accusation_words);
  for (const c of newCharacters) if (people && people.test(c.character.name)) rejects.push(`New character "${c.role}": "${c.character.name}" is a real person. Characters must be made up; real people appear only through sourced facts.`);
  for (const l of scene.lines.filter(x => !x.choose)) {
    const n = lineNo(l.at), who = hits(people, l.text);
    if (who.length && accuse && accuse.test(l.text)) flags.push(`Line ${n} names ${who[0]} next to an accusation ("${hits(accuse, l.text)[0]}"). The panel checks that a reliable source says exactly this, or it comes out.`);
    if (who.length && /\b(said|says|told|tells|announced|declared|promised|shouted)\b|[\u201c"]/i.test(l.text)) flags.push(`Line ${n} may put words in ${who[0]}'s mouth. The panel checks the words are a sourced, exact quote.`);
    if (/[\u201c"][^\u201d"]{120,}[\u201d"]/.test(l.text)) flags.push(`Line ${n} quotes a long passage. The panel checks that no copyrighted text is copied.`);
  }
  return { rejects: [...new Set(rejects)], flags: [...new Set(flags)] };
}

// ---------- politics: more than one side ----------
export function checkPolitics(scene, sources, settings) {
  const terms = anyWord(settings.story_political_terms), people = anyWord(settings.story_public_figures), markers = anyWord(settings.story_both_sides_markers);
  const said = scene.lines.filter(l => !l.choose).map(l => l.text).join('\n') + '\n' + scene.title;
  const found = [...new Set([...hits(terms, said), ...hits(people, said)].map(s => s.toLowerCase()))];
  if (!found.length) return { political: false, topics: [], flags: [], notes: [] };
  const flags = [], notes = [];
  const speakers = new Set(scene.lines.filter(l => !l.choose).map(l => l.who));
  const hasMarker = !!(markers && markers.test(said)), hasChoice = scene.lines.some(l => l.choose && l.choose.length >= 2);
  if (!(hasMarker && (speakers.size >= 2 || hasChoice))) flags.push(`This story is about politics (${found.slice(0, 4).join(', ')}) but shows only one side. Let a second character give the other view ("others say...", "supporters say...", "critics say..."), with a source for each side. Until then the panel looks at it first.`);
  const hosts = new Set(sources.map(s => s.host));
  if (hosts.size < 2) notes.push('Political story with sources from fewer than two websites. The panel checks that each side is backed up.');
  return { political: true, topics: found, flags, notes };
}

// ---------- duplicates ----------
export function normaliseForCompare(text) {
  return String(text).replace(/\r/g, '').split('\n').map(s => s.trim())
    .filter(s => s && !s.startsWith('#') && !/^(title|chapter|place|year|time|crowd|cast)\s*:/i.test(s))
    .map(s => s.replace(/^@[a-z0-9-]+\s+/i, '').replace(/^[a-z][a-z0-9-]*\s*(\([a-z ]+\))?\s*:/i, '').replace(/\[fact \d+\]/gi, ''))
    .join(' ').toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
const shingles = t => { const w = t.split(' ').filter(Boolean), s = new Set(); for (let i = 0; i + 4 <= w.length; i++) s.add(w.slice(i, i + 4).join(' ')); if (!s.size && w.length) s.add(w.join(' ')); return s; };
export function similarity(a, b) {
  const A = shingles(a), B = shingles(b); if (!A.size || !B.size) return 0;
  let inter = 0; for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}
// others: [{ label, text }]. Returns { exact: label|null, near: [{ label, score }] }.
export function checkDuplicates(text, others, settings) {
  const mine = normaliseForCompare(text), near = []; let exact = null;
  for (const o of others) {
    const theirs = normaliseForCompare(o.text); if (!theirs) continue;
    if (theirs === mine) { exact = o.label; break; }
    const score = similarity(mine, theirs); if (score >= settings.story_duplicate_threshold) near.push({ label: o.label, score: Math.round(score * 100) / 100 });
  }
  return { exact, near: near.sort((a, b) => b.score - a.score).slice(0, 5) };
}

// ---------- optional AI moderation ----------
export const AI_STORY_QUESTION = `You check short story scenes written by the public for a family history game about Zambia, played by children and adults.
Answer only with JSON: {"hold": true|false, "concern": "<short reason or empty>"}.
Hold the scene if it has hate against any tribe, race, religion or group, calls for violence, accuses a real person of a crime or wrongdoing without saying it is reported, invents words for a real person, names or exposes a private person, has sexual content, or is not suitable for children.
Scene:`;
export async function aiCheck(env, text, settings) {
  if (!settings.story_ai_check) return { engine: 'off' };
  if (!env.AI) return { engine: 'none', hold: true, concern: 'AI check is on but not connected; a person reads it first' };
  try {
    const r = await env.AI.run(settings.story_ai_model, { messages: [{ role: 'system', content: AI_STORY_QUESTION }, { role: 'user', content: text.slice(0, settings.story_scene_max_chars) }], max_tokens: 80, temperature: 0 });
    const m = String(r?.response || '').match(/\{[\s\S]*\}/); const v = m ? JSON.parse(m[0]) : null;
    if (v && typeof v.hold === 'boolean') return { engine: 'workers-ai', hold: v.hold, concern: clean(v.concern).slice(0, 200) };
  } catch {}
  return { engine: 'error', hold: true, concern: 'AI check failed; a person reads it first' };
}
