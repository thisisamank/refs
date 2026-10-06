CREATE TABLE review_threads_anchored (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pull_id INTEGER NOT NULL REFERENCES pulls(id) ON DELETE CASCADE,
  path TEXT,
  side TEXT CHECK (side IN ('deletions', 'additions')),
  start_line INTEGER,
  end_side TEXT CHECK (end_side IN ('deletions', 'additions')),
  end_line INTEGER,
  decision_id TEXT,
  revision TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'addressed', 'resolved')),
  addressed_commit TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  CHECK ((decision_id IS NULL) = (path IS NOT NULL AND side IS NOT NULL AND start_line IS NOT NULL AND end_side IS NOT NULL AND end_line IS NOT NULL))
);

INSERT INTO review_threads_anchored (id, pull_id, path, side, start_line, end_side, end_line, revision, code, status, addressed_commit, created_at, updated_at)
SELECT id, pull_id, path, side, start_line, end_side, end_line, revision, code, status, addressed_commit, created_at, updated_at FROM review_threads;

DROP TABLE review_threads;
ALTER TABLE review_threads_anchored RENAME TO review_threads;

CREATE INDEX review_threads_pull ON review_threads(pull_id, id);
CREATE INDEX review_threads_decision ON review_threads(decision_id) WHERE decision_id IS NOT NULL;
