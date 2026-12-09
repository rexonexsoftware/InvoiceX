import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

let pool;

export async function initDB() {
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT || '3306', 10);
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  const database = process.env.DB_NAME || 'invoicex_db';

  if (!user || password === undefined) {
    throw new Error('DB_USER and DB_PASSWORD must be set in .env');
  }

  console.log(`Connecting to MySQL at ${host}:${port} as ${user}...`);

  // Ensure target database exists
  try {
    const tempConn = await mysql.createConnection({
      host,
      port,
      user,
      password,
    });
    await tempConn.query(
      `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
    console.log(`MySQL database "${database}" checked/created successfully.`);
    await tempConn.end();
  } catch (err) {
    console.error('Notice while ensuring database exists:', err.message);
  }

  // Initialize MySQL connection pool
  pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 15,
    queueLimit: 0,
    decimalNumbers: true,
  });

  // Test pool connectivity
  try {
    const conn = await pool.getConnection();
    console.log(`Successfully connected to MySQL pool for database "${database}".`);
    conn.release();
  } catch (err) {
    console.error('Error connecting to MySQL pool:', err.message);
    throw err;
  }

  // Create tables & seed data
  await createTables();
}

async function createTables() {
  try {
    // 1. Users Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        password_set TINYINT(1) NOT NULL DEFAULT 1,
        email_verified TINYINT(1) NOT NULL DEFAULT 0,
        password_changed_at DATETIME NULL,
        trial_used_at TIMESTAMP NULL,
        totp_enabled TINYINT(1) NOT NULL DEFAULT 0,
        totp_secret VARCHAR(255) NULL,
        totp_pending VARCHAR(255) NULL,
        totp_backup_codes JSON NULL,
        totp_last_step BIGINT NULL,
        sessions_revoked_at DATETIME(3) NULL,
        announcements_opt_out TINYINT(1) NOT NULL DEFAULT 0,
        onboarded_at TIMESTAMP NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'user',
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Users table checked/created.');

    // Clean up old sprintx default account if present
    await pool.query('DELETE FROM users WHERE email = ?', ['superadmin@sprintx.com']);

    // Seed default superadmin user
    const [existingUsers] = await pool.query('SELECT id FROM users WHERE email = ?', ['superadmin@invoicex.com']);
    let newSuperAdminId = null;
    if (existingUsers.length === 0) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('Password@123', salt);
      const [insertRes] = await pool.query(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
        ['Super Admin', 'superadmin@invoicex.com', hashedPassword, 'superadmin']
      );
      newSuperAdminId = insertRes.insertId;
      console.log('Default seed user "superadmin@invoicex.com" created successfully.');
    } else {
      newSuperAdminId = existingUsers[0].id;
    }

    // 2. Company Profiles Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS company_profiles (
        user_id INT PRIMARY KEY,
        name VARCHAR(255),
        gstNumber VARCHAR(100),
        state VARCHAR(100),
        address TEXT,
        phone VARCHAR(50),
        email VARCHAR(255),
        website VARCHAR(255),
        bankDetails TEXT,
        upi_id VARCHAR(100) NULL,
        logo MEDIUMTEXT NULL,
        signature VARCHAR(255) NULL,
        doc_defaults JSON NULL,
        invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV-',
        quotation_prefix VARCHAR(20) NOT NULL DEFAULT 'QT-',
        next_invoice_number INT NOT NULL DEFAULT 1,
        next_quotation_number INT NOT NULL DEFAULT 1,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Company Profiles table checked/created.');

    if (newSuperAdminId) {
      // Seed default company profile
      await pool.query(
        'INSERT IGNORE INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
        [newSuperAdminId, 'InvoiceX Co', 'superadmin@invoicex.com']
      );
    }

    // 3. Subscription Plans Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        key_name VARCHAR(50) NOT NULL UNIQUE,
        price DECIMAL(10, 2) NOT NULL,
        yearly_price DECIMAL(10, 2) NULL,
        storage_limit_mb INT NOT NULL DEFAULT 50,
        download_limit INT NOT NULL DEFAULT 10,
        premium_templates BOOLEAN NOT NULL DEFAULT FALSE,
        tier INT NOT NULL DEFAULT 0,
        rzp_plan_monthly VARCHAR(40) NULL,
        rzp_plan_yearly VARCHAR(40) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Subscription plans table checked/created.');

    // Seed default subscription plans
    const [existingPlans] = await pool.query('SELECT id FROM subscription_plans');
    if (existingPlans.length === 0) {
      await pool.query(`
        INSERT IGNORE INTO subscription_plans (name, key_name, price, storage_limit_mb, download_limit, premium_templates) VALUES
        ('Free Plan', 'free', 0.00, 10, 5, FALSE),
        ('Basic Plan', 'basic', 299.00, 100, 20, FALSE),
        ('Pro Plan', 'pro', 799.00, 1024, 100, TRUE),
        ('Enterprise Plan', 'enterprise', 1999.00, 10240, -1, TRUE);
      `);
      console.log('Default subscription plans seeded.');
    }

    // 4. User Subscriptions Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_subscriptions (
        user_id INT PRIMARY KEY,
        plan_id INT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly',
        is_trial TINYINT(1) NOT NULL DEFAULT 0,
        auto_renew TINYINT(1) NOT NULL DEFAULT 0,
        rzp_subscription_id VARCHAR(40) NULL,
        starts_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        ends_at TIMESTAMP NULL,
        reminder_sent_for TIMESTAMP NULL,
        expired_notice_for TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('User subscriptions table checked/created.');

    // Link existing users to Free Plan
    const [freePlanResult] = await pool.query("SELECT id FROM subscription_plans WHERE key_name = 'free'");
    if (freePlanResult.length > 0) {
      const freePlanId = freePlanResult[0].id;
      await pool.query(`
        INSERT IGNORE INTO user_subscriptions (user_id, plan_id, status)
        SELECT id, ?, 'active' FROM users
        WHERE id NOT IN (SELECT user_id FROM user_subscriptions)
      `, [freePlanId]);
    }

    // 5. Template Categories Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        slug VARCHAR(100) NOT NULL UNIQUE,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Template Categories table checked/created.');

    const [existingCategories] = await pool.query('SELECT id FROM template_categories');
    if (existingCategories.length === 0) {
      await pool.query(`
        INSERT IGNORE INTO template_categories (slug, name, description) VALUES
        ('corporate', 'Corporate', 'Formal business templates for enterprises.'),
        ('modern', 'Modern', 'Clean, high-impact gradient designs.'),
        ('creative', 'Creative & Minimalist', 'Simple layouts focusing on product line items.');
      `);
      console.log('Default template categories seeded.');
    }

    // 6. Template Versions Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_versions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        template_id VARCHAR(100) NOT NULL,
        version VARCHAR(30) NOT NULL,
        html_path VARCHAR(255) NOT NULL,
        css_path VARCHAR(255) NOT NULL,
        js_path VARCHAR(255) NULL,
        manifest_json JSON NOT NULL,
        changelog TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_template_version (template_id, version)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Template Versions table checked/created.');

    // 7. Templates Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS templates (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        tag VARCHAR(50) NULL,
        description TEXT NULL,
        is_premium BOOLEAN DEFAULT FALSE,
        min_plan_tier INT NOT NULL DEFAULT 0,
        bg_gradient VARCHAR(255) NULL,
        border_color VARCHAR(255) NULL,
        preview_image LONGTEXT NULL,
        layout_type VARCHAR(100) NULL,
        bg_image LONGTEXT NULL,
        header_banner LONGTEXT NULL,
        footer_banner LONGTEXT NULL,
        uuid VARCHAR(36) NULL,
        category_id INT NULL,
        current_version_id INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES template_categories(id) ON DELETE SET NULL,
        FOREIGN KEY (current_version_id) REFERENCES template_versions(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Templates table checked/created.');

    // Seed default templates
    await pool.query(`
      INSERT IGNORE INTO templates (id, name, type, tag, description, is_premium, bg_gradient, border_color, layout_type) VALUES
      ('modern-blue', 'Modern Blue', 'Invoice', 'Best Seller', 'Elegant gradient layout with prominent values and blue accents.', FALSE, 'from-blue-500/20 via-cyan-500/10 to-transparent', 'border-blue-100 hover:border-blue-300', 'modern-blue'),
      ('corporate', 'Corporate', 'Invoice', 'Professional', 'Formal double-border grids designed for corporate billing.', FALSE, 'from-slate-100 via-slate-200/50 to-transparent', 'border-slate-200 hover:border-slate-400', 'corporate'),
      ('elegant', 'Elegant', 'Invoice', 'Executive', 'Serif fonts and golden headings tailored for consultancy trades.', FALSE, 'from-amber-500/10 via-yellow-500/5 to-transparent', 'border-amber-100 hover:border-amber-300', 'elegant'),
      ('minimal', 'Minimal', 'Invoice', 'Creative', 'Ultra clean space layout focusing purely on item detail.', FALSE, 'from-slate-50 to-transparent', 'border-slate-200 hover:border-slate-400', 'minimal'),
      ('gst-invoice', 'GST Invoice', 'Invoice', 'Compliance', 'Dedicated tax row breakdown layout fully GST compliant.', FALSE, 'from-emerald-500/10 via-teal-500/5 to-transparent', 'border-emerald-100 hover:border-emerald-300', 'gst-invoice'),
      ('premium-invoice', 'Premium Invoice', 'Invoice', 'Modern', 'High contrast visual banner accents for creative design bureaus.', TRUE, 'from-purple-500/15 via-pink-500/5 to-transparent', 'border-purple-100 hover:border-purple-300', 'premium-invoice'),
      ('cyberpunk-dark', 'Cyberpunk Tech', 'Invoice', 'Dark Mode', 'Futuristic dark theme with glowing cyan accents and pill item tags.', TRUE, 'from-slate-900 via-cyan-950/40 to-slate-950', 'border-cyan-500/30 hover:border-cyan-400', 'cyberpunk-dark'),
      ('swiss-modern', 'Swiss Modernist', 'Invoice', 'Bauhaus', 'Bold asymmetric grid, high-contrast typography & vibrant coral accents.', FALSE, 'from-orange-500/15 via-amber-500/5 to-transparent', 'border-orange-200 hover:border-orange-400', 'swiss-modern'),
      ('luxury-gold', 'Royal Emerald & Gold', 'Invoice', 'Luxury Studio', 'Deep emerald banner with champagne gold borders & serif typography.', TRUE, 'from-emerald-950/20 via-amber-500/10 to-transparent', 'border-emerald-300/40 hover:border-amber-400', 'luxury-gold'),
      ('split-sidebar', 'Creative Split Sidebar', 'Invoice', 'Dual Column', 'Vertical brand sidebar with metadata badges & clean item matrix.', FALSE, 'from-indigo-500/15 via-blue-500/5 to-transparent', 'border-indigo-100 hover:border-indigo-300', 'split-sidebar'),
      ('glassmorphism', 'Frosted Glass Studio', 'Invoice', 'Glass UI', 'Translucent frosted glass cards, soft ambient gradients & pill tags.', TRUE, 'from-pink-500/15 via-purple-500/10 to-indigo-500/5', 'border-pink-200/50 hover:border-purple-300', 'glassmorphism'),
      ('retro-kraft', 'Vintage Blueprint', 'Invoice', 'Architectural', 'Architectural grid lines, stamp badge accents & warm parchment feel.', FALSE, 'from-amber-100/30 via-orange-100/10 to-transparent', 'border-amber-200 hover:border-amber-400', 'retro-kraft'),
      ('prof-quote', 'Professional Quote', 'Quotation', 'Pre-sales', 'Clean pre-sales layout detailing term sheets and estimates.', FALSE, 'from-indigo-500/15 via-purple-500/5 to-transparent', 'border-indigo-100 hover:border-indigo-300', 'prof-quote'),
      ('business-proposal', 'Business Proposal', 'Quotation', 'Enterprise', 'Thick visual headers designed to win premium business proposals.', TRUE, 'from-cyan-500/15 via-blue-500/5 to-transparent', 'border-cyan-100 hover:border-cyan-300', 'business-proposal'),
      ('service-quote', 'Service Quote', 'Quotation', 'Hourly Rate', 'Specifically tailored for hourly service grids and agencies.', FALSE, 'from-teal-500/15 via-emerald-500/5 to-transparent', 'border-teal-100 hover:border-teal-300', 'service-quote'),
      ('gst-quotation', 'GST Quotation', 'Quotation', 'Tax Detail', 'GST-compliant estimate layout showing tax schedules.', FALSE, 'from-emerald-550/10 to-transparent', 'border-emerald-100 hover:border-emerald-300', 'gst-quotation');
    `);
    console.log('Default templates seeded (existing rows left untouched).');

    // 8. Documents Table
    // Each customer's saved clients and products/services (Step 2 items 5 and 6)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS customers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        name VARCHAR(150) NOT NULL,
        company_name VARCHAR(150) NULL,
        email VARCHAR(254) NULL,
        phone VARCHAR(30) NULL,
        gstin VARCHAR(15) NULL,
        address TEXT NULL,
        shipping_address TEXT NULL,
        state VARCHAR(80) NULL,
        notes VARCHAR(500) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_customers_user_name (user_id, name),
        CONSTRAINT fk_customers_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS products (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        name VARCHAR(200) NOT NULL,
        description VARCHAR(500) NULL,
        hsn_code VARCHAR(20) NULL,
        unit VARCHAR(20) NULL,
        price DECIMAL(15,2) NOT NULL DEFAULT 0,
        tax_rate DECIMAL(5,2) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_products_user_name (user_id, name),
        CONSTRAINT fk_products_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id VARCHAR(100) NOT NULL,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        number VARCHAR(100) NOT NULL,
        clientName VARCHAR(255) NOT NULL,
        customer_id INT NULL,
        amount DECIMAL(15, 2) NOT NULL,
        amount_paid DECIMAL(15, 2) NOT NULL DEFAULT 0,
        date DATE NOT NULL,
        due_date DATE NULL,
        validity_date DATE NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'Draft',
        payment_terms VARCHAR(100) NULL,
        converted_from VARCHAR(100) NULL,
        gst_enabled BOOLEAN DEFAULT FALSE,
        place_of_supply VARCHAR(100) NULL,
        cgst_amount DECIMAL(15, 2) DEFAULT 0.00,
        sgst_amount DECIMAL(15, 2) DEFAULT 0.00,
        igst_amount DECIMAL(15, 2) DEFAULT 0.00,
        data LONGTEXT NULL,
        templateId VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, id),
        INDEX idx_documents_customer (customer_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_documents_customer FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Documents table checked/created.');

    // Payments received against invoices (Step 2 item 7)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS document_payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        document_id VARCHAR(100) NOT NULL,
        receipt_seq INT NOT NULL,
        amount DECIMAL(15,2) NOT NULL,
        paid_on DATE NOT NULL,
        method VARCHAR(30) NOT NULL,
        reference VARCHAR(100) NULL,
        note VARCHAR(500) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_document_payments_receipt (user_id, receipt_seq),
        INDEX idx_document_payments_doc (user_id, document_id),
        CONSTRAINT fk_document_payments_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Dynamic schema migration for documents table if already existed previously
    try {
      const [columns] = await pool.query(
        "SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'documents'"
      );
      const columnNames = columns.map(c => c.COLUMN_NAME || c.column_name);

      if (!columnNames.includes('due_date')) {
        await pool.query('ALTER TABLE documents ADD COLUMN due_date DATE NULL');
      }
      if (!columnNames.includes('validity_date')) {
        await pool.query('ALTER TABLE documents ADD COLUMN validity_date DATE NULL');
      }
      if (!columnNames.includes('status')) {
        await pool.query("ALTER TABLE documents ADD COLUMN status VARCHAR(50) NOT NULL DEFAULT 'Draft'");
      }
      if (!columnNames.includes('payment_terms')) {
        await pool.query('ALTER TABLE documents ADD COLUMN payment_terms VARCHAR(100) NULL');
      }
      if (!columnNames.includes('converted_from')) {
        await pool.query('ALTER TABLE documents ADD COLUMN converted_from VARCHAR(100) NULL');
      }
      if (!columnNames.includes('gst_enabled')) {
        await pool.query('ALTER TABLE documents ADD COLUMN gst_enabled BOOLEAN DEFAULT FALSE');
      }
      if (!columnNames.includes('place_of_supply')) {
        await pool.query('ALTER TABLE documents ADD COLUMN place_of_supply VARCHAR(100) NULL');
      }
      if (!columnNames.includes('cgst_amount')) {
        await pool.query('ALTER TABLE documents ADD COLUMN cgst_amount DECIMAL(15, 2) DEFAULT 0.00');
      }
      if (!columnNames.includes('sgst_amount')) {
        await pool.query('ALTER TABLE documents ADD COLUMN sgst_amount DECIMAL(15, 2) DEFAULT 0.00');
      }
      if (!columnNames.includes('igst_amount')) {
        await pool.query('ALTER TABLE documents ADD COLUMN igst_amount DECIMAL(15, 2) DEFAULT 0.00');
      }
      if (!columnNames.includes('data')) {
        await pool.query('ALTER TABLE documents ADD COLUMN data LONGTEXT NULL');
      }
      console.log('Documents table schema updates verified.');
    } catch (err) {
      console.error('Error running documents schema migrations:', err.message);
    }

    // 9. Drafts Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS drafts (
        id VARCHAR(100) NOT NULL,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        date DATE NOT NULL,
        templateId VARCHAR(100) NOT NULL,
        data LONGTEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Drafts table checked/created.');

    // Sharing documents with clients (view links, emails with the PDF)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS document_shares (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        document_id VARCHAR(100) NOT NULL,
        token CHAR(32) NOT NULL,                -- random, unguessable part of the client's link
        views INT NOT NULL DEFAULT 0,
        last_viewed_at DATETIME NULL,
        revoked_at DATETIME NULL,               -- link turned off by the owner
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_document_shares_token (token),
        INDEX idx_document_shares_doc (user_id, document_id),
        CONSTRAINT fk_document_shares_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS document_emails (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        document_id VARCHAR(100) NOT NULL,
        recipients VARCHAR(1000) NOT NULL,
        subject VARCHAR(255) NOT NULL,
        delivered TINYINT(1) NOT NULL DEFAULT 0, -- 0 when email sending is not configured (development)
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_document_emails_user (user_id, created_at),
        CONSTRAINT fk_document_emails_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);

    // Email verification and password reset links (only a hash of each token is stored)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS auth_tokens (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        purpose VARCHAR(20) NOT NULL,
        token_hash CHAR(64) NOT NULL,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_auth_tokens_hash (token_hash),
        INDEX idx_auth_tokens_user (user_id, purpose),
        CONSTRAINT fk_auth_tokens_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // 10. Login History Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS login_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        ip_address VARCHAR(100) NULL,
        user_agent TEXT NULL,
        method VARCHAR(20) NULL,
        logged_in_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Login history table checked/created.');

    // 11. Payments Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL, -- NULL once the account is deleted (the payment record is kept)
        plan_id INT NOT NULL,
        billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly',
        amount DECIMAL(10, 2) NOT NULL,
        currency VARCHAR(10) DEFAULT 'INR',
        gateway VARCHAR(50) NOT NULL,
        transaction_id VARCHAR(255) NOT NULL,
        order_id VARCHAR(100) NULL,
        subscription_id VARCHAR(40) NULL,
        status VARCHAR(50) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_payments_txn (transaction_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Payments table checked/created.');

    // 11b. Payment Orders Table (server-side record of each checkout order)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payment_orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id VARCHAR(100) NOT NULL UNIQUE,
        user_id INT NOT NULL,
        plan_id INT NOT NULL,
        billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly',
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
    `);
    console.log('Payment orders table checked/created.');

    // 11c. Razorpay subscriptions (auto-renewal) and the GST invoice for every subscription payment
    await pool.query(`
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
    `);
    await pool.query(`
      CREATE TABLE IF NOT EXISTS error_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        fingerprint CHAR(40) NOT NULL,
        source VARCHAR(10) NOT NULL,
        message VARCHAR(500) NOT NULL,
        stack TEXT NULL,
        context VARCHAR(500) NULL,
        user_id INT NULL,
        user_agent VARCHAR(300) NULL,
        count INT NOT NULL DEFAULT 1,
        first_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        resolved_at TIMESTAMP NULL,
        alerted_at TIMESTAMP NULL,
        UNIQUE KEY uq_error_fingerprint (fingerprint),
        KEY idx_error_last_seen (last_seen)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS announcements (
        id INT AUTO_INCREMENT PRIMARY KEY,
        subject VARCHAR(150) NOT NULL,
        message TEXT NOT NULL,
        button_label VARCHAR(40) NULL,
        button_url VARCHAR(500) NULL,
        audience VARCHAR(10) NOT NULL DEFAULT 'all',
        sent_by INT NULL,
        recipients INT NOT NULL DEFAULT 0,
        sent_count INT NOT NULL DEFAULT 0,
        failed_count INT NOT NULL DEFAULT 0,
        status VARCHAR(10) NOT NULL DEFAULT 'sending',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        finished_at TIMESTAMP NULL,
        FOREIGN KEY (sent_by) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS subscription_events (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NULL,
        plan_id INT NULL,
        event VARCHAR(20) NOT NULL,
        billing_period VARCHAR(10) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        KEY idx_sub_events_time (created_at),
        KEY idx_sub_events_user (user_id),
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    await pool.query(`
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
    `);

    // 12. Template Assets Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_assets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        template_id VARCHAR(100) NOT NULL,
        asset_type VARCHAR(50) NOT NULL,
        file_path VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Template Assets table checked/created.');

    // 13. Template Placeholders Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_placeholders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        version_id INT NOT NULL,
        placeholder_key VARCHAR(100) NOT NULL,
        data_type VARCHAR(50) DEFAULT 'string',
        is_required BOOLEAN DEFAULT FALSE,
        FOREIGN KEY (version_id) REFERENCES template_versions(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Template Placeholders table checked/created.');

    // 14. Template Usage Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_usage (
        id INT AUTO_INCREMENT PRIMARY KEY,
        template_id VARCHAR(100) NOT NULL,
        user_id INT NULL,
        action VARCHAR(50) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (template_id) REFERENCES templates(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Template Usage table checked/created.');

    // 15. Download Logs Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS download_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        document_id VARCHAR(100) NOT NULL,
        format VARCHAR(50) NOT NULL,
        downloaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Download logs table checked/created.');

    // 16. Coupons Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(50) NOT NULL UNIQUE,
        discount_type VARCHAR(20) NOT NULL,
        discount_value DECIMAL(10, 2) NOT NULL,
        expiry_date DATE NULL,
        is_active BOOLEAN DEFAULT TRUE,
        max_uses INT NULL,
        used_count INT NOT NULL DEFAULT 0,
        once_per_user BOOLEAN NOT NULL DEFAULT TRUE,
        allowed_plan_ids VARCHAR(100) NULL,
        redeem_without_purchase TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Coupons table checked/created.');

    // Rewards a promo code carries (copied into user_extras when the code is used)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS coupon_rewards (
        id INT AUTO_INCREMENT PRIMARY KEY,
        coupon_id INT NOT NULL,
        type VARCHAR(30) NOT NULL,
        amount INT NULL,
        template_id VARCHAR(64) NULL,
        duration_days INT NULL,
        CONSTRAINT fk_coupon_rewards_coupon FOREIGN KEY (coupon_id) REFERENCES coupons(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    // Extras given to one customer on top of their plan (admin grants and promo-code rewards)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_extras (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        type VARCHAR(30) NOT NULL,
        amount INT NULL,
        template_id VARCHAR(64) NULL,
        used INT NOT NULL DEFAULT 0,
        expires_at DATETIME NULL,
        source VARCHAR(20) NOT NULL,
        coupon_id INT NULL,
        order_id VARCHAR(64) NULL,
        granted_by INT NULL,
        note VARCHAR(255) NULL,
        revoked_at DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_user_extras_user (user_id),
        INDEX idx_user_extras_order (order_id),
        CONSTRAINT fk_user_extras_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Coupon rewards and user extras tables checked/created.');

    const [existingCoupons] = await pool.query('SELECT id FROM coupons');
    if (existingCoupons.length === 0) {
      await pool.query(`
        INSERT IGNORE INTO coupons (code, discount_type, discount_value, expiry_date, is_active) VALUES
        ('PROMO20', 'percent', 20.00, '2028-12-31', TRUE),
        ('WELCOME100', 'flat', 100.00, '2028-12-31', TRUE);
      `);
      console.log('Default coupons seeded.');
    }

    // 17. Notifications Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'info',
        is_active BOOLEAN DEFAULT TRUE,
        target_plan VARCHAR(50) DEFAULT 'all',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Notifications table checked/created.');

    const [existingNotifications] = await pool.query('SELECT id FROM notifications');
    if (existingNotifications.length === 0) {
      await pool.query(`
        INSERT IGNORE INTO notifications (title, message, type, is_active, target_plan) VALUES
        ('Upgrade Discount', 'Upgrade to Pro today for 20% off! Use code PROMO20 at checkout.', 'banner', TRUE, 'all'),
        ('Welcome to InvoiceX', 'Thank you for choosing InvoiceX. Start by creating invoices and customizing templates.', 'info', TRUE, 'all');
      `);
      console.log('Default notifications seeded.');
    }

    // 18. Support Tickets Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS support_tickets (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        subject VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        status VARCHAR(50) DEFAULT 'open',
        reply TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Support tickets table checked/created.');

    // 19. Feature Flags Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS feature_flags (
        flag_key VARCHAR(100) PRIMARY KEY,
        flag_name VARCHAR(255) NOT NULL,
        is_enabled BOOLEAN DEFAULT TRUE,
        description VARCHAR(255) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Feature flags table checked/created.');

    const [existingFlags] = await pool.query('SELECT flag_key FROM feature_flags');
    if (existingFlags.length === 0) {
      await pool.query(`
        INSERT IGNORE INTO feature_flags (flag_key, flag_name, is_enabled, description) VALUES
        ('quotations_module', 'Quotations Module', TRUE, 'Enable Quotations creation and conversion'),
        ('coupon_system', 'Coupon and Discount System', TRUE, 'Enable promotional coupons during checkout'),
        ('template_customization', 'Advanced Design Customization', TRUE, 'Enable drag-and-drop template layout designer');
      `);
      console.log('Default feature flags seeded.');
    }

    // 20. Audit Logs Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        action VARCHAR(255) NOT NULL,
        details TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Audit logs table checked/created.');

    // 21. System Settings Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        settings_key VARCHAR(100) PRIMARY KEY,
        settings_value TEXT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('System settings table checked/created.');

    const [existingSettings] = await pool.query('SELECT settings_key FROM system_settings');
    if (existingSettings.length === 0) {
      await pool.query(`
        INSERT IGNORE INTO system_settings (settings_key, settings_value) VALUES
        ('email_sender_name', 'InvoiceX Billing System'),
        ('email_support_address', 'support@invoicex.com'),
        ('maintenance_mode', 'false'),
        ('legal_business_name', 'RexoneX Private Limited'),
        ('legal_address', ''),
        ('legal_phone', ''),
        ('legal_city', ''),
        ('refund_window_days', '7');
      `);
      console.log('Default system settings seeded.');
    }
    // Settings added later: inserted only if missing, so admin changes are kept
    await pool.query(`
      INSERT IGNORE INTO system_settings (settings_key, settings_value) VALUES
      ('billing_gstin', ''), ('billing_state', ''), ('billing_sac', '997331'),
      ('billing_gst_rate', '18'), ('billing_invoice_prefix', 'IX'), ('trial_days', '14');
    `);

    // 22. Newsletter Subscribers Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) NOT NULL UNIQUE,
        subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Newsletter subscribers table checked/created.');

    // Assign superadmin role & Enterprise plan
    await pool.query("UPDATE users SET role = 'superadmin' WHERE email = ?", ['superadmin@invoicex.com']);
    const [enterprisePlanResult] = await pool.query("SELECT id FROM subscription_plans WHERE key_name = 'enterprise'");
    if (enterprisePlanResult.length > 0) {
      const entPlanId = enterprisePlanResult[0].id;
      const [superAdminResult] = await pool.query("SELECT id FROM users WHERE email = ?", ['superadmin@invoicex.com']);
      if (superAdminResult.length > 0) {
        const saId = superAdminResult[0].id;
        await pool.query(`
          INSERT INTO user_subscriptions (user_id, plan_id, status)
          VALUES (?, ?, 'active')
          ON DUPLICATE KEY UPDATE plan_id = VALUES(plan_id)
        `, [saId, entPlanId]);
      }
    }

    // Existing databases must have the manual migration applied
    await verifySchema();

    // Tier seeds (safe to re-run: only fill rows still at the default 0)
    await pool.query(`
      UPDATE subscription_plans
         SET tier = CASE key_name WHEN 'basic' THEN 1 WHEN 'pro' THEN 2 WHEN 'enterprise' THEN 3 ELSE 0 END
       WHERE tier = 0 AND key_name <> 'free'
    `);
    await pool.query('UPDATE templates SET min_plan_tier = 2 WHERE is_premium = 1 AND min_plan_tier = 0');

    console.log('All MySQL tables created and initial seeds completed successfully.');
  } catch (err) {
    console.error('Error creating MySQL tables:', err);
    throw err;
  }
}

const MIGRATION_FILES = [
  'migrations/2026-12-06_security_payments.sql',
  'migrations/2026-12-06_account_defaults.sql',
  'migrations/2026-12-07_user_extras.sql',
  'migrations/2026-12-08_email_auth_documents.sql',
  'migrations/2026-12-08_document_sharing.sql',
  'migrations/2026-12-08_customers_products.sql',
  'migrations/2026-12-08_payments.sql',
  'migrations/2026-12-08_upi.sql',
  'migrations/2026-12-08_subscription_billing.sql',
  'migrations/2026-12-08_security.sql',
  'migrations/2026-12-08_data_rights.sql',
  'migrations/2026-12-08_subscription_events.sql',
  'migrations/2026-12-08_admin_tools.sql',
  'migrations/2026-12-08_onboarding.sql',
  'migrations/2026-12-08_operations.sql',
];

async function verifySchema() {
  const requiredColumns = [
    ['subscription_plans', 'tier'],
    ['templates', 'min_plan_tier'],
    ['payments', 'order_id'],
    ['coupons', 'max_uses'],
    ['coupons', 'used_count'],
    ['coupons', 'once_per_user'],
    ['payment_orders', 'order_id'],
    ['users', 'password_set'],
    ['company_profiles', 'logo'],
    ['company_profiles', 'signature'],
    ['company_profiles', 'doc_defaults'],
    ['company_profiles', 'invoice_prefix'],
    ['company_profiles', 'quotation_prefix'],
    ['company_profiles', 'next_invoice_number'],
    ['company_profiles', 'next_quotation_number'],
    ['coupons', 'allowed_plan_ids'],
    ['coupons', 'redeem_without_purchase'],
    ['user_extras', 'expires_at'],
    ['coupon_rewards', 'duration_days'],
    ['users', 'email_verified'],
    ['users', 'password_changed_at'],
    ['auth_tokens', 'token_hash'],
    ['document_shares', 'token'],
    ['document_emails', 'recipients'],
    ['customers', 'gstin'],
    ['products', 'hsn_code'],
    ['documents', 'customer_id'],
    ['documents', 'amount_paid'],
    ['document_payments', 'receipt_seq'],
    ['company_profiles', 'upi_id'],
    ['subscription_plans', 'yearly_price'],
    ['user_subscriptions', 'auto_renew'],
    ['users', 'trial_used_at'],
    ['payments', 'subscription_id'],
    ['subscription_events', 'event'],
    ['users', 'announcements_opt_out'],
    ['users', 'onboarded_at'],
    ['error_logs', 'fingerprint'],
    ['announcements', 'audience'],
    ['rzp_subscriptions', 'status'],
    ['subscription_invoices', 'invoice_number'],
    ['users', 'totp_enabled'],
    ['users', 'sessions_revoked_at'],
    ['login_history', 'method'],
  ];
  const requiredIndexes = [
    ['template_versions', 'uq_template_version'],
    ['payments', 'uq_payments_txn'],
  ];

  const [cols] = await pool.query(
    'SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE()'
  );
  const [idx] = await pool.query(
    'SELECT DISTINCT TABLE_NAME AS t, INDEX_NAME AS i FROM INFORMATION_SCHEMA.STATISTICS WHERE TABLE_SCHEMA = DATABASE()'
  );
  const colSet = new Set(cols.map(r => `${r.t}.${r.c}`));
  const idxSet = new Set(idx.map(r => `${r.t}.${r.i}`));

  // Documents and drafts must be keyed per customer (user_id, id)
  const [pk] = await pool.query(
    `SELECT TABLE_NAME AS t FROM INFORMATION_SCHEMA.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND INDEX_NAME = 'PRIMARY' AND COLUMN_NAME = 'user_id'
        AND TABLE_NAME IN ('documents', 'drafts')`
  );
  const pkSet = new Set(pk.map(r => r.t));

  const missing = [
    ...['documents', 'drafts'].filter(t => !pkSet.has(t)).map(t => `primary key ${t}(user_id, id)`),
    ...requiredColumns.filter(([t, c]) => !colSet.has(`${t}.${c}`)).map(([t, c]) => `column ${t}.${c}`),
    ...requiredIndexes.filter(([t, i]) => !idxSet.has(`${t}.${i}`)).map(([t, i]) => `index ${t}.${i}`),
  ];

  if (missing.length > 0) {
    throw new Error(
      `Database schema is out of date. Missing: ${missing.join(', ')}.\n` +
      `Apply the missing migrations (in order) from: ${MIGRATION_FILES.join(', ')}, e.g.:\n  mysql -u <user> -p invoicex_db < <file>`
    );
  }
}

export function getPool() {
  if (!pool) {
    throw new Error('Database pool not initialized. Call initDB first.');
  }
  return pool;
}
