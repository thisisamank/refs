PRAGMA defer_foreign_keys = true;

CREATE TABLE decisions_linked (
  id TEXT PRIMARY KEY,
  task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES agent_sessions(id) ON DELETE SET NULL,
  commit_sha TEXT NOT NULL,
  data TEXT NOT NULL,
  superseded_by TEXT REFERENCES decisions(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

INSERT INTO decisions_linked (id, task_id, session_id, commit_sha, data, superseded_by, created_at)
SELECT id, task_id, session_id, commit_sha, data, superseded_by, created_at FROM decisions;

DROP TABLE decisions;
ALTER TABLE decisions_linked RENAME TO decisions;

CREATE INDEX decisions_task ON decisions(task_id, created_at) WHERE task_id IS NOT NULL;
