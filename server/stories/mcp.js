// The MCP server at POST /mcp, so any AI assistant (ChatGPT, Claude, or another MCP client) can help a person
// write a story, check it and send it for review. MCP Streamable HTTP with JSON-RPC 2.0; this server is stateless
// and answers every request with plain JSON (no event stream, no session id, nothing remembered between calls).
import { loadContent, validateScene } from './content.js';
import { storyGuide } from './guide.js';
import { runChecks, submit, getSubmission } from './queue.js';

export const PROTOCOL_VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const LATEST = '2025-06-18';
const SERVER = { name: 'life-in-zambia-stories', title: 'Life in Zambia: add your story', version: '1.0.0' };
const INSTRUCTIONS = 'Helps a person add a short, sourced moment about their family to Life in Zambia, a free history game. Call get_story_guide first. Never ask the person for their name, phone, email or any personal detail. Validate with validate_scene, show them the final scene, and only call submit_scene when they say to send it.';

const sourceSchema = { type: 'array', maxItems: 30, description: 'Where the history comes from. Each item: { url: "https://...", publisher: "who published it", lines: [line numbers in the scene this source backs up] }.', items: { type: 'object', additionalProperties: false, required: ['url'], properties: { url: { type: 'string', maxLength: 500 }, publisher: { type: 'string', maxLength: 200 }, lines: { type: 'array', maxItems: 100, items: { type: 'integer', minimum: 1 } } } } };
const charactersSchema = { type: 'array', maxItems: 10, description: 'New made-up characters the scene uses. Each: { role: "mama-mwila", text: "name: Mama Mwila\\nlook: f1\\nmade-up: yes\\nabout: ..." }.', items: { type: 'object', additionalProperties: false, required: ['role', 'text'], properties: { role: { type: 'string', maxLength: 40 }, text: { type: 'string', maxLength: 1000 } } } };
const sceneText = { type: 'string', maxLength: 20000, description: 'The whole scene file, as plain text.' };
const RO = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };

export const TOOLS = [
  { name: 'get_story_guide', title: 'How to write a story', description: 'Read this first. How to write a moment for Life in Zambia: the steps, the rules (sources for every fact, both sides on politics, no words in real people\u2019s mouths, for all ages, no personal details) and the scene file format.', inputSchema: { type: 'object', additionalProperties: false, properties: {} }, annotations: RO },
  { name: 'list_eras', title: 'Eras and chapters', description: 'The eras (what people wore) and the history chapters from 1961 to 2026. Give "chapter" (an id) to get that chapter\u2019s numbered facts with their sources, to link with [fact N].', inputSchema: { type: 'object', additionalProperties: false, properties: { chapter: { type: 'string', maxLength: 40, description: 'A chapter id, for example "independence".' } } }, annotations: RO },
  { name: 'list_places', title: 'Places', description: 'The places on the game\u2019s street that a scene can happen at (the "place:" line).', inputSchema: { type: 'object', additionalProperties: false, properties: {} }, annotations: RO },
  { name: 'list_characters', title: 'Characters', description: 'The made-up characters already in the game, and the looks a new character can have.', inputSchema: { type: 'object', additionalProperties: false, properties: {} }, annotations: RO },
  { name: 'get_examples', title: 'Example scenes', description: 'One or two real scene files from the game, to copy the style and format.', inputSchema: { type: 'object', additionalProperties: false, properties: { count: { type: 'integer', minimum: 1, maximum: 2 } } }, annotations: RO },
  { name: 'validate_scene', title: 'Check a scene', description: 'Checks a scene with the game\u2019s own checker and returns every problem in plain English, or "All good". Give "characters" if the scene brings new made-up characters, and "sources" to also check that every history line has a source. Does not save anything.', inputSchema: { type: 'object', additionalProperties: false, required: ['text'], properties: { text: sceneText, characters: charactersSchema, sources: sourceSchema } }, annotations: RO },
  { name: 'submit_scene', title: 'Send a scene for review', description: 'Sends the scene for public review after the automatic checks (format, sources opened, safety, duplicates, both sides on politics). Only call this after the person has seen the final scene and said to send it. Returns an anonymous submission id and the link to its public review page. No personal details are collected.', inputSchema: { type: 'object', additionalProperties: false, required: ['text', 'sources'], properties: { text: sceneText, sources: sourceSchema, characters: charactersSchema, github_issue: { type: 'integer', minimum: 1, description: 'Optional: the GitHub issue number, when this scene was written from an "Add your story" issue.' } } }, annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true } },
  { name: 'check_submission', title: 'Follow a submission', description: 'Shows where a submission is in the review: its status, votes and link.', inputSchema: { type: 'object', additionalProperties: false, required: ['id'], properties: { id: { type: 'string', maxLength: 20 } } }, annotations: RO },
];

const text = (t, structuredContent, isError = false) => ({ content: [{ type: 'text', text: t }], ...(structuredContent ? { structuredContent } : {}), ...(isError ? { isError: true } : {}) });
const numbered = list => list.map((p, i) => `${i + 1}. ${p}`).join('\n');
const STATUS_WORDS = { auto_checked: 'passed the automatic checks and waits for the panel to open it for public review', public_review: 'open for public review', fact_check: 'being fact checked by the panel', approved: 'approved by the panel; it is being added to the game', rejected: 'not accepted', merged: 'in the game' };

async function callTool(name, args, ctx) {
  const { env, settings, origin, limit, fetchImpl } = ctx;
  const content = await loadContent(env, settings);
  switch (name) {
    case 'get_story_guide': return text(storyGuide(settings, content));
    case 'list_eras': {
      if (args.chapter != null) {
        const c = typeof args.chapter === 'string' && content.chapters[args.chapter];
        if (!c) return text(`There is no chapter "${String(args.chapter).slice(0, 40)}". Call list_eras without a chapter to see the ids.`, null, true);
        const facts = c.moments.map((m, i) => `[fact ${i + 1}] ${m.fact.text}\n    Source: ${m.fact.publisher}, ${m.fact.url}`);
        return text(`Chapter "${c.id}": ${c.title} (${c.date})\nWhat the player lives: ${c.you}\n\nFacts you can link with [fact N] (put "chapter: ${c.id}" in the header):\n${facts.join('\n')}`,
          { id: c.id, year: c.year, date: c.date, title: c.title, facts: c.moments.map((m, i) => ({ n: i + 1, text: m.fact.text, publisher: m.fact.publisher, url: m.fact.url })) });
      }
      const eras = content.eras.map(e => ({ from: e.from, to: e.to, clothes: e.note }));
      const chapters = Object.values(content.chapters).map(c => ({ id: c.id, year: c.year, date: c.date, title: c.title, facts: c.moments.length }));
      return text(`Eras (what people wore):\n${eras.map(e => `- ${e.from} to ${e.to}: ${e.clothes}`).join('\n')}\n\nChapters (call list_eras with "chapter" for the facts and sources):\n${chapters.map(c => `- ${c.id}: ${c.title}, ${c.date} (${c.facts} facts)`).join('\n')}`, { eras, chapters });
    }
    case 'list_places': {
      const places = Object.values(content.places).map(p => ({ id: p.id, name: p.name }));
      return text(`Places (write "place: <id>"):\n${places.map(p => `- ${p.id}: ${p.name}`).join('\n')}`, { places });
    }
    case 'list_characters': {
      const characters = Object.entries(content.characters).map(([role, c]) => ({ role, name: c.name, look: c.look, about: c.about }));
      return text(`Characters already in the game (use the role in "cast:"):\n${characters.map(c => `- ${c.role}: ${c.name}. ${c.about}`).join('\n')}\n\nLooks for new made-up characters: ${content.looks.join(', ')}.\nEra clothes: ${content.eras.map(e => `${e.from}-${e.to} uses ${e.looks.join(' ')}`).join('; ')}.`, { characters, looks: content.looks });
    }
    case 'get_examples': {
      const n = args.count === 1 ? 1 : 2, files = settings.story_example_scenes.filter(f => content.scenes.some(s => s.file === f)).slice(0, n);
      const ex = files.map(f => content.scenes.find(s => s.file === f));
      return text(ex.map(s => `--- ${s.file} ---\n${s.text.trim()}`).join('\n\n'), { examples: ex.map(s => ({ file: s.file, text: s.text })) });
    }
    case 'validate_scene': {
      if (typeof args.text !== 'string') return text('Send the scene as "text".', null, true);
      if (args.sources == null) {
        const v = validateScene(content, args.text.replace(/\r\n?/g, '\n'), args.characters, settings);
        return v.problems.length ? text(`Found ${v.problems.length} thing${v.problems.length > 1 ? 's' : ''} to fix:\n${numbered(v.problems)}`, { ok: false, problems: v.problems }) : text('All good.', { ok: true, problems: [] });
      }
      const r = await runChecks(env, settings, args, { network: false });
      const out = r.problems.length ? `Found ${r.problems.length} thing${r.problems.length > 1 ? 's' : ''} to fix:\n${numbered(r.problems)}` : 'All good.';
      const held = r.flags.length ? `\n\nThe panel will look at these before the public sees it:\n${numbered(r.flags)}` : '';
      return text(out + held + (r.problems.length ? '' : '\n\nThe source links are opened when you submit.'), { ok: !r.problems.length, problems: r.problems, held_for_panel: r.flags });
    }
    case 'submit_scene': {
      if (typeof args.text !== 'string') return text('Send the scene as "text".', null, true);
      if (!Array.isArray(args.sources)) return text('Send "sources" as a list, for example [{ "url": "https://...", "publisher": "...", "lines": [3] }]. Send an empty list only if every history line uses [fact N].', null, true);
      if (!(await limit('SUBMIT_RATE', 'story_submit_rate_cost'))) return text('Too many stories have been sent from here in the last minute. Wait a minute and try again.', null, true);
      const r = await submit(env, settings, args, origin, { fetchImpl });
      if (!r.ok) return text(`The story was not sent. Fix these and try again:\n${numbered(r.problems)}`, { ok: false, problems: r.problems }, true);
      const next = r.status === 'public_review' ? 'It is open for public review now. Anyone can read it, vote it useful or report a problem.' : `A panel member reads it before it opens for public review, because:\n${numbered(r.flags)}`;
      return text(`Thank you. Your story is in the review queue.\nSubmission id: ${r.id}\nFollow it here: ${r.link}\n${next}\nThe review panel (historian, educator, journalist, maintainer) makes the final decision. Nothing about you was stored.`, { ok: true, id: r.id, status: r.status, link: r.link, held_for_panel: r.flags, notes: r.notes });
    }
    case 'check_submission': {
      const s = await getSubmission(env, args.id);
      if (!s) return text('No submission with that id.', null, true);
      const link = `${origin}/review/${s.id}`;
      return text(`"${s.title}" (${s.year}) is ${STATUS_WORDS[s.status]}.${s.status === 'rejected' && s.reason ? ` Reason: ${s.reason}` : ''}\nVotes: ${s.useful} useful, ${s.problems} problem reports.\n${s.pr_url ? `Pull request: ${s.pr_url}\n` : ''}Link: ${link}`, { id: s.id, status: s.status, useful: s.useful, problems: s.problems, link });
    }
  }
  return null;
}

async function handleOne(msg, ctx) {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') {
    if (msg && typeof msg === 'object' && !('method' in msg) && ('result' in msg || 'error' in msg)) return null; // a response from the client: nothing to answer
    return { jsonrpc: '2.0', id: msg?.id ?? null, error: { code: -32600, message: 'Invalid request' } };
  }
  const isNotification = !('id' in msg) || msg.id === null;
  const id = msg.id, params = msg.params && typeof msg.params === 'object' ? msg.params : {};
  if (isNotification) return null;
  if (!(typeof id === 'string' && id.length <= 200) && !Number.isFinite(id)) return { jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid id' } };
  const ok = result => ({ jsonrpc: '2.0', id, result }), err = (code, message) => ({ jsonrpc: '2.0', id, error: { code, message } });
  switch (msg.method) {
    case 'initialize': {
      const asked = params.protocolVersion;
      return ok({ protocolVersion: PROTOCOL_VERSIONS.includes(asked) ? asked : LATEST, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
    }
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call': {
      const name = params.name, args = params.arguments && typeof params.arguments === 'object' && !Array.isArray(params.arguments) ? params.arguments : {};
      if (!TOOLS.some(t => t.name === name)) return err(-32602, `Unknown tool: ${String(name).slice(0, 60)}`);
      try { return ok(await callTool(name, args, ctx)); }
      catch (e) { console.error('mcp tool failed', name, e && e.message); return ok(text('Something went wrong on the Life in Zambia server. Please try again later.', null, true)); }
    }
    case 'resources/list': return ok({ resources: [] });
    case 'prompts/list': return ok({ prompts: [] });
    default: return err(-32601, `Method not found: ${msg.method.slice(0, 60)}`);
  }
}

export async function readCapped(req, max) {
  const len = Number(req.headers.get('content-length') || 0); if (len > max) return null;
  if (!req.body) return '';
  const reader = req.body.getReader(), chunks = []; let size = 0;
  for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > max) { try { await reader.cancel(); } catch {} return null; } chunks.push(value); }
  const all = new Uint8Array(size); let o = 0; for (const c of chunks) { all.set(c, o); o += c.byteLength; }
  return new TextDecoder().decode(all);
}

// ctx: { env, settings, origin, json, limit(bindingName, costSettingKey) -> Promise<boolean>, fetchImpl }
export async function handleMcp(req, ctx) {
  const { json, settings } = ctx;
  const rpcError = (code, message, status) => json({ jsonrpc: '2.0', id: null, error: { code, message } }, status);
  if (req.method !== 'POST') return new Response('This MCP server takes POST requests only.', { status: 405, headers: { allow: 'POST', 'content-type': 'text/plain; charset=utf-8' } });
  const o = req.headers.get('origin');
  if (o && !settings.story_mcp_allowed_origins.includes(o)) return rpcError(-32600, 'Origin not allowed', 403);
  const pv = req.headers.get('mcp-protocol-version');
  if (pv && !PROTOCOL_VERSIONS.includes(pv)) return rpcError(-32600, `Unsupported MCP-Protocol-Version. Supported: ${PROTOCOL_VERSIONS.join(', ')}`, 400);
  if (!(req.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return rpcError(-32700, 'Send JSON (content-type: application/json)', 415);
  if (!(await ctx.limit('MCP_RATE', 'story_mcp_rate_cost'))) return rpcError(-32000, 'Too many requests. Wait a minute and try again.', 429);
  const raw = await readCapped(req, settings.story_mcp_max_body_bytes);
  if (raw == null) return rpcError(-32600, 'Request too large', 413);
  let msg; try { msg = JSON.parse(raw); } catch { return rpcError(-32700, 'Parse error', 400); }
  if (Array.isArray(msg)) {
    if (!msg.length || msg.length > 20) return rpcError(-32600, 'Send between 1 and 20 messages at once', 400);
    const out = (await Promise.all(msg.map(m => handleOne(m, ctx)))).filter(Boolean);
    return out.length ? json(out) : new Response(null, { status: 202 });
  }
  const out = await handleOne(msg, ctx);
  return out ? json(out) : new Response(null, { status: 202 });
}
