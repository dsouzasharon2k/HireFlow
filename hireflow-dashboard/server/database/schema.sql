-- HireFlow database schema
-- All tables created on first run if they don't exist

CREATE TABLE IF NOT EXISTS profile (
  id                  INTEGER PRIMARY KEY,
  name                TEXT,
  email               TEXT,
  phone               TEXT,
  city                TEXT,
  degree              TEXT DEFAULT 'MCA',
  graduation_year     INTEGER DEFAULT 2023,
  skills              TEXT DEFAULT '[]',       -- JSON array
  target_roles        TEXT DEFAULT '[]',       -- JSON array
  preferred_locations TEXT DEFAULT '[]',       -- JSON array
  notice_period       TEXT DEFAULT 'Immediate',
  experience_years    REAL DEFAULT 0,
  is_fresher          INTEGER DEFAULT 1,
  resume_variants     TEXT DEFAULT '[]',       -- JSON array of {name, path}
  claude_api_key      TEXT DEFAULT '',
  skip_experience_above INTEGER DEFAULT 2,
  prefer_company_size TEXT DEFAULT 'any',      -- startup/mid/enterprise/any
  exclude_keywords    TEXT DEFAULT '[]',       -- JSON array e.g. ["senior","lead"]
  scraper_schedule    TEXT DEFAULT '6h',       -- 6h/12h/manual
  notifications_enabled INTEGER DEFAULT 1,
  updated_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS jobs (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  external_id         TEXT UNIQUE,             -- portal's own job ID
  title               TEXT NOT NULL,
  company             TEXT NOT NULL,
  location            TEXT,
  portal              TEXT NOT NULL,           -- naukri/linkedin/internshala/foundit/cutshort
  url                 TEXT NOT NULL,
  description         TEXT,
  skills_required     TEXT DEFAULT '[]',       -- JSON array
  experience_required TEXT,                    -- '0-2 years', 'Fresher' etc
  salary              TEXT,
  posted_date         TEXT,
  match_score         INTEGER DEFAULT 0,       -- 0-100
  matched_skills      TEXT DEFAULT '[]',       -- JSON array
  missing_skills      TEXT DEFAULT '[]',       -- JSON array
  grade               TEXT DEFAULT 'weak',     -- strong/good/weak
  traffic_light       TEXT DEFAULT 'red',      -- green/yellow/red/research
  is_fresher_role     INTEGER DEFAULT 0,
  is_saved            INTEGER DEFAULT 0,
  is_applied          INTEGER DEFAULT 0,
  company_title_key   TEXT,                    -- normalized company::title for dedupe
  fetched_at          DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS applications (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id          INTEGER REFERENCES jobs(id),
  company         TEXT NOT NULL,
  role            TEXT NOT NULL,
  portal          TEXT,
  url             TEXT,
  status          TEXT DEFAULT 'Saved',
  -- Saved / Applied / OA / Interview / Offer / Rejected / Ghosted
  applied_date    TEXT,
  interview_date  TEXT,
  offer_amount    TEXT,
  notes           TEXT,
  resume_variant  TEXT,
  cover_note      TEXT,
  -- follow-up reminders (Unix timestamps)
  remind_3d       INTEGER,
  remind_7d       INTEGER,
  remind_14d      INTEGER,
  remind_sent_3d  INTEGER DEFAULT 0,
  remind_sent_7d  INTEGER DEFAULT 0,
  remind_sent_14d INTEGER DEFAULT 0,
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP,
  updated_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS fetch_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  portal        TEXT,
  jobs_found    INTEGER DEFAULT 0,
  jobs_new      INTEGER DEFAULT 0,
  status        TEXT,                          -- success/error
  error_message TEXT,
  fetched_at    DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bulk_queue (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  job_id     INTEGER REFERENCES jobs(id),
  position   INTEGER DEFAULT 0,
  status     TEXT DEFAULT 'pending',           -- pending/done/skipped
  added_at   DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS company_cache (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  company_name TEXT UNIQUE,
  size         TEXT,
  type         TEXT,                           -- startup/mid/enterprise
  hq           TEXT,
  glassdoor_rating REAL,
  glassdoor_reviews INTEGER,
  tech_stack   TEXT DEFAULT '[]',             -- JSON array
  recent_news  TEXT DEFAULT '[]',             -- JSON array of {title, url}
  raw_data     TEXT,                          -- JSON blob
  fetched_at   DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS digest_log (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  date            TEXT UNIQUE,                -- YYYY-MM-DD
  new_jobs        INTEGER DEFAULT 0,
  strong_matches  INTEGER DEFAULT 0,
  summary_json    TEXT,                       -- full digest payload
  created_at      DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Query performance indexes
CREATE INDEX IF NOT EXISTS idx_jobs_portal ON jobs(portal);
CREATE INDEX IF NOT EXISTS idx_jobs_grade ON jobs(grade);
CREATE INDEX IF NOT EXISTS idx_jobs_traffic_light ON jobs(traffic_light);
CREATE INDEX IF NOT EXISTS idx_jobs_is_applied ON jobs(is_applied);
CREATE INDEX IF NOT EXISTS idx_jobs_is_saved ON jobs(is_saved);
CREATE INDEX IF NOT EXISTS idx_jobs_fetched_at ON jobs(fetched_at DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_grade_score ON jobs(grade, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_jobs_applied_grade_score ON jobs(is_applied, grade, match_score DESC);
CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status);
CREATE INDEX IF NOT EXISTS idx_bulk_queue_status_position ON bulk_queue(status, position);

-- Default profile row (id=1, always upserted)
INSERT OR IGNORE INTO profile (id) VALUES (1);
