/**
 * DDL for the runnable MVP database.
 *
 * This is intentionally plain SQLite SQL so the demo runs with zero external services
 * (Node's built-in `node:sqlite` driver). `prisma/schema.prisma` is the production
 * PostgreSQL blueprint for the same domain model.
 */
export const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS languages (
  id             INTEGER PRIMARY KEY,
  code           TEXT NOT NULL UNIQUE,
  name_en        TEXT NOT NULL,
  name_th        TEXT NOT NULL,
  category       TEXT NOT NULL,            -- thai | un | regional | european
  is_demand_high INTEGER NOT NULL DEFAULT 0,
  note           TEXT
);

CREATE TABLE IF NOT EXISTS services (
  id          INTEGER PRIMARY KEY,
  key         TEXT NOT NULL UNIQUE,
  title       TEXT NOT NULL,
  summary     TEXT NOT NULL,
  detail      TEXT NOT NULL,
  deliverable TEXT NOT NULL,
  sort_order  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS users (
  id            INTEGER PRIMARY KEY,
  email         TEXT NOT NULL UNIQUE,
  name          TEXT NOT NULL,
  role          TEXT NOT NULL,             -- admin | translator | interpreter | client
  password_hash TEXT NOT NULL,
  organisation  TEXT,
  phone         TEXT,
  is_active     INTEGER NOT NULL DEFAULT 1,
  bio           TEXT,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS user_languages (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  language_id INTEGER NOT NULL REFERENCES languages(id) ON DELETE CASCADE,
  skill      TEXT NOT NULL,                -- source | target | both
  proficiency TEXT NOT NULL                -- native | fluent | working
);

CREATE TABLE IF NOT EXISTS projects (
  id                INTEGER PRIMARY KEY,
  code              TEXT NOT NULL UNIQUE,
  title             TEXT NOT NULL,
  client_name       TEXT NOT NULL,
  client_user_id    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  service_key       TEXT NOT NULL REFERENCES services(key),
  source_language   TEXT NOT NULL,
  target_language   TEXT NOT NULL,
  status            TEXT NOT NULL,          -- see PROJECT_STATUSES
  priority          TEXT NOT NULL,          -- low | normal | high | urgent
  due_date          TEXT,
  word_count        INTEGER,
  field_of_work     TEXT,
  instructions      TEXT,
  on_time           INTEGER,                -- 0/1, set at delivery; operational metric only
  created_by        INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at        TEXT NOT NULL,
  updated_at        TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignments (
  id            INTEGER PRIMARY KEY,
  project_id    INTEGER NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  discipline    TEXT NOT NULL,              -- translation | interpreting | review | equipment
  status        TEXT NOT NULL,              -- see ASSIGNMENT_STATUSES
  allocated_hours REAL,
  notes         TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  UNIQUE (project_id, user_id, discipline)
);

CREATE TABLE IF NOT EXISTS availability (
  id             INTEGER PRIMARY KEY,
  user_id        INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day            TEXT NOT NULL,              -- ISO date
  state          TEXT NOT NULL,              -- available | limited | unavailable
  capacity_hours REAL NOT NULL DEFAULT 0,
  note           TEXT,
  UNIQUE (user_id, day)
);

CREATE TABLE IF NOT EXISTS events (
  id          INTEGER PRIMARY KEY,
  project_id  INTEGER REFERENCES projects(id) ON DELETE SET NULL,
  title       TEXT NOT NULL,
  venue       TEXT NOT NULL,
  mode        TEXT NOT NULL,                 -- on_site | remote | hybrid
  starts_at   TEXT NOT NULL,
  ends_at     TEXT NOT NULL,
  languages   TEXT NOT NULL,
  equipment   TEXT,
  status      TEXT NOT NULL,                 -- scheduled | confirmed | completed | cancelled
  notes       TEXT,
  created_by  INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quote_requests (
  id              INTEGER PRIMARY KEY,
  reference       TEXT NOT NULL UNIQUE,
  contact_name    TEXT NOT NULL,
  contact_email   TEXT NOT NULL,
  phone           TEXT,
  organisation    TEXT,
  service_key     TEXT NOT NULL,
  source_language TEXT NOT NULL,
  target_language TEXT NOT NULL,
  project_context TEXT NOT NULL,
  word_count      INTEGER,
  deadline        TEXT,
  status          TEXT NOT NULL,              -- see QUOTE_STATUSES
  review_notes    TEXT,
  submitted_by    INTEGER REFERENCES users(id) ON DELETE SET NULL,
  handled_by      INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quote_attachments (
  id          INTEGER PRIMARY KEY,
  quote_id    INTEGER NOT NULL REFERENCES quote_requests(id) ON DELETE CASCADE,
  filename    TEXT NOT NULL,
  stored_name TEXT NOT NULL,
  mime_type   TEXT NOT NULL,
  size_bytes  INTEGER NOT NULL,
  sha256      TEXT NOT NULL,
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT NOT NULL,
  phone      TEXT,
  organisation TEXT,
  topic      TEXT NOT NULL,
  message    TEXT NOT NULL,
  status     TEXT NOT NULL DEFAULT 'new',      -- new | acknowledged | closed
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notifications (
  id         INTEGER PRIMARY KEY,
  user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind       TEXT NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT,
  link       TEXT,
  read_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS activity_log (
  id         INTEGER PRIMARY KEY,
  actor_id   INTEGER REFERENCES users(id) ON DELETE SET NULL,
  entity     TEXT NOT NULL,
  entity_id  INTEGER NOT NULL,
  action     TEXT NOT NULL,
  detail     TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_projects_status ON projects(status);
CREATE INDEX IF NOT EXISTS idx_projects_due ON projects(due_date);
CREATE INDEX IF NOT EXISTS idx_assignments_user ON assignments(user_id);
CREATE INDEX IF NOT EXISTS idx_assignments_project ON assignments(project_id);
CREATE INDEX IF NOT EXISTS idx_availability_day ON availability(day);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at);
CREATE INDEX IF NOT EXISTS idx_quote_status ON quote_requests(status);
`;
