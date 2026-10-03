ALTER TABLE agent_sessions ADD COLUMN mcp_session TEXT;
ALTER TABLE agent_sessions ADD COLUMN delivered_through INTEGER;

CREATE INDEX agent_sessions_mcp ON agent_sessions(user_id, mcp_session, created_at);
