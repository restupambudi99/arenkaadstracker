ALTER TABLE leads ADD COLUMN ctwa_ad_code TEXT;
ALTER TABLE ctwa_orders ADD COLUMN ad_code TEXT;

CREATE TABLE ctwa_ad_codes (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  code TEXT NOT NULL,
  ad_name TEXT NOT NULL,
  audience_label TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workspace_id,code),
  UNIQUE(workspace_id,id)
);

CREATE TABLE ctwa_ad_touches (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  code TEXT,
  ctwa_clid TEXT,
  message_id TEXT NOT NULL,
  received_at TEXT NOT NULL,
  UNIQUE(workspace_id,message_id)
);

CREATE INDEX ctwa_ad_touches_workspace_recent ON ctwa_ad_touches(workspace_id,received_at DESC);
CREATE INDEX ctwa_ad_touches_workspace_code ON ctwa_ad_touches(workspace_id,code,received_at DESC);
