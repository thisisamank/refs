CREATE TABLE ref_tips (
  repo_id TEXT NOT NULL REFERENCES repos(id) ON DELETE CASCADE,
  ref TEXT NOT NULL,
  sha TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (repo_id, ref)
);

ALTER TABLE repos ADD COLUMN tips_checked_at INTEGER;

CREATE INDEX repos_tips_checked ON repos(tips_checked_at);
