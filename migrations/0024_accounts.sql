ALTER TABLE namespaces ADD COLUMN kind TEXT NOT NULL DEFAULT 'org' CHECK (kind IN ('user', 'org'));

UPDATE namespaces SET kind = 'user' WHERE slug IN (SELECT handle FROM users WHERE handle IS NOT NULL);

CREATE TABLE handle_candidates AS
SELECT id, lower(replace(replace(replace(substr(email, 1, instr(email, '@') - 1), '.', '-'), '_', '-'), '+', '-')) AS handle
FROM users WHERE handle IS NULL;

UPDATE users SET handle = (
  SELECT c.handle || CASE
    WHEN EXISTS (SELECT 1 FROM namespaces n WHERE n.slug = c.handle) OR EXISTS (SELECT 1 FROM handle_candidates d WHERE d.handle = c.handle AND d.id < c.id) THEN '-' || substr(c.id, 1, 4)
    ELSE ''
  END
  FROM handle_candidates c WHERE c.id = users.id
)
WHERE id IN (SELECT id FROM handle_candidates);

DROP TABLE handle_candidates;

INSERT INTO namespaces (id, slug, name, kind, created_at)
SELECT lower(hex(randomblob(16))), u.handle, u.handle, 'user', u.created_at FROM users u
WHERE u.status = 'active' AND NOT EXISTS (SELECT 1 FROM namespaces n WHERE n.slug = u.handle);

INSERT INTO memberships (namespace_id, user_id, role, created_at)
SELECT n.id, u.id, 'owner', u.created_at FROM users u JOIN namespaces n ON n.slug = u.handle AND n.kind = 'user'
WHERE u.status = 'active' AND NOT EXISTS (SELECT 1 FROM memberships m WHERE m.namespace_id = n.id AND m.user_id = u.id);
