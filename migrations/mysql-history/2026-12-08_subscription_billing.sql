-- Step 5, item 17: subscription billing.
-- Yearly plans, auto-renewal through Razorpay Subscriptions, a free Pro trial,
-- expiry reminder emails and a GST invoice for every subscription payment.

-- Yearly price (NULL = 10 x the monthly price, i.e. two months free) and the
-- Razorpay plan ids used for auto-renewal (created on first use, cleared when a price changes).
ALTER TABLE subscription_plans
  ADD COLUMN yearly_price DECIMAL(10, 2) NULL AFTER price,
  ADD COLUMN rzp_plan_monthly VARCHAR(40) NULL,
  ADD COLUMN rzp_plan_yearly VARCHAR(40) NULL;

ALTER TABLE payment_orders
  ADD COLUMN billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly' AFTER plan_id;

ALTER TABLE payments
  ADD COLUMN billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly' AFTER plan_id,
  ADD COLUMN subscription_id VARCHAR(40) NULL AFTER order_id;

ALTER TABLE user_subscriptions
  ADD COLUMN billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly' AFTER status,
  ADD COLUMN is_trial TINYINT(1) NOT NULL DEFAULT 0 AFTER billing_period,
  ADD COLUMN auto_renew TINYINT(1) NOT NULL DEFAULT 0 AFTER is_trial,
  ADD COLUMN rzp_subscription_id VARCHAR(40) NULL AFTER auto_renew,
  ADD COLUMN reminder_sent_for TIMESTAMP NULL,
  ADD COLUMN expired_notice_for TIMESTAMP NULL;

ALTER TABLE users
  ADD COLUMN trial_used_at TIMESTAMP NULL;

-- Each Razorpay subscription (auto-renewal) a customer starts
CREATE TABLE IF NOT EXISTS rzp_subscriptions (
  id VARCHAR(40) PRIMARY KEY,
  user_id INT NOT NULL,
  plan_id INT NOT NULL,
  billing_period VARCHAR(10) NOT NULL,
  amount_paise INT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'created',
  gateway VARCHAR(20) NOT NULL DEFAULT 'razorpay',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_rzp_subs_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- GST invoice for every subscription payment. Kept even if the account is deleted
-- (GST records must be kept for 8 years), so all details are copied in.
CREATE TABLE IF NOT EXISTS subscription_invoices (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(40) NOT NULL UNIQUE,
  fy VARCHAR(7) NOT NULL,
  seq INT NOT NULL,
  user_id INT NULL,
  payment_id INT NULL,
  transaction_id VARCHAR(255) NOT NULL,
  issued_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  doc_kind VARCHAR(20) NOT NULL DEFAULT 'tax_invoice',
  seller JSON NOT NULL,
  buyer JSON NOT NULL,
  plan_name VARCHAR(100) NOT NULL,
  billing_period VARCHAR(10) NOT NULL,
  period_start DATE NULL,
  period_end DATE NULL,
  sac VARCHAR(10) NOT NULL,
  taxable_value DECIMAL(10, 2) NOT NULL,
  cgst DECIMAL(10, 2) NOT NULL DEFAULT 0,
  sgst DECIMAL(10, 2) NOT NULL DEFAULT 0,
  igst DECIMAL(10, 2) NOT NULL DEFAULT 0,
  gst_rate DECIMAL(5, 2) NOT NULL DEFAULT 0,
  total DECIMAL(10, 2) NOT NULL,
  UNIQUE KEY uq_sub_invoice_seq (fy, seq),
  UNIQUE KEY uq_sub_invoice_txn (transaction_id),
  INDEX idx_sub_invoice_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (payment_id) REFERENCES payments(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seller details printed on those invoices, and trial length (editable in Admin -> Settings)
INSERT IGNORE INTO system_settings (settings_key, settings_value) VALUES
  ('billing_gstin', ''),
  ('billing_state', ''),
  ('billing_sac', '997331'),
  ('billing_gst_rate', '18'),
  ('billing_invoice_prefix', 'IX'),
  ('trial_days', '14');

-- Earlier payments get their GST invoice the first time they are opened (see server.js).
