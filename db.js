import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

let pool;

export async function initDB() {
  const host = process.env.DB_HOST || 'localhost';
  const port = parseInt(process.env.DB_PORT || '3306', 10);
  const user = process.env.DB_USER || 'root';
  const password = process.env.DB_PASSWORD || '';
  const database = process.env.DB_NAME || 'invoicex_db';

  console.log(`Connecting to MySQL at ${host}:${port} as ${user}...`);

  // First connect to MySQL without specifying a database to ensure it exists
  try {
    const tempConnection = await mysql.createConnection({
      host,
      port,
      user,
      password,
    });
    await tempConnection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);
    await tempConnection.end();
    console.log(`Database "${database}" verified/created successfully.`);
  } catch (err) {
    console.error('Error ensuring database exists:', err);
    throw err;
  }

  // Initialize pool
  pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  });

  // Check tables
  await createTables();
}

async function createTables() {
  try {
    // 1. Users Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        password VARCHAR(255) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Users table checked/created.');

    // Clean up old sprintx default account if present
    await pool.query('DELETE FROM users WHERE email = ?', ['superadmin@sprintx.com']);

    // Seed default user if not exists
    const [existingUsers] = await pool.query('SELECT id FROM users WHERE email = ?', ['superadmin@invoicex.com']);
    if (existingUsers.length === 0) {
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash('Password@123', salt);
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
        ['Super Admin', 'superadmin@invoicex.com', hashedPassword]
      );
      // Also seed default company profile
      await pool.query(
        'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
        [result.insertId, 'InvoiceX Co', 'superadmin@invoicex.com']
      );
      console.log('Default seed user "superadmin@invoicex.com" with password "Password@123" created successfully.');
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
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Company Profiles table checked/created.');

    // 3. Documents Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS documents (
        id VARCHAR(100) PRIMARY KEY,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        number VARCHAR(100) NOT NULL,
        clientName VARCHAR(255) NOT NULL,
        amount DECIMAL(15, 2) NOT NULL,
        date DATE NOT NULL,
        due_date DATE NULL,
        validity_date DATE NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'Draft',
        payment_terms VARCHAR(100) NULL,
        converted_from VARCHAR(100) NULL,
        gst_enabled TINYINT(1) DEFAULT 0,
        place_of_supply VARCHAR(100) NULL,
        cgst_amount DECIMAL(15, 2) DEFAULT 0.00,
        sgst_amount DECIMAL(15, 2) DEFAULT 0.00,
        igst_amount DECIMAL(15, 2) DEFAULT 0.00,
        data LONGTEXT NULL,
        templateId VARCHAR(100) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Documents table checked/created.');

    // Dynamic schema migrations for existing documents tables
    try {
      const [columns] = await pool.query('SHOW COLUMNS FROM documents');
      const columnNames = columns.map(c => c.Field);
      
      if (!columnNames.includes('due_date')) {
        await pool.query('ALTER TABLE documents ADD COLUMN due_date DATE NULL');
      }
      if (!columnNames.includes('validity_date')) {
        await pool.query('ALTER TABLE documents ADD COLUMN validity_date DATE NULL');
      }
      if (!columnNames.includes('status')) {
        await pool.query('ALTER TABLE documents ADD COLUMN status VARCHAR(50) NOT NULL DEFAULT "Draft"');
      }
      if (!columnNames.includes('payment_terms')) {
        await pool.query('ALTER TABLE documents ADD COLUMN payment_terms VARCHAR(100) NULL');
      }
      if (!columnNames.includes('converted_from')) {
        await pool.query('ALTER TABLE documents ADD COLUMN converted_from VARCHAR(100) NULL');
      }
      if (!columnNames.includes('gst_enabled')) {
        await pool.query('ALTER TABLE documents ADD COLUMN gst_enabled TINYINT(1) DEFAULT 0');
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
      console.log('Documents table schema updates completed successfully.');
    } catch (err) {
      console.error('Error running documents schema migrations:', err);
    }

    // 4. Drafts Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS drafts (
        id VARCHAR(100) PRIMARY KEY,
        user_id INT NOT NULL,
        title VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        date DATE NOT NULL,
        templateId VARCHAR(100) NOT NULL,
        data LONGTEXT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Drafts table checked/created.');

    // 5. Subscription Plans Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        key_name VARCHAR(50) UNIQUE NOT NULL,
        price DECIMAL(10, 2) NOT NULL,
        storage_limit_mb INT NOT NULL DEFAULT 50,
        download_limit INT NOT NULL DEFAULT 10,
        premium_templates TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Subscription plans table checked/created.');

    // Seed default subscription plans
    const [existingPlans] = await pool.query('SELECT id FROM subscription_plans');
    if (existingPlans.length === 0) {
      await pool.query(`
        INSERT INTO subscription_plans (name, key_name, price, storage_limit_mb, download_limit, premium_templates) VALUES
        ('Free Plan', 'free', 0.00, 10, 5, 0),
        ('Basic Plan', 'basic', 299.00, 100, 20, 0),
        ('Pro Plan', 'pro', 799.00, 1024, 100, 1),
        ('Enterprise Plan', 'enterprise', 1999.00, 10240, -1, 1)
      `);
      console.log('Default subscription plans seeded.');
    }

    // 6. User Subscriptions Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS user_subscriptions (
        user_id INT PRIMARY KEY,
        plan_id INT NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        starts_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        ends_at TIMESTAMP NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('User subscriptions table checked/created.');

    // Link existing users to Free Plan
    const [freePlanResult] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = "free"');
    if (freePlanResult.length > 0) {
      const freePlanId = freePlanResult[0].id;
      await pool.query(`
        INSERT INTO user_subscriptions (user_id, plan_id, status)
        SELECT id, ?, 'active' FROM users
        WHERE id NOT IN (SELECT user_id FROM user_subscriptions)
      `, [freePlanId]);
    }

    // 7. Login History Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS login_history (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        ip_address VARCHAR(100) NULL,
        user_agent TEXT NULL,
        logged_in_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Login history table checked/created.');

    // 8. Payments Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS payments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        plan_id INT NOT NULL,
        amount DECIMAL(10, 2) NOT NULL,
        currency VARCHAR(10) DEFAULT 'INR',
        gateway VARCHAR(50) NOT NULL,
        transaction_id VARCHAR(255) NOT NULL,
        status VARCHAR(50) NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (plan_id) REFERENCES subscription_plans(id)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Payments table checked/created.');

    // 9. Templates Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS templates (
        id VARCHAR(100) PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        type VARCHAR(50) NOT NULL,
        tag VARCHAR(50) NULL,
        description TEXT NULL,
        is_premium TINYINT(1) DEFAULT 0,
        bg_gradient VARCHAR(255) NULL,
        border_color VARCHAR(255) NULL,
        preview_image VARCHAR(255) NULL,
        layout_type VARCHAR(100) NULL,
        bg_image LONGTEXT NULL,
        header_banner LONGTEXT NULL,
        footer_banner LONGTEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Templates table checked/created.');

    // Migration for templates columns if table already exists
    try {
      const [columns] = await pool.query('SHOW COLUMNS FROM templates');
      const columnNames = columns.map(c => c.Field);
      if (!columnNames.includes('layout_type')) {
        await pool.query('ALTER TABLE templates ADD COLUMN layout_type VARCHAR(100) NULL');
      }
      if (!columnNames.includes('bg_image')) {
        await pool.query('ALTER TABLE templates ADD COLUMN bg_image LONGTEXT NULL');
      }
      if (!columnNames.includes('header_banner')) {
        await pool.query('ALTER TABLE templates ADD COLUMN header_banner LONGTEXT NULL');
      }
      if (!columnNames.includes('footer_banner')) {
        await pool.query('ALTER TABLE templates ADD COLUMN footer_banner LONGTEXT NULL');
      }
      console.log('Templates table dynamic schema updates completed.');
    } catch (err) {
      console.error('Error running templates table migrations:', err);
    }

    // Seed default templates
    const [existingTemplates] = await pool.query('SELECT id FROM templates');
    if (existingTemplates.length === 0) {
      await pool.query(`
        INSERT INTO templates (id, name, type, tag, description, is_premium, bg_gradient, border_color, layout_type) VALUES
        ('modern-blue', 'Modern Blue', 'Invoice', 'Best Seller', 'Elegant gradient layout with prominent values and blue accents.', 0, 'from-blue-500/20 via-cyan-500/10 to-transparent', 'border-blue-100 hover:border-blue-300', 'modern-blue'),
        ('corporate', 'Corporate', 'Invoice', 'Professional', 'Formal double-border grids designed for corporate billing.', 0, 'from-slate-100 via-slate-200/50 to-transparent', 'border-slate-200 hover:border-slate-400', 'corporate'),
        ('elegant', 'Elegant', 'Invoice', 'Executive', 'Serif fonts and golden headings tailored for consultancy trades.', 0, 'from-amber-500/10 via-yellow-500/5 to-transparent', 'border-amber-100 hover:border-amber-300', 'elegant'),
        ('minimal', 'Minimal', 'Invoice', 'Creative', 'Ultra clean space layout focusing purely on item detail.', 0, 'from-slate-50 to-transparent', 'border-slate-200 hover:border-slate-400', 'minimal'),
        ('gst-invoice', 'GST Invoice', 'Invoice', 'Compliance', 'Dedicated tax row breakdown layout fully GST compliant.', 0, 'from-emerald-500/10 via-teal-500/5 to-transparent', 'border-emerald-100 hover:border-emerald-300', 'gst-invoice'),
        ('premium-invoice', 'Premium Invoice', 'Invoice', 'Modern', 'High contrast visual banner accents for creative design bureaus.', 1, 'from-purple-500/15 via-pink-500/5 to-transparent', 'border-purple-100 hover:border-purple-300', 'premium-invoice'),
        ('prof-quote', 'Professional Quote', 'Quotation', 'Pre-sales', 'Clean pre-sales layout detailing term sheets and estimates.', 0, 'from-indigo-500/15 via-purple-500/5 to-transparent', 'border-indigo-100 hover:border-indigo-300', 'prof-quote'),
        ('business-proposal', 'Business Proposal', 'Quotation', 'Enterprise', 'Thick visual headers designed to win premium business proposals.', 1, 'from-cyan-500/15 via-blue-500/5 to-transparent', 'border-cyan-100 hover:border-cyan-300', 'business-proposal'),
        ('service-quote', 'Service Quote', 'Quotation', 'Hourly Rate', 'Specifically tailored for hourly service grids and agencies.', 0, 'from-teal-500/15 via-emerald-500/5 to-transparent', 'border-teal-100 hover:border-teal-300', 'service-quote'),
        ('gst-quotation', 'GST Quotation', 'Quotation', 'Tax Detail', 'GST-compliant estimate layout showing tax schedules.', 0, 'from-emerald-550/10 to-transparent', 'border-emerald-100 hover:border-emerald-300', 'gst-quotation')
      `);
      console.log('Default templates seeded.');
    }

    // 10. Download Logs Table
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

    // 11. Coupons Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS coupons (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(50) UNIQUE NOT NULL,
        discount_type VARCHAR(20) NOT NULL,
        discount_value DECIMAL(10, 2) NOT NULL,
        expiry_date DATE NULL,
        is_active TINYINT(1) DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Coupons table checked/created.');

    // Seed default coupon
    const [existingCoupons] = await pool.query('SELECT id FROM coupons');
    if (existingCoupons.length === 0) {
      await pool.query(`
        INSERT INTO coupons (code, discount_type, discount_value, expiry_date, is_active) VALUES
        ('PROMO20', 'percent', 20.00, '2028-12-31', 1),
        ('WELCOME100', 'flat', 100.00, '2028-12-31', 1)
      `);
      console.log('Default coupons seeded.');
    }

    // 12. Notifications Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INT AUTO_INCREMENT PRIMARY KEY,
        title VARCHAR(255) NOT NULL,
        message TEXT NOT NULL,
        type VARCHAR(50) DEFAULT 'info',
        is_active TINYINT(1) DEFAULT 1,
        target_plan VARCHAR(50) DEFAULT 'all',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Notifications table checked/created.');

    // Seed default notification/banner
    const [existingNotifications] = await pool.query('SELECT id FROM notifications');
    if (existingNotifications.length === 0) {
      await pool.query(`
        INSERT INTO notifications (title, message, type, is_active, target_plan) VALUES
        ('Upgrade Discount', 'Upgrade to Pro today for 20% off! Use code PROMO20 at checkout.', 'banner', 1, 'all'),
        ('Welcome to InvoiceX', 'Thank you for choosing InvoiceX. Start by creating invoices and customizing templates.', 'info', 1, 'all')
      `);
      console.log('Default notifications seeded.');
    }

    // 13. Support Tickets Table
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

    // 14. Feature Flags Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS feature_flags (
        flag_key VARCHAR(100) PRIMARY KEY,
        flag_name VARCHAR(255) NOT NULL,
        is_enabled TINYINT(1) DEFAULT 1,
        description VARCHAR(255) NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Feature flags table checked/created.');

    // Seed default feature flags
    const [existingFlags] = await pool.query('SELECT flag_key FROM feature_flags');
    if (existingFlags.length === 0) {
      await pool.query(`
        INSERT INTO feature_flags (flag_key, flag_name, is_enabled, description) VALUES
        ('quotations_module', 'Quotations Module', 1, 'Enable Quotations creation and conversion'),
        ('coupon_system', 'Coupon and Discount System', 1, 'Enable promotional coupons during checkout'),
        ('template_customization', 'Advanced Design Customization', 1, 'Enable drag-and-drop template layout designer')
      `);
      console.log('Default feature flags seeded.');
    }

    // 15. Audit Logs Table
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

    // 16. System Settings Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS system_settings (
        settings_key VARCHAR(100) PRIMARY KEY,
        settings_value LONGTEXT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('System settings table checked/created.');

    // 17. Newsletter Subscribers Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        email VARCHAR(255) UNIQUE NOT NULL,
        subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log('Newsletter subscribers table checked/created.');

    // Seed system settings
    const [existingSettings] = await pool.query('SELECT settings_key FROM system_settings');
    if (existingSettings.length === 0) {
      await pool.query(`
        INSERT INTO system_settings (settings_key, settings_value) VALUES
        ('email_sender_name', 'InvoiceX Billing System'),
        ('email_support_address', 'support@invoicex.com'),
        ('maintenance_mode', 'false')
      `);
      console.log('Default system settings seeded.');
    }

    // Dynamic schema migrations for users table (role, status)
    try {
      const [columns] = await pool.query('SHOW COLUMNS FROM users');
      const columnNames = columns.map(c => c.Field);
      
      if (!columnNames.includes('role')) {
        await pool.query('ALTER TABLE users ADD COLUMN role VARCHAR(50) NOT NULL DEFAULT "user"');
        console.log('Added "role" column to users table.');
      }
      if (!columnNames.includes('status')) {
        await pool.query('ALTER TABLE users ADD COLUMN status VARCHAR(50) NOT NULL DEFAULT "active"');
        console.log('Added "status" column to users table.');
      }
    } catch (err) {
      console.error('Error running users schema migrations:', err);
    }

    // Assign seed superadmin to role 'superadmin' and Enterprise plan
    await pool.query('UPDATE users SET role = "superadmin" WHERE email = ?', ['superadmin@invoicex.com']);
    const [enterprisePlanResult] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = "enterprise"');
    if (enterprisePlanResult.length > 0) {
      const entPlanId = enterprisePlanResult[0].id;
      const [superAdminResult] = await pool.query('SELECT id FROM users WHERE email = ?', ['superadmin@invoicex.com']);
      if (superAdminResult.length > 0) {
        const saId = superAdminResult[0].id;
        await pool.query(`
          INSERT INTO user_subscriptions (user_id, plan_id, status)
          VALUES (?, ?, 'active')
          ON DUPLICATE KEY UPDATE plan_id = VALUES(plan_id)
        `, [saId, entPlanId]);
      }
    }

  } catch (err) {
    console.error('Error creating tables:', err);
    throw err;
  }
}

export function getPool() {
  if (!pool) {
    throw new Error('Database pool not initialized. Call initDB first.');
  }
  return pool;
}
