CREATE TABLE report_meta_daily (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 day TEXT NOT NULL,
 spend INTEGER,
 budget INTEGER,
 meta_leads INTEGER,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(workspace_id,day)
);
CREATE TABLE report_receipts (
 workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
 order_id TEXT NOT NULL REFERENCES ctwa_orders(id) ON DELETE CASCADE,
 received_day TEXT NOT NULL,
 net_value INTEGER NOT NULL CHECK(net_value>=0),
 status TEXT NOT NULL CHECK(status IN ('received','returned','cancelled','shipped')),
 source_name TEXT NOT NULL,
 updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY(workspace_id,order_id)
);
