-- Step 5 item 22: first-login setup wizard
ALTER TABLE users ADD COLUMN onboarded_at TIMESTAMP NULL;
-- Existing accounts that are already set up don't need the wizard
UPDATE users u SET onboarded_at = NOW()
 WHERE u.role = 'superadmin'
    OR EXISTS (SELECT 1 FROM documents d WHERE d.user_id = u.id)
    OR EXISTS (SELECT 1 FROM company_profiles c WHERE c.user_id = u.id AND c.name IS NOT NULL AND c.name <> '');
