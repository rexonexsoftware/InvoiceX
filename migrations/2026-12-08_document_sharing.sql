-- Sharing documents with clients: private view links and emails with the PDF attached.
-- Additive only (no data is removed).

CREATE TABLE IF NOT EXISTS document_shares (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  document_id VARCHAR(100) NOT NULL,
  token CHAR(32) NOT NULL,                -- random, unguessable part of the client's link
  views INT NOT NULL DEFAULT 0,
  last_viewed_at DATETIME NULL,
  revoked_at DATETIME NULL,               -- link turned off by the owner
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_document_shares_token (token),
  INDEX idx_document_shares_doc (user_id, document_id),
  CONSTRAINT fk_document_shares_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS document_emails (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  document_id VARCHAR(100) NOT NULL,
  recipients VARCHAR(1000) NOT NULL,
  subject VARCHAR(255) NOT NULL,
  delivered TINYINT(1) NOT NULL DEFAULT 0, -- 0 when email sending is not configured (development)
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_document_emails_user (user_id, created_at),
  CONSTRAINT fk_document_emails_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
