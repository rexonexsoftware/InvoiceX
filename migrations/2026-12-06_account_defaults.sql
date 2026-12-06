-- Customer account page: saved logo/signature, document defaults and automatic numbering.
-- Additive only (no data is removed).

ALTER TABLE users
  ADD COLUMN password_set TINYINT(1) NOT NULL DEFAULT 1 AFTER password; -- 0 = Google sign-up that never chose a password

ALTER TABLE company_profiles
  ADD COLUMN logo MEDIUMTEXT NULL AFTER bankDetails,
  ADD COLUMN signature VARCHAR(255) NULL AFTER logo,
  ADD COLUMN doc_defaults JSON NULL AFTER signature,          -- notes, terms, tax %, payment terms, currency, ...
  ADD COLUMN invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV-' AFTER doc_defaults,
  ADD COLUMN quotation_prefix VARCHAR(20) NOT NULL DEFAULT 'QT-' AFTER invoice_prefix,
  ADD COLUMN next_invoice_number INT NOT NULL DEFAULT 1 AFTER quotation_prefix,
  ADD COLUMN next_quotation_number INT NOT NULL DEFAULT 1 AFTER next_invoice_number;

-- Every user gets a profile row (older accounts may not have one)
INSERT IGNORE INTO company_profiles (user_id, name, email)
  SELECT id, name, email FROM users;

-- Start numbering after the documents each customer already has
UPDATE company_profiles cp
  SET next_invoice_number = 1 + (SELECT COUNT(*) FROM documents d WHERE d.user_id = cp.user_id AND d.type = 'invoice'),
      next_quotation_number = 1 + (SELECT COUNT(*) FROM documents d WHERE d.user_id = cp.user_id AND d.type = 'quotation')
  WHERE cp.user_id > 0;
