// Local stand-ins for the Cloudflare bindings, so the worker can run in plain Node 22 with no installs.
// Used by tools/mcp-demo.cjs and tools/test-submissions.js. Never deployed: worker.js does not import this.
//   D1     -> node:sqlite in memory, loaded with server/schema.sql
//   ASSETS -> the files in play/, served like the real static assets (a missing file returns index.html, as a single-page app does)
//   rate limiting -> an in-memory counter per key, like Cloudflare's binding
'use strict';
process.removeAllListeners('warning'); // node:sqlite prints an "experimental" warning on first use
process.on('warning', w => { if (w.name !== 'ExperimentalWarning') console.warn(w); });
const fs = require('fs'), path = require('path');
const { DatabaseSync } = require('node:sqlite');

const GAME = path.join(__dirname, '..', '..');
const val = v => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

function makeD1() {
  const db = new DatabaseSync(':memory:');
  db.exec(fs.readFileSync(path.join(GAME, 'server', 'schema.sql'), 'utf8'));
  const statement = (sql, params = []) => ({
    bind: (...p) => statement(sql, p.map(val)),
    async first(col) { const r = db.prepare(sql).get(...params); if (!r) return null; const o = { ...r }; return col ? o[col] : o; },
    async all() { return { success: true, results: db.prepare(sql).all(...params).map(r => ({ ...r })), meta: {} }; },
    async run() { const r = db.prepare(sql).run(...params); return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; },
  });
  return {
    prepare: sql => statement(sql),
    async batch(list) { return Promise.all(list.map(s => s.run())); },
    async exec(sql) { db.exec(sql); return { count: 1 }; },
    _db: db, // for tests: read every table directly
  };
}

const TYPES = { '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.scene': 'text/plain; charset=utf-8', '.character': 'text/plain; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript' };
function makeAssets(root = path.join(GAME, 'play')) {
  return {
    async fetch(req) {
      const u = new URL(typeof req === 'string' ? req : req.url);
      const file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
      if (file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile()) return new Response(fs.readFileSync(file), { headers: { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' } });
      return new Response(fs.readFileSync(path.join(root, 'index.html')), { headers: { 'content-type': 'text/html; charset=utf-8' } });
    },
  };
}

function makeRateLimit(limit = 100, period = 60) {
  const counts = new Map();
  return {
    async limit({ key }) {
      const w = Math.floor(Date.now() / (period * 1000)), k = `${w}:${key}`;
      const n = (counts.get(k) || 0) + 1; counts.set(k, n);
      return { success: n <= limit };
    },
  };
}

// A complete local env. Pass { secrets } for PANEL_TOKEN_* or GITHUB_TOKEN.
function makeEnv({ secrets = {}, limits = {} } = {}) {
  return {
    DB: makeD1(), ASSETS: makeAssets(),
    RATE: makeRateLimit(5), MCP_RATE: makeRateLimit(limits.mcp ?? 120), SUBMIT_RATE: makeRateLimit(limits.submit ?? 20), VOTE_RATE: makeRateLimit(limits.vote ?? 20), PANEL_RATE: makeRateLimit(limits.panel ?? 20),
    ...secrets,
  };
}
const ctx = { waitUntil: p => p, passThroughOnException() {} };
async function loadWorker() { return (await import(require('url').pathToFileURL(path.join(GAME, 'server', 'worker.js')).href)).default; }
async function loadModule(rel) { return import(require('url').pathToFileURL(path.join(GAME, 'server', rel)).href); }

module.exports = { makeD1, makeAssets, makeRateLimit, makeEnv, ctx, loadWorker, loadModule, GAME };
