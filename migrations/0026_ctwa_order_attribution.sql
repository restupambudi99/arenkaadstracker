ALTER TABLE wa_conversations ADD COLUMN ctwa_clid TEXT;

CREATE TABLE ctwa_orders (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  lead_id TEXT NOT NULL REFERENCES leads(id) ON DELETE CASCADE,
  ctwa_clid TEXT NOT NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0),
  value INTEGER NOT NULL CHECK(value >= 0),
  address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ordered' CHECK(status IN ('ordered','shipped','received','cancelled')),
  tracking_number TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  shipped_at TEXT,
  received_at TEXT,
  updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(workspace_id,id)
);

CREATE INDEX ctwa_orders_workspace_recent ON ctwa_orders(workspace_id,created_at DESC);
CREATE INDEX ctwa_orders_lead ON ctwa_orders(workspace_id,lead_id,created_at DESC);

CREATE TABLE meta_capi_events_v2 (
  id TEXT PRIMARY KEY,
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  lead_id TEXT REFERENCES leads(id) ON DELETE SET NULL,
  event_name TEXT NOT NULL CHECK(event_name IN ('Lead','Purchase','LeadSubmitted','AddToCart','OrderCreated','OrderShipped','OrderDelivered','OrderCanceled')),
  event_id TEXT NOT NULL,
  payload TEXT NOT NULL CHECK(json_valid(payload)),
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sent','failed')),
  response_status INTEGER,
  events_received INTEGER,
  fbtrace_id TEXT,
  attempts INTEGER NOT NULL DEFAULT 0,
  error_code TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT,
  UNIQUE(workspace_id,event_id)
);

INSERT INTO meta_capi_events_v2
SELECT id,workspace_id,lead_id,event_name,event_id,payload,status,response_status,events_received,fbtrace_id,attempts,error_code,created_at,sent_at
FROM meta_capi_events;

DROP TABLE meta_capi_events;
ALTER TABLE meta_capi_events_v2 RENAME TO meta_capi_events;
CREATE INDEX meta_capi_events_workspace_created ON meta_capi_events(workspace_id,created_at DESC);
CREATE INDEX meta_capi_events_workspace_status ON meta_capi_events(workspace_id,status,created_at DESC);
