ALTER TABLE ctwa_orders ADD COLUMN confirmed_at TEXT;
ALTER TABLE ctwa_orders ADD COLUMN confirmation_key TEXT;
ALTER TABLE ctwa_orders ADD COLUMN origin TEXT NOT NULL DEFAULT 'manual';
CREATE UNIQUE INDEX ctwa_orders_confirmation ON ctwa_orders(workspace_id,lead_id,confirmation_key);
