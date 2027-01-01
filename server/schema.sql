-- Life in Zambia server data. No player data is stored: no names, phones, emails or IP addresses.
CREATE TABLE IF NOT EXISTS ads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,          -- business name
  category TEXT NOT NULL,
  spot TEXT NOT NULL,          -- billboard | stall | minibus
  text TEXT NOT NULL,
  link TEXT NOT NULL,          -- https link or wa.me link
  status TEXT NOT NULL DEFAULT 'pending', -- pending | live | rejected | hidden
  ai_verdict TEXT,             -- JSON of the AI check
  reason TEXT,                 -- why rejected or hidden
  created INTEGER NOT NULL,
  decided INTEGER
);
CREATE INDEX IF NOT EXISTS ads_status ON ads(status);
CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS audit (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, who TEXT NOT NULL, what TEXT NOT NULL);

-- Stories from the public (server/stories/). Nothing here identifies a person: no names, phones, emails,
-- accounts or IP addresses, not even hashed. Submission ids are random. Votes are counters only.
CREATE TABLE IF NOT EXISTS story_submissions (
  id TEXT PRIMARY KEY,          -- 16 random letters and digits
  status TEXT NOT NULL,         -- auto_checked | public_review | fact_check | approved | rejected | merged
  title TEXT NOT NULL,
  year INTEGER NOT NULL,
  place TEXT NOT NULL,
  chapter TEXT,
  scene TEXT NOT NULL,          -- the scene file as submitted
  characters TEXT NOT NULL DEFAULT '[]', -- JSON: new made-up characters [{role, text}]
  sources TEXT NOT NULL DEFAULT '[]',    -- JSON: [{url, host, publisher, lines, check, note}]
  checks TEXT NOT NULL DEFAULT '{}',     -- JSON: notes from the automatic checks
  flags TEXT NOT NULL DEFAULT '[]',      -- JSON: reasons the checks held it for the panel
  fingerprint TEXT NOT NULL,    -- SHA-256 of the normalised story text, for the duplicate check
  political INTEGER NOT NULL DEFAULT 0,
  useful INTEGER NOT NULL DEFAULT 0,
  problems INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,     -- 1 after enough problem reports, until the panel reopens it
  github_issue INTEGER,         -- when written from an "Add your story" issue
  file_name TEXT,
  pr TEXT,                      -- JSON: the prepared or opened pull request
  pr_url TEXT,
  reason TEXT,                  -- the panel's reason when rejected
  created INTEGER NOT NULL,
  updated INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_status ON story_submissions(status, updated);
CREATE INDEX IF NOT EXISTS story_fingerprint ON story_submissions(fingerprint);
-- A reader's problem report: a reason from the admin list and an optional short note the panel reads.
CREATE TABLE IF NOT EXISTS story_problem_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_reports_sub ON story_problem_reports(submission_id);
-- Panel decisions, shown on the public page with the seat's role and the name the owner set.
CREATE TABLE IF NOT EXISTS story_signoffs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  submission_id TEXT NOT NULL,
  member_id TEXT NOT NULL,      -- the seat id from the admin settings, e.g. historian-1
  role TEXT NOT NULL,
  name TEXT NOT NULL,
  action TEXT NOT NULL,         -- public_review | fact_check | approve | reject | merged
  reason TEXT,
  at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS story_signoffs_sub ON story_signoffs(submission_id);
-- Panel tokens issued from the admin portal. Only the SHA-256 hash is stored; the token is shown once.
CREATE TABLE IF NOT EXISTS panel_tokens (
  member_id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL,
  created INTEGER NOT NULL,
  revoked INTEGER
);
