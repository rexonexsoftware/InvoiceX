-- Step 5 item 21: plan history for revenue / renewal / cancellation reports
CREATE TABLE IF NOT EXISTS subscription_events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  plan_id INT NULL,
  event VARCHAR(20) NOT NULL, -- new | renewal | plan_change | trial_start | trial_converted | trial_ended | ended | auto_renew_off | refunded | admin_change
  billing_period VARCHAR(10) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_sub_events_time (created_at),
  KEY idx_sub_events_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
