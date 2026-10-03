CREATE TABLE task_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  actor_id TEXT NOT NULL REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('comment', 'closed', 'reopened', 'assigned', 'unassigned', 'moved', 'labeled', 'unlabeled', 'renamed')),
  body TEXT,
  data TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER
);

CREATE INDEX task_events_task ON task_events(task_id, id);

CREATE TABLE labels (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  color TEXT NOT NULL CHECK (color IN ('blue', 'green', 'orange', 'purple', 'red', 'teal', 'neutral')),
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE task_labels (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

CREATE INDEX task_labels_label ON task_labels(label_id);
