-- Migration 0032: First-Class NGV (Người Giúp Việc) Membership Card, Ban & Role Metadata
-- Enables instant /admin/ NGV Personal Workspace access & Ban assignment from the Members directory.

ALTER TABLE members ADD COLUMN is_ngv INTEGER NOT NULL DEFAULT 0;
ALTER TABLE members ADD COLUMN ngv_department TEXT NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN ngv_upgraded_at TEXT NOT NULL DEFAULT '';
ALTER TABLE members ADD COLUMN ngv_upgraded_by TEXT NOT NULL DEFAULT '';
ALTER TABLE admin_users ADD COLUMN extra_roles TEXT NOT NULL DEFAULT '';

-- Backfill existing NGV Media accounts so they retain seamless NGV status
UPDATE members
SET is_ngv = 1,
    ngv_department = CASE WHEN ngv_department = '' THEN 'Ban Hình Ảnh' ELSE ngv_department END
WHERE can_access_media_portal = 1 AND is_ngv = 0;

CREATE INDEX IF NOT EXISTS idx_members_is_ngv ON members(is_ngv, is_active, created_at DESC);
