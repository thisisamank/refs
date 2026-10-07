CREATE TABLE memberships (
  namespace_id TEXT NOT NULL REFERENCES namespaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (namespace_id, user_id)
);

CREATE INDEX memberships_user ON memberships(user_id);

INSERT INTO memberships (namespace_id, user_id, role, created_at)
SELECT n.id, u.id, u.role, u.created_at FROM users u CROSS JOIN namespaces n;

ALTER TABLE invitations ADD COLUMN namespace_id TEXT REFERENCES namespaces(id) ON DELETE CASCADE;
UPDATE invitations SET namespace_id = (SELECT id FROM namespaces);
DELETE FROM invitations WHERE namespace_id IS NULL;

ALTER TABLE users DROP COLUMN role;
