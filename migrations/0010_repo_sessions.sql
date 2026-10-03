PRAGMA defer_foreign_keys = true;

CREATE TABLE agent_sessions_by_repo (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  runtime TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'stale', 'finished', 'failed')),
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  ended_at INTEGER,
  last_seen_at INTEGER
);

INSERT INTO agent_sessions_by_repo (id, token_hash, user_id, repo_id, task_id, runtime, status, created_at, expires_at, ended_at, last_seen_at)
SELECT s.id, s.token_hash, s.user_id, t.repo_id, s.task_id, s.runtime, s.status, s.created_at, s.expires_at, s.ended_at, s.last_seen_at
FROM agent_sessions s JOIN tasks t ON t.id = s.task_id;

CREATE TABLE decision_sessions_kept AS SELECT id, session_id FROM decisions WHERE session_id IS NOT NULL;

DROP TABLE agent_sessions;
ALTER TABLE agent_sessions_by_repo RENAME TO agent_sessions;

UPDATE decisions SET session_id = (SELECT kept.session_id FROM decision_sessions_kept kept WHERE kept.id = decisions.id) WHERE id IN (SELECT id FROM decision_sessions_kept);
DROP TABLE decision_sessions_kept;

CREATE INDEX agent_sessions_repo ON agent_sessions(repo_id, status);
CREATE INDEX agent_sessions_user ON agent_sessions(user_id);
