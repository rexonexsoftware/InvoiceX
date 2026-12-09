-- =====================================================================
-- InvoiceX migration: plan tiers, secure Razorpay orders, coupon limits,
-- template versioning.
-- Run once, manually, against invoicex_db:
--   mysql -u shyam -p invoicex_db < migrations/2026-12-06_security_payments.sql
-- The backend refuses to start until these changes are applied.
-- =====================================================================

-- 1. Plan tiers: Free=0, Basic=1, Pro=2, Enterprise=3
--    A user can use a template when plan.tier >= template.min_plan_tier.
ALTER TABLE subscription_plans ADD COLUMN tier INT NOT NULL DEFAULT 0;
UPDATE subscription_plans
   SET tier = CASE key_name
                WHEN 'free' THEN 0
                WHEN 'basic' THEN 1
                WHEN 'pro' THEN 2
                WHEN 'enterprise' THEN 3
                ELSE 0
              END;

-- 2. Minimum plan tier per template (premium templates need Pro = 2,
--    matching the old "premium_templates" behaviour).
ALTER TABLE templates ADD COLUMN min_plan_tier INT NOT NULL DEFAULT 0;
UPDATE templates SET min_plan_tier = IF(is_premium, 2, 0);

-- 3. One row per (template, version), so re-uploading a version updates it
--    instead of creating duplicates. Removes existing duplicates first
--    (table is currently empty, so this deletes nothing today).
DELETE tv1 FROM template_versions tv1
  JOIN template_versions tv2
    ON tv1.template_id = tv2.template_id
   AND tv1.version = tv2.version
   AND tv1.id < tv2.id;
ALTER TABLE template_versions
  ADD UNIQUE KEY uq_template_version (template_id, version);

-- 4. Server-side record of every checkout order, so a payment can only
--    unlock the plan/amount/user it was created for.
CREATE TABLE IF NOT EXISTS payment_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  order_id VARCHAR(100) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  plan_id INT NOT NULL,
  amount_paise INT NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  coupon_code VARCHAR(50) NULL,
  gateway VARCHAR(20) NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'created',
  payment_id VARCHAR(100) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  paid_at TIMESTAMP NULL,
  INDEX idx_payment_orders_user (user_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- 5. Payments: link to the order, and never accept the same payment twice.
ALTER TABLE payments ADD COLUMN order_id VARCHAR(100) NULL;
ALTER TABLE payments ADD UNIQUE KEY uq_payments_txn (transaction_id);

-- 6. Coupon limits: total uses (NULL = unlimited) and once-per-user.
ALTER TABLE coupons
  ADD COLUMN max_uses INT NULL,
  ADD COLUMN used_count INT NOT NULL DEFAULT 0,
  ADD COLUMN once_per_user BOOLEAN NOT NULL DEFAULT TRUE;
