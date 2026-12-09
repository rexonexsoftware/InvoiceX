-- Step 5 item 20: data rights (export + account deletion)
-- Plan payments are business records: keep them (without the account link) when a user deletes their account,
-- so revenue history and GST invoices stay complete.
ALTER TABLE payments DROP FOREIGN KEY payments_ibfk_1;
ALTER TABLE payments MODIFY user_id INT NULL;
ALTER TABLE payments ADD CONSTRAINT payments_ibfk_1 FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL;
