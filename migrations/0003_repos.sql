CREATE TABLE repos (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
  default_branch TEXT NOT NULL DEFAULT 'main',
  artifacts_name TEXT NOT NULL UNIQUE,
  creator_id TEXT NOT NULL REFERENCES users(id),
  forked_from_repo_id TEXT REFERENCES repos(id) ON DELETE SET NULL,
  forked_from_url TEXT,
  created_at INTEGER NOT NULL
);
