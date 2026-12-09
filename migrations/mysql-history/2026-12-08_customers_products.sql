-- Step 2, items 5 and 6: each customer's saved client list and product/service list.
-- Safe to run once on an existing database; fills both lists from documents already saved.

CREATE TABLE IF NOT EXISTS customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,              -- contact name, as on the invoice ("Billed to")
  company_name VARCHAR(150) NULL,
  email VARCHAR(254) NULL,
  phone VARCHAR(30) NULL,
  gstin VARCHAR(15) NULL,
  address TEXT NULL,
  shipping_address TEXT NULL,
  state VARCHAR(80) NULL,                  -- e.g. 29-Karnataka (decides CGST+SGST or IGST)
  notes VARCHAR(500) NULL,                 -- private, never printed
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customers_user_name (user_id, name),   -- case-insensitive (database collation)
  CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  name VARCHAR(200) NOT NULL,
  description VARCHAR(500) NULL,
  hsn_code VARCHAR(20) NULL,               -- HSN for goods, SAC for services
  unit VARCHAR(20) NULL,                   -- e.g. pcs, kg, hrs
  price DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_rate DECIMAL(5,2) NULL,              -- GST %, NULL = use the document's rate
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_products_user_name (user_id, name),
  CONSTRAINT fk_products_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Which saved customer a document was made for (kept even if the customer is later deleted: then NULL)
ALTER TABLE documents
  ADD COLUMN customer_id INT NULL AFTER clientName,
  ADD INDEX idx_documents_customer (customer_id),
  ADD CONSTRAINT fk_documents_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL;

-- Fill the customer list from saved documents: one per name, details from the latest document
INSERT IGNORE INTO customers (user_id, name, company_name, email, phone, gstin, address, shipping_address, state)
SELECT user_id, name,
       NULLIF(company_name, ''), NULLIF(email, ''), NULLIF(phone, ''), NULLIF(UPPER(gstin), ''),
       NULLIF(address, ''), NULLIF(shipping_address, ''), NULLIF(state, '')
  FROM (
    SELECT d.user_id,
           LEFT(TRIM(d.clientName), 150) AS name,
           LEFT(JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.companyName')), 150) AS company_name,
           LEFT(JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.email')), 254) AS email,
           LEFT(JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.phone')), 30) AS phone,
           LEFT(JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.gstNumber')), 15) AS gstin,
           JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.address')) AS address,
           JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.shippingAddress')) AS shipping_address,
           LEFT(JSON_UNQUOTE(JSON_EXTRACT(d.data, '$.client.state')), 80) AS state,
           ROW_NUMBER() OVER (PARTITION BY d.user_id, TRIM(d.clientName) ORDER BY d.created_at DESC) AS rn
      FROM documents d
     WHERE TRIM(d.clientName) <> '' AND JSON_VALID(d.data)
  ) latest
 WHERE rn = 1;

UPDATE documents d
  JOIN customers c ON c.user_id = d.user_id AND c.name = LEFT(TRIM(d.clientName), 150)
   SET d.customer_id = c.id
 WHERE d.customer_id IS NULL AND TRIM(d.clientName) <> '';

-- Fill the product list from line items of saved documents: latest price/HSN/GST rate per name
INSERT IGNORE INTO products (user_id, name, description, hsn_code, price, tax_rate)
SELECT user_id, name, NULLIF(description, ''), NULLIF(hsn_code, ''), price, tax_rate
  FROM (
    SELECT d.user_id,
           LEFT(TRIM(it.name), 200) AS name,
           LEFT(it.description, 500) AS description,
           LEFT(it.hsn_code, 20) AS hsn_code,
           GREATEST(COALESCE(it.price, 0), 0) AS price,
           CASE WHEN it.tax BETWEEN 0 AND 100 THEN it.tax ELSE NULL END AS tax_rate,
           ROW_NUMBER() OVER (PARTITION BY d.user_id, TRIM(it.name) ORDER BY d.created_at DESC) AS rn
      FROM documents d,
           JSON_TABLE(d.data, '$.items[*]' COLUMNS (
             name VARCHAR(255) PATH '$.name' NULL ON ERROR,
             description VARCHAR(1000) PATH '$.description' NULL ON ERROR,
             hsn_code VARCHAR(50) PATH '$.hsnCode' NULL ON ERROR,
             price DECIMAL(15,2) PATH '$.price' NULL ON EMPTY NULL ON ERROR,
             tax DECIMAL(7,2) PATH '$.tax' NULL ON EMPTY NULL ON ERROR
           )) it
     WHERE JSON_VALID(d.data) AND TRIM(COALESCE(it.name, '')) <> ''
  ) latest
 WHERE rn = 1;
