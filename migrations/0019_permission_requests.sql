ALTER TABLE agent_sessions ADD COLUMN started_event INTEGER;

UPDATE agent_sessions SET started_event = e.id
FROM (SELECT session_id, min(id) AS id FROM events WHERE kind = 'session.started' AND session_id IS NOT NULL GROUP BY session_id) e
WHERE e.session_id = agent_sessions.id AND agent_sessions.started_event IS NULL;

CREATE INDEX events_target_session ON events(json_extract(data, '$.session'), kind);

CREATE TABLE permission_requests (
  session_id TEXT NOT NULL REFERENCES agent_sessions(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  tool TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  preview TEXT NOT NULL,
  task INTEGER,
  created_at INTEGER NOT NULL,
  behavior TEXT CHECK (behavior IN ('allow', 'deny', 'withdrawn')),
  decided_at INTEGER,
  PRIMARY KEY (session_id, request_id),
  CHECK ((behavior IS NULL) = (decided_at IS NULL))
);

CREATE INDEX permission_requests_pending ON permission_requests(repo_id, decided_at, created_at);

INSERT OR IGNORE INTO permission_requests (session_id, request_id, repo_id, tool, description, preview, task, created_at)
SELECT s.id, json_extract(e.data, '$.request_id'), s.repo_id, coalesce(json_extract(e.data, '$.tool'), 'a tool'), coalesce(json_extract(e.data, '$.description'), ''), coalesce(json_extract(e.data, '$.preview'), ''), json_extract(e.data, '$.task'), e.created_at
FROM events e JOIN agent_sessions s ON s.id = json_extract(e.data, '$.session') JOIN repos r ON r.id = s.repo_id
WHERE e.kind = 'agent.permission_requested' AND e.stream = 'repo:' || s.repo_id AND json_extract(e.data, '$.request_id') IS NOT NULL
ORDER BY e.id;

UPDATE permission_requests SET behavior = d.behavior, decided_at = d.created_at
FROM (SELECT json_extract(data, '$.session') AS session, json_extract(data, '$.request_id') AS request_id, json_extract(data, '$.behavior') AS behavior, created_at, min(id)
      FROM events WHERE kind = 'agent.permission_decided' AND json_extract(data, '$.behavior') IN ('allow', 'deny', 'withdrawn') GROUP BY 1, 2) d
WHERE d.session = permission_requests.session_id AND d.request_id = permission_requests.request_id AND permission_requests.decided_at IS NULL;
