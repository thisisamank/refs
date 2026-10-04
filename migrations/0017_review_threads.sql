CREATE TABLE review_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pull_id INTEGER NOT NULL REFERENCES pulls(id) ON DELETE CASCADE,
  path TEXT NOT NULL,
  side TEXT NOT NULL CHECK (side IN ('deletions', 'additions')),
  start_line INTEGER NOT NULL,
  end_side TEXT NOT NULL CHECK (end_side IN ('deletions', 'additions')),
  end_line INTEGER NOT NULL,
  revision TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'addressed', 'resolved')),
  addressed_commit TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX review_threads_pull ON review_threads(pull_id, id);
