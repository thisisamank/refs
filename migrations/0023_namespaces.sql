PRAGMA defer_foreign_keys = true;

CREATE TABLE namespaces (
  id TEXT PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

INSERT INTO namespaces (id, slug, name, created_at)
SELECT lower(hex(randomblob(16))), lower(replace(trim(name), ' ', '-')), name, created_at FROM org WHERE id = 1;

CREATE TABLE repos_scoped (
  id TEXT PRIMARY KEY,
  namespace_id TEXT NOT NULL REFERENCES namespaces(id),
  name TEXT NOT NULL COLLATE NOCASE,
  description TEXT NOT NULL DEFAULT '',
  visibility TEXT NOT NULL CHECK (visibility IN ('public', 'private')),
  default_branch TEXT NOT NULL DEFAULT 'main',
  artifacts_name TEXT NOT NULL UNIQUE,
  creator_id TEXT NOT NULL REFERENCES users(id),
  forked_from_repo_id TEXT REFERENCES repos(id) ON DELETE SET NULL,
  forked_from_url TEXT,
  created_at INTEGER NOT NULL,
  tips_checked_at INTEGER,
  UNIQUE (namespace_id, name)
);

INSERT INTO repos_scoped (id, namespace_id, name, description, visibility, default_branch, artifacts_name, creator_id, forked_from_repo_id, forked_from_url, created_at, tips_checked_at)
SELECT id, (SELECT id FROM namespaces), name, description, visibility, default_branch, artifacts_name, creator_id, forked_from_repo_id, forked_from_url, created_at, tips_checked_at FROM repos;

CREATE TABLE repo_forks_kept AS SELECT id, forked_from_repo_id FROM repos WHERE forked_from_repo_id IS NOT NULL;
CREATE TABLE ref_tips_kept AS SELECT repo_id, ref, sha, seen_at FROM ref_tips;

DROP TABLE repos;
ALTER TABLE repos_scoped RENAME TO repos;

UPDATE repos SET forked_from_repo_id = (SELECT kept.forked_from_repo_id FROM repo_forks_kept kept WHERE kept.id = repos.id) WHERE id IN (SELECT id FROM repo_forks_kept);
DROP TABLE repo_forks_kept;

CREATE INDEX repos_tips_checked ON repos(tips_checked_at);

INSERT INTO ref_tips (repo_id, ref, sha, seen_at) SELECT repo_id, ref, sha, seen_at FROM ref_tips_kept WHERE repo_id IN (SELECT id FROM repos);
DROP TABLE ref_tips_kept;

DELETE FROM events WHERE stream LIKE 'task:%' OR stream LIKE 'pull:%';

DROP TABLE org;
