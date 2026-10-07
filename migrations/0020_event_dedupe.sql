ALTER TABLE events ADD COLUMN dedupe TEXT;

CREATE UNIQUE INDEX events_dedupe ON events(stream, kind, dedupe) WHERE dedupe IS NOT NULL;
