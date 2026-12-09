// Database: PostgreSQL (via node-postgres).
// The app talks to it through a small layer (createPool below) that keeps the calling style the
// rest of the code uses: `const [rows] = await pool.query(sql, [params])` with `?` placeholders.
// That layer also:
//   - turns `?` into $1, $2… (an array value becomes a list for `IN (?)`; an object becomes
//     `"col" = $n, …` for `UPDATE t SET ? WHERE …`), and JS true/false into 1/0 (flags are 0/1)
//   - quotes camelCase names (clientName, templateId…) so PostgreSQL keeps their case
//   - for INSERT/UPDATE/DELETE returns { insertId, affectedRows } (insertId: the new row's id)
//   - returns numbers for NUMERIC/BIGINT and a local-midnight Date for DATE columns
import pg from 'pg';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';

dotenv.config();

pg.types.setTypeParser(20, (v) => parseInt(v, 10));      // BIGINT (COUNT, SUM of integers)
pg.types.setTypeParser(1700, (v) => parseFloat(v));      // NUMERIC (money)
pg.types.setTypeParser(1082, (v) => {                    // DATE -> local midnight
  const [y, m, d] = v.split('-').map(Number);
  return new Date(y, m - 1, d);
});


const CAMEL = /^[a-z][a-z0-9]*[A-Z][A-Za-z0-9]*$/;
const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date) && !Buffer.isBuffer(v);
const toParam = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);
const quoteIdent = (name) => `"${String(name).replace(/"/g, '""')}"`;

// The app's SQL text (`?` placeholders, unquoted camelCase names) -> PostgreSQL text + values
export function toPostgres(sql, params = []) {
  const values = [];
  const list = Array.isArray(params) ? params : [params];
  let out = '';
  let p = 0;
  let i = 0;
  const n = sql.length;
  while (i < n) {
    const ch = sql[i];
    if (ch === "'") { // string literal ('' is an escaped quote)
      let j = i + 1;
      while (j < n && !(sql[j] === "'" && sql[j + 1] !== "'")) j += sql[j] === "'" ? 2 : 1;
      out += sql.slice(i, j + 1); i = j + 1; continue;
    }
    if (ch === '"') { const j = sql.indexOf('"', i + 1); out += sql.slice(i, j + 1); i = j + 1; continue; }
    if (ch === '-' && sql[i + 1] === '-') { const j = sql.indexOf('\n', i); const e = j < 0 ? n : j; out += sql.slice(i, e); i = e; continue; }
    if (ch === '?') {
      const v = list[p++];
      if (Array.isArray(v)) {
        out += v.length ? v.map((x) => { values.push(toParam(x)); return `$${values.length}`; }).join(', ') : 'NULL';
      } else if (isPlainObject(v)) {
        out += Object.entries(v).map(([k, x]) => { values.push(toParam(x)); return `${quoteIdent(k)} = $${values.length}`; }).join(', ');
      } else {
        values.push(toParam(v)); out += `$${values.length}`;
      }
      i++; continue;
    }
    if (/[A-Za-z_]/.test(ch) && !/[A-Za-z0-9_$]/.test(sql[i - 1] || '')) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_]/.test(sql[j])) j++;
      const word = sql.slice(i, j);
      out += CAMEL.test(word) ? quoteIdent(word) : word;
      i = j; continue;
    }
    out += ch; i++;
  }
  return { text: out, values };
}

const INSERT_RE = /^\s*INSERT\s+INTO\s+"?([A-Za-z_][A-Za-z0-9_]*)"?/i;

// Tables whose `id` the database fills in (an INSERT into them reports insertId). Read once per
// pool, at its first INSERT; initDB refreshes it after creating the tables.
async function identityTables(state, client) {
  if (!state.identity) {
    const { rows } = await client.query(
      "SELECT table_name FROM information_schema.columns WHERE table_schema = current_schema() AND column_name = 'id' AND is_identity = 'YES'"
    );
    state.identity = new Set(rows.map((r) => r.table_name));
  }
  return state.identity;
}

async function runQuery(state, client, sql, params) {
  let { text, values } = toPostgres(sql, params);
  const explicitReturning = /\bRETURNING\b/i.test(text);
  const insertTable = (text.match(INSERT_RE) || [])[1];
  if (insertTable && !explicitReturning && (await identityTables(state, client)).has(insertTable)) text += ' RETURNING id';
  const res = await client.query({ text, values });
  if (res.command === 'SELECT' || explicitReturning) {
    const rows = res.rows;
    rows.affectedRows = res.rowCount;
    return [rows, res.fields];
  }
  return [{ affectedRows: res.rowCount || 0, insertId: res.rows?.[0]?.id ?? 0 }, undefined];
}

// A pool with the calling style used across the app (see the top of this file)
export function createPool(config) {
  const tz = process.env.DB_TIMEZONE || 'Asia/Kolkata';
  const raw = new pg.Pool({ max: 15, ...config, options: `-c timezone=${tz}` });
  raw.on('error', (err) => console.error('Idle database connection error:', err.message));
  const state = { identity: null };
  return {
    raw,
    query: (sql, params) => runQuery(state, raw, sql, params),
    refreshIdentity: () => { state.identity = null; },
    async getConnection() {
      const client = await raw.connect();
      return {
        query: (sql, params) => runQuery(state, client, sql, params),
        beginTransaction: () => client.query('BEGIN'),
        commit: () => client.query('COMMIT'),
        rollback: () => client.query('ROLLBACK'),
        release: () => client.release(),
      };
    },
    end: () => raw.end(),
  };
}

export function dbConfig(overrides = {}) {
  const user = process.env.DB_USER;
  const password = process.env.DB_PASSWORD;
  if (!user || password === undefined) throw new Error('DB_USER and DB_PASSWORD must be set in .env');
  return {
    host: process.env.DB_HOST || '127.0.0.1',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    user,
    password,
    database: process.env.DB_NAME || 'invoicex_db',
    ...overrides,
  };
}

// `INSERT INTO table (cols…) VALUES (?…)` for an object of column values: [sql, params]
export function insertSql(table, row) {
  const cols = Object.keys(row);
  return [`INSERT INTO ${table} (${cols.map(quoteIdent).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, cols.map((c) => row[c])];
}

// A unique-key clash (e.g. the same email twice)
export const isDuplicateKey = (err) => err?.code === '23505';

let pool;

export async function initDB() {
  const config = dbConfig();
  console.log(`Connecting to PostgreSQL at ${config.host}:${config.port} as ${config.user}...`);

  // Create the database if it isn't there yet (needs the CREATEDB right; otherwise create it once by hand)
  const admin = new pg.Client({ ...config, database: 'postgres' });
  try {
    await admin.connect();
    const { rowCount } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [config.database]);
    if (!rowCount) {
      await admin.query(`CREATE DATABASE ${quoteIdent(config.database)} ENCODING 'UTF8'`);
      console.log(`Database "${config.database}" created.`);
    }
  } catch (err) {
    console.error('Notice while ensuring the database exists:', err.message);
  } finally {
    await admin.end().catch(() => {});
  }

  pool = createPool(config);
  try {
    await pool.query('SELECT 1');
    console.log(`Connected to PostgreSQL database "${config.database}".`);
  } catch (err) {
    console.error('Error connecting to PostgreSQL:', err.message);
    throw err;
  }

  await createTables();
  pool.refreshIdentity();
}

// Every table, in the order they depend on each other. Flags are SMALLINT 0/1 (as in the MySQL
// version), times are TIMESTAMPTZ(0), money is NUMERIC, and email / names / codes are CITEXT so that
// "A@b.com" and "a@B.com" are the same, as they were in MySQL.
const SCHEMA = [
  'CREATE EXTENSION IF NOT EXISTS citext',
  `CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger AS $$
   BEGIN NEW.updated_at = NOW(); RETURN NEW; END; $$ LANGUAGE plpgsql`,

  `CREATE TABLE IF NOT EXISTS users (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    email CITEXT NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    password_set SMALLINT NOT NULL DEFAULT 1,
    email_verified SMALLINT NOT NULL DEFAULT 0,
    password_changed_at TIMESTAMPTZ(0) NULL,
    trial_used_at TIMESTAMPTZ(0) NULL,
    totp_enabled SMALLINT NOT NULL DEFAULT 0,
    totp_secret VARCHAR(255) NULL,
    totp_pending VARCHAR(255) NULL,
    totp_backup_codes JSONB NULL,
    totp_last_step BIGINT NULL,
    sessions_revoked_at TIMESTAMPTZ(3) NULL,
    announcements_opt_out SMALLINT NOT NULL DEFAULT 0,
    onboarded_at TIMESTAMPTZ(0) NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'user',
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS company_profiles (
    user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name VARCHAR(255),
    "gstNumber" VARCHAR(100),
    state VARCHAR(100),
    address TEXT,
    phone VARCHAR(50),
    email VARCHAR(255),
    website VARCHAR(255),
    "bankDetails" TEXT,
    upi_id VARCHAR(100) NULL,
    logo TEXT NULL,
    signature VARCHAR(255) NULL,
    doc_defaults JSONB NULL,
    invoice_prefix VARCHAR(20) NOT NULL DEFAULT 'INV-',
    quotation_prefix VARCHAR(20) NOT NULL DEFAULT 'QT-',
    next_invoice_number INT NOT NULL DEFAULT 1,
    next_quotation_number INT NOT NULL DEFAULT 1,
    updated_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS subscription_plans (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    key_name VARCHAR(50) NOT NULL UNIQUE,
    price NUMERIC(10, 2) NOT NULL,
    yearly_price NUMERIC(10, 2) NULL,
    storage_limit_mb INT NOT NULL DEFAULT 50,
    download_limit INT NOT NULL DEFAULT 10,
    premium_templates SMALLINT NOT NULL DEFAULT 0,
    tier INT NOT NULL DEFAULT 0,
    rzp_plan_monthly VARCHAR(40) NULL,
    rzp_plan_yearly VARCHAR(40) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS user_subscriptions (
    user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT NOT NULL REFERENCES subscription_plans(id),
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly',
    is_trial SMALLINT NOT NULL DEFAULT 0,
    auto_renew SMALLINT NOT NULL DEFAULT 0,
    rzp_subscription_id VARCHAR(40) NULL,
    starts_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    ends_at TIMESTAMPTZ(0) NULL,
    reminder_sent_for TIMESTAMPTZ(0) NULL,
    expired_notice_for TIMESTAMPTZ(0) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS template_categories (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    slug VARCHAR(100) NOT NULL UNIQUE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS template_versions (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    template_id VARCHAR(100) NOT NULL,
    version VARCHAR(30) NOT NULL,
    html_path VARCHAR(255) NOT NULL,
    css_path VARCHAR(255) NOT NULL,
    js_path VARCHAR(255) NULL,
    manifest_json JSONB NOT NULL,
    changelog TEXT,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_template_version UNIQUE (template_id, version)
  )`,

  `CREATE TABLE IF NOT EXISTS templates (
    id VARCHAR(100) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    tag VARCHAR(50) NULL,
    description TEXT NULL,
    is_premium SMALLINT DEFAULT 0,
    min_plan_tier INT NOT NULL DEFAULT 0,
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
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  // Each customer's saved clients and products/services
  `CREATE TABLE IF NOT EXISTS customers (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name CITEXT NOT NULL,
    company_name VARCHAR(150) NULL,
    email VARCHAR(254) NULL,
    phone VARCHAR(30) NULL,
    gstin VARCHAR(15) NULL,
    address TEXT NULL,
    shipping_address TEXT NULL,
    state VARCHAR(80) NULL,
    notes VARCHAR(500) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_customers_user_name UNIQUE (user_id, name)
  )`,

  `CREATE TABLE IF NOT EXISTS products (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name CITEXT NOT NULL,
    description VARCHAR(500) NULL,
    hsn_code VARCHAR(20) NULL,
    unit VARCHAR(20) NULL,
    price NUMERIC(15, 2) NOT NULL DEFAULT 0,
    tax_rate NUMERIC(5, 2) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_products_user_name UNIQUE (user_id, name)
  )`,

  `CREATE TABLE IF NOT EXISTS documents (
    id VARCHAR(100) NOT NULL,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    number VARCHAR(100) NOT NULL,
    "clientName" VARCHAR(255) NOT NULL,
    customer_id INT NULL REFERENCES customers(id) ON DELETE SET NULL,
    amount NUMERIC(15, 2) NOT NULL,
    amount_paid NUMERIC(15, 2) NOT NULL DEFAULT 0,
    date DATE NOT NULL,
    due_date DATE NULL,
    validity_date DATE NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Draft',
    payment_terms VARCHAR(100) NULL,
    converted_from VARCHAR(100) NULL,
    gst_enabled SMALLINT DEFAULT 0,
    place_of_supply VARCHAR(100) NULL,
    cgst_amount NUMERIC(15, 2) DEFAULT 0.00,
    sgst_amount NUMERIC(15, 2) DEFAULT 0.00,
    igst_amount NUMERIC(15, 2) DEFAULT 0.00,
    data TEXT NULL,
    "templateId" VARCHAR(100) NOT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_documents_customer ON documents (customer_id)',

  // Payments received against invoices
  `CREATE TABLE IF NOT EXISTS document_payments (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL,
    document_id VARCHAR(100) NOT NULL,
    receipt_seq INT NOT NULL,
    amount NUMERIC(15, 2) NOT NULL,
    paid_on DATE NOT NULL,
    method VARCHAR(30) NOT NULL,
    reference VARCHAR(100) NULL,
    note VARCHAR(500) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_document_payments_receipt UNIQUE (user_id, receipt_seq),
    CONSTRAINT fk_document_payments_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
  )`,
  'CREATE INDEX IF NOT EXISTS idx_document_payments_doc ON document_payments (user_id, document_id)',

  `CREATE TABLE IF NOT EXISTS drafts (
    id VARCHAR(100) NOT NULL,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    date DATE NOT NULL,
    "templateId" VARCHAR(100) NOT NULL,
    data TEXT NOT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, id)
  )`,

  // Sharing documents with clients (view links, emails with the PDF)
  `CREATE TABLE IF NOT EXISTS document_shares (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL,
    document_id VARCHAR(100) NOT NULL,
    token CHAR(32) NOT NULL,
    views INT NOT NULL DEFAULT 0,
    last_viewed_at TIMESTAMPTZ(0) NULL,
    revoked_at TIMESTAMPTZ(0) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_document_shares_token UNIQUE (token),
    CONSTRAINT fk_document_shares_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
  )`,
  'CREATE INDEX IF NOT EXISTS idx_document_shares_doc ON document_shares (user_id, document_id)',

  `CREATE TABLE IF NOT EXISTS document_emails (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL,
    document_id VARCHAR(100) NOT NULL,
    recipients VARCHAR(1000) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    delivered SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_document_emails_doc FOREIGN KEY (user_id, document_id) REFERENCES documents(user_id, id) ON DELETE CASCADE
  )`,
  'CREATE INDEX IF NOT EXISTS idx_document_emails_user ON document_emails (user_id, created_at)',

  // Email verification and password reset links (only a hash of each token is stored)
  `CREATE TABLE IF NOT EXISTS auth_tokens (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose VARCHAR(20) NOT NULL,
    token_hash CHAR(64) NOT NULL,
    expires_at TIMESTAMPTZ(0) NOT NULL,
    used_at TIMESTAMPTZ(0) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_auth_tokens_hash UNIQUE (token_hash)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_auth_tokens_user ON auth_tokens (user_id, purpose)',

  `CREATE TABLE IF NOT EXISTS login_history (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ip_address VARCHAR(100) NULL,
    user_agent TEXT NULL,
    method VARCHAR(20) NULL,
    logged_in_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS idx_login_history_user ON login_history (user_id)',

  `CREATE TABLE IF NOT EXISTS payments (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NULL REFERENCES users(id) ON DELETE SET NULL, -- NULL once the account is deleted (the record is kept)
    plan_id INT NOT NULL REFERENCES subscription_plans(id),
    billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly',
    amount NUMERIC(10, 2) NOT NULL,
    currency VARCHAR(10) DEFAULT 'INR',
    gateway VARCHAR(50) NOT NULL,
    transaction_id VARCHAR(255) NOT NULL,
    order_id VARCHAR(100) NULL,
    subscription_id VARCHAR(40) NULL,
    status VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT uq_payments_txn UNIQUE (transaction_id)
  )`,

  // Server-side record of each checkout order
  `CREATE TABLE IF NOT EXISTS payment_orders (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    order_id VARCHAR(100) NOT NULL UNIQUE,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT NOT NULL REFERENCES subscription_plans(id),
    billing_period VARCHAR(10) NOT NULL DEFAULT 'monthly',
    amount_paise INT NOT NULL,
    currency VARCHAR(10) NOT NULL DEFAULT 'INR',
    coupon_code VARCHAR(50) NULL,
    gateway VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'created',
    payment_id VARCHAR(100) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    paid_at TIMESTAMPTZ(0) NULL
  )`,
  'CREATE INDEX IF NOT EXISTS idx_payment_orders_user ON payment_orders (user_id)',

  // Razorpay subscriptions (auto-renewal)
  `CREATE TABLE IF NOT EXISTS rzp_subscriptions (
    id VARCHAR(40) PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan_id INT NOT NULL REFERENCES subscription_plans(id),
    billing_period VARCHAR(10) NOT NULL,
    amount_paise INT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'created',
    gateway VARCHAR(20) NOT NULL DEFAULT 'razorpay',
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS idx_rzp_subs_user ON rzp_subscriptions (user_id)',

  `CREATE TABLE IF NOT EXISTS error_logs (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    fingerprint CHAR(40) NOT NULL,
    source VARCHAR(10) NOT NULL,
    message VARCHAR(500) NOT NULL,
    stack TEXT NULL,
    context VARCHAR(500) NULL,
    user_id INT NULL,
    user_agent VARCHAR(300) NULL,
    count INT NOT NULL DEFAULT 1,
    first_seen TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    last_seen TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMPTZ(0) NULL,
    alerted_at TIMESTAMPTZ(0) NULL,
    CONSTRAINT uq_error_fingerprint UNIQUE (fingerprint)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_error_last_seen ON error_logs (last_seen)',

  `CREATE TABLE IF NOT EXISTS announcements (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    subject VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    button_label VARCHAR(40) NULL,
    button_url VARCHAR(500) NULL,
    audience VARCHAR(10) NOT NULL DEFAULT 'all',
    sent_by INT NULL REFERENCES users(id) ON DELETE SET NULL,
    recipients INT NOT NULL DEFAULT 0,
    sent_count INT NOT NULL DEFAULT 0,
    failed_count INT NOT NULL DEFAULT 0,
    status VARCHAR(10) NOT NULL DEFAULT 'sending',
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    finished_at TIMESTAMPTZ(0) NULL
  )`,

  `CREATE TABLE IF NOT EXISTS subscription_events (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    plan_id INT NULL,
    event VARCHAR(20) NOT NULL,
    billing_period VARCHAR(10) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS idx_sub_events_time ON subscription_events (created_at)',
  'CREATE INDEX IF NOT EXISTS idx_sub_events_user ON subscription_events (user_id)',

  // The GST invoice for every plan payment (kept without the account link after deletion: tax law)
  `CREATE TABLE IF NOT EXISTS subscription_invoices (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    invoice_number VARCHAR(40) NOT NULL UNIQUE,
    fy VARCHAR(7) NOT NULL,
    seq INT NOT NULL,
    user_id INT NULL REFERENCES users(id) ON DELETE SET NULL,
    payment_id INT NULL REFERENCES payments(id) ON DELETE SET NULL,
    transaction_id VARCHAR(255) NOT NULL,
    issued_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    doc_kind VARCHAR(20) NOT NULL DEFAULT 'tax_invoice',
    seller JSONB NOT NULL,
    buyer JSONB NOT NULL,
    plan_name VARCHAR(100) NOT NULL,
    billing_period VARCHAR(10) NOT NULL,
    period_start DATE NULL,
    period_end DATE NULL,
    sac VARCHAR(10) NOT NULL,
    taxable_value NUMERIC(10, 2) NOT NULL,
    cgst NUMERIC(10, 2) NOT NULL DEFAULT 0,
    sgst NUMERIC(10, 2) NOT NULL DEFAULT 0,
    igst NUMERIC(10, 2) NOT NULL DEFAULT 0,
    gst_rate NUMERIC(5, 2) NOT NULL DEFAULT 0,
    total NUMERIC(10, 2) NOT NULL,
    CONSTRAINT uq_sub_invoice_seq UNIQUE (fy, seq),
    CONSTRAINT uq_sub_invoice_txn UNIQUE (transaction_id)
  )`,
  'CREATE INDEX IF NOT EXISTS idx_sub_invoice_user ON subscription_invoices (user_id)',

  `CREATE TABLE IF NOT EXISTS template_assets (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    template_id VARCHAR(100) NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    asset_type VARCHAR(50) NOT NULL,
    file_path VARCHAR(255) NOT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS template_placeholders (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    version_id INT NOT NULL REFERENCES template_versions(id) ON DELETE CASCADE,
    placeholder_key VARCHAR(100) NOT NULL,
    data_type VARCHAR(50) DEFAULT 'string',
    is_required SMALLINT DEFAULT 0
  )`,

  `CREATE TABLE IF NOT EXISTS template_usage (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    template_id VARCHAR(100) NOT NULL REFERENCES templates(id) ON DELETE CASCADE,
    user_id INT NULL,
    action VARCHAR(50) NOT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS download_logs (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    document_id VARCHAR(100) NOT NULL,
    format VARCHAR(50) NOT NULL,
    downloaded_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS idx_download_logs_user ON download_logs (user_id, downloaded_at)',

  `CREATE TABLE IF NOT EXISTS coupons (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    code CITEXT NOT NULL UNIQUE,
    discount_type VARCHAR(20) NOT NULL,
    discount_value NUMERIC(10, 2) NOT NULL,
    expiry_date DATE NULL,
    is_active SMALLINT DEFAULT 1,
    max_uses INT NULL,
    used_count INT NOT NULL DEFAULT 0,
    once_per_user SMALLINT NOT NULL DEFAULT 1,
    allowed_plan_ids VARCHAR(100) NULL,
    redeem_without_purchase SMALLINT NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  // Rewards a promo code carries (copied into user_extras when the code is used)
  `CREATE TABLE IF NOT EXISTS coupon_rewards (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    coupon_id INT NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL,
    amount INT NULL,
    template_id VARCHAR(64) NULL,
    duration_days INT NULL
  )`,

  // Extras given to one customer on top of their plan (admin grants and promo-code rewards)
  `CREATE TABLE IF NOT EXISTS user_extras (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    type VARCHAR(30) NOT NULL,
    amount INT NULL,
    template_id VARCHAR(64) NULL,
    used INT NOT NULL DEFAULT 0,
    expires_at TIMESTAMPTZ(0) NULL,
    source VARCHAR(20) NOT NULL,
    coupon_id INT NULL,
    order_id VARCHAR(64) NULL,
    granted_by INT NULL,
    note VARCHAR(255) NULL,
    revoked_at TIMESTAMPTZ(0) NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,
  'CREATE INDEX IF NOT EXISTS idx_user_extras_user ON user_extras (user_id)',
  'CREATE INDEX IF NOT EXISTS idx_user_extras_order ON user_extras (order_id)',

  `CREATE TABLE IF NOT EXISTS notifications (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) DEFAULT 'info',
    is_active SMALLINT DEFAULT 1,
    target_plan VARCHAR(50) DEFAULT 'all',
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS support_tickets (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    subject VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(50) DEFAULT 'open',
    reply TEXT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS feature_flags (
    flag_key VARCHAR(100) PRIMARY KEY,
    flag_name VARCHAR(255) NOT NULL,
    is_enabled SMALLINT DEFAULT 1,
    description VARCHAR(255) NULL
  )`,

  `CREATE TABLE IF NOT EXISTS audit_logs (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    user_id INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    action VARCHAR(255) NOT NULL,
    details TEXT NULL,
    created_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,

  `CREATE TABLE IF NOT EXISTS system_settings (
    settings_key VARCHAR(100) PRIMARY KEY,
    settings_value TEXT NOT NULL
  )`,

  `CREATE TABLE IF NOT EXISTS newsletter_subscribers (
    id INT GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    email CITEXT NOT NULL UNIQUE,
    subscribed_at TIMESTAMPTZ(0) DEFAULT CURRENT_TIMESTAMP
  )`,
];

// Tables with an updated_at column kept current by a trigger (MySQL's ON UPDATE CURRENT_TIMESTAMP)
const UPDATED_AT_TABLES = ['company_profiles', 'customers', 'products', 'drafts', 'rzp_subscriptions', 'support_tickets'];

const DEFAULT_TEMPLATES = [
  ['modern-blue', 'Modern Blue', 'Invoice', 'Best Seller', 'Elegant gradient layout with prominent values and blue accents.', 0, 'from-blue-500/20 via-cyan-500/10 to-transparent', 'border-blue-100 hover:border-blue-300'],
  ['corporate', 'Corporate', 'Invoice', 'Professional', 'Formal double-border grids designed for corporate billing.', 0, 'from-slate-100 via-slate-200/50 to-transparent', 'border-slate-200 hover:border-slate-400'],
  ['elegant', 'Elegant', 'Invoice', 'Executive', 'Serif fonts and golden headings tailored for consultancy trades.', 0, 'from-amber-500/10 via-yellow-500/5 to-transparent', 'border-amber-100 hover:border-amber-300'],
  ['minimal', 'Minimal', 'Invoice', 'Creative', 'Ultra clean space layout focusing purely on item detail.', 0, 'from-slate-50 to-transparent', 'border-slate-200 hover:border-slate-400'],
  ['gst-invoice', 'GST Invoice', 'Invoice', 'Compliance', 'Dedicated tax row breakdown layout fully GST compliant.', 0, 'from-emerald-500/10 via-teal-500/5 to-transparent', 'border-emerald-100 hover:border-emerald-300'],
  ['premium-invoice', 'Premium Invoice', 'Invoice', 'Modern', 'High contrast visual banner accents for creative design bureaus.', 1, 'from-purple-500/15 via-pink-500/5 to-transparent', 'border-purple-100 hover:border-purple-300'],
  ['cyberpunk-dark', 'Cyberpunk Tech', 'Invoice', 'Dark Mode', 'Futuristic dark theme with glowing cyan accents and pill item tags.', 1, 'from-slate-900 via-cyan-950/40 to-slate-950', 'border-cyan-500/30 hover:border-cyan-400'],
  ['swiss-modern', 'Swiss Modernist', 'Invoice', 'Bauhaus', 'Bold asymmetric grid, high-contrast typography & vibrant coral accents.', 0, 'from-orange-500/15 via-amber-500/5 to-transparent', 'border-orange-200 hover:border-orange-400'],
  ['luxury-gold', 'Royal Emerald & Gold', 'Invoice', 'Luxury Studio', 'Deep emerald banner with champagne gold borders & serif typography.', 1, 'from-emerald-950/20 via-amber-500/10 to-transparent', 'border-emerald-300/40 hover:border-amber-400'],
  ['split-sidebar', 'Creative Split Sidebar', 'Invoice', 'Dual Column', 'Vertical brand sidebar with metadata badges & clean item matrix.', 0, 'from-indigo-500/15 via-blue-500/5 to-transparent', 'border-indigo-100 hover:border-indigo-300'],
  ['glassmorphism', 'Frosted Glass Studio', 'Invoice', 'Glass UI', 'Translucent frosted glass cards, soft ambient gradients & pill tags.', 1, 'from-pink-500/15 via-purple-500/10 to-indigo-500/5', 'border-pink-200/50 hover:border-purple-300'],
  ['retro-kraft', 'Vintage Blueprint', 'Invoice', 'Architectural', 'Architectural grid lines, stamp badge accents & warm parchment feel.', 0, 'from-amber-100/30 via-orange-100/10 to-transparent', 'border-amber-200 hover:border-amber-400'],
  ['prof-quote', 'Professional Quote', 'Quotation', 'Pre-sales', 'Clean pre-sales layout detailing term sheets and estimates.', 0, 'from-indigo-500/15 via-purple-500/5 to-transparent', 'border-indigo-100 hover:border-indigo-300'],
  ['business-proposal', 'Business Proposal', 'Quotation', 'Enterprise', 'Thick visual headers designed to win premium business proposals.', 1, 'from-cyan-500/15 via-blue-500/5 to-transparent', 'border-cyan-100 hover:border-cyan-300'],
  ['service-quote', 'Service Quote', 'Quotation', 'Hourly Rate', 'Specifically tailored for hourly service grids and agencies.', 0, 'from-teal-500/15 via-emerald-500/5 to-transparent', 'border-teal-100 hover:border-teal-300'],
  ['gst-quotation', 'GST Quotation', 'Quotation', 'Tax Detail', 'GST-compliant estimate layout showing tax schedules.', 0, 'from-emerald-550/10 to-transparent', 'border-emerald-100 hover:border-emerald-300'],
];

// The statements that create the tables (also written at the top of every backup)
export function schemaStatements() {
  return [
    ...SCHEMA,
    ...UPDATED_AT_TABLES.flatMap((t) => [
      `DROP TRIGGER IF EXISTS trg_${t}_updated_at ON ${t}`,
      `CREATE TRIGGER trg_${t}_updated_at BEFORE UPDATE ON ${t} FOR EACH ROW EXECUTE FUNCTION set_updated_at()`,
    ]),
  ];
}

async function createTables() {
  try {
    for (const sql of schemaStatements()) await pool.query(sql);
    console.log('Tables checked/created.');

    // Default super admin (keep: superadmin@invoicex.com / Password@123)
    let [[sa]] = await pool.query('SELECT id FROM users WHERE email = ?', ['superadmin@invoicex.com']);
    if (!sa) {
      const hashedPassword = await bcrypt.hash('Password@123', 10);
      [[sa]] = await pool.query(
        'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?) RETURNING id',
        ['Super Admin', 'superadmin@invoicex.com', hashedPassword, 'superadmin']
      );
      console.log('Default seed user "superadmin@invoicex.com" created successfully.');
    }
    await pool.query("UPDATE users SET role = 'superadmin' WHERE id = ?", [sa.id]);
    await pool.query(
      'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?) ON CONFLICT (user_id) DO NOTHING',
      [sa.id, 'InvoiceX Co', 'superadmin@invoicex.com']
    );

    const [[{ n: planCount }]] = await pool.query('SELECT COUNT(*) AS n FROM subscription_plans');
    if (planCount === 0) {
      await pool.query(`
        INSERT INTO subscription_plans (name, key_name, price, storage_limit_mb, download_limit, premium_templates, tier) VALUES
        ('Free Plan', 'free', 0.00, 10, 5, 0, 0),
        ('Basic Plan', 'basic', 299.00, 100, 20, 0, 1),
        ('Pro Plan', 'pro', 799.00, 1024, 100, 1, 2),
        ('Enterprise Plan', 'enterprise', 1999.00, 10240, -1, 1, 3)
        ON CONFLICT (key_name) DO NOTHING`);
      console.log('Default subscription plans seeded.');
    }

    // Every user has a subscription row (Free by default); the super admin is on Enterprise
    await pool.query(`
      INSERT INTO user_subscriptions (user_id, plan_id, status)
      SELECT u.id, sp.id, 'active' FROM users u CROSS JOIN subscription_plans sp
       WHERE sp.key_name = 'free' AND NOT EXISTS (SELECT 1 FROM user_subscriptions us WHERE us.user_id = u.id)
      ON CONFLICT (user_id) DO NOTHING`);
    await pool.query(`
      INSERT INTO user_subscriptions (user_id, plan_id, status)
      SELECT ?, id, 'active' FROM subscription_plans WHERE key_name = 'enterprise'
      ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id`, [sa.id]);

    await pool.query(`
      INSERT INTO template_categories (slug, name, description) VALUES
      ('corporate', 'Corporate', 'Formal business templates for enterprises.'),
      ('modern', 'Modern', 'Clean, high-impact gradient designs.'),
      ('creative', 'Creative & Minimalist', 'Simple layouts focusing on product line items.')
      ON CONFLICT (slug) DO NOTHING`);

    // Built-in designs (existing rows left untouched; premium ones need the Pro tier)
    for (const [id, name, type, tag, description, premium, gradient, border] of DEFAULT_TEMPLATES) {
      await pool.query(
        `INSERT INTO templates (id, name, type, tag, description, is_premium, min_plan_tier, bg_gradient, border_color, layout_type)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [id, name, type, tag, description, premium, premium ? 2 : 0, gradient, border, id]
      );
    }

    const [[{ n: couponCount }]] = await pool.query('SELECT COUNT(*) AS n FROM coupons');
    if (couponCount === 0) {
      await pool.query(`
        INSERT INTO coupons (code, discount_type, discount_value, expiry_date, is_active) VALUES
        ('PROMO20', 'percent', 20.00, '2028-12-31', 1),
        ('WELCOME100', 'flat', 100.00, '2028-12-31', 1)
        ON CONFLICT (code) DO NOTHING`);
    }

    const [[{ n: noteCount }]] = await pool.query('SELECT COUNT(*) AS n FROM notifications');
    if (noteCount === 0) {
      await pool.query(`
        INSERT INTO notifications (title, message, type, is_active, target_plan) VALUES
        ('Upgrade Discount', 'Upgrade to Pro today for 20% off! Use code PROMO20 at checkout.', 'banner', 1, 'all'),
        ('Welcome to InvoiceX', 'Thank you for choosing InvoiceX. Start by creating invoices and customizing templates.', 'info', 1, 'all')`);
    }

    await pool.query(`
      INSERT INTO feature_flags (flag_key, flag_name, is_enabled, description) VALUES
      ('quotations_module', 'Quotations Module', 1, 'Enable Quotations creation and conversion'),
      ('coupon_system', 'Coupon and Discount System', 1, 'Enable promotional coupons during checkout'),
      ('template_customization', 'Advanced Design Customization', 1, 'Enable drag-and-drop template layout designer')
      ON CONFLICT (flag_key) DO NOTHING`);

    // Settings: inserted only if missing, so admin changes are kept
    await pool.query(`
      INSERT INTO system_settings (settings_key, settings_value) VALUES
      ('email_sender_name', 'InvoiceX Billing System'),
      ('email_support_address', 'support@invoicex.com'),
      ('maintenance_mode', 'false'),
      ('legal_business_name', 'RexoneX Private Limited'),
      ('legal_address', ''), ('legal_phone', ''), ('legal_city', ''),
      ('refund_window_days', '7'),
      ('billing_gstin', ''), ('billing_state', ''), ('billing_sac', '997331'),
      ('billing_gst_rate', '18'), ('billing_invoice_prefix', 'IX'), ('trial_days', '14')
      ON CONFLICT (settings_key) DO NOTHING`);

    await verifySchema();
    console.log('All PostgreSQL tables created and initial seeds completed successfully.');
  } catch (err) {
    console.error('Error creating PostgreSQL tables:', err);
    throw err;
  }
}

// Columns added over time: a database made by an older version must have them
async function verifySchema() {
  const required = {
    users: ['password_set', 'email_verified', 'password_changed_at', 'trial_used_at', 'totp_enabled', 'sessions_revoked_at', 'announcements_opt_out', 'onboarded_at'],
    company_profiles: ['logo', 'signature', 'doc_defaults', 'invoice_prefix', 'quotation_prefix', 'next_invoice_number', 'next_quotation_number', 'upi_id'],
    subscription_plans: ['tier', 'yearly_price'],
    templates: ['min_plan_tier'],
    payments: ['order_id', 'subscription_id'],
    coupons: ['max_uses', 'used_count', 'once_per_user', 'allowed_plan_ids', 'redeem_without_purchase'],
    documents: ['customer_id', 'amount_paid'],
    user_subscriptions: ['auto_renew'],
    login_history: ['method'],
  };
  const [cols] = await pool.query(
    'SELECT table_name AS t, column_name AS c FROM information_schema.columns WHERE table_schema = current_schema()'
  );
  const have = new Set(cols.map((r) => `${r.t}.${r.c}`));
  const missing = Object.entries(required).flatMap(([t, cs]) => cs.filter((c) => !have.has(`${t}.${c}`)).map((c) => `${t}.${c}`));
  if (missing.length) {
    throw new Error(`Database schema is out of date. Missing columns: ${missing.join(', ')}. Apply the migrations in migrations/ (newest last).`);
  }
}

export function getPool() {
  if (!pool) {
    throw new Error('Database pool not initialized. Call initDB first.');
  }
  return pool;
}
