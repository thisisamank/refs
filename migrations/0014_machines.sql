CREATE TABLE machines (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  runtimes TEXT NOT NULL DEFAULT '[]',
  version TEXT,
  connected INTEGER NOT NULL DEFAULT 0,
  last_seen_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, name)
);

ALTER TABLE agent_sessions ADD COLUMN machine TEXT;
ALTER TABLE agent_sessions DROP COLUMN listen_token_hash;
