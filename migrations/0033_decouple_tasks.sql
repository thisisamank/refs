-- Tasks are a plain tracker. Agent sessions, pull requests, decisions and tool approvals no longer link to them.

DROP INDEX IF EXISTS pulls_task;
ALTER TABLE pulls DROP COLUMN task_id;

DROP INDEX IF EXISTS decisions_task;
ALTER TABLE decisions DROP COLUMN task_id;

ALTER TABLE agent_sessions DROP COLUMN task_id;

ALTER TABLE permission_requests DROP COLUMN task;
