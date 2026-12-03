CREATE TABLE hosted_agents (
  id TEXT PRIMARY KEY,
  namespace_id TEXT NOT NULL REFERENCES namespaces(id) ON DELETE CASCADE,
  repo_id TEXT REFERENCES repos(id) ON DELETE CASCADE,
  handle TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL,
  provider TEXT CHECK (provider IN ('anthropic', 'openai', 'openrouter')),
  model TEXT,
  ciphertext TEXT,
  wrapped_key TEXT,
  key_hint TEXT,
  updated_by TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX hosted_agents_scope ON hosted_agents(namespace_id, handle);
