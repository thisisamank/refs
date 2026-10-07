ALTER TABLE pulls ADD COLUMN branched_from INTEGER REFERENCES pulls(id) ON DELETE SET NULL;
ALTER TABLE pulls ADD COLUMN branched_at TEXT;

CREATE INDEX pulls_branched_from ON pulls(branched_from) WHERE branched_from IS NOT NULL;
