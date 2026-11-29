-- Migration 0031: Event-Scoped Crew Shifts, Run-of-Show Briefs & Role Checklists
-- Independent tables (zero changes to existing admin_users CHECK constraints) for safe zero-downtime rollout.

CREATE TABLE IF NOT EXISTS event_briefs (
  event_id TEXT PRIMARY KEY,
  program_outline TEXT NOT NULL DEFAULT '',
  speaker_notes TEXT NOT NULL DEFAULT '',
  meeting_point TEXT NOT NULL DEFAULT '',
  updated_by TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS event_crew_assignments (
  id TEXT PRIMARY KEY,
  event_id TEXT NOT NULL,
  assignee_type TEXT NOT NULL DEFAULT 'member' CHECK(assignee_type IN ('member', 'staff')),
  assignee_id TEXT NOT NULL,
  assignee_name TEXT NOT NULL DEFAULT '',
  assignee_code TEXT NOT NULL DEFAULT '',
  role_template TEXT NOT NULL DEFAULT 'custom',
  role_title TEXT NOT NULL,
  call_time TEXT NOT NULL DEFAULT '',
  end_time TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  checklist_json TEXT NOT NULL DEFAULT '[]',
  can_checkin INTEGER NOT NULL DEFAULT 0,
  can_companion INTEGER NOT NULL DEFAULT 0,
  can_overview INTEGER NOT NULL DEFAULT 0,
  can_media INTEGER NOT NULL DEFAULT 0,
  is_lead INTEGER NOT NULL DEFAULT 0,
  consent_accepted_at TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'assigned' CHECK(status IN ('assigned', 'checked_in', 'done')),
  arrived_at TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_event_crew_event ON event_crew_assignments(event_id, call_time ASC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_event_crew_assignee ON event_crew_assignments(assignee_type, assignee_id, created_at DESC);
