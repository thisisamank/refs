ALTER TABLE users ADD COLUMN handle TEXT COLLATE NOCASE;
ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('waitlisted', 'active'));
CREATE UNIQUE INDEX users_handle ON users(handle) WHERE handle IS NOT NULL;
