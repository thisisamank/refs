PRAGMA defer_foreign_keys = true;

CREATE TABLE labels_scoped (
  id TEXT PRIMARY KEY,
  namespace_id TEXT NOT NULL REFERENCES namespaces(id) ON DELETE CASCADE,
  name TEXT NOT NULL COLLATE NOCASE,
  color TEXT NOT NULL CHECK (color IN ('blue', 'green', 'orange', 'purple', 'red', 'teal', 'neutral')),
  description TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  UNIQUE (namespace_id, name)
);

INSERT INTO labels_scoped (id, namespace_id, name, color, description, created_at)
SELECT l.id, n.id, l.name, l.color, l.description, l.created_at FROM labels l CROSS JOIN (SELECT id FROM namespaces ORDER BY created_at LIMIT 1) n;

CREATE TABLE task_labels_kept AS SELECT task_id, label_id FROM task_labels;

DROP TABLE labels;
ALTER TABLE labels_scoped RENAME TO labels;

INSERT OR IGNORE INTO task_labels (task_id, label_id) SELECT task_id, label_id FROM task_labels_kept WHERE label_id IN (SELECT id FROM labels);
DROP TABLE task_labels_kept;
