ALTER TABLE agent_sessions ADD COLUMN branch TEXT;

UPDATE agent_sessions SET branch = 'tasks/' || (SELECT number FROM tasks WHERE tasks.id = agent_sessions.task_id) WHERE task_id IS NOT NULL;
