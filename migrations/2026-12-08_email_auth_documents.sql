-- Step 1 (launch fixes):
--  * Email verification and password reset tokens
--  * Sessions end when the password changes
--  * Documents and drafts are keyed per customer, so two customers using the same
--    number (e.g. INV-0001) can never overwrite each other's documents
-- Additive only (no data is removed).

CREATE TABLE IF NOT EXISTS auth_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  purpose VARCHAR(20) NOT NULL,           -- verify_email | reset_password
  token_hash CHAR(64) NOT NULL,           -- sha256 of the token in the emailed link
  expires_at DATETIME NOT NULL,
  used_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_auth_tokens_hash (token_hash),
  INDEX idx_auth_tokens_user (user_id, purpose),
  CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE users
  ADD COLUMN email_verified TINYINT(1) NOT NULL DEFAULT 0 AFTER password_set,
  ADD COLUMN password_changed_at DATETIME NULL AFTER email_verified;

-- Accounts that existed before verification was introduced are treated as verified
UPDATE users SET email_verified = 1;

ALTER TABLE documents DROP PRIMARY KEY, ADD PRIMARY KEY (user_id, id);
ALTER TABLE drafts DROP PRIMARY KEY, ADD PRIMARY KEY (user_id, id);

-- Business details shown on the legal and contact pages (editable in Super Admin → Feature Flags & System)
INSERT IGNORE INTO system_settings (settings_key, settings_value) VALUES
  ('legal_business_name', 'RexoneX Private Limited'),
  ('legal_address', ''),
  ('legal_phone', ''),
  ('legal_city', ''),
  ('refund_window_days', '7');
