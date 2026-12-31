-- Paths, names and choices only. Never a token or any other secret (ADR 0011).

CREATE TABLE profiles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  provider TEXT NOT NULL,
  host TEXT NOT NULL,
  config_dir TEXT NOT NULL,
  login TEXT,
  harness_logins TEXT NOT NULL, -- JSON: harness id to its config dir
  default_harness TEXT
) STRICT;

CREATE TABLE ui_state (
  profile_id TEXT NOT NULL REFERENCES profiles (id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT NOT NULL, -- JSON
  PRIMARY KEY (profile_id, key)
) STRICT;

CREATE TABLE pr_cache (
  profile_id TEXT PRIMARY KEY REFERENCES profiles (id) ON DELETE CASCADE,
  value TEXT NOT NULL -- JSON
) STRICT;

CREATE TABLE settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL -- JSON
) STRICT;
