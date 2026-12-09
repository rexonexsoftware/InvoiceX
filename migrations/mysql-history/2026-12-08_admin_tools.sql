-- Step 5 item 21: email announcements (with opt-out)
ALTER TABLE users ADD COLUMN announcements_opt_out TINYINT(1) NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS announcements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  subject VARCHAR(150) NOT NULL,
  message TEXT NOT NULL,
  button_label VARCHAR(40) NULL,
  button_url VARCHAR(500) NULL,
  audience VARCHAR(10) NOT NULL DEFAULT 'all', -- all | paid | free | trial
  sent_by INT NULL,
  recipients INT NOT NULL DEFAULT 0,
  sent_count INT NOT NULL DEFAULT 0,
  failed_count INT NOT NULL DEFAULT 0,
  status VARCHAR(10) NOT NULL DEFAULT 'sending', -- sending | sent
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  finished_at TIMESTAMP NULL,
  FOREIGN KEY (sent_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
