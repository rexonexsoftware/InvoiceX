-- Extras: things given to one customer on top of their plan (extra downloads, a template,
-- a template level, extra plan days), either by the super admin or through a promo code.
-- Additive only (no data is removed).

CREATE TABLE IF NOT EXISTS user_extras (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  type VARCHAR(30) NOT NULL,              -- extra_downloads | template | template_tier | plan_days
  amount INT NULL,                        -- downloads in the pack / plan tier / days added
  template_id VARCHAR(64) NULL,           -- for type = template
  used INT NOT NULL DEFAULT 0,            -- downloads already taken from the pack
  expires_at DATETIME NULL,               -- NULL = no end date
  source VARCHAR(20) NOT NULL,            -- admin | coupon | gift
  coupon_id INT NULL,
  order_id VARCHAR(64) NULL,              -- the payment order that delivered it (revoked on refund)
  granted_by INT NULL,                    -- admin user id
  note VARCHAR(255) NULL,
  revoked_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_extras_user (user_id),
  INDEX idx_user_extras_order (order_id),
  CONSTRAINT fk_user_extras_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Rewards a promo code carries; copied into user_extras when the code is used
CREATE TABLE IF NOT EXISTS coupon_rewards (
  id INT AUTO_INCREMENT PRIMARY KEY,
  coupon_id INT NOT NULL,
  type VARCHAR(30) NOT NULL,
  amount INT NULL,
  template_id VARCHAR(64) NULL,
  duration_days INT NULL,                 -- how long the extra lasts; NULL = no end date
  CONSTRAINT fk_coupon_rewards_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

ALTER TABLE coupons
  ADD COLUMN allowed_plan_ids VARCHAR(100) NULL AFTER once_per_user,          -- e.g. "3,4"; NULL = any paid plan
  ADD COLUMN redeem_without_purchase TINYINT(1) NOT NULL DEFAULT 0 AFTER allowed_plan_ids; -- gift code
