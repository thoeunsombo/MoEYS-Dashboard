BEGIN;
SET LOCAL search_path = reporting, pg_catalog;

-- Local identity adapter. Other identity providers can still use reporting.users.
CREATE TABLE local_accounts (
  user_id entity_key PRIMARY KEY REFERENCES users,
  password_hash text,
  invitation_hash text UNIQUE,
  invitation_expires timestamptz,
  CHECK ((invitation_hash IS NULL) = (invitation_expires IS NULL)),
  CHECK ((password_hash IS NULL) <> (invitation_hash IS NULL))
);
CREATE TABLE sessions (
  token_hash text PRIMARY KEY, user_id entity_key NOT NULL REFERENCES local_accounts,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
  CHECK (expires_at > created_at)
);
CREATE INDEX session_owner ON sessions(user_id);
CREATE INDEX session_expiry ON sessions(expires_at);
CREATE TABLE account_events (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id entity_key NOT NULL REFERENCES users, action text NOT NULL,
  subject_id text NOT NULL, happened_at timestamptz NOT NULL DEFAULT now()
);

-- No human can sign in as this provisioning identity.
INSERT INTO organizations(id,name_km,org_type,active)
  VALUES ('moeys','ក្រសួងអប់រំ យុវជន និងកីឡា','ministry',true);
INSERT INTO users(id,identity_provider,subject_id,display_name,active)
  VALUES ('provisioner','system','provisioner','System',false);
COMMIT;
