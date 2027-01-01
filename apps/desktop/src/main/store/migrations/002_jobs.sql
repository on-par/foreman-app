-- No link to `profiles`: a job outlives its profile, so the user can still see it.
CREATE TABLE jobs (
  id TEXT PRIMARY KEY,
  value TEXT NOT NULL -- JSON
) STRICT;

-- Append only, and without secrets (ADR 0013).
CREATE TABLE job_events (
  job_id TEXT NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
  seq INTEGER NOT NULL,
  at TEXT NOT NULL,
  event TEXT NOT NULL, -- JSON
  PRIMARY KEY (job_id, seq)
) STRICT;
