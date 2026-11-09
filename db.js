import pkg from 'pg';
const { Pool, Client } = pkg;
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

let pool;

export async function initDB() {
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT || '5432', 10);
  const user = process.env.DB_USER || 'postgres';
  const password = process.env.DB_PASSWORD || 'postgres';
  const database = process.env.DB_NAME || 'invoicex_db';

  console.log(`Connecting to PostgreSQL at ${host}:${port} as ${user}...`);

  // First connect to default postgres database to ensure target database exists
  try {
    const tempClient = new Client({
      host,
      port,
      user,
      password,
      database: 'postgres',
    });
    await tempClient.connect();
    const dbCheck = await tempClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [database]
    );
    if (dbCheck.rowCount === 0) {
      await tempClient.query(`CREATE DATABASE "${database}"`);
      console.log(`PostgreSQL database "${database}" created successfully.`);
    } else {
      console.log(`PostgreSQL database "${database}" verified.`);
    }
    await tempClient.end();
  } catch (err) {
    console.error('Notice while ensuring database exists:', err.message);
  }

  // Initialize PostgreSQL pool
  pool = new Pool({
    host,
    port,
    user,
    password,
    database,
    max: 15,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 5000,
  });

  // Attach compatibility query wrapper to pool
  const originalPoolQuery = pool.query.bind(pool);
  pool.query = async function (sql, params) {
    let paramIndex = 1;
    let pgSql = typeof sql === 'string' ? sql.replace(/\?/g, () => `$${paramIndex++}`) : sql;

    // Convert MySQL specific keywords if any
    pgSql = pgSql.replace(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;/gi, ';');
    pgSql = pgSql.replace(/ENGINE=InnoDB;/gi, ';');
    pgSql = pgSql.replace(/TINYINT\(1\)/gi, 'BOOLEAN');
    pgSql = pgSql.replace(/LONGTEXT/gi, 'TEXT');

    const res = await originalPoolQuery(pgSql, params);

    const rowsArray = res.rows || [];
    const insertId = (res.rows && res.rows[0] && res.rows[0].id) ? res.rows[0].id : null;
    const affectedRows = res.rowCount || 0;

    rowsArray.insertId = insertId;
    rowsArray.affectedRows = affectedRows;

    const resultHeader = { insertId, affectedRows };
    return [rowsArray, resultHeader];
  };

  // Test pool connectivity
  try {
    const client = await pool.connect();
    console.log(`Successfully connected to PostgreSQL pool for database "${database}".`);
    client.release();
  } catch (err) {
    console.error('Error connecting to PostgreSQL pool:', err.message);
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
        id SERIAL PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(50) NOT NULL DEFAULT 'user',
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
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
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?) RETURNING id',
        ['Super Admin', 'superadmin@invoicex.com', hashedPassword, 'superadmin']
      );
      newSuperAdminId = insertRes[0]?.id || insertRes.insertId;
      console.log('Default seed user "superadmin@invoicex.com" created successfully.');
    } else {
      newSuperAdminId = existingUsers[0].id;
    }

    // 2. Company Profiles Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS company_profiles (
        user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        name VARCHAR(255),
        gstNumber VARCHAR(100),
        state VARCHAR(100),
        address TEXT,
        phone VARCHAR(50),
        email VARCHAR(255),
        website VARCHAR(255),
        bankDetails TEXT,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Company Profiles table checked/created.');

    if (newSuperAdminId) {
      // Seed default company profile
      await pool.query(
        'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?) ON CONFLICT (user_id) DO NOTHING',
        [newSuperAdminId, 'InvoiceX Co', 'superadmin@invoicex.com']
      );
    }

    // 3. Documents Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id VARCHAR(100) PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        number VARCHAR(100) NOT NULL,
        clientName VARCHAR(255) NOT NULL,
        amount NUMERIC(15, 2) NOT NULL,
        date DATE NOT NULL,
        due_date DATE NULL,
        validity_date DATE NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'Draft',
        payment_terms VARCHAR(100) NULL,
        converted_from VARCHAR(100) NULL,
        gst_enabled BOOLEAN DEFAULT FALSE,
        place_of_supply VARCHAR(100) NULL,
        cgst_amount NUMERIC(15, 2) DEFAULT 0.00,
        sgst_amount NUMERIC(15, 2) DEFAULT 0.00,
        igst_amount NUMERIC(15, 2) DEFAULT 0.00,
        data TEXT NULL,
        templateId VARCHAR(100) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Documents table checked/created.');

    // Dynamic schema migration for documents table
    try {
      const [columns] = await pool.query(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'documents'"
      );
      const columnNames = columns.map(c => c.column_name);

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
        await pool.query('ALTER TABLE documents ADD COLUMN cgst_amount NUMERIC(15, 2) DEFAULT 0.00');
      }
      if (!columnNames.includes('sgst_amount')) {
        await pool.query('ALTER TABLE documents ADD COLUMN sgst_amount NUMERIC(15, 2) DEFAULT 0.00');
      }
      if (!columnNames.includes('igst_amount')) {
        await pool.query('ALTER TABLE documents ADD COLUMN igst_amount NUMERIC(15, 2) DEFAULT 0.00');
      }
      if (!columnNames.includes('data')) {
        await pool.query('ALTER TABLE documents ADD COLUMN data TEXT NULL');
      }
      console.log('Documents table schema updates completed.');
    } catch (err) {
      console.error('Error running documents schema migrations:', err.message);
    }

    // 4. Drafts Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS drafts (
        id VARCHAR(100) PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        date DATE NOT NULL,
        templateId VARCHAR(100) NOT NULL,
        data TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Drafts table checked/created.');

    // 5. Subscription Plans Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        key_name VARCHAR(50) UNIQUE NOT NULL,
        price NUMERIC(10, 2) NOT NULL,
        storage_limit_mb INT NOT NULL DEFAULT 50,
        download_limit INT NOT NULL DEFAULT 10,
        premium_templates BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Subscription plans table checked/created.');

    // Seed default subscription plans
    const [existingPlans] = await pool.query('SELECT id FROM subscription_plans');
    if (existingPlans.length === 0) {
      await pool.query(`
        INSERT INTO subscription_plans (name, key_name, price, storage_limit_mb, download_limit, premium_templates) VALUES
        ('Free Plan', 'free', 0.00, 10, 5, FALSE),
        ('Basic Plan', 'basic', 299.00, 100, 20, FALSE),
        ('Pro Plan', 'pro', 799.00, 1024, 100, TRUE),
        ('Enterprise Plan', 'enterprise', 1999.00, 10240, -1, TRUE)
        ON CONFLICT (key_name) DO NOTHING;
      `);
      console.log('Default subscription plans seeded.');
    }

    // 6. User Subscriptions Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_subscriptions (
        user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        plan_id INT NOT NULL REFERENCES subscription_plans(id),
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        starts_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        ends_at TIMESTAMPTZ NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('User subscriptions table checked/created.');

    // Link existing users to Free Plan
    const [freePlanResult] = await pool.query("SELECT id FROM subscription_plans WHERE key_name = 'free'");
    if (freePlanResult.length > 0) {
      const freePlanId = freePlanResult[0].id;
      await pool.query(`
        INSERT INTO user_subscriptions (user_id, plan_id, status)
        SELECT id, ?, 'active' FROM users
        WHERE id NOT IN (SELECT user_id FROM user_subscriptions)
        ON CONFLICT (user_id) DO NOTHING
      `, [freePlanId]);
    }

    // 7. Login History Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS login_history (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        ip_address VARCHAR(100) NULL,
        user_agent TEXT NULL,
        logged_in_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Login history table checked/created.');

    // 8. Payments Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        plan_id INT NOT NULL REFERENCES subscription_plans(id),
        amount NUMERIC(10, 2) NOT NULL,
        currency VARCHAR(10) DEFAULT 'INR',
        gateway VARCHAR(50) NOT NULL,
        transaction_id VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Payments table checked/created.');

    // 9. Template Categories Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_categories (
        id SERIAL PRIMARY KEY,
        slug VARCHAR(100) UNIQUE NOT NULL,
        name VARCHAR(100) NOT NULL,
        description TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Template Categories table checked/created.');

    const [existingCategories] = await pool.query('SELECT id FROM template_categories');
    if (existingCategories.length === 0) {
      await pool.query(`
        INSERT INTO template_categories (slug, name, description) VALUES
        ('corporate', 'Corporate', 'Formal business templates for enterprises.'),
        ('modern', 'Modern', 'Clean, high-impact gradient designs.'),
        ('creative', 'Creative & Minimalist', 'Simple layouts focusing on product line items.')
        ON CONFLICT (slug) DO NOTHING;
      `);
      console.log('Default template categories seeded.');
    }

    // 10. Template Versions Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_versions (
        id SERIAL PRIMARY KEY,
        template_id VARCHAR(100) NOT NULL,
        version VARCHAR(30) NOT NULL,
        html_path VARCHAR(255) NOT NULL,
        css_path VARCHAR(255) NOT NULL,
        js_path VARCHAR(255) NULL,
        manifest_json JSONB NOT NULL,
        changelog TEXT,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Template Versions table checked/created.');

    // 11. Templates Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS templates (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        tag VARCHAR(50) NULL,
        description TEXT NULL,
        is_premium BOOLEAN DEFAULT FALSE,
        bg_gradient VARCHAR(255) NULL,
        border_color VARCHAR(255) NULL,
        preview_image TEXT NULL,
        layout_type VARCHAR(100) NULL,
        bg_image TEXT NULL,
        header_banner TEXT NULL,
        footer_banner TEXT NULL,
        uuid VARCHAR(36) NULL,
        category_id INT NULL REFERENCES template_categories(id) ON DELETE SET NULL,
        current_version_id INT NULL REFERENCES template_versions(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Templates table checked/created.');

    // Seed default templates
    await pool.query(`
      INSERT INTO templates (id, name, type, tag, description, is_premium, bg_gradient, border_color, layout_type) VALUES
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
      ('gst-quotation', 'GST Quotation', 'Quotation', 'Tax Detail', 'GST-compliant estimate layout showing tax schedules.', FALSE, 'from-emerald-550/10 to-transparent', 'border-emerald-100 hover:border-emerald-300', 'gst-quotation')
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        tag = EXCLUDED.tag,
        description = EXCLUDED.description,
        is_premium = EXCLUDED.is_premium,
        bg_gradient = EXCLUDED.bg_gradient,
        border_color = EXCLUDED.border_color,
        layout_type = EXCLUDED.layout_type;
    `);
    console.log('Default templates seeded/updated.');

    // 12. Template Assets Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_assets (
        id SERIAL PRIMARY KEY,
        template_id VARCHAR(100) NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
        asset_type VARCHAR(50) NOT NULL,
        file_path VARCHAR(255) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Template Assets table checked/created.');

    // 13. Template Placeholders Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_placeholders (
        id SERIAL PRIMARY KEY,
        version_id INT NOT NULL REFERENCES template_versions(id) ON DELETE CASCADE,
        placeholder_key VARCHAR(100) NOT NULL,
        data_type VARCHAR(50) DEFAULT 'string',
        is_required BOOLEAN DEFAULT FALSE
      );
    `);
    console.log('Template Placeholders table checked/created.');

    // 14. Template Usage Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS template_usage (
        id SERIAL PRIMARY KEY,
        template_id VARCHAR(100) NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
        user_id INT NULL,
        action VARCHAR(50) NOT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Template Usage table checked/created.');

    // 15. Download Logs Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS download_logs (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        document_id VARCHAR(100) NOT NULL,
        format VARCHAR(50) NOT NULL,
        downloaded_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Download logs table checked/created.');

    // 16. Coupons Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id SERIAL PRIMARY KEY,
        code VARCHAR(50) UNIQUE NOT NULL,
        discount_type VARCHAR(20) NOT NULL,
        discount_value NUMERIC(10, 2) NOT NULL,
        expiry_date DATE NULL,
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Coupons table checked/created.');

    const [existingCoupons] = await pool.query('SELECT id FROM coupons');
    if (existingCoupons.length === 0) {
      await pool.query(`
        INSERT INTO coupons (code, discount_type, discount_value, expiry_date, is_active) VALUES
        ('PROMO20', 'percent', 20.00, '2028-12-31', TRUE),
        ('WELCOME100', 'flat', 100.00, '2028-12-31', TRUE)
        ON CONFLICT (code) DO NOTHING;
      `);
      console.log('Default coupons seeded.');
    }

    // 17. Notifications Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id SERIAL PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'info',
        is_active BOOLEAN DEFAULT TRUE,
        target_plan VARCHAR(50) DEFAULT 'all',
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Notifications table checked/created.');

    const [existingNotifications] = await pool.query('SELECT id FROM notifications');
    if (existingNotifications.length === 0) {
      await pool.query(`
        INSERT INTO notifications (title, message, type, is_active, target_plan) VALUES
        ('Upgrade Discount', 'Upgrade to Pro today for 20% off! Use code PROMO20 at checkout.', 'banner', TRUE, 'all'),
        ('Welcome to InvoiceX', 'Thank you for choosing InvoiceX. Start by creating invoices and customizing templates.', 'info', TRUE, 'all');
      `);
      console.log('Default notifications seeded.');
    }

    // 18. Support Tickets Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS support_tickets (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        subject VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        status VARCHAR(50) DEFAULT 'open',
        reply TEXT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Support tickets table checked/created.');

    // 19. Feature Flags Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS feature_flags (
        flag_key VARCHAR(100) PRIMARY KEY,
        flag_name VARCHAR(255) NOT NULL,
        is_enabled BOOLEAN DEFAULT TRUE,
        description VARCHAR(255) NULL
      );
    `);
    console.log('Feature flags table checked/created.');

    const [existingFlags] = await pool.query('SELECT flag_key FROM feature_flags');
    if (existingFlags.length === 0) {
      await pool.query(`
        INSERT INTO feature_flags (flag_key, flag_name, is_enabled, description) VALUES
        ('quotations_module', 'Quotations Module', TRUE, 'Enable Quotations creation and conversion'),
        ('coupon_system', 'Coupon and Discount System', TRUE, 'Enable promotional coupons during checkout'),
        ('template_customization', 'Advanced Design Customization', TRUE, 'Enable drag-and-drop template layout designer')
        ON CONFLICT (flag_key) DO NOTHING;
      `);
      console.log('Default feature flags seeded.');
    }

    // 20. Audit Logs Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        action VARCHAR(255) NOT NULL,
        details TEXT NULL,
        created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log('Audit logs table checked/created.');

    // 21. System Settings Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        settings_key VARCHAR(100) PRIMARY KEY,
        settings_value TEXT NOT NULL
      );
    `);
    console.log('System settings table checked/created.');

    const [existingSettings] = await pool.query('SELECT settings_key FROM system_settings');
    if (existingSettings.length === 0) {
      await pool.query(`
        INSERT INTO system_settings (settings_key, settings_value) VALUES
        ('email_sender_name', 'InvoiceX Billing System'),
        ('email_support_address', 'support@invoicex.com'),
        ('maintenance_mode', 'false')
        ON CONFLICT (settings_key) DO NOTHING;
      `);
      console.log('Default system settings seeded.');
    }

    // 22. Newsletter Subscribers Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id SERIAL PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        subscribed_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
      );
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
          ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id
        `, [saId, entPlanId]);
      }
    }

  } catch (err) {
    console.error('Error creating PostgreSQL tables:', err);
    throw err;
  }
}

export function getPool() {
  if (!pool) {
    throw new Error('Database pool not initialized. Call initDB first.');
  }
  return pool;
}
