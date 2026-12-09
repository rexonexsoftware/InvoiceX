-- Step 2, item 8: the business's UPI ID, used for the "Scan to pay" QR code on invoices.
ALTER TABLE company_profiles ADD COLUMN upi_id VARCHAR(100) NULL AFTER bankDetails;
