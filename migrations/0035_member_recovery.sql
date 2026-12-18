-- One active email challenge per member. No plaintext code or email.
CREATE TABLE member_recovery (
  member_id TEXT PRIMARY KEY REFERENCES members(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL,
  code_salt TEXT NOT NULL,
  password_version TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL
);
CREATE INDEX member_recovery_expiry ON member_recovery(expires_at);
