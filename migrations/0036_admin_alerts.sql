-- The original record remains authoritative. Store no message, contact or email address.
CREATE TABLE IF NOT EXISTS admin_alerts (
  alert_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  item_id TEXT NOT NULL,
  delivery_id TEXT NOT NULL,
  created_ms INTEGER NOT NULL,
  due_ms INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','sent','closed','failed')),
  sent_ms INTEGER,
  resend_id TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS admin_alert_due ON admin_alerts(state, due_ms);
CREATE INDEX IF NOT EXISTS admin_alert_delivery ON admin_alerts(delivery_id, kind, item_id);
CREATE INDEX IF NOT EXISTS admin_alert_recent ON admin_alerts(kind, item_id, created_ms);
CREATE INDEX IF NOT EXISTS admin_alert_created ON admin_alerts(created_ms);

-- A staff reply or resolution ends this incoming burst, even within 15 minutes.
-- Keep any successful send timestamp and provider receipt for the audit.
CREATE TRIGGER IF NOT EXISTS admin_alert_chat_answered
AFTER UPDATE OF status ON chat_threads
WHEN OLD.status='open' AND NEW.status IN ('waiting_member','resolved')
BEGIN
  UPDATE admin_alerts SET state='closed'
    WHERE kind='chat' AND item_id=NEW.id AND state IN ('queued','sent');
END;
