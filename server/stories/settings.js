// Story submission settings. Every limit, list, threshold and panel seat lives here as a default,
// and the admin changes it in the portal (POST /api/admin/settings). Nothing below is fixed in code:
// the worker reads the settings table first and falls back to these values.
// Each key has a SPEC entry so an admin edit is checked before it is saved.

export const PANEL_ROLES = ['historian', 'educator', 'journalist', 'maintainer'];

export const STORY_DEFAULTS = {
  // Turning submissions on or off, and how big things may be.
  story_submissions_open: true,
  story_scene_max_chars: 8000,
  story_max_sources: 12,
  story_max_characters: 4,
  story_mcp_max_body_bytes: 65536,
  story_form_max_body_bytes: 4000,
  story_max_open_submissions: 2000, // queue cap: stops floods without keeping anything about people

  // Sources.
  story_require_any_source: true,
  story_source_timeout_ms: 6000,
  story_source_max_redirects: 3,
  story_blocked_source_hosts: ['bit.ly', 'tinyurl.com', 't.co', 'goo.gl', 'ow.ly', 'is.gd', 'buff.ly', 'rebrand.ly', 'cutt.ly', 'shorturl.at', 'tiny.cc'],

  // Safety filter. Each rule: { kind, pattern (a regular expression), action: "reject" | "flag", reason }.
  // "reject" sends the problem back to the writer and stores nothing. "flag" stores it but holds it for the panel.
  story_safety_rules: [
    { kind: 'personal data', action: 'reject', pattern: '[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}', reason: 'Remove the email address. Stories never carry anyone\u2019s contact details.' },
    { kind: 'personal data', action: 'reject', pattern: '(\\+?260[\\s-]?|\\b0)(9[5-8]|7[5-8])\\d[\\s-]?\\d{3}[\\s-]?\\d{3}\\b', reason: 'Remove the phone number. Stories never carry anyone\u2019s contact details.' },
    { kind: 'personal data', action: 'reject', pattern: '\\b\\d{6}\\s?/\\s?\\d{2}\\s?/\\s?\\d\\b', reason: 'Remove the NRC number. Stories never carry ID numbers.' },
    { kind: 'incitement', action: 'reject', pattern: '\\b(let\'?s|let us|we must|we should|go and|you must|everyone must|come and)\\s+(kill|burn|attack|beat|chase|destroy|loot|stone|hang)\\b', reason: 'The story calls on people to hurt others or damage property. That is not allowed.' },
    { kind: 'incitement', action: 'reject', pattern: '\\b(kill|burn|hang|beat)\\s+(them|all of them|him|her)\\s+all\\b|\\bwipe (them|us) out\\b|\\bexterminate\\b|\\btake up arms\\b', reason: 'The story calls for violence. That is not allowed.' },
    { kind: 'hate', action: 'reject', pattern: '\\b(bemba|tonga|lozi|ngoni|chewa|lunda|kaonde|luvale|tumbuka|namwanga|lenje|soli|nsenga|mambwe|lamba|indians?|chinese|whites?|blacks?|foreigners?|northerners?|southerners?|easterners?|westerners?)( people)?\\s+(are|is)\\s+(all\\s+)?(animals|dogs|cockroaches|snakes|rats|vermin|monkeys|baboons|subhuman|inferior|parasites|thieves|witches)\\b', reason: 'The story insults a whole tribe, race or group. That is not allowed.' },
    { kind: 'hate', action: 'reject', pattern: '\\bgo back to (your|their) (province|country|village|tribe)\\b', reason: 'The story tells a group to leave. That is not allowed.' },
    { kind: 'hate', action: 'reject', pattern: '\\bkaffirs?\\b', reason: 'The story uses a racial slur. That is not allowed.' },
    { kind: 'copyright', action: 'flag', pattern: '\\blyrics?\\b|\u266a|\u266b', reason: 'The story may quote song lyrics. The panel checks that no copyrighted words are copied.' },
  ],
  story_blocked_words: [], // whole words, matched without case; each one rejects

  // Politicians and other public figures. Naming one makes a story political (so it must show more than one side),
  // and lines naming them are checked for accusations and invented quotes.
  // Use full names, or surnames that are rare, so made-up families with common surnames are not caught.
  story_public_figures: ['Kenneth Kaunda', 'Kaunda', 'KK', 'Frederick Chiluba', 'Chiluba', 'Levy Mwanawasa', 'Mwanawasa', 'Rupiah Banda', 'Michael Sata', 'Sata', 'Guy Scott', 'Edgar Lungu', 'Hakainde Hichilema', 'Hichilema', 'HH', 'Inonge Wina', 'Mutale Nalumango', 'Brian Mundubile', 'Mundubile', 'Simon Kapwepwe', 'Kapwepwe', 'Harry Nkumbula', 'Nkumbula', 'Kondwani Winga', 'Faith Lungu'],
  story_accusation_words: ['thief', 'thieves', 'stole', 'steals', 'corrupt', 'corruption', 'looted', 'looter', 'fraud', 'criminal', 'murderer', 'killer', 'killed', 'rapist', 'witch', 'wizard', 'satanist', 'drug dealer', 'liar', 'traitor', 'bribe', 'bribed', 'rigged'],

  // Politics. Any of these makes a submission political, and then it must show more than one side.
  story_political_terms: ['UNIP', 'UPND', 'PF', 'MMD', 'ANC', 'Tonse', 'election', 'elections', 'vote', 'votes', 'voting', 'ballot', 'third term', 'term limit', 'term limits', 'Bill 7', 'referendum', 'constitution amendment', 'amend the constitution', 'one-party', 'one party state', 'multiparty', 'opposition', 'ruling party', 'campaign', 'cadres', 'president', 'parliament', 'politician', 'politics'],
  story_both_sides_markers: ['others say', 'some say', 'some people', 'other people', 'others think', 'others believe', 'some believe', 'not everyone', 'on the other hand', 'the other side', 'both sides', 'critics', 'supporters', 'opponents', 'the opposition says', 'disagree', 'another view', 'but others'],

  // Optional AI moderation. Off until the owner turns it on. It can only hold a story for the panel, never approve one.
  story_ai_check: false,
  story_ai_model: '@cf/meta/llama-3.1-8b-instruct',

  // Duplicates.
  story_duplicate_threshold: 0.6, // 0 to 1: share of matching four-word runs
  story_duplicate_scan_limit: 500,

  // Public review.
  story_open_unflagged_to_public: true,
  story_hide_after_problem_reports: 5,
  story_problem_reasons: ['A fact is wrong', 'The source does not say this', 'Only one side is shown', 'Hurtful, hateful or unfair to someone', 'A private person can be recognised', 'Copied words or lyrics', 'Not right for children', 'Something else'],
  story_review_page_size: 20,

  // The review panel. The owner fills in the names. A seat with no name cannot act.
  story_panel: [
    { id: 'historian-1', role: 'historian', name: '' },
    { id: 'educator-1', role: 'educator', name: '' },
    { id: 'journalist-1', role: 'journalist', name: '' },
    { id: 'maintainer-1', role: 'maintainer', name: '' },
  ],
  story_approvals_needed: 2,
  story_approval_roles_required: ['historian'],
  story_political_roles_required: ['historian', 'journalist'],
  story_require_fact_check_before_approve: true,
  story_reject_reason_min_chars: 10,

  // Rate limiting. The Cloudflare rate limiting bindings set the ceiling (wrangler.toml).
  // These costs tighten it from the portal without a deploy: a cost of 3 uses three units per action.
  story_submit_rate_cost: 1,
  story_vote_rate_cost: 1,
  story_mcp_rate_cost: 1,
  story_panel_rate_cost: 1,

  // GitHub pull requests.
  story_github_repo: '', // "owner/name"; empty means only prepare the patch
  story_public_site: 'https://lifeinzambia.com', // used in links inside pull requests
  story_github_base_branch: 'main',
  story_repo_content_dir: 'play/content',

  // Where the worker reads the game's own content files inside its static assets.
  story_content_root: '/content',
  story_looks_path: '/assets/characters/looks.json',
  story_content_cache_seconds: 300,
  story_example_scenes: ['1964-independence-night.scene', '1961-cha-cha-cha.scene'],

  // MCP. Browser-based MCP clients send an Origin header; only these are let through. Server-to-server clients send none.
  story_mcp_allowed_origins: ['https://claude.ai', 'https://chatgpt.com', 'https://chat.openai.com'],
};

const words = (maxItems, maxLen) => ({ type: 'words', maxItems, maxLen });
const SPEC = {
  story_submissions_open: { type: 'bool' },
  story_scene_max_chars: { type: 'int', min: 500, max: 20000 },
  story_max_sources: { type: 'int', min: 1, max: 30 },
  story_max_characters: { type: 'int', min: 0, max: 10 },
  story_mcp_max_body_bytes: { type: 'int', min: 4096, max: 262144 },
  story_form_max_body_bytes: { type: 'int', min: 1000, max: 20000 },
  story_max_open_submissions: { type: 'int', min: 10, max: 100000 },
  story_require_any_source: { type: 'bool' },
  story_source_timeout_ms: { type: 'int', min: 1000, max: 20000 },
  story_source_max_redirects: { type: 'int', min: 0, max: 5 },
  story_blocked_source_hosts: words(500, 120),
  story_safety_rules: { type: 'rules' },
  story_blocked_words: words(2000, 80),
  story_public_figures: words(2000, 80),
  story_accusation_words: words(1000, 60),
  story_political_terms: words(1000, 60),
  story_both_sides_markers: words(500, 60),
  story_ai_check: { type: 'bool' },
  story_ai_model: { type: 'str', max: 100, re: /^@cf\/[a-z0-9._\/-]+$/i },
  story_duplicate_threshold: { type: 'num', min: 0.2, max: 1 },
  story_duplicate_scan_limit: { type: 'int', min: 0, max: 5000 },
  story_open_unflagged_to_public: { type: 'bool' },
  story_hide_after_problem_reports: { type: 'int', min: 1, max: 1000 },
  story_problem_reasons: words(20, 80),
  story_review_page_size: { type: 'int', min: 5, max: 100 },
  story_panel: { type: 'panel' },
  story_approvals_needed: { type: 'int', min: 1, max: 10 },
  story_approval_roles_required: { type: 'roles' },
  story_political_roles_required: { type: 'roles' },
  story_require_fact_check_before_approve: { type: 'bool' },
  story_reject_reason_min_chars: { type: 'int', min: 0, max: 200 },
  story_submit_rate_cost: { type: 'int', min: 1, max: 100 },
  story_vote_rate_cost: { type: 'int', min: 1, max: 100 },
  story_mcp_rate_cost: { type: 'int', min: 1, max: 100 },
  story_panel_rate_cost: { type: 'int', min: 1, max: 100 },
  story_github_repo: { type: 'str', max: 140, re: /^$|^[A-Za-z0-9-]{1,39}\/[A-Za-z0-9._-]{1,100}$/ },
  story_public_site: { type: 'str', max: 200, re: /^https:\/\/[a-z0-9.-]+(:\d+)?$/i },
  story_github_base_branch: { type: 'str', max: 100, re: /^[A-Za-z0-9._\/-]{1,100}$/ },
  story_repo_content_dir: { type: 'str', max: 100, re: /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/ },
  story_content_root: { type: 'str', max: 100, re: /^\/[A-Za-z0-9._\/-]*$/ },
  story_looks_path: { type: 'str', max: 100, re: /^\/[A-Za-z0-9._\/-]+\.json$/ },
  story_content_cache_seconds: { type: 'int', min: 0, max: 86400 },
  story_example_scenes: { type: 'words', maxItems: 5, maxLen: 80, re: /^\d{4}-[a-z0-9]+(-[a-z0-9]+)*\.scene$/ },
  story_mcp_allowed_origins: { type: 'words', maxItems: 50, maxLen: 200, re: /^https:\/\/[a-z0-9.-]+(:\d+)?$/i },
};

// Returns null when the value is fine, or a plain-English reason.
export function checkStorySetting(key, v) {
  const s = SPEC[key]; if (!s) return `Unknown setting ${key}`;
  switch (s.type) {
    case 'bool': return typeof v === 'boolean' ? null : `${key} must be true or false`;
    case 'int': return Number.isInteger(v) && v >= s.min && v <= s.max ? null : `${key} must be a whole number from ${s.min} to ${s.max}`;
    case 'num': return typeof v === 'number' && Number.isFinite(v) && v >= s.min && v <= s.max ? null : `${key} must be a number from ${s.min} to ${s.max}`;
    case 'str': return typeof v === 'string' && v.length <= s.max && (!s.re || s.re.test(v)) ? null : `${key} is not in the right form`;
    case 'words':
      if (!Array.isArray(v) || v.length > s.maxItems) return `${key} must be a list of at most ${s.maxItems} items`;
      for (const w of v) if (typeof w !== 'string' || !w.trim() || w.length > s.maxLen || /[\u0000-\u001f]/.test(w) || (s.re && !s.re.test(w))) return `${key}: "${String(w).slice(0, 40)}" is not allowed (at most ${s.maxLen} letters, no control characters)`;
      return null;
    case 'roles':
      if (!Array.isArray(v) || v.length > PANEL_ROLES.length || v.some(r => !PANEL_ROLES.includes(r))) return `${key} must list roles from: ${PANEL_ROLES.join(', ')}`;
      return null;
    case 'rules':
      if (!Array.isArray(v) || v.length > 500) return `${key} must be a list of at most 500 rules`;
      for (const r of v) {
        if (!r || typeof r !== 'object') return `${key}: each rule needs kind, pattern, action and reason`;
        if (typeof r.pattern !== 'string' || !r.pattern || r.pattern.length > 400) return `${key}: a pattern must be 1 to 400 characters`;
        try { new RegExp(r.pattern, 'iu'); } catch { return `${key}: the pattern "${r.pattern.slice(0, 40)}" is not a valid regular expression`; }
        if (!['reject', 'flag'].includes(r.action)) return `${key}: action must be "reject" or "flag"`;
        if (typeof r.kind !== 'string' || !r.kind || r.kind.length > 40) return `${key}: kind must be 1 to 40 letters`;
        if (typeof r.reason !== 'string' || !r.reason || r.reason.length > 200) return `${key}: reason must be 1 to 200 letters`;
      }
      return null;
    case 'panel': {
      if (!Array.isArray(v) || v.length > 30) return `${key} must be a list of at most 30 seats`;
      const ids = new Set();
      for (const m of v) {
        if (!m || typeof m !== 'object' || typeof m.id !== 'string' || !/^[a-z]+(-[a-z0-9]+)*$/.test(m.id) || m.id.length > 40) return `${key}: each seat needs an id like "historian-1"`;
        if (ids.has(m.id)) return `${key}: the id "${m.id}" is used twice`; ids.add(m.id);
        if (!PANEL_ROLES.includes(m.role)) return `${key}: role must be one of ${PANEL_ROLES.join(', ')}`;
        if (typeof m.name !== 'string' || m.name.length > 80 || /[\u0000-\u001f<>]/.test(m.name)) return `${key}: a name is at most 80 letters, with no < or >`;
      }
      return null;
    }
  }
  return `Unknown setting ${key}`;
}
