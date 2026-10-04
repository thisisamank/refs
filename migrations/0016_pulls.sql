CREATE TABLE pulls (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed', 'merged')),
  author_id TEXT NOT NULL REFERENCES users(id),
  task_id INTEGER REFERENCES tasks(id) ON DELETE SET NULL,
  base_ref TEXT NOT NULL,
  head_ref TEXT NOT NULL,
  base_sha TEXT,
  head_sha TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  closed_at INTEGER,
  UNIQUE (repo_id, number)
);

CREATE INDEX pulls_repo_status ON pulls(repo_id, status, number);
CREATE INDEX pulls_task ON pulls(task_id);
CREATE UNIQUE INDEX pulls_one_open ON pulls(repo_id, base_ref, head_ref) WHERE status = 'open';
