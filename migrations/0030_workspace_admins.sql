CREATE TABLE workspace_admins (
  workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(workspace_id,user_id)
);
CREATE INDEX workspace_admins_user ON workspace_admins(user_id,workspace_id);
INSERT INTO workspace_admins(workspace_id,user_id) SELECT id,owner_id FROM workspaces;
