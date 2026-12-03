CREATE TABLE ci_namespace_secrets (
  namespace_id TEXT NOT NULL REFERENCES namespaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name GLOB '[A-Z_]*' AND name NOT GLOB '*[^A-Z0-9_]*'),
  ciphertext TEXT NOT NULL,
  wrapped_key TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (namespace_id, name)
);

ALTER TABLE ci_runs ADD COLUMN pull_number INTEGER;

CREATE INDEX ci_runs_repo_created ON ci_runs(repo_id, created_at);
CREATE INDEX ci_runs_repo_pull ON ci_runs(repo_id, pull_number, created_at);
