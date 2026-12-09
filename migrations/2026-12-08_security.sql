-- Step 5, item 19: two-factor login (authenticator app) and "log out all devices".
-- totp_secret / totp_pending are encrypted (AES-256-GCM) by the server, never stored in plain text.
-- totp_backup_codes holds SHA-256 hashes of unused one-time backup codes.
ALTER TABLE users
  ADD COLUMN totp_enabled TINYINT(1) NOT NULL DEFAULT 0,
  ADD COLUMN totp_secret VARCHAR(255) NULL,
  ADD COLUMN totp_pending VARCHAR(255) NULL,
  ADD COLUMN totp_backup_codes JSON NULL,
  ADD COLUMN totp_last_step BIGINT NULL,
  ADD COLUMN sessions_revoked_at DATETIME(3) NULL;

ALTER TABLE login_history
  ADD COLUMN method VARCHAR(20) NULL;
