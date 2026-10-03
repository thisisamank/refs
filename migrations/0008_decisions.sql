CREATE TABLE decisions (
  id TEXT PRIMARY KEY,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  session_id TEXT REFERENCES agent_sessions(id) ON DELETE SET NULL,
  commit_sha TEXT NOT NULL,
  data TEXT NOT NULL,
  superseded_by TEXT REFERENCES decisions(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL
);

CREATE INDEX decisions_task ON decisions(task_id, created_at);
