ALTER TABLE tracking_landing_pages ADD COLUMN content_mode TEXT NOT NULL DEFAULT 'text';
ALTER TABLE tracking_landing_pages ADD COLUMN html_content TEXT NOT NULL DEFAULT '';
ALTER TABLE tracking_landing_pages ADD COLUMN form_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tracking_landing_pages ADD COLUMN pixel_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE tracking_landing_pages ADD COLUMN capi_enabled INTEGER NOT NULL DEFAULT 0;

CREATE TABLE landing_page_submissions (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  page_id TEXT NOT NULL REFERENCES tracking_landing_pages(id) ON DELETE CASCADE,
  event_id TEXT NOT NULL,
  event_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(workspace_id, event_id)
);
CREATE INDEX landing_submissions_page ON landing_page_submissions(workspace_id, page_id, created_at);
