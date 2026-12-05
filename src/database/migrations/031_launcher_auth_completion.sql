ALTER TABLE launcher_auth_codes
  ADD COLUMN IF NOT EXISTS consumed_at timestamptz,
  ADD COLUMN IF NOT EXISTS completed_at timestamptz;

CREATE INDEX IF NOT EXISTS launcher_auth_codes_state_hash_idx
  ON launcher_auth_codes (state_hash);
