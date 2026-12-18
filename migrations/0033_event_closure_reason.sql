-- The original rsvp_closed flag remains set for older readers.
ALTER TABLE events ADD COLUMN closure_reason TEXT NOT NULL DEFAULT ''
  CHECK (closure_reason IN ('', 'postponed', 'cancelled'));
