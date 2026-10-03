ALTER TABLE agent_sessions ADD COLUMN client_session TEXT;

CREATE INDEX agent_sessions_client ON agent_sessions(user_id, client_session, created_at);
