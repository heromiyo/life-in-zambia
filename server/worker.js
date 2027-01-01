// Life in Zambia: the Cloudflare Worker. Serves the game, takes free adverts, checks them,
// runs the story MCP server and public review (stories/), and the admin portal behind Cloudflare Access.
// It stores no player data.
import { validate, CATEGORIES, SPOTS, AI_QUESTION } from './rules.js';
import { STORY_DEFAULTS, checkStorySetting } from './stories/settings.js';
import { handleMcp, readCapped } from './stories/mcp.js';
import { loadContent } from './stories/content.js';
import { listPublic, getSubmission, vote, panelMember, panelAction, panelView, issuePanelToken, revokePanelToken, ID_RE } from './stories/queue.js';
import { listPage, submissionPage, notFoundPage } from './stories/review-pages.js';

const SEC = {
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()', 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains', 'Cross-Origin-Opener-Policy': 'same-origin',
};
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...SEC, ...extra } });
const DEFAULTS = { ad_auto_publish: false, ad_price_billboard: 0, ad_price_stall: 0, ad_price_minibus: 0, ad_currency: 'ZMW', ad_tax_rate: 0, ads_per_street: 12, ad_days: 30 };

async function getSettings(env) {
  const rows = (await env.DB.prepare('SELECT k, v FROM settings').all()).results || [];
  const s = { ...DEFAULTS, ...STORY_DEFAULTS }; for (const r of rows) { try { s[r.k] = JSON.parse(r.v); } catch {} }
  return s;
}

// The AI check: Jev by TypeSafe AI when a key is set, else Cloudflare Workers AI. Fails closed to review.
async function aiCheck(env, ad) {
  const text = `Business: ${ad.name}\nCategory: ${ad.category}\nText: ${ad.text}\nLink: ${ad.link}`;
  try {
    if (env.AI) {
      const r = await env.AI.run('@cf/meta/llama-3.1-8b-instruct', { messages: [{ role: 'system', content: AI_QUESTION }, { role: 'user', content: text }], max_tokens: 80, temperature: 0 });
      const m = String(r.response || '').match(/\{[\s\S]*\}/); const v = m ? JSON.parse(m[0]) : null;
      if (v && typeof v.allow === 'boolean') return { engine: 'workers-ai', ...v };
    }
  } catch (e) { return { engine: 'error', allow: false, category: 'other', reason: 'AI check unavailable, sent to a person' }; }
  return { engine: 'none', allow: false, category: 'other', reason: 'No AI check configured, sent to a person' };
}

// Cloudflare Access: verify the signed JWT the Access proxy adds, never just trust a header.
let jwks = null, jwksAt = 0;
const b64u = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function adminUser(req, env) {
  const tok = req.headers.get('Cf-Access-Jwt-Assertion'); if (!tok || !env.ACCESS_TEAM || !env.ACCESS_AUD) return null;
  const [h, p, sig] = tok.split('.'); if (!sig) return null;
  const head = JSON.parse(new TextDecoder().decode(b64u(h))), body = JSON.parse(new TextDecoder().decode(b64u(p)));
  if (Date.now() - jwksAt > 3600e3) { jwks = await (await fetch(`https://${env.ACCESS_TEAM}.cloudflareaccess.com/cdn-cgi/access/certs`)).json(); jwksAt = Date.now(); }
  const jwk = (jwks.keys || []).find(k => k.kid === head.kid); if (!jwk || head.alg !== 'RS256') return null;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64u(sig), new TextEncoder().encode(`${h}.${p}`));
  const aud = Array.isArray(body.aud) ? body.aud : [body.aud];
  if (!ok || !aud.includes(env.ACCESS_AUD) || body.exp * 1000 < Date.now() || body.iss !== `https://${env.ACCESS_TEAM}.cloudflareaccess.com`) return null;
  return body.email || body.sub || 'admin';
}
const audit = (env, who, what) => env.DB.prepare('INSERT INTO audit (at, who, what) VALUES (?, ?, ?)').bind(Date.now(), who, what.slice(0, 500)).run();
const html = (body, status = 200) => new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...SEC } });
const seeOther = to => new Response(null, { status: 303, headers: { location: to, 'cache-control': 'no-store', ...SEC } });

// Rate limiting with Cloudflare's rate limiting binding, which counts in memory at the edge and keeps nothing.
// The connecting address is only passed to the binding as the counter's key; it is never written anywhere.
// The cost setting lets the admin tighten a limit from the portal; the ceiling is set in wrangler.toml.
function limiter(req, env, settings) {
  return async (binding, costKey) => {
    const rl = env[binding]; if (!rl) return true;
    const key = `${binding}:${req.headers.get('cf-connecting-ip') || 'unknown'}`;
    for (let i = 0; i < (settings[costKey] || 1); i++) if (!(await rl.limit({ key })).success) return false;
    return true;
  };
}
async function readForm(req, max) {
  if (!(req.headers.get('content-type') || '').toLowerCase().startsWith('application/x-www-form-urlencoded')) return null;
  const raw = await readCapped(req, max); return raw == null ? null : new URLSearchParams(raw);
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname;

    // ---- Stories from the public: the MCP server, the public review pages and the panel ----
    if (path === '/mcp') {
      const settings = await getSettings(env);
      return handleMcp(req, { env, settings, origin: url.origin, json, limit: limiter(req, env, settings) });
    }
    if (path === '/review' || path === '/review/') {
      if (req.method !== 'GET') return new Response('Method not allowed', { status: 405, headers: { allow: 'GET', ...SEC } });
      const settings = await getSettings(env), content = await loadContent(env, settings);
      return html(listPage(await listPublic(env, settings, Number(url.searchParams.get('page')) || 1), content));
    }
    const rm = /^\/review\/([a-z0-9]{1,20})(\/vote|\/panel)?$/.exec(path);
    if (rm) {
      const id = rm[1], settings = await getSettings(env);
      if (!ID_RE.test(id)) return html(notFoundPage(), 404);
      if (!rm[2] && req.method === 'GET') {
        const sub = await panelView(env, id); if (!sub) return html(notFoundPage(), 404);
        delete sub.reports; // readers' notes are for the panel only
        const done = url.searchParams.get('done');
        return html(submissionPage(sub, await loadContent(env, settings), { done }, settings));
      }
      if (rm[2] === '/vote' && req.method === 'POST') {
        if (!(await limiter(req, env, settings)('VOTE_RATE', 'story_vote_rate_cost'))) return seeOther(`/review/${id}?done=slow`);
        const f = await readForm(req, settings.story_form_max_body_bytes); if (!f) return seeOther(`/review/${id}?done=bad`);
        const r = await vote(env, settings, id, f.get('kind'), f.get('reason'), f.get('note'));
        return seeOther(`/review/${id}?done=${r.ok ? (f.get('kind') === 'useful' ? 'voted' : 'reported') : r.message.startsWith('Votes are closed') ? 'closed' : 'bad'}`);
      }
      if (rm[2] === '/panel' && req.method === 'POST') {
        if (!(await limiter(req, env, settings)('PANEL_RATE', 'story_panel_rate_cost'))) return html(submissionPage((await panelView(env, id)) || { id, status: 'rejected', title: 'Not found' }, await loadContent(env, settings), { panelMessage: 'Too many tries. Wait a minute.' }, settings), 429);
        const f = await readForm(req, settings.story_form_max_body_bytes);
        const member = f ? await panelMember(env, settings, f.get('token')) : null;
        const r = await panelAction(env, settings, member, { id, action: f?.get('action'), reason: f?.get('reason') });
        if (r.ok) return seeOther(`/review/${id}?done=panel`);
        const sub = await panelView(env, id); if (!sub) return html(notFoundPage(), 404); delete sub.reports;
        return html(submissionPage(sub, await loadContent(env, settings), { panelMessage: r.message }, settings), r.code || 400);
      }
      return new Response('Method not allowed', { status: 405, headers: SEC });
    }
    if (path.startsWith('/api/panel/')) {
      const settings = await getSettings(env);
      if (!(await limiter(req, env, settings)('PANEL_RATE', 'story_panel_rate_cost'))) return json({ ok: false, message: 'Too many tries. Wait a minute.' }, 429);
      const auth = req.headers.get('authorization') || '', member = await panelMember(env, settings, auth.startsWith('Bearer ') ? auth.slice(7).trim() : '');
      if (!member) return json({ ok: false, message: 'That panel token is not valid.' }, 401);
      const sm = /^\/api\/panel\/submission\/([a-z0-9]{16})$/.exec(path);
      if (sm && req.method === 'GET') { const v = await panelView(env, sm[1]); return v ? json(v) : json({ ok: false, message: 'Not found' }, 404); }
      if (path === '/api/panel/action' && req.method === 'POST') {
        if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json({ ok: false, message: 'Send JSON' }, 415);
        const raw = await readCapped(req, settings.story_form_max_body_bytes); let b; try { b = JSON.parse(raw ?? ''); } catch { return json({ ok: false, message: 'Bad request' }, 400); }
        const r = await panelAction(env, settings, member, { id: String(b.id || ''), action: String(b.action || ''), reason: b.reason });
        return json(r, r.ok ? 200 : r.code || 400);
      }
      return json({ ok: false, message: 'Not found' }, 404);
    }
    if (path === '/api/ads' && req.method === 'GET') {
      const rows = (await env.DB.prepare("SELECT id, name, category, spot, text, link FROM ads WHERE status = 'live' ORDER BY RANDOM() LIMIT 40").all()).results;
      return json({ ads: rows }, 200, { 'cache-control': 'public, max-age=60' });
    }
    if (path === '/api/settings' && req.method === 'GET') {
      const s = await getSettings(env); return json({ economy: s.economy || null, ads: { categories: CATEGORIES, spots: SPOTS, price: { billboard: s.ad_price_billboard, stall: s.ad_price_stall, minibus: s.ad_price_minibus }, currency: s.ad_currency } }, 200, { 'cache-control': 'public, max-age=60' });
    }
    if (path === '/api/ads' && req.method === 'POST') {
      if (env.RATE) { const { success } = await env.RATE.limit({ key: 'ads:' + (req.headers.get('cf-connecting-ip') || 'x') }); if (!success) return json({ ok: false, reason: 'Too many adverts from here. Try again later.' }, 429); }
      if (!(req.headers.get('content-type') || '').startsWith('application/json') || Number(req.headers.get('content-length') || 0) > 4000) return json({ ok: false, reason: 'Bad request' }, 400);
      let body; try { body = await req.json(); } catch { return json({ ok: false, reason: 'Bad request' }, 400); }
      const v = validate(body); if (!v.ok) return json(v, 422);
      const s = await getSettings(env), ai = await aiCheck(env, v.ad);
      const status = !ai.allow && ai.engine !== 'none' && ai.engine !== 'error' ? 'rejected' : ai.allow && s.ad_auto_publish ? 'live' : 'pending';
      await env.DB.prepare('INSERT INTO ads (name, category, spot, text, link, status, ai_verdict, reason, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(v.ad.name, v.ad.category, v.ad.spot, v.ad.text, v.ad.link, status, JSON.stringify(ai), status === 'rejected' ? String(ai.reason || '').slice(0, 200) : null, Date.now()).run();
      return json({ ok: status !== 'rejected', status, reason: status === 'rejected' ? (ai.reason || 'Not suitable for a family game') : status === 'live' ? 'Your advert is live' : 'Thanks! A person checks it before it goes live' });
    }
    if (path.startsWith('/admin') || path.startsWith('/api/admin')) {
      const who = await adminUser(req, env); if (!who) return new Response('Not allowed', { status: 403, headers: SEC });
      if (path === '/api/admin/ads' && req.method === 'GET') return json({ ads: (await env.DB.prepare('SELECT * FROM ads ORDER BY created DESC LIMIT 200').all()).results });
      if (path === '/api/admin/ads' && req.method === 'POST') {
        const b = await req.json(); const id = Number(b.id), to = String(b.status);
        if (!Number.isInteger(id) || !['live', 'rejected', 'hidden', 'pending'].includes(to)) return json({ ok: false }, 400);
        await env.DB.prepare('UPDATE ads SET status = ?, reason = ?, decided = ? WHERE id = ?').bind(to, String(b.reason || '').slice(0, 200), Date.now(), id).run();
        ctx.waitUntil(audit(env, who, `ad ${id} -> ${to}`)); return json({ ok: true });
      }
      if (path === '/api/admin/stories' && req.method === 'GET') {
        const status = url.searchParams.get('status');
        const rows = (await env.DB.prepare(`SELECT id, status, title, year, place, political, useful, problems, hidden, flags, pr_url, created, updated FROM story_submissions ${status ? 'WHERE status = ?' : ''} ORDER BY updated DESC LIMIT 200`).bind(...(status ? [status] : [])).all()).results;
        return json({ stories: rows });
      }
      if (path === '/api/admin/panel-token' && req.method === 'POST') {
        const b = await req.json().catch(() => ({})), s = await getSettings(env), id = String(b.member_id || '');
        if (!s.story_panel.some(m => m.id === id)) return json({ ok: false, reason: 'No panel seat with that id' }, 400);
        if (b.revoke === true) { await revokePanelToken(env, id); ctx.waitUntil(audit(env, who, `panel token revoked ${id}`)); return json({ ok: true }); }
        const token = await issuePanelToken(env, s, id); ctx.waitUntil(audit(env, who, `panel token issued ${id}`));
        return json({ ok: true, member_id: id, token, note: 'Copy this token now and give it to the panel member privately. It is not shown again; only its hash is stored.' });
      }
      if (path === '/api/admin/settings' && req.method === 'GET') return json(await getSettings(env));
      if (path === '/api/admin/settings' && req.method === 'POST') {
        const b = await req.json(); const allowed = [...Object.keys(DEFAULTS), ...Object.keys(STORY_DEFAULTS), 'economy'];
        for (const [k, v] of Object.entries(b)) {
          if (!allowed.includes(k)) continue;
          if (k === 'economy' && !(Array.isArray(v) && v.length === 42 && v.every(n => Number.isInteger(n) && n >= 0 && n <= 10_000_000))) return json({ ok: false, reason: 'Economy needs 42 whole numbers' }, 400);
          if (k in STORY_DEFAULTS) { const why = checkStorySetting(k, v); if (why) return json({ ok: false, reason: why }, 400); }
          else if (k !== 'economy' && typeof v !== typeof DEFAULTS[k]) return json({ ok: false, reason: `Bad value for ${k}` }, 400);
          await env.DB.prepare('INSERT INTO settings (k, v, updated) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, updated = excluded.updated').bind(k, JSON.stringify(v), Date.now()).run();
          ctx.waitUntil(audit(env, who, `setting ${k}`));
        }
        return json({ ok: true });
      }
      if (path === '/api/admin/audit') return json({ audit: (await env.DB.prepare('SELECT * FROM audit ORDER BY id DESC LIMIT 200').all()).results });
      if (path === '/admin' || path === '/admin/') return env.ASSETS.fetch(new Request(new URL('/admin.html', url), req));
    }
    if (path === '/admin.html') return new Response('Not found', { status: 404, headers: SEC });
    const res = await env.ASSETS.fetch(req); const out = new Response(res.body, res); for (const [k, v] of Object.entries(SEC)) out.headers.set(k, v);
    return out;
  },
};
