CREATE TABLE ci_runs (
  id TEXT PRIMARY KEY,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  sha TEXT NOT NULL,
  ref TEXT NOT NULL,
  trigger TEXT NOT NULL CHECK (trigger IN ('push', 'pull_request', 'manual')),
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('human', 'agent', 'system')),
  actor_id TEXT,
  trust TEXT NOT NULL CHECK (trust IN ('trusted', 'untrusted')),
  secrets TEXT NOT NULL CHECK (secrets IN ('all', 'repo', 'none')),
  trust_reason TEXT NOT NULL,
  state TEXT NOT NULL CHECK (state IN ('queued', 'waiting_image', 'running', 'waiting_approval', 'succeeded', 'failed', 'cancelled', 'timed_out')),
  config_hash TEXT NOT NULL,
  superseded_by TEXT,
  created_at INTEGER NOT NULL,
  ended_at INTEGER
);

CREATE INDEX ci_runs_repo_ref ON ci_runs(repo_id, ref, created_at);
CREATE INDEX ci_runs_repo_sha ON ci_runs(repo_id, sha);

CREATE TABLE ci_jobs (
  run_id TEXT NOT NULL REFERENCES ci_runs(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  image TEXT NOT NULL,
  size TEXT NOT NULL,
  environment TEXT,
  state TEXT NOT NULL CHECK (state IN ('pending', 'waiting_image', 'waiting_approval', 'queued', 'running', 'succeeded', 'failed', 'skipped', 'cancelled', 'timed_out')),
  reason TEXT,
  exit_code INTEGER,
  failed_step INTEGER,
  log_key TEXT,
  started_at INTEGER,
  ended_at INTEGER,
  PRIMARY KEY (run_id, name)
);

CREATE TABLE ci_environments (
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  requires_approval INTEGER NOT NULL DEFAULT 0 CHECK (requires_approval IN (0, 1)),
  wait_seconds INTEGER NOT NULL DEFAULT 0 CHECK (wait_seconds >= 0),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (repo_id, name)
);

CREATE TABLE ci_environment_branches (
  repo_id TEXT NOT NULL,
  environment TEXT NOT NULL,
  pattern TEXT NOT NULL,
  PRIMARY KEY (repo_id, environment, pattern),
  FOREIGN KEY (repo_id, environment) REFERENCES ci_environments(repo_id, name) ON DELETE CASCADE
);

CREATE TABLE ci_secrets (
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  environment TEXT NOT NULL DEFAULT '',
  name TEXT NOT NULL CHECK (name GLOB '[A-Z_]*' AND name NOT GLOB '*[^A-Z0-9_]*'),
  ciphertext TEXT NOT NULL,
  wrapped_key TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (repo_id, environment, name)
);

CREATE TABLE ci_approvals (
  run_id TEXT NOT NULL REFERENCES ci_runs(id) ON DELETE CASCADE,
  job TEXT NOT NULL DEFAULT '',
  decided_by TEXT NOT NULL,
  decision TEXT NOT NULL CHECK (decision IN ('approved', 'rejected')),
  at INTEGER NOT NULL,
  PRIMARY KEY (run_id, job)
);

CREATE TABLE ci_protected_branches (
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL,
  PRIMARY KEY (repo_id, pattern)
);
