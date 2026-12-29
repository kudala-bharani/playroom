-- Shared by the local in-memory SQLite server and hosted PostgreSQL.
-- Times are Unix milliseconds. The compare-and-swap guard in lib/rooms.js
-- checks the version, heartbeats and match text before committing a move.
CREATE TABLE IF NOT EXISTS rooms (
    code text PRIMARY KEY NOT NULL,
    host_hash text NOT NULL,
    guest_hash text,
    match_json text NOT NULL,
    version integer NOT NULL,
    host_seen bigint NOT NULL,
    guest_seen bigint,
    expires bigint NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS rooms_host_hash_unique ON rooms (host_hash);
CREATE INDEX IF NOT EXISTS rooms_expiry ON rooms (expires);
