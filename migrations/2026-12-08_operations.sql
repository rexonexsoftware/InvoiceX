-- Step 5 item 24: error monitoring (grouped errors from the server and the browser)
CREATE TABLE IF NOT EXISTS error_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  fingerprint CHAR(40) NOT NULL,
  source VARCHAR(10) NOT NULL, -- server | client
  message VARCHAR(500) NOT NULL,
  stack TEXT NULL,
  context VARCHAR(500) NULL,
  user_id INT NULL,
  user_agent VARCHAR(300) NULL,
  count INT NOT NULL DEFAULT 1,
  first_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  resolved_at TIMESTAMP NULL,
  alerted_at TIMESTAMP NULL,
  UNIQUE KEY uq_error_fingerprint (fingerprint),
  KEY idx_error_last_seen (last_seen)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
