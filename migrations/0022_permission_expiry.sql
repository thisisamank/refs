CREATE TABLE permission_requests_next (
  session_id TEXT NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  tool TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  preview TEXT NOT NULL,
  task INTEGER,
  created_at INTEGER NOT NULL,
  behavior TEXT CHECK (behavior IN ('allow', 'deny', 'withdrawn', 'expired')),
  decided_at INTEGER,
  input_hash TEXT,
  PRIMARY KEY (session_id, request_id),
  CHECK ((behavior IS NULL) = (decided_at IS NULL))
);

INSERT INTO permission_requests_next (session_id, request_id, repo_id, tool, description, preview, task, created_at, behavior, decided_at)
SELECT session_id, request_id, repo_id, tool, description, preview, task, created_at, behavior, decided_at FROM permission_requests;

DROP TABLE permission_requests;

ALTER TABLE permission_requests_next RENAME TO permission_requests;

CREATE INDEX permission_requests_pending ON permission_requests(repo_id, decided_at, created_at);
