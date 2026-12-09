-- Step 2, item 7: payments received against invoices, with numbered receipts.

CREATE TABLE IF NOT EXISTS document_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  document_id VARCHAR(100) NOT NULL,
  receipt_seq INT NOT NULL,                 -- per account: RCPT-0001, RCPT-0002, …
  amount DECIMAL(15,2) NOT NULL,
  paid_on DATE NOT NULL,
  method VARCHAR(30) NOT NULL,              -- UPI, Bank transfer, Cash, Cheque, Card, Other
  reference VARCHAR(100) NULL,              -- UTR / cheque number / transaction id
  note VARCHAR(500) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_document_payments_receipt (user_id, receipt_seq),
  INDEX idx_document_payments_doc (user_id, document_id),
  CONSTRAINT fk_document_payments_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Amount received so far (sum of recorded payments, or the "Paid amount" typed on older invoices)
ALTER TABLE documents ADD COLUMN amount_paid DECIMAL(15,2) NOT NULL DEFAULT 0 AFTER amount;

-- Older invoices: use the "Paid amount" typed on the invoice; invoices marked Paid count as fully paid
UPDATE documents
   SET amount_paid = LEAST(amount, GREATEST(0, COALESCE(
         CAST(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(data, '$.details.paidAmount')), '') AS DECIMAL(15,2)), 0)))
 WHERE type = 'invoice' AND JSON_VALID(data);

UPDATE documents SET amount_paid = amount WHERE type = 'invoice' AND status = 'Paid';
