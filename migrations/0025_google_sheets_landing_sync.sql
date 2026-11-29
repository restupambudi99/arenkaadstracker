CREATE TABLE landing_sheet_settings (
  workspace_id TEXT PRIMARY KEY REFERENCES workspaces(id) ON DELETE CASCADE,
  spreadsheet_id TEXT NOT NULL,
  script_url TEXT NOT NULL,
  token_cipher TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE landing_sheet_deliveries (
  workspace_id TEXT NOT NULL,
  event_id TEXT NOT NULL,
  payload_cipher TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  response_status INTEGER,
  last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT,
  PRIMARY KEY(workspace_id,event_id),
  FOREIGN KEY(workspace_id,event_id) REFERENCES landing_page_submissions(workspace_id,event_id) ON DELETE CASCADE
);
CREATE INDEX landing_sheet_deliveries_status ON landing_sheet_deliveries(workspace_id,status,created_at);
