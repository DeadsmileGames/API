CREATE TABLE IF NOT EXISTS launcher_auth_codes (
  code_hash char(64) PRIMARY KEY CHECK (code_hash ~ '^[a-f0-9]{64}$'),
  state_hash char(64) NOT NULL CHECK (state_hash ~ '^[a-f0-9]{64}$'),
  code_challenge varchar(43) NOT NULL CHECK (code_challenge ~ '^[A-Za-z0-9_-]{43}$'),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS launcher_auth_codes_expires_idx
  ON launcher_auth_codes (expires_at);
