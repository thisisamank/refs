PRAGMA defer_foreign_keys = true;

CREATE TABLE events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  stream TEXT NOT NULL,
  kind TEXT NOT NULL,
  data TEXT NOT NULL DEFAULT '{}',
  actor_kind TEXT NOT NULL CHECK (actor_kind IN ('human', 'agent')),
  actor_id TEXT NOT NULL,
  on_behalf_of TEXT,
  session_id TEXT,
  parent INTEGER REFERENCES events(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  edited_at INTEGER
);

CREATE INDEX events_stream ON events(stream, id);

CREATE TABLE tasks_numbered (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  author_id TEXT NOT NULL REFERENCES users(id),
  assignee_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  closed_at INTEGER,
  UNIQUE (repo_id, number)
);

INSERT INTO tasks_numbered (id, repo_id, number, title, body, status, author_id, assignee_id, created_at, updated_at, closed_at)
SELECT id, repo_id, ROW_NUMBER() OVER (PARTITION BY repo_id ORDER BY id), title, body, status, author_id, assignee_id, created_at, updated_at, closed_at
FROM tasks
WHERE repo_id IS NOT NULL;

INSERT INTO events (stream, kind, data, actor_kind, actor_id, created_at, edited_at)
SELECT
  'task:' || e.task_id,
  CASE e.kind
    WHEN 'comment' THEN 'task.commented'
    WHEN 'closed' THEN 'task.closed'
    WHEN 'reopened' THEN 'task.reopened'
    WHEN 'assigned' THEN 'task.assigned'
    WHEN 'unassigned' THEN 'task.unassigned'
    WHEN 'moved' THEN 'task.transferred'
    WHEN 'labeled' THEN 'task.labeled'
    WHEN 'unlabeled' THEN 'task.unlabeled'
    WHEN 'renamed' THEN 'task.renamed'
  END,
  CASE e.kind
    WHEN 'comment' THEN json_object('body', coalesce(e.body, ''))
    WHEN 'assigned' THEN json_object('assignee', json_object('id', '', 'name', coalesce(json_extract(e.data, '$.name'), '')))
    WHEN 'unassigned' THEN json_object('assignee', json_object('id', '', 'name', coalesce(json_extract(e.data, '$.name'), '')))
    WHEN 'moved' THEN json_object('from', json_object('repo', coalesce(json_extract(e.data, '$.from'), ''), 'number', 0), 'to', json_object('repo', coalesce(json_extract(e.data, '$.to'), ''), 'number', 0))
    WHEN 'labeled' THEN json_object('label', json_object('name', json_extract(e.data, '$.name'), 'color', coalesce((SELECT color FROM labels WHERE name = json_extract(e.data, '$.name')), 'neutral')))
    WHEN 'unlabeled' THEN json_object('label', json_object('name', json_extract(e.data, '$.name'), 'color', coalesce((SELECT color FROM labels WHERE name = json_extract(e.data, '$.name')), 'neutral')))
    WHEN 'renamed' THEN json_object('from', json_extract(e.data, '$.from'), 'to', json_extract(e.data, '$.to'))
    ELSE '{}'
  END,
  'human',
  e.actor_id,
  e.created_at,
  e.updated_at
FROM task_events e
WHERE e.task_id IN (SELECT id FROM tasks_numbered)
ORDER BY e.id;

CREATE TABLE task_labels_kept AS SELECT task_id, label_id FROM task_labels WHERE task_id IN (SELECT id FROM tasks_numbered);

DROP TABLE task_labels;
DROP TABLE task_events;
DROP TABLE tasks;
ALTER TABLE tasks_numbered RENAME TO tasks;

CREATE TABLE task_labels (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
  PRIMARY KEY (task_id, label_id)
);

INSERT INTO task_labels (task_id, label_id) SELECT task_id, label_id FROM task_labels_kept;
DROP TABLE task_labels_kept;

CREATE INDEX task_labels_label ON task_labels(label_id);

CREATE INDEX tasks_status ON tasks(status, id);
CREATE INDEX tasks_repo_status ON tasks(repo_id, status, number);
CREATE INDEX tasks_assignee ON tasks(assignee_id, status);

CREATE TABLE task_redirects (
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  number INTEGER NOT NULL,
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  PRIMARY KEY (repo_id, number)
);
