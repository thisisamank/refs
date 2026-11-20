CREATE TABLE commit_pushes (
  repo_id TEXT NOT NULL,
  sha TEXT NOT NULL,
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('human', 'agent')),
  actor_id TEXT NOT NULL,
  on_behalf_of TEXT,
  session_id TEXT,
  PRIMARY KEY (repo_id, sha)
);
