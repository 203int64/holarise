-- Guest claims are short-lived browser proofs, never keyed by phone or email.
CREATE TABLE community_claims (
  token_hash TEXT PRIMARY KEY,
  registration_id TEXT NOT NULL UNIQUE REFERENCES registrations(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);
CREATE INDEX community_claim_expiry ON community_claims(expires_at);

CREATE TABLE community_applications (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  interest TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'apply' CHECK(status IN ('apply','accepted','declined')),
  created_at TEXT NOT NULL,
  decided_by TEXT,
  decided_at TEXT
);
CREATE UNIQUE INDEX community_application_open ON community_applications(member_id)
  WHERE status IN ('apply','accepted');

-- A null owner is an anonymous contribution. Never persist an actor or session for these.
CREATE TABLE community_reflections (
  id TEXT PRIMARY KEY,
  member_id TEXT REFERENCES members(id) ON DELETE CASCADE,
  subject TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX community_reflections_owner ON community_reflections(member_id,created_at DESC);

CREATE TABLE community_requests (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('reset','remove','contact')),
  subject TEXT NOT NULL,
  contact TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX community_requests_pending ON community_requests(created_at DESC) WHERE resolved_at IS NULL;

-- Legacy media.portal grants are global. Album editors must never inherit that access.
CREATE TABLE community_album_editors (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  album_id TEXT NOT NULL REFERENCES media_albums(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending_accept' CHECK(status IN ('pending_accept','active','revoked')),
  granted_by TEXT NOT NULL,
  created_at TEXT NOT NULL,
  accepted_at TEXT,
  revoked_at TEXT,
  expires_at TEXT NOT NULL
);
CREATE INDEX community_album_editor_scope ON community_album_editors(member_id,album_id,status);
CREATE TABLE community_photo_edits (
  photo_id TEXT PRIMARY KEY REFERENCES media_photos(id) ON DELETE CASCADE,
  brightness INTEGER NOT NULL CHECK(brightness BETWEEN 50 AND 150),
  contrast INTEGER NOT NULL CHECK(contrast BETWEEN 50 AND 150),
  updated_at TEXT NOT NULL
);

ALTER TABLE event_resources ADD COLUMN activity_title TEXT NOT NULL DEFAULT '';
