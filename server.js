import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { initDB, getPool, isDuplicateKey, insertSql } from './db.js';
import { initMonitoring, requestContext, errorHandler, recordError, safeUrl } from './monitor.js';
import { runBackup, listBackups, BACKUP_DIR } from './backup.js';
import Razorpay from 'razorpay';
import {
  sendMail, appLink, verifyEmailMail, resetPasswordMail, passwordChangedMail, receiptMail, refundMail,
  ticketReplyMail, newTicketMail, documentMail, noticeMail, escapeHtml, mailEnabled,
} from './mailer.js';

dotenv.config();

const IS_PROD = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 5000;

// ---------- Secrets (no hardcoded fallbacks) ----------
const JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET || JWT_SECRET.length < 16) {
  console.error('FATAL: JWT_SECRET must be set in .env (at least 16 characters).');
  process.exit(1);
}

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || process.env.VITE_GOOGLE_CLIENT_ID;

// ---------- Payments ----------
// PAYMENT_MODE=razorpay (default): real Razorpay API (use rzp_test_ keys for sandbox, rzp_live_ for production)
// PAYMENT_MODE=mock: no gateway at all, for offline local development only. Refused in production.
const PAYMENT_MODE = (process.env.PAYMENT_MODE || 'razorpay').toLowerCase();
if (!['razorpay', 'mock'].includes(PAYMENT_MODE)) {
  console.error(`FATAL: PAYMENT_MODE must be "razorpay" or "mock" (got "${PAYMENT_MODE}").`);
  process.exit(1);
}
if (PAYMENT_MODE === 'mock' && IS_PROD) {
  console.error('FATAL: PAYMENT_MODE=mock is not allowed when NODE_ENV=production.');
  process.exit(1);
}
const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID;
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET;
const RAZORPAY_WEBHOOK_SECRET = process.env.RAZORPAY_WEBHOOK_SECRET;
const razorpayInstance = (RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET)
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;
if (PAYMENT_MODE === 'razorpay' && !razorpayInstance) {
  console.warn('WARNING: RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET missing - plan purchases will be unavailable.');
}

const app = express();

// ---------- CORS: only our own frontend(s) ----------
const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173')
  .split(',').map(o => o.trim()).filter(Boolean);
// Security headers (Step 5, item 19). The content security policy for the built app is set where it is served.
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // Google sign-in and Razorpay checkout use popups
  crossOriginResourcePolicy: { policy: 'same-site' },
  crossOriginEmbedderPolicy: false,
  strictTransportSecurity: IS_PROD ? { maxAge: 31536000, includeSubDomains: true } : false,
}));
app.disable('x-powered-by');

app.use(cors({
  origin(origin, cb) {
    // Same-origin / server-to-server requests (e.g. Razorpay webhooks) carry no Origin header
    if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
    return cb(null, false);
  }
}));

// Errors logged while handling a request are stored with its route and user (Step 5 item 24)
app.use(requestContext);
if (IS_PROD) app.set('trust proxy', 1); // behind nginx: real client IPs, HTTPS detection

// Keep the raw body for webhook signature verification
app.use(express.json({
  limit: '15mb',
  verify: (req, res, buf) => {
    if (req.originalUrl.startsWith('/api/webhooks/')) req.rawBody = buf;
  }
}));
app.use(express.urlencoded({ limit: '15mb', extended: true }));
app.use('/public', express.static('public'));

// Record ids that are numbers: anything else is simply "not found" (PostgreSQL would reject it as the wrong type)
const NUMERIC_ID_ROUTES = /^\/api\/(customers|products|account\/payments|admin\/(coupons|notifications|users|support-tickets|payments|user-extras|newsletter-subscribers|plans))\//;
const isRecordId = (v) => /^\d{1,9}$/.test(String(v));
app.param('id', (req, res, next, id) => (NUMERIC_ID_ROUTES.test(req.path) && !isRecordId(id) ? res.status(404).json({ error: 'Not found.' }) : next()));
app.param('paymentId', (req, res, next, id) => (isRecordId(id) ? next() : res.status(404).json({ error: 'Not found.' })));

// Request logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${safeUrl(req.originalUrl)}`);
  next();
});

// ---------- Simple in-memory rate limiter for auth endpoints ----------
const authAttempts = new Map(); // key -> { count, resetAt }
const AUTH_WINDOW_MS = 15 * 60 * 1000;
const AUTH_MAX_ATTEMPTS = 10;

function clientIp(req) {
  return req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress || 'unknown';
}

function authRateLimit(req, res, next) {
  const key = `${clientIp(req)}|${String(req.body?.email || '').toLowerCase()}|${req.path}`;
  const now = Date.now();
  const entry = authAttempts.get(key);
  if (entry && entry.resetAt > now && entry.count >= AUTH_MAX_ATTEMPTS) {
    const mins = Math.ceil((entry.resetAt - now) / 60000);
    return res.status(429).json({ error: `Too many attempts. Please try again in ${mins} minute(s).` });
  }
  // Count only failed attempts
  res.on('finish', () => {
    if (res.statusCode < 400) {
      authAttempts.delete(key);
      return;
    }
    const cur = authAttempts.get(key);
    if (!cur || cur.resetAt <= Date.now()) {
      authAttempts.set(key, { count: 1, resetAt: Date.now() + AUTH_WINDOW_MS });
    } else {
      cur.count += 1;
    }
  });
  next();
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of authAttempts) if (v.resetAt <= now) authAttempts.delete(k);
}, AUTH_WINDOW_MS).unref();

// Counts every request (not just failures), for endpoints that send email
function makeLimiter({ windowMs, max, key }) {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();
  return (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    const cur = hits.get(k);
    if (cur && cur.resetAt > now) {
      if (cur.count >= max) {
        return res.status(429).json({ error: `Too many requests. Please try again in ${Math.ceil((cur.resetAt - now) / 60000)} minute(s).` });
      }
      cur.count += 1;
    } else {
      hits.set(k, { count: 1, resetAt: now + windowMs });
    }
    next();
  };
}
const emailIpLimit = makeLimiter({ windowMs: 60 * 60 * 1000, max: 20, key: req => `${clientIp(req)}|${req.path}` });

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// UPI ID (VPA): handle@psp, e.g. acmetraders@okhdfcbank or 9876543210@ybl
const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,48}$/;
const PASSWORD_RULE = 'Password must be 8 to 128 characters.';
const validPassword = (p) => typeof p === 'string' && p.length >= 8 && p.length <= 128;

// ---------- Email helpers ----------
async function getSettings(keys) {
  const [rows] = await getPool().query('SELECT settings_key, settings_value FROM system_settings WHERE settings_key IN (?)', [keys]);
  return Object.fromEntries(rows.map(r => [r.settings_key, r.settings_value]));
}

async function mailSettings() {
  const s = await getSettings(['email_sender_name', 'email_support_address']);
  return { ...s, brand: s.email_sender_name || 'InvoiceX' };
}

// Never let an email problem break the request that triggered it
async function deliver(to, mail) {
  try {
    const settings = await mailSettings();
    const built = typeof mail === 'function' ? mail(settings) : mail;
    await sendMail({ to, subject: built.subject, html: built.html, settings, headers: built.headers });
    return true;
  } catch (err) {
    console.error(`Email to ${to} failed:`, err.message);
    return false;
  }
}

const sha256 = (v) => crypto.createHash('sha256').update(v).digest('hex');
const TOKEN_TTL_MIN = { verify_email: 48 * 60, reset_password: 60 };

// Creates a one-time link token; only its hash is stored. Older unused tokens for the same purpose stop working.
async function issueAuthToken(userId, purpose) {
  const raw = crypto.randomBytes(32).toString('hex');
  const pool = getPool();
  await pool.query('UPDATE auth_tokens SET used_at = NOW() WHERE user_id = ? AND purpose = ? AND used_at IS NULL', [userId, purpose]);
  await pool.query(
    `INSERT INTO auth_tokens (user_id, purpose, token_hash, expires_at) VALUES (?, ?, ?, (NOW() + ?::int * INTERVAL '1 minute'))`,
    [userId, purpose, sha256(raw), TOKEN_TTL_MIN[purpose]]
  );
  return raw;
}

// At most one email per minute and five per hour, per account and purpose
async function emailThrottled(userId, purpose) {
  const [[r]] = await getPool().query(
    `SELECT COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 minute') AS lastMin,
            COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour') AS lastHour
       FROM auth_tokens WHERE user_id = ? AND purpose = ?`, [userId, purpose]
  );
  return Number(r.lastMin) > 0 || Number(r.lastHour) >= 5;
}

async function sendVerificationEmail(user) {
  const token = await issueAuthToken(user.id, 'verify_email');
  return deliver(user.email, (st) => verifyEmailMail({ name: user.name, brand: st.brand, url: appLink('verify-email', { token }) }));
}

// Returns the token row if it's valid (unused, not expired, right purpose)
async function findAuthToken(raw, purpose) {
  if (typeof raw !== 'string' || !/^[a-f0-9]{64}$/.test(raw)) return null;
  const [[row]] = await getPool().query(
    `SELECT t.*, u.email, u.name, u.status FROM auth_tokens t JOIN users u ON u.id = t.user_id
      WHERE t.token_hash = ? AND t.purpose = ? AND t.used_at IS NULL AND t.expires_at > NOW()`,
    [sha256(raw), purpose]
  );
  return row || null;
}

function signUserToken(user) {
  // ims: exact start time (ms), so "log out all devices" can end sessions started earlier in the same second
  return jwt.sign({ id: user.id, name: user.name, email: user.email, role: user.role, status: user.status, ims: Date.now() }, JWT_SECRET, { expiresIn: '7d' });
}

function publicUser(u) {
  return { id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, email_verified: !!u.email_verified };
}

// ---------- Two-factor login (authenticator app, RFC 6238) and sessions (Step 5, item 19) ----------
const TOTP_STEP = 30;
const TOTP_DIGITS = 6;
const BACKUP_CODE_COUNT = 10;
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function totpAt(secretB32, step) {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', base32Decode(secretB32)).update(counter).digest();
  const off = h[h.length - 1] & 15;
  const bin = ((h[off] & 127) << 24) | (h[off + 1] << 16) | (h[off + 2] << 8) | h[off + 3];
  return String(bin % 10 ** TOTP_DIGITS).padStart(TOTP_DIGITS, '0');
}
// Accepts the code for now, 30 s before or after (clock drift). Returns the matching step, or null.
function verifyTotp(secretB32, code, lastStep = null) {
  const c = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(c)) return null;
  const now = Math.floor(Date.now() / 1000 / TOTP_STEP);
  for (const step of [now - 1, now, now + 1]) {
    if (lastStep !== null && step <= Number(lastStep)) continue; // a code can be used only once
    const expected = totpAt(secretB32, step);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(c))) return step;
  }
  return null;
}

// Secrets are stored encrypted (AES-256-GCM). Key: TOTP_ENCRYPTION_KEY, or derived from JWT_SECRET.
const TOTP_KEY = crypto.createHash('sha256').update(process.env.TOTP_ENCRYPTION_KEY || `${JWT_SECRET}:totp`).digest();
function sealSecret(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', TOTP_KEY, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1:${iv.toString('base64')}:${c.getAuthTag().toString('base64')}:${enc.toString('base64')}`;
}
function openSecret(sealed) {
  const [v, iv, tag, enc] = String(sealed || '').split(':');
  if (v !== 'v1') return null;
  try {
    const d = crypto.createDecipheriv('aes-256-gcm', TOTP_KEY, Buffer.from(iv, 'base64'));
    d.setAuthTag(Buffer.from(tag, 'base64'));
    return Buffer.concat([d.update(Buffer.from(enc, 'base64')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

const normBackup = (c) => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function newBackupCodes() {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () => {
    const raw = base32Encode(crypto.randomBytes(5)).slice(0, 8); // 8 chars, 40 bits
    return `${raw.slice(0, 4)}-${raw.slice(4)}`;
  });
  return { codes, hashes: codes.map(c => sha256(normBackup(c))) };
}

// Checks an authenticator code or an unused backup code for this user, and uses it up.
// Returns 'totp' | 'backup' | null.
async function consumeSecondFactor(userId, code) {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [[u]] = await conn.query(
      'SELECT totp_enabled, totp_secret, totp_last_step, totp_backup_codes FROM users WHERE id = ? FOR UPDATE', [userId]
    );
    if (!u?.totp_enabled) { await conn.rollback(); return null; }
    const secret = openSecret(u.totp_secret);
    const step = secret ? verifyTotp(secret, code, u.totp_last_step) : null;
    if (step !== null) {
      await conn.query('UPDATE users SET totp_last_step = ? WHERE id = ?', [step, userId]);
      await conn.commit();
      return 'totp';
    }
    const hashes = Array.isArray(u.totp_backup_codes) ? u.totp_backup_codes
      : (u.totp_backup_codes ? JSON.parse(u.totp_backup_codes) : []);
    const h = sha256(normBackup(code));
    if (normBackup(code).length === 8 && hashes.includes(h)) {
      await conn.query('UPDATE users SET totp_backup_codes = ? WHERE id = ?', [JSON.stringify(hashes.filter(x => x !== h)), userId]);
      await conn.commit();
      return 'backup';
    }
    await conn.rollback();
    return null;
  } catch (err) {
    await conn.rollback().catch(() => {});
    throw err;
  } finally {
    conn.release();
  }
}


// Last step of every sign-in: asks for the second factor if it is on, otherwise issues the session.
async function finishLogin(req, res, user, method) {
  if (user.totp_enabled) {
    const ticket = jwt.sign({ id: user.id, purpose: '2fa', method }, JWT_SECRET, { expiresIn: '5m' });
    return res.json({ twoFactorRequired: true, ticket });
  }
  await getPool().query(
    'INSERT INTO login_history (user_id, ip_address, user_agent, method) VALUES (?, ?, ?, ?)',
    [user.id, String(clientIp(req)).slice(0, 100), String(req.headers['user-agent'] || 'unknown').slice(0, 500), method]
  );
  return res.json({ token: signUserToken(user), user: publicUser(user) });
}

function securityAlert(user, subject, heading, paragraphs) {
  deliver(user.email, (st) => noticeMail({
    brand: st.brand, name: user.name, subject, heading,
    paragraphs: [...paragraphs, `If this wasn't you, change your password now and contact ${escapeHtml(st.email_support_address || 'support')}.`],
    button: { label: 'Review my security settings', url: appLink('account', { tab: 'security' }) },
  })).catch(() => {});
}

// Purchases and code redemption need a confirmed email (stops throwaway accounts farming codes)
function requireVerifiedEmail(req, res, next) {
  if (req.user.email_verified || req.user.role === 'superadmin') return next();
  return res.status(403).json({
    code: 'EMAIL_NOT_VERIFIED',
    error: `Please confirm your email address first. We sent a link to ${req.user.email}; you can send it again from your Account page.`,
  });
}

// Middleware to authenticate JWT tokens.
// The token only proves identity; role and status are re-read from the DB on every
// request so deactivation and role changes take effect immediately.
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No authorization token provided' });
  }

  jwt.verify(token, JWT_SECRET, async (err, decoded) => {
    // decoded.purpose is set only on short-lived tickets (e.g. the two-factor step); they are not sessions
    if (err || !decoded?.id || decoded.purpose) {
      // 401 + SESSION_EXPIRED tells the app to sign out and show the login page
      return res.status(401).json({ error: 'Your session has expired. Please log in again.', code: 'SESSION_EXPIRED' });
    }
    try {
      const [rows] = await getPool().query(
        'SELECT id, name, email, role, status, email_verified, password_changed_at, sessions_revoked_at FROM users WHERE id = ?',
        [decoded.id]
      );
      if (rows.length === 0) {
        return res.status(401).json({ error: 'Account no longer exists.', code: 'SESSION_EXPIRED' });
      }
      // Changing or resetting the password signs out sessions started before it
      const changedAt = rows[0].password_changed_at ? Math.floor(new Date(rows[0].password_changed_at).getTime() / 1000) : 0;
      if (changedAt && decoded.iat < changedAt) {
        return res.status(401).json({ error: 'Your password was changed. Please log in again.', code: 'SESSION_EXPIRED' });
      }
      // "Log out all devices" ends sessions started before it
      const revokedAt = rows[0].sessions_revoked_at ? new Date(rows[0].sessions_revoked_at).getTime() : 0;
      if (revokedAt && (Number(decoded.ims) || decoded.iat * 1000) <= revokedAt) {
        return res.status(401).json({ error: 'You were signed out from all devices. Please log in again.', code: 'SESSION_EXPIRED' });
      }
      delete rows[0].password_changed_at;
      delete rows[0].sessions_revoked_at;
      rows[0].email_verified = !!rows[0].email_verified;
      // "View as this user" (support): read-only, short-lived, issued only by the super admin
      if (decoded.viewAs) {
        const [[admin]] = await getPool().query('SELECT id, name, role, status FROM users WHERE id = ?', [decoded.viewAs]);
        if (!admin || admin.role !== 'superadmin' || admin.status !== 'active') {
          return res.status(401).json({ error: 'This support view has ended.', code: 'SESSION_EXPIRED' });
        }
        const allowed = req.method === 'GET' || req.method === 'HEAD' || ['/api/logout', '/api/log'].includes(req.path);
        if (!allowed || req.path === '/api/account/export') {
          return res.status(403).json({ error: 'Read-only support view: changes are not allowed.', code: 'VIEW_ONLY' });
        }
        req.viewAs = { id: admin.id, name: admin.name };
      } else if (rows[0].status !== 'active') {
        return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
      }
      req.user = rows[0]; // { id, name, email, role, status, email_verified }
      next();
    } catch (dbErr) {
      console.error('Auth lookup failed:', dbErr);
      res.status(500).json({ error: 'Internal server error.' });
    }
  });
}

// ---------- Plans & template access ----------
const TIER_BY_KEY = { free: 0, basic: 1, pro: 2, enterprise: 3 };

function planTier(plan) {
  if (plan && plan.tier !== undefined && plan.tier !== null) return Number(plan.tier);
  return TIER_BY_KEY[plan?.key_name] ?? 0;
}

function templateMinTier(template) {
  if (template && template.min_plan_tier !== undefined && template.min_plan_tier !== null) {
    return Number(template.min_plan_tier);
  }
  return template?.is_premium ? 2 : 0;
}

async function getFreePlan(conn = getPool()) {
  const [rows] = await conn.query("SELECT * FROM subscription_plans WHERE key_name = 'free'");
  return rows[0] || null;
}

// Returns the plan the user is actually entitled to right now.
// Paid plans whose ends_at has passed are downgraded to Free here (lazy expiry).
async function getEffectiveSubscription(userId) {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT sp.*, us.status AS subscription_status, us.starts_at, us.ends_at, us.billing_period,
            us.is_trial, us.auto_renew, us.rzp_subscription_id
       FROM user_subscriptions us
       JOIN subscription_plans sp ON us.plan_id = sp.id
      WHERE us.user_id = ?`,
    [userId]
  );
  const freePlan = await getFreePlan(pool);
  const asFree = (extra = {}) => freePlan
    ? { ...freePlan, subscription_status: 'active', starts_at: null, ends_at: null, ...extra }
    : null;

  if (rows.length === 0) return asFree();
  const sub = rows[0];

  // An auto-renewing plan gets a short grace period: the renewal charge can arrive a little late
  const grace = sub.auto_renew ? AUTO_RENEW_GRACE_MS : 0;
  const expired = sub.ends_at && new Date(sub.ends_at).getTime() + grace < Date.now() && sub.key_name !== 'free';
  if (expired && freePlan) {
    await expireSubscription(userId, sub, freePlan);
    return asFree({ expired_plan: sub.name });
  }
  if (sub.subscription_status !== 'active') return asFree();
  return sub;
}


// ---------- Storage limit (Step 5, item 18) ----------
// Counted: saved documents and drafts, the logo and signature, customers, products and
// payment records. The business logo is copied into every document it appears on; copies
// that match the saved logo are not counted again, so it only counts once.
const MB = 1024 * 1024;
const logoCopySql = (alias) => `(CASE WHEN cp.logo IS NULL OR NOT (${alias}.data IS JSON OBJECT) THEN 0
  WHEN (${alias}.data::jsonb #>> '{company,logo}') = cp.logo THEN OCTET_LENGTH(cp.logo) ELSE 0 END)`;

async function storageUsage(userId) {
  const [[r]] = await getPool().query(
    `SELECT
       (SELECT COALESCE(SUM(OCTET_LENGTH(d.data) - ${logoCopySql('d')}), 0)
          FROM documents d LEFT JOIN company_profiles cp ON cp.user_id = d.user_id WHERE d.user_id = ?) AS documents,
       (SELECT COALESCE(SUM(OCTET_LENGTH(d.data) - ${logoCopySql('d')}), 0)
          FROM drafts d LEFT JOIN company_profiles cp ON cp.user_id = d.user_id WHERE d.user_id = ?) AS drafts,
       (SELECT COALESCE(OCTET_LENGTH(logo), 0) + COALESCE(OCTET_LENGTH(signature), 0) FROM company_profiles WHERE user_id = ?) AS branding,
       (SELECT COALESCE(SUM(OCTET_LENGTH(CONCAT_WS('', name, company_name, email, phone, gstin, address, shipping_address, state, notes))), 0)
          FROM customers WHERE user_id = ?) AS customers,
       (SELECT COALESCE(SUM(OCTET_LENGTH(CONCAT_WS('', name, description, hsn_code)) + 16), 0) FROM products WHERE user_id = ?) AS products,
       (SELECT COALESCE(SUM(OCTET_LENGTH(CONCAT_WS('', method, reference, note)) + 32), 0) FROM document_payments WHERE user_id = ?) AS payments`,
    [userId, userId, userId, userId, userId, userId]
  );
  const parts = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, Math.max(0, Number(v) || 0)]));
  return { total: Object.values(parts).reduce((a, b) => a + b, 0), parts };
}

const fmtMb = (bytes) => `${(bytes / MB).toFixed(bytes < 10 * MB ? 2 : 1)} MB`;

// Storage the plan allows, in bytes (null = no limit). Negative limit = unlimited.
async function storageLimit(user) {
  if (user.role === 'superadmin') return { bytes: null, plan: null };
  const plan = await getEffectiveSubscription(user.id);
  const mb = Number(plan?.storage_limit_mb);
  return { bytes: Number.isFinite(mb) && mb >= 0 ? mb * MB : null, plan };
}

// Refuses a save that would grow the account past its plan's storage. Shrinking is always allowed.
// Returns null when fine, otherwise { status, body } to send.
async function checkStorage(user, deltaBytes) {
  if (!(deltaBytes > 0)) return null;
  const { bytes: limit, plan } = await storageLimit(user);
  if (limit === null) return null;
  const { total } = await storageUsage(user.id);
  if (total + deltaBytes <= limit) return null;
  return {
    status: 413,
    body: {
      code: 'STORAGE_FULL',
      used: total, limit,
      error: `Your storage is full: ${fmtMb(total)} of ${fmtMb(limit)} used on the ${plan?.name || 'current plan'}. `
        + 'Delete drafts or documents you no longer need, use a smaller logo, or upgrade for more space.',
    },
  };
}

// Bytes a document/draft adds, not counting a copy of the saved logo
async function storedDocBytes(userId, json) {
  const [[cp]] = await getPool().query('SELECT logo FROM company_profiles WHERE user_id = ?', [userId]);
  let bytes = Buffer.byteLength(json);
  try {
    const logo = JSON.parse(json)?.company?.logo;
    if (cp?.logo && logo === cp.logo) bytes -= Buffer.byteLength(cp.logo);
  } catch { /* not JSON: count it all */ }
  return Math.max(0, bytes);
}
async function existingDocBytes(table, userId, id) {
  const [[row]] = await getPool().query(
    `SELECT OCTET_LENGTH(d.data) - ${logoCopySql('d')} AS bytes
       FROM ${table} d LEFT JOIN company_profiles cp ON cp.user_id = d.user_id WHERE d.user_id = ? AND d.id = ?`,
    [userId, id]
  );
  return Math.max(0, Number(row?.bytes) || 0);
}

// Throws { status, message } if the user's plan does not cover this template.
async function assertTemplateAccess(user, templateId) {
  if (!templateId) {
    throw { status: 400, message: 'templateId is required.' };
  }
  if (user.role === 'superadmin') return;
  const [rows] = await getPool().query('SELECT id, name, is_premium, min_plan_tier FROM templates WHERE id = ?', [templateId]);
  if (rows.length === 0) {
    throw { status: 400, message: 'Unknown template.' };
  }
  const plan = await getEffectiveSubscription(user.id);
  const minTier = templateMinTier(rows[0]);
  if (planTier(plan) >= minTier) return;
  // Extras: this template, or a template level that covers it
  const extras = await getActiveExtras(user.id);
  if (extras.some(e => (e.type === 'template' && e.template_id === templateId)
    || (e.type === 'template_tier' && Number(e.amount) >= minTier))) return;
  throw { status: 403, message: `The "${rows[0].name}" template is not included in your current plan (${plan?.name || "Free"}). Please upgrade to use it.` };
}

// A document's type follows its template, so a converted quotation needs an invoice template.
// Each quotation design has a matching invoice design; if the user's plan doesn't include it,
// fall back to a free invoice template.
// Coded (React) layouts. The app always draws these itself, so an upload must not reuse their ids.
const BUILT_IN_TEMPLATE_IDS = new Set([
  'modern-blue', 'corporate', 'elegant', 'minimal', 'gst-invoice', 'premium-invoice',
  'cyberpunk-dark', 'swiss-modern', 'luxury-gold', 'split-sidebar', 'glassmorphism', 'retro-kraft',
  'prof-quote', 'business-proposal', 'service-quote', 'gst-quotation',
]);

const QUOTE_TO_INVOICE_TEMPLATE = {
  'gst-quotation': 'gst-invoice',
  'crisp-quote': 'aurora-modern',
  'prof-quote': 'corporate',
  'service-quote': 'modern-blue',
  'proposal-elite': 'monarch-premium',
  'business-proposal': 'premium-invoice',
};

async function pickInvoiceTemplateFor(user, quotationTemplateId, gstEnabled) {
  const candidates = [QUOTE_TO_INVOICE_TEMPLATE[quotationTemplateId], gstEnabled ? 'gst-invoice' : 'minimal', 'gst-invoice', 'minimal'].filter(Boolean);
  for (const id of candidates) {
    const [rows] = await getPool().query('SELECT id, type FROM templates WHERE id = ?', [id]);
    if (rows.length === 0 || String(rows[0].type).toLowerCase() !== 'invoice') continue;
    try {
      await assertTemplateAccess(user, id);
      return id;
    } catch { /* not in plan, try the next one */ }
  }
  return 'minimal';
}

// ---------- Extras: things given to one customer on top of their plan ----------
// Types: extra_downloads (a one-time pack, used once the plan's limit is reached),
// template (one template), template_tier (every template up to that plan level),
// plan_days (moves the paid plan's end date later; applied immediately, kept for the record).
const EXTRA_TYPES = ['extra_downloads', 'template', 'template_tier', 'plan_days'];

// Checks one extra (from the admin form or a coupon reward). Returns a clean copy or throws.
async function validateExtraSpec(spec, conn = getPool()) {
  const type = String(spec?.type || '');
  if (!EXTRA_TYPES.includes(type)) throw { status: 400, message: 'Unknown extra type.' };
  const out = { type, amount: null, template_id: null, duration_days: null };
  const intIn = (v, min, max) => {
    const n = Number(v);
    return Number.isInteger(n) && n >= min && n <= max ? n : null;
  };

  if (type === 'extra_downloads') {
    out.amount = intIn(spec.amount, 1, 100000);
    if (out.amount === null) throw { status: 400, message: 'Extra downloads must be a whole number from 1 to 100000.' };
  } else if (type === 'template_tier') {
    out.amount = intIn(spec.amount, 1, 3);
    if (out.amount === null) throw { status: 400, message: 'Template level must be 1 (Basic), 2 (Pro) or 3 (Enterprise).' };
  } else if (type === 'plan_days') {
    out.amount = intIn(spec.amount, 1, 365);
    if (out.amount === null) throw { status: 400, message: 'Extra plan days must be from 1 to 365.' };
  } else if (type === 'template') {
    const id = String(spec.template_id || '');
    const [rows] = await conn.query('SELECT id FROM templates WHERE id = ?', [id]);
    if (rows.length === 0) throw { status: 400, message: 'Choose an existing template.' };
    out.template_id = id;
  }
  if (type !== 'plan_days' && spec.duration_days !== undefined && spec.duration_days !== null && spec.duration_days !== '') {
    out.duration_days = intIn(spec.duration_days, 1, 3650);
    if (out.duration_days === null) throw { status: 400, message: 'Duration must be from 1 to 3650 days (or empty for no end date).' };
  }
  return out;
}

// Active extras: not revoked, not expired, and (for templates) the template still exists
async function getActiveExtras(userId, conn = getPool()) {
  const [rows] = await conn.query(
    `SELECT e.*, t.name AS template_name
       FROM user_extras e
       LEFT JOIN templates t ON t.id = e.template_id
      WHERE e.user_id = ? AND e.revoked_at IS NULL AND e.type <> 'plan_days'
        AND (e.expires_at IS NULL OR e.expires_at > NOW())
        AND (e.type <> 'template' OR t.id IS NOT NULL)
      ORDER BY (e.expires_at IS NULL), e.expires_at, e.id`,
    [userId]
  );
  return rows;
}

// What the extras add up to (sent to the app so locked/unlocked states match the server)
function summarizeExtras(rows) {
  const packs = rows.filter(r => r.type === 'extra_downloads');
  return {
    template_ids: rows.filter(r => r.type === 'template').map(r => r.template_id),
    tier: rows.filter(r => r.type === 'template_tier').reduce((m, r) => Math.max(m, Number(r.amount) || 0), 0),
    downloads_remaining: packs.reduce((s, r) => s + Math.max(0, Number(r.amount) - Number(r.used)), 0),
    items: rows.map(r => ({
      id: r.id, type: r.type, amount: r.amount, used: r.used, template_id: r.template_id,
      template_name: r.template_name || null, expires_at: r.expires_at, source: r.source, note: r.note,
    })),
  };
}

// Gives extras to a customer inside an open transaction (conn).
// meta: { source: 'admin' | 'coupon' | 'gift', coupon_id, order_id, granted_by, note }
async function grantExtras(conn, userId, specs, meta) {
  const given = [];
  for (const spec of specs) {
    if (spec.type === 'plan_days') {
      // Only a running paid plan can be extended
      const [r] = await conn.query(
        `UPDATE user_subscriptions us SET ends_at = (us.ends_at + ?::int * INTERVAL '1 day')
           FROM subscription_plans sp
          WHERE sp.id = us.plan_id AND us.user_id = ? AND sp.key_name <> 'free' AND us.ends_at IS NOT NULL AND us.ends_at > NOW()`,
        [spec.amount, userId]
      );
      if (r.affectedRows === 0) {
        if (meta.source === 'admin') throw { status: 400, message: 'Extra plan days need a running paid plan with an end date.' };
        continue; // nothing to extend: skip quietly for codes
      }
    }
    const expiresSql = spec.duration_days ? `(NOW() + ?::int * INTERVAL '1 day')` : 'NULL';
    const params = [userId, spec.type, spec.amount, spec.template_id];
    if (spec.duration_days) params.push(spec.duration_days);
    params.push(meta.source, meta.coupon_id || null, meta.order_id || null, meta.granted_by || null, meta.note || null);
    await conn.query(
      `INSERT INTO user_extras (user_id, type, amount, template_id, expires_at, source, coupon_id, order_id, granted_by, note)
       VALUES (?, ?, ?, ?, ${expiresSql}, ?, ?, ?, ?, ?)`,
      params
    );
    given.push(spec);
  }
  return given;
}

// Takes one download from the customer's extra-download packs (soonest-expiring first).
// Returns true if a download was available.
async function useExtraDownload(userId) {
  const pool = getPool();
  const packs = (await getActiveExtras(userId)).filter(r => r.type === 'extra_downloads' && r.used < r.amount);
  for (const p of packs) {
    const [r] = await pool.query('UPDATE user_extras SET used = used + 1 WHERE id = ? AND used < amount', [p.id]);
    if (r.affectedRows === 1) return true;
  }
  return false;
}

function sendAccessError(res, err) {
  if (err && err.status) return res.status(err.status).json({ error: err.message, code: 'PLAN_UPGRADE_REQUIRED' });
  console.error('Access check failed:', err);
  return res.status(500).json({ error: 'Internal server error.' });
}

// Indian GST and Document calculations engine
export function calculateDocument(doc) {
  const { company, client, details, items } = doc;
  const gstEnabled = !!details.gstEnabled;
  const docType = details.docType || 'invoice';
  
  const shippingCharge = Number(details.shippingCharge) || 0;
  const otherCharge = Number(details.otherCharge) || 0;
  const cessRate = Number(details.cessRate) || 0;
  const paidAmount = Number(details.paidAmount) || 0;

  let subtotal = 0;
  let totalDiscount = 0;
  let totalTax = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  // Process items
  const processedItems = (items || []).map((item) => {
    const qty = Number(item.quantity) || 0;
    const rate = Number(item.price) || 0;
    const itemDiscount = Number(item.discount) || 0;
    const itemSubtotal = qty * rate;
    const taxableAmount = Math.max(0, itemSubtotal - itemDiscount);
    
    let taxRate = 0;
    let taxAmount = 0;
    let cgst = 0;
    let sgst = 0;
    let igst = 0;

    if (gstEnabled) {
      taxRate = Number(item.tax) || Number(details.taxPercentage) || 0;
      taxAmount = taxableAmount * (taxRate / 100);

      const sellerState = (company.state || '').trim().toLowerCase();
      const placeOfSupply = (details.placeOfSupply || client.state || '').trim().toLowerCase();

      const getCode = (stateStr) => {
        const match = stateStr.match(/^(\d+)/);
        return match ? match[1] : stateStr;
      };

      const sellerCode = getCode(sellerState);
      const supplyCode = getCode(placeOfSupply);

      if (sellerCode && supplyCode && sellerCode === supplyCode) {
        cgst = taxAmount / 2;
        sgst = taxAmount / 2;
      } else {
        igst = taxAmount;
      }
    }

    const totalAmount = taxableAmount + taxAmount;

    subtotal += itemSubtotal;
    totalDiscount += itemDiscount;
    totalTax += taxAmount;
    cgstAmount += cgst;
    sgstAmount += sgst;
    igstAmount += igst;

    return {
      ...item,
      quantity: qty,
      price: rate,
      discount: itemDiscount,
      taxableAmount: Math.round(taxableAmount * 100) / 100,
      tax: taxRate,
      taxAmount: Math.round(taxAmount * 100) / 100,
      cgst: Math.round(cgst * 100) / 100,
      sgst: Math.round(sgst * 100) / 100,
      igst: Math.round(igst * 100) / 100,
      amount: Math.round(totalAmount * 100) / 100
    };
  });

  const docDiscountRate = Number(details.discount) || 0;
  const docDiscountAmount = subtotal * (docDiscountRate / 100);
  const finalDiscount = totalDiscount + docDiscountAmount;

  const totalTaxable = Math.max(0, subtotal - finalDiscount);
  
  let finalCgst = cgstAmount;
  let finalSgst = sgstAmount;
  let finalIgst = igstAmount;
  
  if (docDiscountAmount > 0 && subtotal > 0) {
    const ratio = totalTaxable / (subtotal - totalDiscount);
    finalCgst *= ratio;
    finalSgst *= ratio;
    finalIgst *= ratio;
  }
  
  const finalTax = finalCgst + finalSgst + finalIgst;
  const cessAmount = totalTaxable * (cessRate / 100);

  const rawGrandTotal = totalTaxable + finalTax + cessAmount + shippingCharge + otherCharge;
  const grandTotal = Math.round(rawGrandTotal);
  const roundingAdjustment = Math.round((grandTotal - rawGrandTotal) * 100) / 100;
  const balanceDue = grandTotal - paidAmount;

  return {
    items: processedItems,
    totals: {
      subtotal: Math.round(subtotal * 100) / 100,
      discountAmount: Math.round(finalDiscount * 100) / 100,
      taxableAmount: Math.round(totalTaxable * 100) / 100,
      cgstAmount: Math.round(finalCgst * 100) / 100,
      sgstAmount: Math.round(finalSgst * 100) / 100,
      igstAmount: Math.round(finalIgst * 100) / 100,
      taxAmount: Math.round(finalTax * 100) / 100,
      cessAmount: Math.round(cessAmount * 100) / 100,
      shippingCharge,
      otherCharge,
      cessRate,
      grandTotal,
      roundingAdjustment,
      paidAmount,
      balanceDue
    }
  };
}

// Calculations API Route
app.post('/api/calculate', (req, res) => {
  try {
    const doc = req.body;
    if (!doc || !doc.company || !doc.client || !doc.details) {
      return res.status(400).json({ error: 'Invalid calculation payload.' });
    }
    const result = calculateDocument(doc);
    res.json(result);
  } catch (err) {
    console.error('Calculation API error:', err);
    res.status(500).json({ error: 'Failed to calculate document totals.' });
  }
});

// Health Check API
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', message: 'InvoiceX backend is running and healthy.' });
});

// User Registration API
app.post('/api/register', authRateLimit, async (req, res) => {
  const { name } = req.body;
  const email = String(req.body.email || '').trim();
  const password = req.body.password;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }
  if (!EMAIL_RE.test(email) || email.length > 255) {
    return res.status(400).json({ error: 'Please enter a valid email address.' });
  }
  if (!validPassword(password)) {
    return res.status(400).json({ error: PASSWORD_RULE });
  }

  const pool = getPool();

  try {
    // Check if user already exists
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'User with this email already exists.' });
    }

    // Hash password
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password) VALUES (?, ?, ?)',
      [name || email.split('@')[0], email, hashedPassword]
    );

    const userId = result.insertId;

    // Create a default company profile slot
    await pool.query(
      'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
      [userId, name || email.split('@')[0], email]
    );

    // Link user to Free Plan subscription
    const [freePlans] = await pool.query("SELECT id FROM subscription_plans WHERE key_name = 'free'");
    if (freePlans.length > 0) {
      await pool.query(
        'INSERT INTO user_subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
        [userId, freePlans[0].id, 'active']
      );
    }

    // Log registration login history
    const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown';
    const ua = req.headers['user-agent'] || 'unknown';
    await pool.query(
      'INSERT INTO login_history (user_id, ip_address, user_agent) VALUES (?, ?, ?)',
      [userId, ip, ua]
    );

    const newUser = { id: userId, name: name || email.split('@')[0], email, role: 'user', status: 'active', email_verified: 0 };
    await sendVerificationEmail(newUser);

    res.status(201).json({ token: signUserToken(newUser), user: publicUser(newUser) });
  } catch (err) {
    console.error('Error during registration:', err);
    res.status(500).json({ error: 'Internal server error during registration.' });
  }
});

// User Login API
app.post('/api/login', authRateLimit, async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const pool = getPool();

  try {
    // Find user
    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    if (users.length === 0) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    const user = users[0];

    // Check password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(400).json({ error: 'Invalid email or password.' });
    }

    // Verify account status
    if (user.status !== 'active') {
      return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
    }

    // Second factor (if on), sign-in history, session
    await finishLogin(req, res, user, 'password');
  } catch (err) {
    console.error('Error during login:', err);
    res.status(500).json({ error: 'Internal server error during login.' });
  }
});

// Google Login/Signup Unified API
app.post('/api/login-google', authRateLimit, async (req, res) => {
  const { credential } = req.body;
  
  if (!credential) {
    return res.status(400).json({ error: 'Google credential token is required.' });
  }

  const pool = getPool();

  try {
    // Verify the Google ID token with Google (signature, audience, expiry)
    const decoded = await verifyGoogleIdToken(credential);
    if (!decoded) {
      return res.status(401).json({ error: 'Invalid or expired Google credential.' });
    }

    const email = decoded.email;
    const name = decoded.name || email.split('@')[0];

    // Check if user already exists
    let [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email]);
    let user;

    if (users.length === 0) {
      // Auto-register google user with an unguessable random password
      // (they sign in through Google; email/password login stays unusable until they reset it)
      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), salt);

      // Google has already confirmed this email address
      const [result] = await pool.query(
        'INSERT INTO users (name, email, password, password_set, email_verified) VALUES (?, ?, ?, 0, 1)',
        [name, email, hashedPassword]
      );

      const userId = result.insertId;

      // Auto-create company profile
      await pool.query(
        'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
        [userId, name, email]
      );

      // Link user to Free Plan subscription
      const [freePlans] = await pool.query("SELECT id FROM subscription_plans WHERE key_name = 'free'");
      if (freePlans.length > 0) {
        await pool.query(
          'INSERT INTO user_subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
          [userId, freePlans[0].id, 'active']
        );
      }

      user = { id: userId, name, email, role: 'user', status: 'active', email_verified: 1 };
      console.log(`Google user "${email}" auto-registered successfully.`);
    } else {
      const dbUser = users[0];
      if (dbUser.status !== 'active') {
        return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
      }
      if (!dbUser.email_verified) {
        // Google proves this person owns the email. The unconfirmed account's password may have been
        // set by someone else who signed up with this address, so it is cleared and their sessions end.
        const junk = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), await bcrypt.genSalt(10));
        await pool.query(
          `UPDATE users SET email_verified = 1, password = ?, password_set = 0, password_changed_at = (NOW() - INTERVAL '1 second') WHERE id = ?`,
          [junk, dbUser.id]
        );
        dbUser.email_verified = 1;
      }
      user = dbUser;
    }

    await finishLogin(req, res, user, 'google');
  } catch (err) {
    console.error('Google login error:', err);
    res.status(500).json({ error: 'Internal server error during Google Sign In.' });
  }
});

// Second step of sign-in when two-factor login is on
app.post('/api/login/2fa', authRateLimit, async (req, res) => {
  const { ticket, code } = req.body || {};
  let decoded;
  try {
    decoded = jwt.verify(String(ticket || ''), JWT_SECRET);
  } catch {
    return res.status(401).json({ error: 'This sign-in took too long. Please start again.', code: 'TICKET_EXPIRED' });
  }
  if (decoded?.purpose !== '2fa' || !decoded.id) return res.status(400).json({ error: 'Invalid sign-in step.' });
  try {
    const [[user]] = await getPool().query('SELECT * FROM users WHERE id = ?', [decoded.id]);
    if (!user || user.status !== 'active') return res.status(403).json({ error: 'Your account has been deactivated. Please contact support.' });
    const used = await consumeSecondFactor(user.id, code);
    if (!used) return res.status(400).json({ error: 'That code is not right. Enter the 6-digit code from your authenticator app, or one of your backup codes.' });
    if (used === 'backup') {
      const [[u2]] = await getPool().query('SELECT jsonb_array_length(totp_backup_codes) AS left_ FROM users WHERE id = ?', [user.id]);
      securityAlert(user, 'A backup code was used to sign in', 'A backup code was used',
        [`Someone signed in to your account with one of your two-factor backup codes. You have <strong>${Number(u2?.left_) || 0}</strong> backup codes left.`]);
    }
    await getPool().query(
      'INSERT INTO login_history (user_id, ip_address, user_agent, method) VALUES (?, ?, ?, ?)',
      [user.id, String(clientIp(req)).slice(0, 100), String(req.headers['user-agent'] || 'unknown').slice(0, 500), `${decoded.method || 'password'}+2fa`]
    );
    res.json({ token: signUserToken(user), user: publicUser(user) });
  } catch (err) {
    console.error('2FA login error:', err);
    res.status(500).json({ error: 'Internal server error during sign-in.' });
  }
});

// Security tab: two-factor status, recent sign-ins
app.get('/api/account/security', authenticateToken, async (req, res) => {
  try {
    const [[u]] = await getPool().query(
      'SELECT totp_enabled, jsonb_array_length(totp_backup_codes) AS backup_left, sessions_revoked_at, password_set FROM users WHERE id = ?', [req.user.id]
    );
    const [logins] = await getPool().query(
      'SELECT ip_address, user_agent, method, logged_in_at FROM login_history WHERE user_id = ? ORDER BY logged_in_at DESC, id DESC LIMIT 15', [req.user.id]
    );
    res.json({
      twoFactor: { enabled: !!u.totp_enabled, backupCodesLeft: u.totp_enabled ? Number(u.backup_left) || 0 : 0 },
      passwordSet: !!u.password_set,
      sessionsRevokedAt: u.sessions_revoked_at,
      logins,
    });
  } catch (err) {
    console.error('Security summary error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Step 1 of turning on two-factor: a new secret to scan (not active until a code is confirmed)
app.post('/api/account/2fa/setup', authenticateToken, async (req, res) => {
  try {
    const [[u]] = await getPool().query('SELECT totp_enabled FROM users WHERE id = ?', [req.user.id]);
    if (u.totp_enabled) return res.status(400).json({ error: 'Two-factor login is already on.' });
    const secret = base32Encode(crypto.randomBytes(20));
    await getPool().query('UPDATE users SET totp_pending = ? WHERE id = ?', [sealSecret(secret), req.user.id]);
    const brand = (await mailSettings()).brand.replace(/[:]/g, '');
    const label = encodeURIComponent(`${brand}:${req.user.email}`);
    res.json({
      secret: secret.match(/.{1,4}/g).join(' '),
      otpauthUrl: `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(brand)}&algorithm=SHA1&digits=6&period=30`,
    });
  } catch (err) {
    console.error('2FA setup error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Step 2: confirm a code from the app; two-factor goes on and the backup codes are shown once
app.post('/api/account/2fa/enable', authenticateToken, async (req, res) => {
  try {
    const [[u]] = await getPool().query('SELECT totp_enabled, totp_pending FROM users WHERE id = ?', [req.user.id]);
    if (u.totp_enabled) return res.status(400).json({ error: 'Two-factor login is already on.' });
    const secret = openSecret(u.totp_pending);
    if (!secret) return res.status(400).json({ error: 'Start the setup again.' });
    const step = verifyTotp(secret, req.body?.code);
    if (step === null) return res.status(400).json({ error: 'That code is not right. Check the time on your phone is set automatically, and try the newest code.' });
    const { codes, hashes } = newBackupCodes();
    await getPool().query(
      'UPDATE users SET totp_enabled = 1, totp_secret = totp_pending, totp_pending = NULL, totp_last_step = ?, totp_backup_codes = ? WHERE id = ?',
      [step, JSON.stringify(hashes), req.user.id]
    );
    await logAudit(req.user.id, '2FA_ENABLED', 'Two-factor login turned on');
    securityAlert(req.user, 'Two-factor login is on', 'Two-factor login is now on',
      ['From now on, signing in needs your password and a code from your authenticator app.']);
    res.json({ success: true, backupCodes: codes });
  } catch (err) {
    console.error('2FA enable error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Needs the password (if the account has one) and a current code or backup code
async function checkPasswordAndCode(req) {
  const [[u]] = await getPool().query('SELECT password, password_set, totp_enabled FROM users WHERE id = ?', [req.user.id]);
  if (!u.totp_enabled) return 'Two-factor login is not on.';
  if (u.password_set && !(await bcrypt.compare(String(req.body?.password || ''), u.password))) return 'Your password is not right.';
  if (!(await consumeSecondFactor(req.user.id, req.body?.code))) return 'That code is not right.';
  return null;
}

app.post('/api/account/2fa/disable', authenticateToken, authRateLimit, async (req, res) => {
  try {
    const problem = await checkPasswordAndCode(req);
    if (problem) return res.status(400).json({ error: problem });
    await getPool().query(
      'UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_pending = NULL, totp_backup_codes = NULL, totp_last_step = NULL WHERE id = ?',
      [req.user.id]
    );
    await logAudit(req.user.id, '2FA_DISABLED', 'Two-factor login turned off');
    securityAlert(req.user, 'Two-factor login was turned off', 'Two-factor login is off',
      ['Two-factor login was turned off for your account. Signing in now needs only your password.']);
    res.json({ success: true, message: 'Two-factor login is off.' });
  } catch (err) {
    console.error('2FA disable error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/account/2fa/backup-codes', authenticateToken, authRateLimit, async (req, res) => {
  try {
    const problem = await checkPasswordAndCode(req);
    if (problem) return res.status(400).json({ error: problem });
    const { codes, hashes } = newBackupCodes();
    await getPool().query('UPDATE users SET totp_backup_codes = ? WHERE id = ?', [JSON.stringify(hashes), req.user.id]);
    await logAudit(req.user.id, '2FA_BACKUP_CODES', 'New backup codes made');
    res.json({ success: true, backupCodes: codes });
  } catch (err) {
    console.error('2FA backup codes error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Signs out every other device; this one gets a fresh session
app.post('/api/account/logout-all', authenticateToken, async (req, res) => {
  try {
    await getPool().query('UPDATE users SET sessions_revoked_at = NOW() WHERE id = ?', [req.user.id]);
    await logAudit(req.user.id, 'LOGOUT_ALL', 'Signed out of all other devices');
    res.json({ success: true, message: 'All other devices have been signed out.', token: signUserToken(req.user) });
  } catch (err) {
    console.error('Logout all error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// ---------- Your data: export and account deletion (Step 5, item 20; DPDP Act 2023) ----------
const exportLimit = makeLimiter({ windowMs: 60 * 60 * 1000, max: 5, key: req => `export|${req.user?.id}` });
const parseJson = (v) => { if (v == null || typeof v !== 'string') return v ?? null; try { return JSON.parse(v); } catch { return v; } };

// Everything the account holds, as one JSON file. Password hashes and two-factor secrets are left out.
// The user's copy of their data (Step 5 item 20). Only business data, readable by a person:
// no internal ids, no share-link codes (they open documents), no layout/styling settings.
const pick = (o, keys) => Object.fromEntries(keys.filter(k => o?.[k] !== undefined && o[k] !== null && o[k] !== '').map(k => [k, o[k]]));
const PARTY_KEYS = ['name', 'companyName', 'address', 'shippingAddress', 'phone', 'email', 'gstNumber', 'state', 'website', 'bankDetails'];
const ITEM_KEYS = ['name', 'description', 'hsnCode', 'quantity', 'price', 'discount', 'tax', 'taxableAmount', 'taxAmount', 'cgst', 'sgst', 'igst', 'amount'];
const TOTAL_KEYS = ['subtotal', 'discountAmount', 'taxableAmount', 'cgstAmount', 'sgstAmount', 'igstAmount', 'taxAmount', 'cessAmount',
  'shippingCharge', 'otherCharge', 'roundingAdjustment', 'grandTotal', 'paidAmount', 'balanceDue'];
const cleanIp = (ip) => String(ip || '').replace(/^::ffff:/, '');
function exportDocContent(data) {
  const d = data && typeof data === 'object' ? data : {};
  const det = d.details || {};
  return {
    currency: det.currency || '₹',
    gst: det.gstEnabled !== false,
    ...pick(det, ['placeOfSupply', 'taxPercentage', 'cessRate', 'discount', 'shippingCharge', 'otherCharge']),
    from: pick(d.company, PARTY_KEYS),
    to: pick(d.client, PARTY_KEYS),
    items: (Array.isArray(d.items) ? d.items : []).map(i => pick(i, ITEM_KEYS)),
    totals: pick(d.totals, TOTAL_KEYS),
    ...pick(d, ['notes', 'terms']),
  };
}

app.get('/api/account/export', authenticateToken, exportLimit, async (req, res) => {
  const pool = getPool();
  const uid = req.user.id;
  const q = async (sql) => (await pool.query(sql, [uid]))[0];
  const day = (col) => `TO_CHAR(${col}, 'YYYY-MM-DD') AS ${col.split('.').pop()}`;
  try {
    const [[u]] = await pool.query('SELECT name, email, email_verified, totp_enabled, trial_used_at, created_at FROM users WHERE id = ?', [uid]);
    const plan = await getEffectiveSubscription(uid);
    const [[profile]] = await pool.query('SELECT * FROM company_profiles WHERE user_id = ?', [uid]);
    const docs = await q(`SELECT id, type, number, title, status, ${day('date')}, ${day('due_date')}, ${day('validity_date')},
      payment_terms, amount, amount_paid, converted_from, templateId, data, created_at FROM documents WHERE user_id = ? ORDER BY created_at`);
    const numberOf = new Map(docs.map(d => [d.id, d.number]));
    const byDoc = (rows) => rows.reduce((m, r) => m.set(r.document_id, [...(m.get(r.document_id) || []), r]), new Map());
    const pays = byDoc(await q(`SELECT document_id, receipt_seq, amount, ${day('paid_on')}, method, reference, note FROM document_payments WHERE user_id = ? ORDER BY paid_on, id`));
    const mails = byDoc(await q('SELECT document_id, recipients, subject, delivered, created_at FROM document_emails WHERE user_id = ? ORDER BY id'));
    const shares = byDoc(await q('SELECT document_id, views, created_at, revoked_at FROM document_shares WHERE user_id = ?'));
    const downloads = byDoc(await q('SELECT document_id, format, downloaded_at FROM download_logs WHERE user_id = ? ORDER BY downloaded_at'));
    const docRefs = new Set(docs.map(d => d.id));
    const drafts = (await q('SELECT type, title, data, updated_at FROM drafts WHERE user_id = ? ORDER BY updated_at'))
      .map(d => ({ ...d, data: parseJson(d.data) || {} }))
      .filter(d => !docRefs.has(d.data.details?.documentId)); // drafts of a saved document only repeat it

    const data = {
      exported_at: new Date().toISOString(),
      about: 'Everything InvoiceX holds for your account. Passwords, two-factor secrets and share-link codes are not included.',
      account: {
        name: u.name, email: u.email, email_verified: !!u.email_verified, two_factor_enabled: !!u.totp_enabled,
        trial_used_at: u.trial_used_at, created_at: u.created_at,
      },
      plan: plan && { name: plan.name, billing_period: plan.billing_period, is_trial: !!plan.is_trial, auto_renew: !!plan.auto_renew, starts_at: plan.starts_at, ends_at: plan.ends_at },
      business_profile: profile ? {
        ...pick(profile, ['name', 'gstNumber', 'state', 'address', 'phone', 'email', 'website', 'bankDetails', 'upi_id', 'logo', 'signature',
          'invoice_prefix', 'quotation_prefix', 'next_invoice_number', 'next_quotation_number']),
        document_defaults: parseJson(profile.doc_defaults) || undefined,
      } : null,
      documents: docs.map(d => ({
        type: d.type, number: d.number, title: d.title, status: d.status,
        date: d.date, due_date: d.type === 'invoice' ? d.due_date : undefined, valid_until: d.type === 'quotation' ? d.validity_date : undefined,
        payment_terms: d.payment_terms || undefined, amount: Number(d.amount), amount_paid: Number(d.amount_paid),
        converted_from: d.converted_from ? (numberOf.get(d.converted_from) || 'a deleted quotation') : undefined,
        design: d.templateId, created_at: d.created_at,
        ...exportDocContent(parseJson(d.data)),
        payments_received: (pays.get(d.id) || []).map(p => ({ receipt: p.receipt_seq, amount: Number(p.amount), paid_on: p.paid_on, ...pick(p, ['method', 'reference', 'note']) })),
        emails_sent: (mails.get(d.id) || []).map(m => ({ to: m.recipients, subject: m.subject, delivered: !!m.delivered, sent_at: m.created_at })),
        share_links: (shares.get(d.id) || []).map(s => ({ active: !s.revoked_at, views: s.views, created_at: s.created_at, turned_off_at: s.revoked_at || undefined })),
        downloads: (downloads.get(d.id) || []).map(x => ({ format: x.format, at: x.downloaded_at })),
      })),
      unsaved_drafts: drafts.map(d => ({ type: d.type, title: d.title, last_edited: d.updated_at, number: d.data.details?.number, ...exportDocContent(d.data) })),
      customers: (await q('SELECT name, company_name, email, phone, gstin, address, shipping_address, state, notes, created_at FROM customers WHERE user_id = ? ORDER BY name'))
        .map(c => pick(c, Object.keys(c))),
      products: (await q('SELECT name, description, hsn_code, unit, price, tax_rate, created_at FROM products WHERE user_id = ? ORDER BY name'))
        .map(p => pick({ ...p, price: Number(p.price), tax_rate: p.tax_rate == null ? null : Number(p.tax_rate) }, Object.keys(p))),
      plan_payments: (await q(`SELECT sp.name AS plan, p.billing_period, p.amount, p.currency, p.gateway, p.transaction_id AS payment_id, p.order_id, p.status, p.created_at
        FROM payments p LEFT JOIN subscription_plans sp ON sp.id = p.plan_id WHERE p.user_id = ? ORDER BY p.created_at`)).map(p => ({ ...p, amount: Number(p.amount) })),
      plan_invoices: (await q('SELECT * FROM subscription_invoices WHERE user_id = ? ORDER BY issued_at')).map(i => ({ ...subscriptionInvoiceJson(i), id: undefined })),
      extras: await q('SELECT type, amount, source, expires_at, revoked_at, created_at FROM user_extras WHERE user_id = ?'),
      sign_ins: (await q('SELECT ip_address, user_agent, method, logged_in_at FROM login_history WHERE user_id = ? ORDER BY logged_in_at'))
        .map(s => ({ at: s.logged_in_at, method: s.method || undefined, ip_address: cleanIp(s.ip_address), browser: s.user_agent })),
      support_tickets: await q('SELECT subject, message, status, reply, created_at, updated_at FROM support_tickets WHERE user_id = ? ORDER BY created_at'),
    };
    await logAudit(uid, 'DATA_EXPORT', 'Downloaded a copy of all account data');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="invoicex-data-${todayIST()}.json"`);
    res.send(JSON.stringify(data, null, 2));
  } catch (err) {
    console.error('Data export error:', err);
    res.status(500).json({ error: 'Could not prepare your data. Please try again.' });
  }
});

// Removes an account and everything in it. GST invoices for plan payments are kept without the
// account link (tax law: 8 years). Any auto-renewal is cancelled first so nothing more is charged.
async function deleteUserAccount(userId) {
  const pool = getPool();
  const [subs] = await pool.query(
    "SELECT id FROM rzp_subscriptions WHERE user_id = ? AND status IN ('created', 'active', 'authenticated', 'pending')", [userId]
  );
  for (const s of subs) await cancelRzpSubscription(s.id);
  await pool.query('DELETE FROM template_usage WHERE user_id = ?', [userId]);
  await pool.query('DELETE FROM users WHERE id = ?', [userId]); // everything else follows (ON DELETE CASCADE)
}

app.delete('/api/account', authenticateToken, authRateLimit, async (req, res) => {
  const b = req.body || {};
  try {
    if (req.user.role === 'superadmin') return res.status(400).json({ error: 'The super admin account cannot be deleted here.' });
    const [[u]] = await getPool().query('SELECT id, name, email, password, password_set, totp_enabled FROM users WHERE id = ?', [req.user.id]);
    if (String(b.confirmEmail || '').trim().toLowerCase() !== u.email.toLowerCase()) {
      return res.status(400).json({ error: 'Type your email address exactly to confirm.' });
    }
    if (u.password_set && !(await bcrypt.compare(String(b.password || ''), u.password))) {
      return res.status(400).json({ error: 'Your password is not right.' });
    }
    if (u.totp_enabled && !(await consumeSecondFactor(u.id, b.code))) {
      return res.status(400).json({ error: 'Enter a current code from your authenticator app (or a backup code).' });
    }
    await deleteUserAccount(u.id);
    console.log(`Account ${u.id} deleted by its owner.`);
    deliver(u.email, (st) => noticeMail({
      brand: st.brand, name: u.name, subject: `Your ${st.brand} account has been deleted`, heading: 'Your account has been deleted',
      paragraphs: ['As you asked, your account and everything in it (documents, drafts, customers, products, business details) have been deleted. This cannot be undone.',
        'We keep only the records of plan payments you made and their GST invoices, because tax law requires it.',
        `If you didn't ask for this, contact ${escapeHtml(st.email_support_address || 'support')} straight away.`],
    })).catch(() => {});
    res.json({ success: true, message: 'Your account has been deleted.' });
  } catch (err) {
    console.error('Account deletion error:', err);
    res.status(500).json({ error: 'Could not delete the account. Please try again or contact support.' });
  }
});

// ---------- Password reset & email verification ----------

// Always answers the same way, so it can't be used to find out who has an account
app.post('/api/auth/forgot-password', emailIpLimit, async (req, res) => {
  const email = String(req.body?.email || '').trim();
  if (!EMAIL_RE.test(email)) return res.status(400).json({ error: 'Please enter a valid email address.' });
  const reply = { success: true, message: `If an account exists for ${email}, we've sent a link to reset the password. It expires in 1 hour.` };
  try {
    const [[user]] = await getPool().query('SELECT id, name, email, status, password_set FROM users WHERE email = ?', [email]);
    if (!user || user.status !== 'active' || await emailThrottled(user.id, 'reset_password')) return res.json(reply);
    const token = await issueAuthToken(user.id, 'reset_password');
    await deliver(user.email, (st) => resetPasswordMail({
      name: user.name, brand: st.brand, hasPassword: !!user.password_set, url: appLink('reset-password', { token }),
    }));
    res.json(reply);
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// Lets the reset page say early if the link is no longer valid
app.get('/api/auth/reset-password/check', async (req, res) => {
  const row = await findAuthToken(String(req.query.token || ''), 'reset_password').catch(() => null);
  if (!row || row.status !== 'active') return res.status(400).json({ valid: false, error: 'This link has expired or was already used. Please ask for a new one.' });
  res.json({ valid: true, email: row.email });
});

app.post('/api/auth/reset-password', authRateLimit, async (req, res) => {
  const { token, password } = req.body || {};
  if (!validPassword(password)) return res.status(400).json({ error: PASSWORD_RULE });
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const row = await findAuthToken(token, 'reset_password');
    if (!row || row.status !== 'active') {
      await conn.rollback();
      return res.status(400).json({ error: 'This link has expired or was already used. Please ask for a new one.' });
    }
    // Mark used first; if another request already used it, stop
    const [used] = await conn.query('UPDATE auth_tokens SET used_at = NOW() WHERE id = ? AND used_at IS NULL', [row.id]);
    if (used.affectedRows === 0) {
      await conn.rollback();
      return res.status(400).json({ error: 'This link was already used. Please ask for a new one.' });
    }
    const hash = await bcrypt.hash(password, await bcrypt.genSalt(10));
    // Opening the emailed link also proves the email address
    await conn.query(
      'UPDATE users SET password = ?, password_set = 1, email_verified = 1, password_changed_at = NOW() WHERE id = ?',
      [hash, row.user_id]
    );
    await conn.query("UPDATE auth_tokens SET used_at = NOW() WHERE user_id = ? AND purpose = 'reset_password' AND used_at IS NULL", [row.user_id]);
    await conn.commit();
    await logAudit(row.user_id, 'PASSWORD_RESET', 'Password reset via emailed link');
    await deliver(row.email, (st) => passwordChangedMail({ name: row.name, brand: st.brand, supportEmail: st.email_support_address }));
    res.json({ success: true, message: 'Your password has been changed. Please log in with your new password.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  } finally {
    conn.release();
  }
});

// The link can be opened on any device, so no login is needed
app.post('/api/auth/verify-email', authRateLimit, async (req, res) => {
  try {
    const row = await findAuthToken(req.body?.token, 'verify_email');
    if (!row) return res.status(400).json({ error: 'This link has expired or was already used. You can send a new one from your Account page.' });
    await getPool().query('UPDATE auth_tokens SET used_at = NOW() WHERE id = ?', [row.id]);
    await getPool().query('UPDATE users SET email_verified = 1 WHERE id = ?', [row.user_id]);
    res.json({ success: true, message: 'Thanks! Your email address is confirmed.', email: row.email });
  } catch (err) {
    console.error('Verify email error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

app.post('/api/auth/resend-verification', authenticateToken, emailIpLimit, async (req, res) => {
  try {
    if (req.user.email_verified) return res.json({ success: true, alreadyVerified: true, message: 'Your email is already confirmed.' });
    if (await emailThrottled(req.user.id, 'verify_email')) {
      return res.status(429).json({ error: 'We just sent a link. Please wait a minute (and check your spam folder) before asking again.' });
    }
    await sendVerificationEmail(req.user);
    res.json({ success: true, message: `We've sent a new link to ${req.user.email}.` });
  } catch (err) {
    console.error('Resend verification error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// Public business details for the legal, contact and footer sections
const PUBLIC_SETTINGS = ['email_sender_name', 'email_support_address', 'legal_business_name', 'legal_address', 'legal_phone', 'legal_city', 'refund_window_days'];
app.get('/api/site-info', async (req, res) => {
  try {
    res.json(await getSettings(PUBLIC_SETTINGS));
  } catch (err) {
    console.error('Site info error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Verifies a Google Sign-In ID token using Google's tokeninfo endpoint.
// Returns the token payload, or null if it is not a valid token for our client ID.
async function verifyGoogleIdToken(idToken) {
  if (!GOOGLE_CLIENT_ID) {
    console.error('GOOGLE_CLIENT_ID / VITE_GOOGLE_CLIENT_ID is not configured; rejecting Google login.');
    return null;
  }
  try {
    const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
    if (!resp.ok) return null;
    const payload = await resp.json();
    const validIssuer = payload.iss === 'accounts.google.com' || payload.iss === 'https://accounts.google.com';
    const notExpired = Number(payload.exp) * 1000 > Date.now();
    const emailVerified = payload.email_verified === true || payload.email_verified === 'true';
    if (payload.aud !== GOOGLE_CLIENT_ID || !validIssuer || !notExpired || !emailVerified || !payload.email) {
      return null;
    }
    return payload;
  } catch (err) {
    console.error('Google token verification error:', err.message);
    return null;
  }
}

// Dummy logout endpoint
app.post('/api/logout', (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// Get Company Profile
// ---------- Company profile, document defaults and numbering ----------

// Defaults every new document starts with (a customer can change these on the Account page)
const DOC_DEFAULTS = {
  notes: 'Thank you for your business!',
  terms: '',
  taxPercentage: 18,
  gstEnabled: true,
  paymentTerms: 'net-30',
  currency: '₹',
  dueDays: 30,
  validityDays: 15,
};
const PAYMENT_TERM_KEYS = ['due-on-receipt', 'net-15', 'net-30', 'net-45', 'net-60'];
const CURRENCIES = ['₹', '$', '€', '£', 'AED', 'SGD'];
const PREFIX_RE = /^[A-Za-z0-9/_ -]{0,20}$/;
const LOGO_RE = /^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_LOGO_CHARS = 700 * 1024; // ~500 KB image

const clampInt = (v, min, max, fallback) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function parseDocDefaults(raw) {
  let d = raw;
  if (typeof d === 'string') { try { d = JSON.parse(d); } catch { d = null; } }
  return { ...DOC_DEFAULTS, ...(d && typeof d === 'object' ? d : {}) };
}

// Validates defaults sent by the client; unknown keys are dropped
function validateDocDefaults(input) {
  if (!input || typeof input !== 'object') throw { status: 400, message: 'Invalid document defaults.' };
  const out = {
    notes: String(input.notes ?? '').slice(0, 2000),
    terms: String(input.terms ?? '').slice(0, 4000),
    taxPercentage: Math.min(100, Math.max(0, Number(input.taxPercentage) || 0)),
    gstEnabled: !!input.gstEnabled,
    paymentTerms: PAYMENT_TERM_KEYS.includes(input.paymentTerms) ? input.paymentTerms : DOC_DEFAULTS.paymentTerms,
    currency: CURRENCIES.includes(input.currency) ? input.currency : DOC_DEFAULTS.currency,
    dueDays: clampInt(input.dueDays, 0, 365, DOC_DEFAULTS.dueDays),
    validityDays: clampInt(input.validityDays, 1, 365, DOC_DEFAULTS.validityDays),
  };
  return out;
}

function formatDocNumber(prefix, n) {
  return `${prefix || ''}${String(n).padStart(4, '0')}`;
}

async function getProfileRow(userId) {
  const pool = getPool();
  let [rows] = await pool.query('SELECT * FROM company_profiles WHERE user_id = ?', [userId]);
  if (rows.length === 0) {
    await pool.query(
      'INSERT INTO company_profiles (user_id, name, email) SELECT id, name, email FROM users WHERE id = ? ON CONFLICT (user_id) DO NOTHING',
      [userId]
    );
    [rows] = await pool.query('SELECT * FROM company_profiles WHERE user_id = ?', [userId]);
  }
  return rows[0] || null;
}

function profileToJson(p) {
  return {
    name: p?.name || '',
    gstNumber: p?.gstNumber || '',
    state: p?.state || '',
    address: p?.address || '',
    phone: p?.phone || '',
    email: p?.email || '',
    website: p?.website || '',
    bankDetails: p?.bankDetails || '',
    upiId: p?.upi_id || '',
    logo: p?.logo || '',
    signature: p?.signature || '',
    defaults: parseDocDefaults(p?.doc_defaults),
    invoicePrefix: p?.invoice_prefix ?? 'INV-',
    quotationPrefix: p?.quotation_prefix ?? 'QT-',
    nextInvoiceNumber: p?.next_invoice_number || 1,
    nextQuotationNumber: p?.next_quotation_number || 1,
  };
}

// After a document is saved: if it used the suggested next number, move the counter on.
async function advanceNumberIfUsed(userId, docType, number) {
  const p = await getProfileRow(userId);
  if (!p) return;
  const isQuote = docType === 'quotation';
  const prefix = isQuote ? p.quotation_prefix : p.invoice_prefix;
  const next = isQuote ? p.next_quotation_number : p.next_invoice_number;
  if (String(number).trim() !== formatDocNumber(prefix, next)) return;
  const col = isQuote ? 'next_quotation_number' : 'next_invoice_number';
  // Only advances if nobody else advanced it meanwhile
  await getPool().query(`UPDATE company_profiles SET ${col} = ${col} + 1 WHERE user_id = ? AND ${col} = ?`, [userId, next]);
}

// Takes the next number right away (used where the server creates the document itself)
async function takeNextNumber(userId, docType) {
  const p = await getProfileRow(userId);
  const isQuote = docType === 'quotation';
  const col = isQuote ? 'next_quotation_number' : 'next_invoice_number';
  const next = (isQuote ? p?.next_quotation_number : p?.next_invoice_number) || 1;
  await getPool().query(`UPDATE company_profiles SET ${col} = ${col} + 1 WHERE user_id = ?`, [userId]);
  return formatDocNumber(isQuote ? p?.quotation_prefix : p?.invoice_prefix, next);
}

app.get('/api/profile', authenticateToken, async (req, res) => {
  try {
    res.json(profileToJson(await getProfileRow(req.user.id)));
  } catch (err) {
    console.error('Error fetching profile:', err);
    res.status(500).json({ error: 'Internal server error fetching company profile.' });
  }
});

// Save the company profile. Only the fields that are sent are changed.
app.post('/api/profile', authenticateToken, async (req, res) => {
  const b = req.body || {};
  const sets = [];
  const vals = [];
  const set = (col, val) => { sets.push(`${col} = ?`); vals.push(val); };

  try {
    const text = { name: 255, gstNumber: 100, state: 100, address: 2000, phone: 50, email: 255, website: 255, bankDetails: 2000 };
    for (const [key, max] of Object.entries(text)) {
      if (b[key] !== undefined) set(key, String(b[key] ?? '').slice(0, max));
    }
    if (b.upiId !== undefined) {
      const upi = String(b.upiId ?? '').trim();
      if (upi && !UPI_ID_RE.test(upi)) {
        return res.status(400).json({ error: 'That UPI ID does not look right. It looks like name@bank, e.g. acmetraders@okhdfcbank.' });
      }
      set('upi_id', upi || null);
    }
    if (b.logo !== undefined) {
      const logo = String(b.logo || '');
      if (logo && (!LOGO_RE.test(logo) || logo.length > MAX_LOGO_CHARS)) {
        return res.status(400).json({ error: 'Logo must be a PNG, JPG, WEBP or GIF image under 500 KB.' });
      }
      set('logo', logo || null);
    }
    if (b.signature !== undefined) set('signature', String(b.signature ?? '').slice(0, 255));
    if (b.defaults !== undefined) set('doc_defaults', JSON.stringify(validateDocDefaults(b.defaults)));
    for (const [key, col] of [['invoicePrefix', 'invoice_prefix'], ['quotationPrefix', 'quotation_prefix']]) {
      if (b[key] === undefined) continue;
      if (!PREFIX_RE.test(String(b[key]))) {
        return res.status(400).json({ error: 'Number prefixes may only use letters, numbers, space, "-", "/" and "_" (max 20).' });
      }
      set(col, String(b[key]));
    }
    for (const [key, col] of [['nextInvoiceNumber', 'next_invoice_number'], ['nextQuotationNumber', 'next_quotation_number']]) {
      if (b[key] === undefined) continue;
      set(col, clampInt(b[key], 1, 999999999, 1));
    }

    const current = await getProfileRow(req.user.id); // make sure the row exists
    if (b.logo !== undefined) {
      // A bigger logo needs room in the plan's storage
      const full = await checkStorage(req.user, Buffer.byteLength(String(b.logo || '')) - Buffer.byteLength(String(current?.logo || '')));
      if (full) return res.status(full.status).json(full.body);
    }
    if (sets.length > 0) {
      await getPool().query(`UPDATE company_profiles SET ${sets.join(', ')} WHERE user_id = ?`, [...vals, req.user.id]);
    }
    res.json({ success: true, message: 'Company profile saved successfully.', profile: profileToJson(await getProfileRow(req.user.id)) });
  } catch (err) {
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    console.error('Error saving profile:', err);
    res.status(500).json({ error: 'Internal server error saving company profile.' });
  }
});

// The number the next invoice/quotation will get
app.get('/api/account/next-number', authenticateToken, async (req, res) => {
  try {
    const p = profileToJson(await getProfileRow(req.user.id));
    const isQuote = req.query.type === 'quotation';
    res.json({
      number: isQuote ? formatDocNumber(p.quotationPrefix, p.nextQuotationNumber) : formatDocNumber(p.invoicePrefix, p.nextInvoiceNumber),
    });
  } catch (err) {
    console.error('Next number error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// ---------- Customer account: plan, usage, profile, password, billing ----------

app.get('/api/account', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [[u]] = await pool.query('SELECT id, name, email, role, status, password_set, email_verified, created_at, trial_used_at, announcements_opt_out, onboarded_at FROM users WHERE id = ?', [req.user.id]);
    const plan = await getEffectiveSubscription(req.user.id);
    const days = await trialDays();
    const [[proPlan]] = await pool.query("SELECT name FROM subscription_plans WHERE key_name = 'pro'");
    const [[dl]] = await pool.query(
      `SELECT COUNT(*) AS c FROM download_logs WHERE user_id = ? AND downloaded_at > (NOW() - INTERVAL '30 day')`, [req.user.id]
    );
    const [[docs]] = await pool.query(
      `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE type = 'invoice') AS invoices, COUNT(*) FILTER (WHERE type = 'quotation') AS quotations
         FROM documents WHERE user_id = ?`, [req.user.id]
    );
    const [[drafts]] = await pool.query('SELECT COUNT(*) AS c FROM drafts WHERE user_id = ?', [req.user.id]);
    const storage = await storageUsage(req.user.id);
    const storageCap = await storageLimit(req.user);
    const [tpls] = await pool.query('SELECT id, is_premium, min_plan_tier FROM templates');
    const tier = planTier(plan);
    const extras = summarizeExtras(await getActiveExtras(req.user.id));
    const included = req.user.role === 'superadmin' ? tpls.length : tpls.filter(t => templateMinTier(t) <= Math.max(tier, extras.tier)
      || extras.template_ids.includes(t.id)).length;

    const endsAt = plan?.ends_at ? new Date(plan.ends_at) : null;
    const daysLeft = endsAt ? Math.max(0, Math.ceil((endsAt.getTime() - Date.now()) / 86400000)) : null;
    const limit = Number(plan?.download_limit ?? 0);

    res.json({
      user: { id: u.id, name: u.name, email: u.email, role: u.role, created_at: u.created_at, password_set: !!u.password_set, email_verified: !!u.email_verified, announcements: !u.announcements_opt_out, onboarded: !!u.onboarded_at },
      plan: plan && {
        id: plan.id, name: plan.name, key_name: plan.key_name, tier, price: Number(plan.price),
        download_limit: limit, storage_limit_mb: plan.storage_limit_mb,
        starts_at: plan.starts_at, ends_at: plan.ends_at, days_left: daysLeft,
        expired_plan: plan.expired_plan || null,
        billing_period: plan.billing_period || 'monthly', is_trial: !!plan.is_trial, auto_renew: !!plan.auto_renew,
        yearly_total: planPrice(plan, 'yearly'),
      },
      trial: {
        available: !u.trial_used_at && plan?.key_name === 'free' && days > 0 && !!proPlan,
        days, plan_name: proPlan?.name || 'Pro Plan',
      },
      usage: {
        downloads_30d: Number(dl.c),
        downloads_remaining: limit === -1 ? null : Math.max(0, limit - Number(dl.c)),
        documents: Number(docs.total || 0),
        invoices: Number(docs.invoices || 0),
        quotations: Number(docs.quotations || 0),
        drafts: Number(drafts.c),
        extra_downloads_remaining: extras.downloads_remaining,
        storage_used: storage.total,
        storage_parts: storage.parts,
        storage_limit: storageCap.bytes,
      },
      templates: { included, total: tpls.length },
      extras: extras.items,
    });
  } catch (err) {
    console.error('Account summary error:', err);
    res.status(500).json({ error: 'Internal server error loading your account.' });
  }
});

app.put('/api/account', authenticateToken, async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2 || name.length > 100) {
    return res.status(400).json({ error: 'Name must be between 2 and 100 characters.' });
  }
  try {
    await getPool().query('UPDATE users SET name = ? WHERE id = ?', [name, req.user.id]);
    res.json({ success: true, user: { id: req.user.id, name, email: req.user.email, role: req.user.role, status: req.user.status } });
  } catch (err) {
    console.error('Account update error:', err);
    res.status(500).json({ error: 'Internal server error updating your account.' });
  }
});

app.post('/api/account/password', authenticateToken, authRateLimit, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!validPassword(newPassword)) {
    return res.status(400).json({ error: 'The new password must be 8 to 128 characters.' });
  }
  try {
    const pool = getPool();
    const [[u]] = await pool.query('SELECT password, password_set FROM users WHERE id = ?', [req.user.id]);
    // Google sign-ups have never chosen a password, so they can set one without the old one
    if (u.password_set) {
      const ok = typeof currentPassword === 'string' && await bcrypt.compare(currentPassword, u.password);
      if (!ok) {
        return res.status(400).json({ error: 'Your current password is incorrect.' });
      }
    }
    const hash = await bcrypt.hash(newPassword, await bcrypt.genSalt(10));
    // Other devices are signed out; this one gets a fresh session
    await pool.query('UPDATE users SET password = ?, password_set = 1, password_changed_at = NOW() WHERE id = ?', [hash, req.user.id]);
    await logAudit(req.user.id, 'PASSWORD_CHANGE', 'Password changed from the Account page');
    await deliver(req.user.email, (st) => passwordChangedMail({ name: req.user.name, brand: st.brand, supportEmail: st.email_support_address }));
    res.json({ success: true, message: 'Password updated. Other devices have been signed out.', token: signUserToken(req.user) });
  } catch (err) {
    console.error('Password change error:', err);
    res.status(500).json({ error: 'Internal server error changing password.' });
  }
});

// Redeem a gift code (a promo code that gives extras without buying a plan)
app.post('/api/account/redeem-code', authenticateToken, requireVerifiedEmail, authRateLimit, async (req, res) => {
  const code = String(req.body?.code || '').trim();
  if (!code) return res.status(400).json({ error: 'Enter a code.' });
  const conn = await getPool().getConnection();
  try {
    const coupon = await resolveCoupon(code, req.user.id, { gift: true });
    await conn.beginTransaction();
    // Count the use atomically so the usage limit can't be exceeded by parallel requests
    const [r] = await conn.query(
      'UPDATE coupons SET used_count = used_count + 1 WHERE id = ? AND (max_uses IS NULL OR used_count < max_uses)', [coupon.id]
    );
    if (r.affectedRows === 0) throw { status: 400, message: 'This coupon has reached its usage limit.' };
    const given = await grantExtras(conn, req.user.id, coupon.rewards, { source: 'gift', coupon_id: coupon.id });
    await conn.commit();
    await logAudit(req.user.id, 'REDEEM_CODE', `Redeemed gift code ${coupon.code} (${given.length} extra(s))`);
    res.json({ success: true, message: 'Code redeemed. Your extras are active.', rewards: coupon.rewards });
  } catch (err) {
    await conn.rollback().catch(() => {});
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    console.error('Redeem code error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  } finally {
    conn.release();
  }
});

app.get('/api/account/payments', authenticateToken, async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT p.id, p.amount, p.currency, p.gateway, p.transaction_id, p.status, p.created_at, p.billing_period,
              p.subscription_id IS NOT NULL AS auto_renewal, sp.name AS plan_name, si.invoice_number
         FROM payments p LEFT JOIN subscription_plans sp ON sp.id = p.plan_id
         LEFT JOIN subscription_invoices si ON si.transaction_id = p.transaction_id
        WHERE p.user_id = ? ORDER BY p.created_at DESC, p.id DESC LIMIT 100`,
      [req.user.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Account payments error:', err);
    res.status(500).json({ error: 'Internal server error loading payments.' });
  }
});

// Fetch all Documents History
app.get('/api/documents', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [docs] = await pool.query(
      `SELECT id, title, type, number, clientName, customer_id, amount, amount_paid,
              TO_CHAR(date, 'YYYY-MM-DD') as date, 
              TO_CHAR(due_date, 'YYYY-MM-DD') as due_date,
              TO_CHAR(validity_date, 'YYYY-MM-DD') as validity_date,
              status, payment_terms, converted_from, gst_enabled, place_of_supply,
              cgst_amount, sgst_amount, igst_amount, data, templateId, created_at 
       FROM documents WHERE user_id = ? ORDER BY created_at DESC`,
      [req.user.id]
    );
    
    const today = todayIST();
    const parsedDocs = docs.map(d => ({
      ...d,
      amount_paid: Number(d.amount_paid),
      balance: d.type === 'invoice' && d.status !== 'Cancelled' ? round2(Number(d.amount) - Number(d.amount_paid)) : 0,
      status: effectiveStatus(d, today),
      data: d.data ? JSON.parse(d.data) : null
    }));
    
    res.json(parsedDocs);
  } catch (err) {
    console.error('Error fetching documents:', err);
    res.status(500).json({ error: 'Internal server error fetching documents.' });
  }
});

// Save or Update a finalized Document
const DOC_STATUSES = {
  invoice: ['Issued', 'Paid', 'Partially Paid', 'Overdue', 'Cancelled'],
  quotation: ['Sent', 'Accepted', 'Rejected', 'Expired', 'Converted'],
};

app.post('/api/documents', authenticateToken, async (req, res) => {
  const fullDoc = req.body;
  const { id, templateId, company, client, details, items } = fullDoc;

  if (!id || !details || !details.number) {
    return res.status(400).json({ error: 'Missing required document fields.' });
  }
  // A document can be downloaded before the client is filled in; it is still recorded
  const clientName = String(client?.name || '').trim();
  if (typeof id !== 'string' || id.length > 100) {
    return res.status(400).json({ error: 'Invalid document id.' });
  }

  try {
    await assertTemplateAccess(req.user, templateId);
  } catch (err) {
    return sendAccessError(res, err);
  }

  // Recorded payments decide the paid amount; the typed "Paid amount" only counts when there are none
  let recorded = { paid: 0, count: 0 };
  try {
    recorded = await paymentTotals(getPool(), req.user.id, id);
  } catch (err) {
    console.error('Payment lookup error:', err);
    return res.status(500).json({ error: 'Internal server error saving document.' });
  }
  details.paymentsRecorded = recorded.count;
  if (recorded.count > 0) details.paidAmount = recorded.paid;

  // Authoritative Backend Calculation
  let calculated;
  try {
    calculated = calculateDocument(fullDoc);
  } catch (err) {
    return res.status(400).json({ error: 'Document financial calculation failed.' });
  }

  const { totals: officialTotals, items: officialItems } = calculated;
  const docAmount = officialTotals.grandTotal;
  const docType = details.docType === 'quotation' ? 'quotation' : 'invoice';
  const number = String(details.number).trim();

  const pool = getPool();

  // Editing keeps the status set on the dashboard (e.g. Paid) and the conversion link
  let existing = null;
  try {
    [[existing]] = await pool.query('SELECT status, converted_from FROM documents WHERE user_id = ? AND id = ?', [req.user.id, id]);
    const [[clash]] = await pool.query(
      'SELECT id FROM documents WHERE user_id = ? AND type = ? AND TRIM(number) = ? AND id <> ? LIMIT 1',
      [req.user.id, docType, number, id]
    );
    if (clash) {
      return res.status(409).json({
        code: 'DUPLICATE_NUMBER',
        error: `${docType === 'quotation' ? 'Quotation' : 'Invoice'} number ${number} is already used. Change the number, or open the existing one from your dashboard to edit it.`,
      });
    }
  } catch (err) {
    console.error('Document lookup error:', err);
    return res.status(500).json({ error: 'Internal server error saving document.' });
  }

  let status = existing ? existing.status : (DOC_STATUSES[docType].includes(details.status) ? details.status : DOC_STATUSES[docType][0]);
  if (docType === 'invoice' && recorded.count > 0) status = statusFromPayments(status, docAmount, recorded.paid);
  details.status = status;
  if (docType === 'invoice' && recorded.count === 0 && status === 'Paid') {
    details.paidAmount = docAmount;
    officialTotals.paidAmount = docAmount;
    officialTotals.balanceDue = 0;
  }
  const amountPaid = docType !== 'invoice' ? 0
    : recorded.count > 0 ? recorded.paid
      : status === 'Paid' ? docAmount
        : Math.min(docAmount, Math.max(0, round2(officialTotals.paidAmount)));
  const paymentTerms = details.paymentTerms || null;
  const convertedFrom = existing ? existing.converted_from : (details.convertedFrom || null);
  const gstEnabled = details.gstEnabled ? 1 : 0;
  const placeOfSupply = details.placeOfSupply || null;
  const validityDate = details.validityDate || null;
  const dueDate = details.dueDate || null;

  // Storage limit: checked before anything is written (a new client would be added to the customer list)
  try {
    const newBytes = await storedDocBytes(req.user.id, JSON.stringify({ ...fullDoc, items: officialItems, totals: officialTotals }));
    const full = await checkStorage(req.user, newBytes - await existingDocBytes('documents', req.user.id, id));
    if (full) return res.status(full.status).json(full.body);
  } catch (err) {
    console.error('Storage check failed:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }

  const customerId = await linkCustomer(req.user.id, client);

  const finalDocData = {
    ...fullDoc,
    client: { ...(client || {}), customerId },
    details: { ...details, number, documentId: id },
    items: officialItems,
    totals: officialTotals
  };

  try {
    await pool.query(`
      INSERT INTO documents (
        id, user_id, title, type, number, clientName, customer_id, amount, amount_paid, date,
        due_date, validity_date, status, payment_terms, converted_from,
        gst_enabled, place_of_supply, cgst_amount, sgst_amount, igst_amount, data, templateId
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, id) DO UPDATE SET
        title = EXCLUDED.title,
        type = EXCLUDED.type,
        number = EXCLUDED.number,
        clientName = EXCLUDED.clientName,
        customer_id = EXCLUDED.customer_id,
        amount = EXCLUDED.amount,
        amount_paid = EXCLUDED.amount_paid,
        date = EXCLUDED.date,
        due_date = EXCLUDED.due_date,
        validity_date = EXCLUDED.validity_date,
        status = EXCLUDED.status,
        payment_terms = EXCLUDED.payment_terms,
        converted_from = EXCLUDED.converted_from,
        gst_enabled = EXCLUDED.gst_enabled,
        place_of_supply = EXCLUDED.place_of_supply,
        cgst_amount = EXCLUDED.cgst_amount,
        sgst_amount = EXCLUDED.sgst_amount,
        igst_amount = EXCLUDED.igst_amount,
        data = EXCLUDED.data,
        templateId = EXCLUDED.templateId
    `, [
      id,
      req.user.id,
      `${docType.charAt(0).toUpperCase() + docType.slice(1)} ${number} (${clientName || 'No client'})`,
      docType,
      number,
      clientName,
      customerId,
      docAmount,
      amountPaid,
      details.date || new Date().toISOString().split('T')[0],
      dueDate,
      validityDate,
      status,
      paymentTerms,
      convertedFrom,
      gstEnabled,
      placeOfSupply,
      officialTotals.cgstAmount,
      officialTotals.sgstAmount,
      officialTotals.igstAmount,
      JSON.stringify(finalDocData),
      templateId
    ]);

    if (!existing) await advanceNumberIfUsed(req.user.id, docType, number);

    res.json({
      success: true,
      message: existing ? 'Document updated.' : 'Document saved successfully.',
      created: !existing,
      status,
      customerId,
      amount: docAmount,
      totals: officialTotals
    });
  } catch (err) {
    console.error('Error saving document:', err);
    res.status(500).json({ error: 'Internal server error saving document.' });
  }
});

// Delete a saved document (only the owner's). Download history is kept, so plan limits are unaffected.
app.delete('/api/documents/:id', authenticateToken, async (req, res) => {
  try {
    const [[doc]] = await getPool().query('SELECT type, number FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    await getPool().query('DELETE FROM documents WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    await logAudit(req.user.id, 'DELETE_DOCUMENT', `Deleted ${doc.type} ${doc.number}`);
    res.json({ success: true, message: 'Document deleted.' });
  } catch (err) {
    console.error('Error deleting document:', err);
    res.status(500).json({ error: 'Internal server error deleting document.' });
  }
});

// ---------- Saved customers and products (each account's own lists) ----------
const MAX_CUSTOMERS = 5000;
const MAX_PRODUCTS = 5000;
const GSTIN_RE = /^[0-9]{2}[A-Z0-9]{13}$/;
const cleanText = (v, max) => {
  const t = String(v ?? '').trim();
  return t ? t.slice(0, max) : null;
};
const isDupEntry = isDuplicateKey;

// Shape used by the app: the same field names as the invoice's "Billed to" block
const customerJson = (c) => ({
  id: c.id,
  name: c.name,
  companyName: c.company_name || '',
  email: c.email || '',
  phone: c.phone || '',
  gstNumber: c.gstin || '',
  address: c.address || '',
  shippingAddress: c.shipping_address || '',
  state: c.state || '',
  notes: c.notes || '',
  ...(c.docs !== undefined ? {
    documents: Number(c.docs) || 0,
    invoiced: Number(c.invoiced) || 0,
    outstanding: Math.max(0, Number(c.outstanding) || 0),
    lastDocumentDate: c.last_date || null,
  } : {}),
  updatedAt: c.updated_at,
});

// Validates a customer from the app. strict=false is used when saving one automatically from an invoice:
// invalid optional details are then left out instead of refusing the save.
function customerFields(b, strict = true) {
  const name = cleanText(b?.name, 150);
  if (!name) return { error: "Enter the customer's name." };
  let email = cleanText(b?.email, 254);
  if (email && !EMAIL_RE.test(email)) {
    if (strict) return { error: `"${email}" is not a valid email address.` };
    email = null;
  }
  let gstin = cleanText(b?.gstNumber, 20)?.toUpperCase().replace(/\s+/g, '') || null;
  if (gstin && !GSTIN_RE.test(gstin)) {
    if (strict) return { error: 'A GSTIN has 15 characters and starts with the 2-digit state code, e.g. 29ABCDE1234F1Z5.' };
    gstin = null;
  }
  return {
    row: {
      name,
      company_name: cleanText(b?.companyName, 150),
      email,
      phone: cleanText(b?.phone, 30),
      gstin,
      address: cleanText(b?.address, 2000),
      shipping_address: cleanText(b?.shippingAddress, 2000),
      state: cleanText(b?.state, 80),
      notes: cleanText(b?.notes, 500),
    },
  };
}

const CUSTOMER_STATS_SQL = `
  SELECT c.*, COUNT(d.id) AS docs,
         COALESCE(SUM(CASE WHEN d.type = 'invoice' AND d.status <> 'Cancelled' THEN d.amount ELSE 0 END), 0) AS invoiced,
         COALESCE(SUM(CASE WHEN d.type = 'invoice' AND d.status <> 'Cancelled' THEN d.amount - d.amount_paid ELSE 0 END), 0) AS outstanding,
         TO_CHAR(MAX(d.date), 'YYYY-MM-DD') AS last_date
    FROM customers c
    LEFT JOIN documents d ON d.customer_id = c.id AND d.user_id = c.user_id
   WHERE c.user_id = ?`;

app.get('/api/customers', authenticateToken, async (req, res) => {
  try {
    const [rows] = await getPool().query(`${CUSTOMER_STATS_SQL} GROUP BY c.id ORDER BY c.name`, [req.user.id]);
    res.json(rows.map(customerJson));
  } catch (err) {
    console.error('List customers error:', err);
    res.status(500).json({ error: 'Could not load your customers.' });
  }
});

app.get('/api/customers/:id', authenticateToken, async (req, res) => {
  try {
    const [[c]] = await getPool().query(`${CUSTOMER_STATS_SQL} AND c.id = ? GROUP BY c.id`, [req.user.id, req.params.id]);
    if (!c) return res.status(404).json({ error: 'Customer not found.' });
    const [docs] = await getPool().query(
      `SELECT id, type, number, amount, amount_paid, TO_CHAR(date, 'YYYY-MM-DD') AS date, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date,
              status, templateId, data
         FROM documents WHERE user_id = ? AND customer_id = ? ORDER BY date DESC, created_at DESC`,
      [req.user.id, c.id]
    );
    const parse = (t) => { try { return t ? JSON.parse(t) : null; } catch { return null; } };
    const today = todayIST();
    res.json({
      customer: customerJson(c),
      documents: docs.map(d => ({
        ...d,
        amount: Number(d.amount),
        amount_paid: Number(d.amount_paid),
        status: effectiveStatus(d, today),
        data: parse(d.data),
      })),
    });
  } catch (err) {
    console.error('Get customer error:', err);
    res.status(500).json({ error: 'Could not load this customer.' });
  }
});

app.post('/api/customers', authenticateToken, async (req, res) => {
  const { row, error } = customerFields(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const pool = getPool();
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM customers WHERE user_id = ?', [req.user.id]);
    if (n >= MAX_CUSTOMERS) return res.status(400).json({ error: `You can save up to ${MAX_CUSTOMERS} customers.` });
    const full = await checkStorage(req.user, Buffer.byteLength(Object.values(row).filter(v => v != null).join('')));
    if (full) return res.status(full.status).json(full.body);
    const [r] = await pool.query(...insertSql('customers', { ...row, user_id: req.user.id }));
    const [[c]] = await pool.query('SELECT * FROM customers WHERE id = ?', [r.insertId]);
    res.status(201).json({ customer: customerJson(c) });
  } catch (err) {
    if (isDupEntry(err)) return res.status(409).json({ error: `You already have a customer called "${row.name}".` });
    console.error('Create customer error:', err);
    res.status(500).json({ error: 'Could not save the customer.' });
  }
});

app.put('/api/customers/:id', authenticateToken, async (req, res) => {
  const { row, error } = customerFields(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const pool = getPool();
    const [r] = await pool.query('UPDATE customers SET ? WHERE id = ? AND user_id = ?', [row, req.params.id, req.user.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Customer not found.' });
    const [[c]] = await pool.query('SELECT * FROM customers WHERE id = ?', [req.params.id]);
    res.json({ customer: customerJson(c) });
  } catch (err) {
    if (isDupEntry(err)) return res.status(409).json({ error: `You already have a customer called "${row.name}".` });
    console.error('Update customer error:', err);
    res.status(500).json({ error: 'Could not save the customer.' });
  }
});

// Documents made for the customer are kept (they hold their own copy of the details)
app.delete('/api/customers/:id', authenticateToken, async (req, res) => {
  try {
    const [r] = await getPool().query('DELETE FROM customers WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Customer not found.' });
    res.json({ success: true, message: 'Customer deleted. Their invoices and quotations are kept.' });
  } catch (err) {
    console.error('Delete customer error:', err);
    res.status(500).json({ error: 'Could not delete the customer.' });
  }
});

// Finds (or adds) the saved customer for a document being saved. Never blocks the save.
async function linkCustomer(userId, client) {
  const name = cleanText(client?.name, 150);
  if (!name) return null;
  const pool = getPool();
  try {
    const picked = Number(client?.customerId);
    if (Number.isInteger(picked) && picked > 0) {
      const [[c]] = await pool.query('SELECT id, name FROM customers WHERE id = ? AND user_id = ?', [picked, userId]);
      // Only if the name still matches: the user may have typed a different client over a picked one
      if (c && c.name.toLowerCase() === name.toLowerCase()) return c.id;
    }
    const [[byName]] = await pool.query('SELECT id FROM customers WHERE user_id = ? AND name = ?', [userId, name]);
    if (byName) return byName.id;
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM customers WHERE user_id = ?', [userId]);
    if (n >= MAX_CUSTOMERS) return null;
    const { row } = customerFields(client, false);
    try {
      const [r] = await pool.query(...insertSql('customers', { ...row, user_id: userId }));
      return r.insertId;
    } catch (err) {
      if (!isDupEntry(err)) throw err;
      const [[again]] = await pool.query('SELECT id FROM customers WHERE user_id = ? AND name = ?', [userId, name]);
      return again ? again.id : null;
    }
  } catch (err) {
    console.error('Link customer error:', err);
    return null;
  }
}

const productJson = (p) => ({
  id: p.id,
  name: p.name,
  description: p.description || '',
  hsnCode: p.hsn_code || '',
  price: Number(p.price) || 0,
  taxRate: p.tax_rate === null || p.tax_rate === undefined ? null : Number(p.tax_rate),
  updatedAt: p.updated_at,
});

function productFields(b) {
  const name = cleanText(b?.name, 200);
  if (!name) return { error: 'Enter the product or service name.' };
  const price = Number(b?.price ?? 0);
  if (!Number.isFinite(price) || price < 0 || price > 1e12) return { error: 'Enter a valid price (0 or more).' };
  let taxRate = null;
  if (b?.taxRate !== null && b?.taxRate !== undefined && String(b.taxRate).trim() !== '') {
    taxRate = Number(b.taxRate);
    if (!Number.isFinite(taxRate) || taxRate < 0 || taxRate > 100) return { error: 'GST rate must be between 0 and 100.' };
  }
  const hsn = cleanText(b?.hsnCode, 20)?.replace(/\s+/g, '') || null;
  if (hsn && !/^[0-9]{4,8}$/.test(hsn)) return { error: 'HSN/SAC code should be 4 to 8 digits.' };
  return {
    row: {
      name,
      description: cleanText(b?.description, 500),
      hsn_code: hsn,
      price: Math.round(price * 100) / 100,
      tax_rate: taxRate,
    },
  };
}

app.get('/api/products', authenticateToken, async (req, res) => {
  try {
    const [rows] = await getPool().query('SELECT * FROM products WHERE user_id = ? ORDER BY name', [req.user.id]);
    res.json(rows.map(productJson));
  } catch (err) {
    console.error('List products error:', err);
    res.status(500).json({ error: 'Could not load your products.' });
  }
});

app.post('/api/products', authenticateToken, async (req, res) => {
  const { row, error } = productFields(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const pool = getPool();
    const [[{ n }]] = await pool.query('SELECT COUNT(*) AS n FROM products WHERE user_id = ?', [req.user.id]);
    if (n >= MAX_PRODUCTS) return res.status(400).json({ error: `You can save up to ${MAX_PRODUCTS} products and services.` });
    const full = await checkStorage(req.user, 16 + Buffer.byteLength(Object.values(row).filter(v => v != null).join('')));
    if (full) return res.status(full.status).json(full.body);
    const [r] = await pool.query(...insertSql('products', { ...row, user_id: req.user.id }));
    const [[p]] = await pool.query('SELECT * FROM products WHERE id = ?', [r.insertId]);
    res.status(201).json({ product: productJson(p) });
  } catch (err) {
    if (isDupEntry(err)) return res.status(409).json({ error: `"${row.name}" is already in your list.` });
    console.error('Create product error:', err);
    res.status(500).json({ error: 'Could not save the product.' });
  }
});

app.put('/api/products/:id', authenticateToken, async (req, res) => {
  const { row, error } = productFields(req.body);
  if (error) return res.status(400).json({ error });
  try {
    const pool = getPool();
    const [r] = await pool.query('UPDATE products SET ? WHERE id = ? AND user_id = ?', [row, req.params.id, req.user.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Product not found.' });
    const [[p]] = await pool.query('SELECT * FROM products WHERE id = ?', [req.params.id]);
    res.json({ product: productJson(p) });
  } catch (err) {
    if (isDupEntry(err)) return res.status(409).json({ error: `"${row.name}" is already in your list.` });
    console.error('Update product error:', err);
    res.status(500).json({ error: 'Could not save the product.' });
  }
});

app.delete('/api/products/:id', authenticateToken, async (req, res) => {
  try {
    const [r] = await getPool().query('DELETE FROM products WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'Product not found.' });
    res.json({ success: true });
  } catch (err) {
    console.error('Delete product error:', err);
    res.status(500).json({ error: 'Could not delete the product.' });
  }
});

// ---------- Payments received against invoices ----------
const PAYMENT_METHODS = ['UPI', 'Bank transfer', 'Cash', 'Cheque', 'Card', 'Other'];
const MAX_PAYMENTS_PER_INVOICE = 200;
const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const todayIST = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }); // YYYY-MM-DD
const receiptNumber = (seq) => `RCPT-${String(seq).padStart(4, '0')}`;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// Status of an invoice once payments are recorded (Cancelled is never changed)
function statusFromPayments(current, amount, paid) {
  if (current === 'Cancelled') return current;
  if (paid > 0 && paid >= round2(amount) - 0.005) return 'Paid';
  if (paid > 0) return 'Partially Paid';
  return ['Paid', 'Partially Paid', 'Overdue'].includes(current) ? 'Issued' : current;
}

// Overdue is worked out when read: past the due date and money still owed
function effectiveStatus(doc, today = todayIST()) {
  if (doc.type !== 'invoice') return doc.status;
  const owed = round2(doc.amount) - round2(doc.amount_paid) > 0.005;
  const open = ['Issued', 'Partially Paid', 'Overdue'].includes(doc.status);
  if (open && owed && doc.due_date && String(doc.due_date).slice(0, 10) < today) return 'Overdue';
  if (doc.status === 'Overdue') return round2(doc.amount_paid) > 0 ? 'Partially Paid' : 'Issued';
  return doc.status;
}

async function paymentTotals(conn, userId, docId) {
  const [[r]] = await conn.query(
    'SELECT COALESCE(SUM(amount), 0) AS paid, COUNT(*) AS n FROM document_payments WHERE user_id = ? AND document_id = ?',
    [userId, docId]
  );
  return { paid: round2(r.paid), count: Number(r.n) };
}

// After a payment is added or deleted: the invoice's paid amount, balance and status follow the records
async function syncPayments(conn, userId, docId) {
  const [[doc]] = await conn.query(
    `SELECT type, amount, status, data, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date FROM documents WHERE user_id = ? AND id = ? FOR UPDATE`,
    [userId, docId]
  );
  if (!doc) return null;
  const { paid, count } = await paymentTotals(conn, userId, docId);
  const status = statusFromPayments(doc.status, Number(doc.amount), paid);
  let data = null;
  try { data = doc.data ? JSON.parse(doc.data) : null; } catch { data = null; }
  if (data?.details) {
    data.details.paidAmount = paid;
    data.details.paymentsRecorded = count;
    data.details.status = status;
    try {
      const calc = calculateDocument(data);
      data.totals = calc.totals;
    } catch { /* keep the stored totals */ }
  }
  await conn.query('UPDATE documents SET amount_paid = ?, status = ?, data = COALESCE(?, data) WHERE user_id = ? AND id = ?',
    [paid, status, data ? JSON.stringify(data) : null, userId, docId]);
  return { paid, count, status: effectiveStatus({ ...doc, status, amount_paid: paid }) };
}

const paymentJson = (p) => ({
  id: p.id,
  receiptNumber: receiptNumber(p.receipt_seq),
  amount: Number(p.amount),
  paidOn: p.paid_on,
  method: p.method,
  reference: p.reference || '',
  note: p.note || '',
  createdAt: p.created_at,
});

async function loadInvoiceWithPayments(userId, docId) {
  const pool = getPool();
  const [[doc]] = await pool.query(
    `SELECT id, type, number, clientName, amount, amount_paid, status, templateId, data,
            TO_CHAR(date, 'YYYY-MM-DD') AS date, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date
       FROM documents WHERE user_id = ? AND id = ?`,
    [userId, docId]
  );
  if (!doc) return null;
  const [payments] = await pool.query(
    `SELECT id, receipt_seq, amount, TO_CHAR(paid_on, 'YYYY-MM-DD') AS paid_on, method, reference, note, created_at
       FROM document_payments WHERE user_id = ? AND document_id = ? ORDER BY paid_on, id`,
    [userId, docId]
  );
  let data = {};
  try { data = doc.data ? JSON.parse(doc.data) : {}; } catch { data = {}; }
  const amount = Number(doc.amount);
  const paid = Number(doc.amount_paid);
  return {
    document: {
      id: doc.id,
      type: doc.type,
      number: doc.number,
      clientName: doc.clientName,
      date: doc.date,
      dueDate: doc.due_date,
      amount,
      amountPaid: paid,
      balance: round2(amount - paid),
      status: effectiveStatus(doc),
      currency: data.details?.currency || '₹',
      company: data.company || {},
      client: data.client || {},
      signature: typeof data.signature === 'string' && data.signature.startsWith('data:image/') ? data.signature : '',
      // Older invoices may have a "Paid amount" typed in, without payment records
      typedPaidAmount: payments.length === 0 ? paid : 0,
    },
    payments: payments.map(paymentJson),
  };
}

app.get('/api/documents/:id/payments', authenticateToken, async (req, res) => {
  try {
    const result = await loadInvoiceWithPayments(req.user.id, req.params.id);
    if (!result) return res.status(404).json({ error: 'Document not found.' });
    res.json({ ...result, methods: PAYMENT_METHODS, today: todayIST() });
  } catch (err) {
    console.error('List payments error:', err);
    res.status(500).json({ error: 'Could not load the payments.' });
  }
});

app.post('/api/documents/:id/payments', authenticateToken, async (req, res) => {
  const b = req.body || {};
  const amount = round2(b.amount);
  if (!(amount > 0) || amount > 1e12) return res.status(400).json({ error: 'Enter the amount received.' });
  const paidOn = String(b.paidOn || '');
  if (!ISO_DATE_RE.test(paidOn) || Number.isNaN(Date.parse(paidOn))) return res.status(400).json({ error: 'Enter the date the payment was received.' });
  if (paidOn > todayIST()) return res.status(400).json({ error: 'The payment date cannot be in the future.' });
  if (paidOn < '2000-01-01') return res.status(400).json({ error: 'Please check the payment date.' });
  const method = PAYMENT_METHODS.includes(b.method) ? b.method : null;
  if (!method) return res.status(400).json({ error: 'Choose how the payment was made.' });
  const reference = cleanText(b.reference, 100);
  const note = cleanText(b.note, 500);

  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [[doc]] = await conn.query('SELECT type, number, amount, status FROM documents WHERE user_id = ? AND id = ? FOR UPDATE', [req.user.id, req.params.id]);
    if (!doc) { await conn.rollback(); return res.status(404).json({ error: 'Document not found.' }); }
    if (doc.type !== 'invoice') { await conn.rollback(); return res.status(400).json({ error: 'Payments can only be recorded on invoices.' }); }
    if (doc.status === 'Cancelled') { await conn.rollback(); return res.status(400).json({ error: 'This invoice is cancelled. Change its status back to Issued to record a payment.' }); }
    const { paid, count } = await paymentTotals(conn, req.user.id, req.params.id);
    if (count >= MAX_PAYMENTS_PER_INVOICE) { await conn.rollback(); return res.status(400).json({ error: `An invoice can have up to ${MAX_PAYMENTS_PER_INVOICE} payments.` }); }
    const balance = round2(Number(doc.amount) - paid);
    if (balance <= 0) { await conn.rollback(); return res.status(400).json({ error: 'This invoice is already fully paid.' }); }
    if (amount > balance + 0.005) {
      await conn.rollback();
      return res.status(400).json({ error: `That is more than the balance due (₹${balance.toLocaleString('en-IN')}).` });
    }
    // Receipt numbers run per account; the unique key protects against two at once
    await conn.query('SELECT pg_advisory_xact_lock(1, ?::int)', [req.user.id]); // one receipt number at a time per account
    const [[{ seq }]] = await conn.query('SELECT COALESCE(MAX(receipt_seq), 0) + 1 AS seq FROM document_payments WHERE user_id = ?', [req.user.id]);
    const [r] = await conn.query(
      'INSERT INTO document_payments (user_id, document_id, receipt_seq, amount, paid_on, method, reference, note) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      [req.user.id, req.params.id, seq, amount, paidOn, method, reference, note]
    );
    const sync = await syncPayments(conn, req.user.id, req.params.id);
    await conn.commit();
    await logAudit(req.user.id, 'RECORD_PAYMENT', `${receiptNumber(seq)}: ₹${amount} against invoice ${doc.number}`);
    res.status(201).json({ success: true, paymentId: r.insertId, receiptNumber: receiptNumber(seq), status: sync.status, amountPaid: sync.paid, paymentsCount: sync.count });
  } catch (err) {
    await conn.rollback().catch(() => {});
    if (isDupEntry(err)) return res.status(409).json({ error: 'Another payment was being saved at the same time. Please try again.' });
    console.error('Record payment error:', err);
    res.status(500).json({ error: 'Could not record the payment.' });
  } finally {
    conn.release();
  }
});

app.delete('/api/documents/:id/payments/:paymentId', authenticateToken, async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    await conn.beginTransaction();
    const [[p]] = await conn.query(
      'SELECT receipt_seq, amount FROM document_payments WHERE id = ? AND user_id = ? AND document_id = ? FOR UPDATE',
      [req.params.paymentId, req.user.id, req.params.id]
    );
    if (!p) { await conn.rollback(); return res.status(404).json({ error: 'Payment not found.' }); }
    await conn.query('DELETE FROM document_payments WHERE id = ? AND user_id = ?', [req.params.paymentId, req.user.id]);
    const sync = await syncPayments(conn, req.user.id, req.params.id);
    await conn.commit();
    await logAudit(req.user.id, 'DELETE_PAYMENT', `${receiptNumber(p.receipt_seq)}: ₹${Number(p.amount)}`);
    res.json({ success: true, status: sync?.status, amountPaid: sync?.paid, paymentsCount: sync?.count });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('Delete payment error:', err);
    res.status(500).json({ error: 'Could not delete the payment.' });
  } finally {
    conn.release();
  }
});

// Emails a payment receipt (PDF made in the browser) to the client
app.post('/api/documents/:id/payments/:paymentId/email', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const { message, pdfBase64 } = req.body || {};
  const parseList = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(Boolean);
  const to = parseList(req.body?.to);
  const cc = parseList(req.body?.cc);
  if (to.length === 0) return res.status(400).json({ error: "Enter your client's email address." });
  if (to.length + cc.length > 5) return res.status(400).json({ error: 'You can send to at most 5 addresses at a time.' });
  const bad = [...to, ...cc].find(e => !EMAIL_RE.test(e) || e.length > 254);
  if (bad) return res.status(400).json({ error: `"${bad}" is not a valid email address.` });
  if (typeof pdfBase64 !== 'string' || !pdfBase64) return res.status(400).json({ error: 'The PDF is missing. Please try again.' });
  const pdf = Buffer.from(pdfBase64, 'base64');
  if (pdf.length > MAX_PDF_BYTES) return res.status(400).json({ error: 'The PDF is too large to email (over 6 MB).' });
  if (pdf.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'The attachment is not a PDF.' });
  if (!mailEnabled && IS_PROD) return res.status(503).json({ error: 'Email sending is not set up on this server yet. Please contact support.' });

  try {
    const pool = getPool();
    const result = await loadInvoiceWithPayments(req.user.id, req.params.id);
    const payment = result?.payments.find(p => String(p.id) === String(req.params.paymentId));
    if (!payment) return res.status(404).json({ error: 'Payment not found.' });
    const [[{ c }]] = await pool.query(
      `SELECT COUNT(*) AS c FROM document_emails WHERE user_id = ? AND created_at > (NOW() - INTERVAL '1 day')`, [req.user.id]
    );
    if (c >= EMAILS_PER_DAY) return res.status(429).json({ error: `You can send up to ${EMAILS_PER_DAY} emails a day. Please try again tomorrow.` });

    const businessName = String(result.document.company?.name || req.user.name || 'InvoiceX').trim();
    const label = `Payment receipt ${payment.receiptNumber}`;
    const subject = `${label} for invoice ${result.document.number}`;
    const st = await mailSettings();
    const body = String(message || '').trim().slice(0, 5000)
      || `Thank you for your payment of ₹${payment.amount.toLocaleString('en-IN')} against invoice ${result.document.number}.`;
    const mail = documentMail({ businessName, message: body, viewUrl: null, docLabel: label, poweredBy: st.brand });
    const sent = await sendMail({
      to: to.join(', '), cc: cc.length ? cc.join(', ') : undefined, subject, html: mail.html, settings: st,
      fromName: `${businessName} via ${st.brand}`.slice(0, 80),
      replyTo: req.user.email,
      attachments: [{ filename: `${payment.receiptNumber}.pdf`, content: pdf, contentType: 'application/pdf' }],
    });
    await pool.query(
      'INSERT INTO document_emails (user_id, document_id, recipients, subject, delivered) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, req.params.id, [...to, ...cc].join(', ').slice(0, 1000), subject, sent.delivered ? 1 : 0]
    );
    await logAudit(req.user.id, 'EMAIL_RECEIPT', `Emailed ${payment.receiptNumber} to ${to.join(', ')}`);
    res.json({
      success: true,
      delivered: !!sent.delivered,
      message: sent.delivered
        ? `Receipt sent to ${to.join(', ')}.`
        : 'Email sending is not set up on this server yet, so nothing was sent. (Development: the email was saved to the .dev-mailbox folder.)',
    });
  } catch (err) {
    console.error('Email receipt error:', err);
    res.status(502).json({ error: 'The email could not be sent. Please check the address and try again.' });
  }
});

// ---------- Sharing documents with clients ----------
const DOC_LABEL = (type) => (type === 'quotation' ? 'Quotation' : 'Invoice');
const shareUrl = (token) => appLink(`view/${token}`);
const SHARE_TOKEN_RE = /^[a-f0-9]{32}$/;

async function getOwnDocument(userId, docId) {
  const [[doc]] = await getPool().query(
    'SELECT id, type, number, clientName, amount, templateId, data FROM documents WHERE user_id = ? AND id = ?', [userId, docId]
  );
  return doc || null;
}

async function activeShare(userId, docId) {
  const [[row]] = await getPool().query(
    'SELECT token, views, last_viewed_at, created_at FROM document_shares WHERE user_id = ? AND document_id = ? AND revoked_at IS NULL ORDER BY id DESC LIMIT 1',
    [userId, docId]
  );
  return row || null;
}

async function ensureShare(userId, docId) {
  const existing = await activeShare(userId, docId);
  if (existing) return existing;
  const token = crypto.randomBytes(16).toString('hex');
  await getPool().query('INSERT INTO document_shares (user_id, document_id, token) VALUES (?, ?, ?)', [userId, docId, token]);
  return { token, views: 0, last_viewed_at: null, created_at: new Date() };
}

const shareJson = (sh) => (sh ? { url: shareUrl(sh.token), views: sh.views, last_viewed_at: sh.last_viewed_at, created_at: sh.created_at } : null);

// Sharing status for a document: its link (if any) and recent emails
app.get('/api/documents/:id/share', authenticateToken, async (req, res) => {
  try {
    if (!(await getOwnDocument(req.user.id, req.params.id))) return res.status(404).json({ error: 'Document not found.' });
    const [emails] = await getPool().query(
      'SELECT recipients, subject, delivered, created_at FROM document_emails WHERE user_id = ? AND document_id = ? ORDER BY id DESC LIMIT 5',
      [req.user.id, req.params.id]
    );
    res.json({ link: shareJson(await activeShare(req.user.id, req.params.id)), emails, emailEnabled: mailEnabled });
  } catch (err) {
    console.error('Share status error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Creates the client link (or returns the existing one)
app.post('/api/documents/:id/share', authenticateToken, async (req, res) => {
  try {
    if (!(await getOwnDocument(req.user.id, req.params.id))) return res.status(404).json({ error: 'Document not found.' });
    const sh = await ensureShare(req.user.id, req.params.id);
    res.json({ link: shareJson(sh) });
  } catch (err) {
    console.error('Create share error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Turns the link off; anyone who has it can no longer open the document
app.delete('/api/documents/:id/share', authenticateToken, async (req, res) => {
  try {
    await getPool().query(
      'UPDATE document_shares SET revoked_at = NOW() WHERE user_id = ? AND document_id = ? AND revoked_at IS NULL', [req.user.id, req.params.id]
    );
    res.json({ success: true, message: 'Link turned off.' });
  } catch (err) {
    console.error('Revoke share error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

async function findShare(token) {
  if (!SHARE_TOKEN_RE.test(String(token || ''))) return null;
  const [[row]] = await getPool().query(
    `SELECT s.id AS share_id, s.user_id, s.document_id, d.type, d.number, d.amount, d.templateId, d.data,
            u.role, u.status AS owner_status
       FROM document_shares s
       JOIN documents d ON d.user_id = s.user_id AND d.id = s.document_id
       JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.revoked_at IS NULL`,
    [token]
  );
  return row && row.owner_status === 'active' ? row : null;
}

const publicLimit = makeLimiter({ windowMs: 10 * 60 * 1000, max: 120, key: req => `${clientIp(req)}|public` });

// What the client sees when they open the link (no login)
const omitKeys = (o, keys) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k]) => !keys.includes(k)));

app.get('/api/public/documents/:token', publicLimit, async (req, res) => {
  try {
    const sh = await findShare(req.params.token);
    if (!sh) return res.status(404).json({ error: 'This link is not valid or has been turned off by the sender.' });
    // Count views, but not the owner checking their own link
    if (req.query.preview !== '1') {
      await getPool().query('UPDATE document_shares SET views = views + 1, last_viewed_at = NOW() WHERE id = ?', [sh.share_id]);
    }
    const data = sh.data ? JSON.parse(sh.data) : {};
    res.json({
      type: sh.type,
      number: sh.number,
      amount: Number(sh.amount),
      templateId: sh.templateId,
      document: {
        templateId: sh.templateId,
        // Only what the page shows: no internal ids (document, saved customer) or payment bookkeeping
        company: data.company || {},
        client: omitKeys(data.client, ['customerId']),
        details: omitKeys(data.details, ['documentId', 'paymentsRecorded', 'status']),
        items: (Array.isArray(data.items) ? data.items : []).map((it, i) => ({ ...it, id: i + 1 })),
        totals: data.totals || {},
        notes: data.notes || '',
        terms: data.terms || '',
        signature: data.signature || '',
        styling: data.styling || {},
        layout: data.layout || null,
      },
    });
  } catch (err) {
    console.error('Public document error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// The client downloads the PDF: counts as one of the sender's downloads.
// If the sender is out of downloads, the client can still view and print.
app.post('/api/public/documents/:token/download', publicLimit, async (req, res) => {
  try {
    const sh = await findShare(req.params.token);
    if (!sh) return res.status(404).json({ error: 'This link is not valid or has been turned off by the sender.' });
    const owner = { id: sh.user_id, role: sh.role };
    const r = await consumeDownload(owner, sh.document_id, 'client-pdf', sh.templateId);
    if (!r.ok) return res.status(403).json({ error: 'Downloading is not available for this document right now. You can still print it or save it as PDF from the print window.' });
    res.json({ success: true });
  } catch (err) {
    console.error('Public download error:', err);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

const EMAILS_PER_DAY = 50;
const MAX_PDF_BYTES = 6 * 1024 * 1024;

// Emails the document to the client with the PDF attached (and a link to view it online)
app.post('/api/documents/:id/email', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const { subject, message, pdfBase64, includeLink } = req.body || {};
  const parseList = (v) => (Array.isArray(v) ? v : String(v || '').split(/[,;\s]+/)).map(x => String(x).trim()).filter(Boolean);
  const to = parseList(req.body?.to);
  const cc = parseList(req.body?.cc);
  if (to.length === 0) return res.status(400).json({ error: "Enter your client's email address." });
  if (to.length + cc.length > 5) return res.status(400).json({ error: 'You can send to at most 5 addresses at a time.' });
  const bad = [...to, ...cc].find(e => !EMAIL_RE.test(e) || e.length > 254);
  if (bad) return res.status(400).json({ error: `"${bad}" is not a valid email address.` });
  const subj = String(subject || '').replace(/[\r\n]+/g, ' ').trim().slice(0, 200);
  if (!subj) return res.status(400).json({ error: 'Enter a subject.' });
  const body = String(message || '').trim().slice(0, 5000);
  if (typeof pdfBase64 !== 'string' || !pdfBase64) return res.status(400).json({ error: 'The PDF is missing. Please try again.' });
  const pdf = Buffer.from(pdfBase64, 'base64');
  if (pdf.length > MAX_PDF_BYTES) return res.status(400).json({ error: 'The PDF is too large to email (over 6 MB).' });
  if (pdf.subarray(0, 5).toString() !== '%PDF-') return res.status(400).json({ error: 'The attachment is not a PDF.' });
  if (!mailEnabled && IS_PROD) return res.status(503).json({ error: 'Email sending is not set up on this server yet. Please contact support.' });

  try {
    const pool = getPool();
    const doc = await getOwnDocument(req.user.id, req.params.id);
    if (!doc) return res.status(404).json({ error: 'Save the document first.' });

    // Protects the sending reputation of the service: a daily cap per customer
    const [[{ c }]] = await pool.query(
      `SELECT COUNT(*) AS c FROM document_emails WHERE user_id = ? AND created_at > (NOW() - INTERVAL '1 day')`, [req.user.id]
    );
    if (c >= EMAILS_PER_DAY) return res.status(429).json({ error: `You can send up to ${EMAILS_PER_DAY} emails a day. Please try again tomorrow.` });

    // Sending the PDF counts as one download on the plan
    const used = await consumeDownload(req.user, doc.id, 'email', doc.templateId);
    if (!used.ok) return res.status(used.status).json(used.body);

    const data = doc.data ? JSON.parse(doc.data) : {};
    const businessName = String(data.company?.name || req.user.name || 'InvoiceX').trim();
    const label = `${DOC_LABEL(doc.type)} ${doc.number}`;
    const link = includeLink ? shareUrl((await ensureShare(req.user.id, doc.id)).token) : null;
    const st = await mailSettings();
    const mail = documentMail({ businessName, message: body || `Please find ${label} attached.`, viewUrl: link, docLabel: label, poweredBy: st.brand });
    const filename = `${String(doc.number).replace(/[^a-z0-9._-]+/gi, '_') || 'document'}.pdf`;

    const result = await sendMail({
      to: to.join(', '), cc: cc.length ? cc.join(', ') : undefined, subject: subj, html: mail.html, settings: st,
      fromName: `${businessName} via ${st.brand}`.slice(0, 80),
      replyTo: req.user.email,
      attachments: [{ filename, content: pdf, contentType: 'application/pdf' }],
    });
    await pool.query(
      'INSERT INTO document_emails (user_id, document_id, recipients, subject, delivered) VALUES (?, ?, ?, ?, ?)',
      [req.user.id, doc.id, [...to, ...cc].join(', ').slice(0, 1000), subj, result.delivered ? 1 : 0]
    );
    await logAudit(req.user.id, 'EMAIL_DOCUMENT', `Emailed ${label} to ${to.join(', ')}`);
    res.json({
      success: true,
      delivered: !!result.delivered,
      message: result.delivered
        ? `Sent to ${to.join(', ')}. Replies will come to ${req.user.email}.`
        : 'Email sending is not set up on this server yet, so nothing was sent. (Development: the email was saved to the .dev-mailbox folder.)',
    });
  } catch (err) {
    console.error('Email document error:', err);
    res.status(502).json({ error: 'The email could not be sent. Please check the address and try again.' });
  }
});

// Fetch all Drafts
app.get('/api/drafts', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [drafts] = await pool.query(
      `SELECT id, title, type, TO_CHAR(date, 'YYYY-MM-DD') as date, templateId, data, created_at, updated_at FROM drafts WHERE user_id = ? ORDER BY updated_at DESC`,
      [req.user.id]
    );

    const formattedDrafts = drafts.map(d => ({
      ...d,
      data: JSON.parse(d.data)
    }));

    res.json(formattedDrafts);
  } catch (err) {
    console.error('Error fetching drafts:', err);
    res.status(500).json({ error: 'Internal server error fetching drafts.' });
  }
});

// Save or Update a Draft
app.post('/api/drafts', authenticateToken, async (req, res) => {
  const { id, title, type, date, templateId, data } = req.body;

  if (!id || !title || !type) {
    return res.status(400).json({ error: 'Missing required draft fields.' });
  }

  try {
    await assertTemplateAccess(req.user, templateId);
  } catch (err) {
    return sendAccessError(res, err);
  }

  const pool = getPool();
  const serializedData = typeof data === 'string' ? data : JSON.stringify(data);

  try {
    const full = await checkStorage(req.user,
      await storedDocBytes(req.user.id, serializedData) - await existingDocBytes('drafts', req.user.id, id));
    if (full) return res.status(full.status).json(full.body);
    await pool.query(`
      INSERT INTO drafts (id, user_id, title, type, date, templateId, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, id) DO UPDATE SET
        title = EXCLUDED.title,
        type = EXCLUDED.type,
        date = EXCLUDED.date,
        templateId = EXCLUDED.templateId,
        data = EXCLUDED.data
    `, [id, req.user.id, title, type, date, templateId, serializedData]);

    res.json({ success: true, message: 'Draft saved successfully.' });
  } catch (err) {
    console.error('Error saving draft:', err);
    res.status(500).json({ error: 'Internal server error saving draft.' });
  }
});

// Delete a Draft
app.delete('/api/drafts/:id', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();

  try {
    const [result] = await pool.query('DELETE FROM drafts WHERE id = ? AND user_id = ?', [id, req.user.id]);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Draft not found or unauthorized' });
    }

    res.json({ success: true, message: 'Draft deleted successfully.' });
  } catch (err) {
    console.error('Error deleting draft:', err);
    res.status(500).json({ error: 'Internal server error deleting draft.' });
  }
});

// Convert accepted quotation to invoice
app.post('/api/documents/convert/:quotationId', authenticateToken, async (req, res) => {
  const { quotationId } = req.params;
  const pool = getPool();

  try {
    const [docs] = await pool.query('SELECT * FROM documents WHERE id = ? AND user_id = ?', [quotationId, req.user.id]);
    if (docs.length === 0) {
      return res.status(404).json({ error: 'Quotation not found.' });
    }

    const quotation = docs[0];
    if (quotation.type !== 'quotation') {
      return res.status(400).json({ error: 'Selected document is not a quotation.' });
    }

    try {
      await assertTemplateAccess(req.user, quotation.templateId);
    } catch (err) {
      return sendAccessError(res, err);
    }

    const quotationData = JSON.parse(quotation.data);
    const invoiceTemplateId = await pickInvoiceTemplateFor(req.user, quotation.templateId, !!quotationData.details?.gstEnabled);
    const invoiceNumber = await takeNextNumber(req.user.id, 'invoice');
    const today = new Date().toISOString().split('T')[0];
    
    const dueDateObj = new Date();
    dueDateObj.setDate(dueDateObj.getDate() + 30);
    const defaultDueDate = dueDateObj.toISOString().split('T')[0];

    // The invoice is a new document: it must not reuse the quotation's id, or saving it would overwrite the quotation
    const invoiceDocId = `doc-${crypto.randomUUID()}`;
    const invoiceData = {
      ...quotationData,
      templateId: invoiceTemplateId,
      details: {
        ...quotationData.details,
        documentId: invoiceDocId,
        docType: 'invoice',
        number: invoiceNumber,
        date: today,
        dueDate: defaultDueDate,
        paymentTerms: 'net-30',
        convertedFrom: quotationId,
        status: 'Draft'
      }
    };

    const calculated = calculateDocument(invoiceData);
    invoiceData.totals = calculated.totals;
    invoiceData.items = calculated.items;

    await pool.query("UPDATE documents SET status = 'Converted' WHERE id = ? AND user_id = ?", [quotationId, req.user.id]);

    const draftId = `draft-${invoiceDocId}`;
    const serializedData = JSON.stringify(invoiceData);

    await pool.query(`
      INSERT INTO drafts (id, user_id, title, type, date, templateId, data)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (user_id, id) DO UPDATE SET
        title = EXCLUDED.title,
        type = EXCLUDED.type,
        date = EXCLUDED.date,
        templateId = EXCLUDED.templateId,
        data = EXCLUDED.data
    `, [
      draftId,
      req.user.id,
      `Invoice ${invoiceNumber} (Draft)`,
      'invoice',
      today,
      invoiceTemplateId,
      serializedData
    ]);

    res.json({
      success: true,
      message: 'Quotation successfully converted to Invoice draft.',
      invoiceId: draftId,
      invoiceData
    });
  } catch (err) {
    console.error('Error converting quotation:', err);
    res.status(500).json({ error: 'Internal server error during conversion.' });
  }
});

// Client-side browser logs receiver
// Browser errors (from src/main.jsx). Stored for Admin → Errors; the user is attached when signed in.
const clientLogLimit = makeLimiter({ windowMs: 60 * 1000, max: 20, key: req => `log|${clientIp(req)}` });
app.post('/api/log', clientLogLimit, (req, res) => {
  const { type, message, stack, url } = req.body || {};
  if (!message) return res.sendStatus(204);
  let userId = null;
  try {
    const token = String(req.headers.authorization || '').split(' ')[1];
    if (token) userId = jwt.verify(token, JWT_SECRET)?.id || null;
  } catch { /* not signed in */ }
  const page = String(url || '').replace(/[?&](token|t|u)=[^&#]*/g, '').slice(0, 400); // no secrets from links
  console.log(`[client ${type || 'error'}] ${String(message).slice(0, 300)} @ ${page}`);
  recordError({
    source: 'client', message: `${type === 'UNHANDLED_REJECTION' ? 'Unhandled promise: ' : ''}${String(message)}`,
    stack: stack ? String(stack) : null, context: page || null, userId,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
  });
  res.sendStatus(204);
});

// ---------- Admin: errors ----------
app.get('/api/admin/errors', authenticateAdmin, async (req, res) => {
  const resolved = req.query.status === 'resolved';
  try {
    const [rows] = await getPool().query(
      `SELECT e.id, e.source, e.message, e.stack, e.context, e.user_id, u.email AS user_email, e.user_agent, e.count,
              e.first_seen, e.last_seen, e.resolved_at
         FROM error_logs e LEFT JOIN users u ON u.id = e.user_id
        WHERE e.resolved_at IS ${resolved ? 'NOT ' : ''}NULL
        ORDER BY e.last_seen DESC LIMIT 200`
    );
    const [[counts]] = await getPool().query(
      `SELECT COUNT(*) FILTER (WHERE resolved_at IS NULL) AS open_, COUNT(*) FILTER (WHERE resolved_at IS NULL AND last_seen > NOW() - INTERVAL '1 day') AS today
         FROM error_logs`
    );
    res.json({ errors: rows, open: Number(counts.open_ || 0), last24h: Number(counts.today || 0), backup: await lastBackupInfo() });
  } catch (err) {
    console.error('Admin errors list error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.get('/api/admin/backups', authenticateAdmin, async (req, res) => {
  res.json({ ...(await lastBackupInfo()), backups: listBackups().slice(0, 30) });
});

app.post('/api/admin/backups', authenticateAdmin, async (req, res) => {
  try {
    const r = await backupNow();
    await logAudit(req.user.id, 'DB_BACKUP', `Manual backup ${r.file}`);
    res.json({ success: true, file: r.file, bytes: r.bytes, tables: Object.keys(r.tables).length, ms: r.ms });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.status ? err.message : `Backup failed: ${err.message}` });
  }
});

app.post('/api/admin/errors/:id/resolve', authenticateAdmin, async (req, res) => {
  try {
    const all = req.params.id === 'all';
    const [r] = await getPool().query(
      `UPDATE error_logs SET resolved_at = NOW() WHERE resolved_at IS NULL${all ? '' : ' AND id = ?'}`, all ? [] : [req.params.id]
    );
    res.json({ success: true, resolved: r.affectedRows });
  } catch (err) {
    console.error('Resolve error failed:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Update document status
app.patch('/api/documents/:id/status', authenticateToken, async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const pool = getPool();
  try {
    const [[doc]] = await pool.query(`SELECT type, amount, amount_paid, status, data, TO_CHAR(due_date, 'YYYY-MM-DD') AS due_date FROM documents WHERE id = ? AND user_id = ?`, [id, req.user.id]);
    if (!doc) return res.status(404).json({ error: 'Document not found.' });
    if (!(DOC_STATUSES[doc.type] || []).includes(status)) return res.status(400).json({ error: 'Invalid status.' });
    if (doc.type === 'invoice' && status === 'Overdue') {
      return res.status(400).json({ error: 'Overdue is set automatically once the due date has passed and money is still owed.' });
    }

    let newStatus = status;
    let amountPaid = Number(doc.amount_paid);
    if (doc.type === 'invoice') {
      const { paid, count } = await paymentTotals(pool, req.user.id, id);
      if (count > 0) {
        // With recorded payments, Paid / Partially Paid / Issued follow the payments; only Cancelled can be chosen
        newStatus = status === 'Cancelled' ? 'Cancelled' : statusFromPayments('Issued', Number(doc.amount), paid);
        amountPaid = paid;
      } else if (status === 'Paid') {
        amountPaid = Number(doc.amount);
      } else if (doc.status === 'Paid') {
        amountPaid = 0; // was marked paid without payment records; now it isn't
      }
    }

    let docData = null;
    try { docData = doc.data ? JSON.parse(doc.data) : null; } catch { docData = null; }
    if (docData?.details) {
      docData.details.status = newStatus;
      // The printed "Paid amount" and "Balance due" must match
      if (doc.type === 'invoice' && round2(docData.details.paidAmount) !== round2(amountPaid)) {
        docData.details.paidAmount = amountPaid;
        try { docData.totals = calculateDocument(docData).totals; } catch { /* keep stored totals */ }
      }
    }
    await pool.query(
      'UPDATE documents SET status = ?, amount_paid = ?, data = COALESCE(?, data) WHERE id = ? AND user_id = ?',
      [newStatus, amountPaid, docData ? JSON.stringify(docData) : null, id, req.user.id]
    );
    const shown = effectiveStatus({ type: doc.type, status: newStatus, amount: doc.amount, amount_paid: amountPaid, due_date: doc.due_date });
    res.json({
      success: true,
      status: shown,
      amount_paid: amountPaid,
      message: shown === status ? 'Status updated successfully.' : `This invoice is ${shown} because of its recorded payments or due date.`,
    });
  } catch (err) {
    console.error('Error updating status:', err);
    res.status(500).json({ error: 'Internal server error updating status.' });
  }
});

// Admin Authentication Middleware
function authenticateAdmin(req, res, next) {
  authenticateToken(req, res, () => {
    if (req.user && req.user.role === 'superadmin') {
      next();
    } else {
      res.status(403).json({ error: 'Access denied: Super Admin role required.' });
    }
  });
}

// Audit logging helper
async function logAudit(userId, action, details) {
  const pool = getPool();
  try {
    await pool.query(
      'INSERT INTO audit_logs (user_id, action, details) VALUES (?, ?, ?)',
      [userId, action, typeof details === 'string' ? details : JSON.stringify(details)]
    );
  } catch (err) {
    console.error('Audit log failure:', err);
  }
}

// ==========================================
// CLIENT-FACING / STANDARD USER APIS
// ==========================================

// Get dynamic templates catalog
// ---------- Template files ----------
const TEMPLATES_ROOT = path.resolve('public', 'templates');
const TEMPLATE_ID_RE = /^[a-z0-9][a-z0-9_-]{1,63}$/;
const TEMPLATE_VERSION_RE = /^\d{1,3}\.\d{1,3}\.\d{1,3}$/;

// Resolve a stored relative path and make sure it stays inside public/templates
function resolveTemplateFile(relPath) {
  const abs = path.resolve(relPath);
  if (!abs.startsWith(TEMPLATES_ROOT + path.sep)) {
    throw new Error(`Template path escapes templates folder: ${relPath}`);
  }
  return abs;
}

// version = 'latest' returns the template's current version (or the newest one)
async function getTemplateVersionRow(templateId, version = 'latest') {
  const pool = getPool();
  if (version === 'latest') {
    const [rows] = await pool.query(
      `SELECT tv.* FROM template_versions tv
         LEFT JOIN templates t ON t.id = tv.template_id AND t.current_version_id = tv.id
        WHERE tv.template_id = ?
        ORDER BY (t.id IS NOT NULL) DESC, tv.id DESC
        LIMIT 1`,
      [templateId]
    );
    return rows[0] || null;
  }
  const [rows] = await pool.query(
    'SELECT * FROM template_versions WHERE template_id = ? AND version = ?',
    [templateId, version]
  );
  return rows[0] || null;
}

async function readTemplateFiles(versionRow) {
  const [html, css] = await Promise.all([
    fs.promises.readFile(resolveTemplateFile(versionRow.html_path), 'utf8'),
    fs.promises.readFile(resolveTemplateFile(versionRow.css_path), 'utf8'),
  ]);
  return { html, css };
}

app.get('/api/templates', async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM templates ORDER BY is_premium ASC, created_at DESC');

    // HTML is included for every template so locked ones can still show a preview;
    // actually *using* a template is enforced server-side (documents, drafts, downloads).
    const templatesWithFiles = await Promise.all(rows.map(async (temp) => {
      const base = { ...temp, min_plan_tier: templateMinTier(temp) };
      try {
        const versionRow = await getTemplateVersionRow(temp.id, 'latest');
        if (versionRow) {
          const files = await readTemplateFiles(versionRow);
          return { ...base, ...files, version: versionRow.version };
        }
      } catch (err) {
        // Built-in templates have no files; missing files fall back to metadata only
      }
      return base;
    }));

    res.json(templatesWithFiles);
  } catch (err) {
    console.error('Error fetching templates catalog:', err);
    res.status(500).json({ error: 'Internal server error fetching templates.' });
  }
});

// Get all subscription plans
app.get('/api/plans', async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM subscription_plans ORDER BY price ASC');
    res.json(rows.map(({ rzp_plan_monthly, rzp_plan_yearly, ...p }) => ({ // eslint-disable-line no-unused-vars
      ...p, tier: planTier(p), yearly_total: planPrice(p, 'yearly'),
    })));
  } catch (err) {
    console.error('Error fetching subscription plans:', err);
    res.status(500).json({ error: 'Internal server error fetching plans.' });
  }
});

// Fetch user subscription details & limits
app.get('/api/subscriptions/active', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const plan = await getEffectiveSubscription(req.user.id);
    if (!plan) {
      return res.status(404).json({ error: 'No active subscription found.' });
    }

    // Calculate downloads count in current billing cycle (last 30 days)
    const [downloads] = await pool.query(
      `SELECT COUNT(*) as count FROM download_logs 
       WHERE user_id = ? AND downloaded_at > (NOW() - INTERVAL '30 day')`,
      [req.user.id]
    );

    const [[u]] = await pool.query('SELECT trial_used_at FROM users WHERE id = ?', [req.user.id]);
    const days = await trialDays();
    const { rzp_plan_monthly, rzp_plan_yearly, rzp_subscription_id, ...planOut } = plan; // eslint-disable-line no-unused-vars
    res.json({
      plan: { ...planOut, tier: planTier(plan), is_trial: !!plan.is_trial, auto_renew: !!plan.auto_renew },
      usage: {
        downloads: downloads[0].count
      },
      trial: { available: !u?.trial_used_at && plan.key_name === 'free' && days > 0, days, used: !!u?.trial_used_at },
      extras: summarizeExtras(await getActiveExtras(req.user.id))
    });
  } catch (err) {
    console.error('Error retrieving active subscription:', err);
    res.status(500).json({ error: 'Internal server error fetching subscription.' });
  }
});

// Check download quota (and template access) and log download
// Uses one download from the plan (or an extra-download pack) and logs it.
// Returns { ok: true, count, limit } or { ok: false, status, body }.
async function consumeDownload(user, documentId, format, templateId) {
  const pool = getPool();
  // Fall back to the saved document/draft's template if none was given
  if (!templateId) {
    const [docRows] = await pool.query(
      `SELECT templateId FROM documents WHERE id = ? AND user_id = ?
       UNION ALL
       SELECT templateId FROM drafts WHERE id = ? AND user_id = ?`,
      [documentId, user.id, documentId, user.id]
    );
    templateId = docRows[0]?.templateId;
  }
  try {
    await assertTemplateAccess(user, templateId);
  } catch (err) {
    if (!err?.status) throw err;
    return { ok: false, status: err.status, body: { error: err.message, code: 'PLAN_UPGRADE_REQUIRED' } };
  }

  const plan = await getEffectiveSubscription(user.id);
  if (!plan) return { ok: false, status: 403, body: { error: 'Access denied: No active subscription plan.' } };

  const log = () => pool.query('INSERT INTO download_logs (user_id, document_id, format) VALUES (?, ?, ?)', [user.id, documentId, format]);

  // Unlimited downloads (-1) and super admins
  if (Number(plan.download_limit) === -1 || user.role === 'superadmin') {
    await log();
    return { ok: true, count: 0, limit: -1 };
  }

  const [[{ count }]] = await pool.query(
    `SELECT COUNT(*) AS count FROM download_logs WHERE user_id = ? AND downloaded_at > (NOW() - INTERVAL '30 day')`,
    [user.id]
  );
  // Over the plan's limit: use one download from an extra-download pack, if there is one
  if (count >= plan.download_limit && !(await useExtraDownload(user.id))) {
    return { ok: false, status: 403, body: { success: false, error: 'Monthly download limit exceeded.', limit: plan.download_limit, count } };
  }
  await log();
  return { ok: true, count: count + 1, limit: plan.download_limit };
}

app.post('/api/downloads/check-and-log', authenticateToken, async (req, res) => {
  const { documentId, format, templateId } = req.body;
  if (!documentId || !format || String(format).length > 20) {
    return res.status(400).json({ error: 'documentId and format are required.' });
  }
  try {
    const r = await consumeDownload(req.user, documentId, format, templateId);
    if (!r.ok) return res.status(r.status).json(r.body);
    res.json({ success: true, count: r.count, limit: r.limit });
  } catch (err) {
    console.error('Error logging download:', err);
    res.status(500).json({ error: 'Internal server error checking limits.' });
  }
});

// ---------- Coupons ----------
// Returns a usable coupon for this user or throws { status, message }
// Looks up a usable coupon for this customer and attaches its rewards.
// opts.planId: the plan being bought (checks the code's plan restriction)
// opts.gift: redeeming without a purchase (only codes marked as gift codes)
async function resolveCoupon(code, userId, opts = {}) {
  const pool = getPool();
  const [coupons] = await pool.query(
    'SELECT * FROM coupons WHERE code = ? AND is_active = 1 AND (expiry_date IS NULL OR expiry_date >= CURRENT_DATE)',
    [String(code).trim().toUpperCase()]
  );
  if (coupons.length === 0) {
    throw { status: 400, message: 'Invalid or expired coupon code.' };
  }
  const coupon = coupons[0];
  if (coupon.max_uses !== null && coupon.max_uses !== undefined && coupon.used_count >= coupon.max_uses) {
    throw { status: 400, message: 'This coupon has reached its usage limit.' };
  }
  if (opts.gift && !coupon.redeem_without_purchase) {
    throw { status: 400, message: 'This code can only be used when buying a plan. Enter it in the upgrade window.' };
  }
  const allowed = String(coupon.allowed_plan_ids || '').split(',').map(Number).filter(Boolean);
  if (!opts.gift && opts.planId && allowed.length > 0 && !allowed.includes(Number(opts.planId))) {
    const [plans] = await pool.query('SELECT name FROM subscription_plans WHERE id IN (?)', [allowed]);
    throw { status: 400, message: `This code is only valid with: ${plans.map(p => p.name).join(', ')}.` };
  }
  if (coupon.once_per_user) {
    const [[used]] = await pool.query(
      `SELECT (SELECT COUNT(*) FROM payment_orders WHERE user_id = ? AND coupon_code = ? AND status = 'paid')
            + (SELECT COUNT(*) FROM user_extras WHERE user_id = ? AND coupon_id = ? AND source = 'gift') AS n`,
      [userId, coupon.code, userId, coupon.id]
    );
    if (used.n > 0) {
      throw { status: 400, message: 'You have already used this coupon.' };
    }
  }
  const [rewards] = await pool.query(
    `SELECT r.type, r.amount, r.template_id, r.duration_days, t.name AS template_name
       FROM coupon_rewards r LEFT JOIN templates t ON t.id = r.template_id
      WHERE r.coupon_id = ? ORDER BY r.id`,
    [coupon.id]
  );
  coupon.rewards = rewards;
  coupon.allowed_plan_ids = allowed;
  return coupon;
}

function applyCoupon(price, coupon) {
  if (!coupon) return price;
  if (coupon.discount_type === 'percent') {
    return price * (1 - Math.min(100, Number(coupon.discount_value)) / 100);
  }
  if (coupon.discount_type === 'flat') {
    return Math.max(0, price - Number(coupon.discount_value));
  }
  return price;
}

// Validate upgrade coupons
app.post('/api/subscriptions/validate-coupon', authenticateToken, async (req, res) => {
  const { code, planId } = req.body;
  if (!code) {
    return res.status(400).json({ error: 'Coupon code is required.' });
  }

  try {
    const coupon = await resolveCoupon(code, req.user.id, { planId });
    res.json({
      success: true,
      coupon: {
        code: coupon.code, discount_type: coupon.discount_type, discount_value: coupon.discount_value,
        rewards: coupon.rewards, allowed_plan_ids: coupon.allowed_plan_ids,
      }
    });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Error validating coupon:', err);
    res.status(500).json({ error: 'Internal server error validating coupon.' });
  }
});

// ---------- Payments ----------
function safeEqualHex(a, b) {
  const ba = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}

// Marks an order paid, records the payment and activates/extends the plan - atomically.
// Idempotent: calling it again for an already-paid order does nothing.
const formatInr = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const formatDay = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '-');

// ---------- Subscription billing: periods, activation, GST invoices (Step 5, item 17) ----------
const BILLING_PERIODS = { monthly: { months: 1, label: 'Monthly' }, yearly: { months: 12, label: 'Yearly' } };
const normPeriod = (p) => (p === 'yearly' ? 'yearly' : 'monthly');
const round2m = (n) => Math.round((Number(n) || 0) * 100) / 100;

// Yearly price: set by the admin, or 10 x monthly (two months free)
function planPrice(plan, period) {
  if (normPeriod(period) === 'yearly') {
    return plan.yearly_price !== null && plan.yearly_price !== undefined
      ? Number(plan.yearly_price)
      : round2m(Number(plan.price) * 10);
  }
  return Number(plan.price);
}

// Starts or extends a paid plan inside a transaction.
// Same plan, still running: the new period is added to the end. Anything else starts now.
// Returns { periodStart, periodEnd, replacedRzpSub } (replacedRzpSub: an older auto-renewal to cancel).
// Plan history for the admin reports (renewal / cancellation rates). Never blocks the real work.
async function logSubEvent(db, userId, planId, event, period = null) {
  try {
    await db.query('INSERT INTO subscription_events (user_id, plan_id, event, billing_period) VALUES (?, ?, ?, ?)',
      [userId, planId || null, event, period]);
  } catch (err) {
    console.error('Plan history write failed:', err.message);
  }
}

async function activatePlan(conn, userId, planId, period, { autoRenew = null, rzpSubId = null } = {}) {
  const months = BILLING_PERIODS[normPeriod(period)].months;
  const [[cur]] = await conn.query(
    `SELECT us.plan_id, us.status, us.ends_at, us.auto_renew, us.rzp_subscription_id, us.is_trial, sp.key_name
       FROM user_subscriptions us LEFT JOIN subscription_plans sp ON sp.id = us.plan_id
      WHERE us.user_id = ? FOR UPDATE OF us`,
    [userId]
  );
  const running = cur && cur.plan_id === planId && cur.status === 'active'
    && cur.ends_at && new Date(cur.ends_at).getTime() > Date.now();
  const keepRzp = running && !rzpSubId ? cur.rzp_subscription_id : rzpSubId;
  const renew = autoRenew !== null ? (autoRenew ? 1 : 0) : (running && cur.auto_renew && keepRzp ? 1 : 0);
  const replacedRzpSub = cur?.rzp_subscription_id && cur.rzp_subscription_id !== keepRzp ? cur.rzp_subscription_id : null;
  const onPaidPlan = cur && cur.status === 'active' && cur.key_name && cur.key_name !== 'free'
    && (!cur.ends_at || new Date(cur.ends_at).getTime() > Date.now());
  const event = onPaidPlan && cur.is_trial ? 'trial_converted'
    : running ? 'renewal'
    : onPaidPlan ? 'plan_change'
    : 'new';
  await logSubEvent(conn, userId, planId, event, normPeriod(period));

  if (running) {
    await conn.query(
      `UPDATE user_subscriptions
          SET ends_at = (ends_at + ?::int * INTERVAL '1 month'), billing_period = ?, is_trial = 0,
              auto_renew = ?, rzp_subscription_id = ?, reminder_sent_for = NULL
        WHERE user_id = ?`,
      [months, normPeriod(period), renew, keepRzp || null, userId]
    );
  } else {
    await conn.query(
      `INSERT INTO user_subscriptions (user_id, plan_id, status, billing_period, is_trial, auto_renew, rzp_subscription_id, starts_at, ends_at)
       VALUES (?, ?, 'active', ?, 0, ?, ?, CURRENT_TIMESTAMP, (CURRENT_TIMESTAMP + ?::int * INTERVAL '1 month'))
       ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active', billing_period = EXCLUDED.billing_period,
         is_trial = 0, auto_renew = EXCLUDED.auto_renew, rzp_subscription_id = EXCLUDED.rzp_subscription_id,
         starts_at = CURRENT_TIMESTAMP, ends_at = EXCLUDED.ends_at, reminder_sent_for = NULL, expired_notice_for = NULL`,
      [userId, planId, normPeriod(period), renew, keepRzp || null, months]
    );
  }
  const [[after]] = await conn.query(
    `SELECT TO_CHAR(ends_at, 'YYYY-MM-DD') AS end_day,
            TO_CHAR((ends_at - ?::int * INTERVAL '1 month'), 'YYYY-MM-DD') AS start_day
       FROM user_subscriptions WHERE user_id = ?`,
    [months, userId]
  );
  return { periodStart: after?.start_day || null, periodEnd: after?.end_day || null, replacedRzpSub };
}

// Stops an auto-renewal at Razorpay (best effort; used when the customer switches plan or cancels)
async function cancelRzpSubscription(subId) {
  if (!subId) return;
  try {
    if (!String(subId).startsWith('sub_mock_') && razorpayInstance) {
      await razorpayInstance.subscriptions.cancel(subId, false);
    }
  } catch (err) {
    // Already cancelled or completed at Razorpay: nothing left to stop
    console.warn(`Could not cancel Razorpay subscription ${subId}:`, err?.error?.description || err.message);
  }
  await getPool().query("UPDATE rzp_subscriptions SET status = 'cancelled' WHERE id = ? AND status <> 'cancelled'", [subId]);
}

const GST_STATE_RE = /^(\d{2})/;
const stateCodeOf = (gstinOrState) => (String(gstinOrState || '').trim().match(GST_STATE_RE) || [])[1] || '';

// Indian financial year (April-March), by the date in India
function financialYear(d = new Date()) {
  const ist = new Date(d.getTime() + 5.5 * 3600 * 1000);
  const y = ist.getUTCFullYear();
  const start = ist.getUTCMonth() >= 3 ? y : y - 1;
  return { fy: `${start}-${String((start + 1) % 100).padStart(2, '0')}`, short: `${String(start % 100).padStart(2, '0')}-${String((start + 1) % 100).padStart(2, '0')}` };
}

const BILLING_SETTING_KEYS = ['legal_business_name', 'legal_address', 'legal_city', 'legal_phone', 'email_support_address',
  'billing_gstin', 'billing_state', 'billing_sac', 'billing_gst_rate', 'billing_invoice_prefix'];

// Creates the GST invoice for one subscription payment (prices include GST).
// Without our GSTIN set in Admin -> Settings, a bill of supply without tax is issued instead.
async function createSubscriptionInvoice(conn, { userId, paymentRowId, transactionId, planName, period, periodStart, periodEnd, total, issuedAt }) {
  const [[existing]] = await conn.query('SELECT * FROM subscription_invoices WHERE transaction_id = ?', [transactionId]);
  if (existing) return existing;

  const st = await getSettings(BILLING_SETTING_KEYS);
  const [[u]] = await conn.query('SELECT name, email FROM users WHERE id = ?', [userId]);
  const [[cp]] = await conn.query('SELECT name, gstNumber, state, address FROM company_profiles WHERE user_id = ?', [userId]);

  const sellerGstin = String(st.billing_gstin || '').trim().toUpperCase();
  const registered = sellerGstin.length === 15;
  const rate = registered ? Math.max(0, Number(st.billing_gst_rate) || 0) : 0;
  const amount = round2m(total);
  const sellerCode = stateCodeOf(sellerGstin) || stateCodeOf(st.billing_state);
  const buyerGstin = String(cp?.gstNumber || '').trim().toUpperCase();
  const buyerCode = stateCodeOf(buyerGstin) || stateCodeOf(cp?.state) || sellerCode;
  const intra = !buyerCode || buyerCode === sellerCode;
  // The price includes GST. CGST and SGST must be equal, so each half is worked out
  // from the taxable value, and the taxable value takes up any paisa left over.
  const base = amount / (1 + rate / 100);
  const cgst = intra ? round2m(base * rate / 200) : 0;
  const sgst = cgst;
  const igst = intra ? 0 : round2m(amount - round2m(base));
  const taxable = round2m(amount - cgst - sgst - igst);

  const issued = issuedAt ? new Date(issuedAt) : new Date();
  const { fy, short } = financialYear(issued);
  await conn.query('SELECT pg_advisory_xact_lock(2, hashtext(?))', [fy]); // invoice numbers are issued one at a time
  const [[{ next }]] = await conn.query('SELECT COALESCE(MAX(seq), 0) + 1 AS next FROM subscription_invoices WHERE fy = ?', [fy]);
  const prefix = String(st.billing_invoice_prefix || 'IX').replace(/[^A-Za-z0-9]/g, '').slice(0, 4) || 'IX';
  const number = `${prefix}/${short}/${String(next).padStart(5, '0')}`; // GST rule: at most 16 characters

  const seller = {
    name: st.legal_business_name || 'InvoiceX', address: [st.legal_address, st.legal_city].filter(Boolean).join(', '),
    phone: st.legal_phone || '', email: st.email_support_address || '', gstin: registered ? sellerGstin : '',
    state: st.billing_state || '',
  };
  const buyer = {
    name: cp?.name || u?.name || '', contact: u?.name || '', email: u?.email || '',
    gstin: buyerGstin.length === 15 ? buyerGstin : '', state: cp?.state || '', address: cp?.address || '',
  };
  const [ins] = await conn.query(
    `INSERT INTO subscription_invoices (invoice_number, fy, seq, user_id, payment_id, transaction_id, issued_at, doc_kind,
       seller, buyer, plan_name, billing_period, period_start, period_end, sac, taxable_value, cgst, sgst, igst, gst_rate, total)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [number, fy, next, userId, paymentRowId || null, transactionId, issued, registered ? 'tax_invoice' : 'bill_of_supply',
     JSON.stringify(seller), JSON.stringify(buyer), planName, normPeriod(period), periodStart || null, periodEnd || null,
     String(st.billing_sac || '997331').slice(0, 10), taxable, cgst, sgst, igst, rate, amount]
  );
  const [[row]] = await conn.query('SELECT * FROM subscription_invoices WHERE id = ?', [ins.insertId]);
  return row;
}

function subscriptionInvoiceJson(inv) {
  const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v || {});
  return {
    id: inv.id, number: inv.invoice_number, kind: inv.doc_kind, issuedAt: inv.issued_at,
    seller: parse(inv.seller), buyer: parse(inv.buyer),
    planName: inv.plan_name, billingPeriod: inv.billing_period, periodStart: inv.period_start, periodEnd: inv.period_end,
    sac: inv.sac, taxableValue: Number(inv.taxable_value), cgst: Number(inv.cgst), sgst: Number(inv.sgst),
    igst: Number(inv.igst), gstRate: Number(inv.gst_rate), total: Number(inv.total), transactionId: inv.transaction_id,
  };
}

async function sendReceiptEmail({ userId, planId, amount, couponCode, paymentId, orderId, invoice }) {
  const pool = getPool();
  const [[u]] = await pool.query('SELECT name, email FROM users WHERE id = ?', [userId]);
  const [[plan]] = await pool.query('SELECT name FROM subscription_plans WHERE id = ?', [planId]);
  const [[sub]] = await pool.query('SELECT ends_at, auto_renew, billing_period FROM user_subscriptions WHERE user_id = ?', [userId]);
  if (!u) return;
  const rows = [
    ['Plan', `${plan?.name || `Plan ${planId}`} (${BILLING_PERIODS[normPeriod(sub?.billing_period)].label})`],
    ['Amount paid', formatInr(amount)],
    ...(couponCode ? [['Code used', couponCode]] : []),
    [sub?.auto_renew ? 'Renews on' : 'Valid until', formatDay(sub?.ends_at)],
    ...(invoice ? [['Invoice no.', invoice.invoice_number]] : []),
    ['Payment ID', paymentId],
    ...(orderId ? [['Order ID', orderId]] : []),
    ['Date', formatDay(new Date())],
  ];
  const invoiceUrl = invoice?.payment_id ? appLink(`billing-invoice/${invoice.payment_id}`) : null;
  await deliver(u.email, (st) => receiptMail({ name: u.name, brand: st.brand, rows, supportEmail: st.email_support_address, invoiceUrl }));
}

async function fulfillOrder(orderId, paymentId) {
  const conn = await getPool().getConnection();
  let replacedRzpSub = null;
  try {
    await conn.beginTransaction();
    const [orders] = await conn.query('SELECT * FROM payment_orders WHERE order_id = ? FOR UPDATE', [orderId]);
    if (orders.length === 0) throw { status: 404, message: 'Order not found.' };
    const order = orders[0];
    if (order.status === 'paid') {
      await conn.commit();
      return { order, alreadyProcessed: true };
    }
    if (order.status !== 'created') throw { status: 400, message: `Order is ${order.status}.` };

    const [payIns] = await conn.query(
      `INSERT INTO payments (user_id, plan_id, billing_period, amount, currency, gateway, transaction_id, order_id, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'successful')`,
      [order.user_id, order.plan_id, normPeriod(order.billing_period), order.amount_paise / 100, order.currency,
       order.gateway === 'mock' ? 'Mock Payment' : 'Razorpay', paymentId, order.order_id]
    );
    await conn.query(
      "UPDATE payment_orders SET status = 'paid', payment_id = ?, paid_at = CURRENT_TIMESTAMP WHERE id = ?",
      [paymentId, order.id]
    );
    if (order.coupon_code) {
      await conn.query('UPDATE coupons SET used_count = used_count + 1 WHERE code = ?', [order.coupon_code]);
    }

    const period = await activatePlan(conn, order.user_id, order.plan_id, order.billing_period);
    replacedRzpSub = period.replacedRzpSub;

    // Rewards carried by the promo code, delivered only now that the payment is confirmed
    let rewardsGiven = 0;
    if (order.coupon_code) {
      const [[coupon]] = await conn.query('SELECT id FROM coupons WHERE code = ?', [order.coupon_code]);
      if (coupon) {
        const [rewards] = await conn.query('SELECT type, amount, template_id, duration_days FROM coupon_rewards WHERE coupon_id = ?', [coupon.id]);
        const given = await grantExtras(conn, order.user_id, rewards, { source: 'coupon', coupon_id: coupon.id, order_id: order.order_id });
        rewardsGiven = given.length;
      }
    }

    const [[plan]] = await conn.query('SELECT name FROM subscription_plans WHERE id = ?', [order.plan_id]);
    const invoice = await createSubscriptionInvoice(conn, {
      userId: order.user_id, paymentRowId: payIns.insertId, transactionId: paymentId, planName: plan?.name || 'Plan',
      period: order.billing_period, periodStart: period.periodStart, periodEnd: period.periodEnd, total: order.amount_paise / 100,
    });

    await conn.commit();
    if (rewardsGiven) await logAudit(order.user_id, 'COUPON_REWARDS', `Order ${order.order_id}: ${rewardsGiven} reward(s) from ${order.coupon_code}`);
    await logAudit(order.user_id, 'PLAN_PURCHASE',
      `Order ${order.order_id} paid (${paymentId}) - plan ID ${order.plan_id}, ${normPeriod(order.billing_period)}, ₹${order.amount_paise / 100}, invoice ${invoice.invoice_number}`);
    if (replacedRzpSub) cancelRzpSubscription(replacedRzpSub).catch(() => {});
    sendReceiptEmail({
      userId: order.user_id, planId: order.plan_id, amount: order.amount_paise / 100, couponCode: order.coupon_code,
      paymentId, orderId: order.order_id, invoice,
    }).catch(() => {});
    return { order, alreadyProcessed: false };
  } catch (err) {
    await conn.rollback();
    if (isDuplicateKey(err)) throw { status: 409, message: 'This payment has already been used.' };
    throw err;
  } finally {
    conn.release();
  }
}

// One charge of an auto-renewing Razorpay subscription (the first one, and every renewal).
// Safe to call twice for the same payment (checkout callback and webhook both arrive).
async function chargeSubscription(subId, paymentId, amountPaise) {
  const conn = await getPool().getConnection();
  let replacedRzpSub = null;
  try {
    await conn.beginTransaction();
    const [[sub]] = await conn.query('SELECT * FROM rzp_subscriptions WHERE id = ? FOR UPDATE', [subId]);
    if (!sub) throw { status: 404, message: 'Subscription not found.' };
    const [[dup]] = await conn.query('SELECT id FROM payments WHERE transaction_id = ?', [paymentId]);
    if (dup) {
      await conn.commit();
      return { alreadyProcessed: true, sub };
    }
    if (sub.status === 'cancelled' || sub.status === 'completed') {
      // A charge that raced a cancellation is still honoured: the customer paid for it
      console.warn(`Charge ${paymentId} arrived for ${sub.status} subscription ${subId}; recording it.`);
    }
    const amount = (Number(amountPaise) || sub.amount_paise) / 100;
    const [payIns] = await conn.query(
      `INSERT INTO payments (user_id, plan_id, billing_period, amount, currency, gateway, transaction_id, subscription_id, status)
       VALUES (?, ?, ?, ?, 'INR', ?, ?, ?, 'successful')`,
      [sub.user_id, sub.plan_id, sub.billing_period, amount, sub.gateway === 'mock' ? 'Mock Payment' : 'Razorpay', paymentId, subId]
    );
    const keepOn = sub.status !== 'cancelled' && sub.status !== 'completed';
    const period = await activatePlan(conn, sub.user_id, sub.plan_id, sub.billing_period, {
      autoRenew: keepOn, rzpSubId: keepOn ? subId : null,
    });
    replacedRzpSub = period.replacedRzpSub;
    if (keepOn) await conn.query("UPDATE rzp_subscriptions SET status = 'active' WHERE id = ?", [subId]);
    const [[plan]] = await conn.query('SELECT name FROM subscription_plans WHERE id = ?', [sub.plan_id]);
    const invoice = await createSubscriptionInvoice(conn, {
      userId: sub.user_id, paymentRowId: payIns.insertId, transactionId: paymentId, planName: plan?.name || 'Plan',
      period: sub.billing_period, periodStart: period.periodStart, periodEnd: period.periodEnd, total: amount,
    });
    await conn.commit();
    await logAudit(sub.user_id, 'PLAN_RENEWAL',
      `Auto-renewal ${subId} charged (${paymentId}) - plan ID ${sub.plan_id}, ${sub.billing_period}, ₹${amount}, invoice ${invoice.invoice_number}`);
    if (replacedRzpSub && replacedRzpSub !== subId) cancelRzpSubscription(replacedRzpSub).catch(() => {});
    sendReceiptEmail({ userId: sub.user_id, planId: sub.plan_id, amount, paymentId, invoice }).catch(() => {});
    return { alreadyProcessed: false, sub };
  } catch (err) {
    await conn.rollback();
    if (isDuplicateKey(err)) return { alreadyProcessed: true };
    throw err;
  } finally {
    conn.release();
  }
}

// Razorpay plan used for auto-renewal of one of our plans (created once, reused)
async function ensureRzpPlan(plan, period) {
  const col = period === 'yearly' ? 'rzp_plan_yearly' : 'rzp_plan_monthly';
  if (plan[col]) return plan[col];
  const created = await razorpayInstance.plans.create({
    period: period === 'yearly' ? 'yearly' : 'monthly',
    interval: 1,
    item: {
      name: `InvoiceX ${plan.name} (${BILLING_PERIODS[period].label})`,
      amount: Math.round(planPrice(plan, period) * 100),
      currency: 'INR',
    },
    notes: { plan_id: String(plan.id), period },
  });
  await getPool().query(`UPDATE subscription_plans SET ${col} = ? WHERE id = ?`, [created.id, plan.id]);
  return created.id;
}

// ---------- Plan expiry, reminders and the trial ----------
const AUTO_RENEW_GRACE_MS = 2 * 24 * 3600 * 1000; // a renewal charge can arrive a little after the period ends

// Moves an ended paid plan (or trial) back to Free and emails the customer once.
async function expireSubscription(userId, sub, freePlan) {
  const [r] = await getPool().query(
    `UPDATE user_subscriptions
        SET plan_id = ?, status = 'active', starts_at = CURRENT_TIMESTAMP, ends_at = NULL, billing_period = 'monthly',
            is_trial = 0, auto_renew = 0, rzp_subscription_id = NULL, expired_notice_for = ?
      WHERE user_id = ? AND plan_id = ? AND ends_at = ?`,
    [freePlan.id, sub.ends_at, userId, sub.id, sub.ends_at]
  );
  if (r.affectedRows !== 1) return; // another request already did it
  await logSubEvent(getPool(), userId, sub.id, sub.is_trial ? 'trial_ended' : 'ended');
  if (sub.rzp_subscription_id) cancelRzpSubscription(sub.rzp_subscription_id).catch(() => {});
  const [[u]] = await getPool().query('SELECT name, email FROM users WHERE id = ?', [userId]);
  if (!u) return;
  const what = sub.is_trial ? `Your free ${sub.name} trial` : `Your ${sub.name}`;
  deliver(u.email, (st) => noticeMail({
    brand: st.brand, name: u.name,
    subject: sub.is_trial ? `Your ${sub.name} trial has ended` : `Your ${sub.name} has ended`,
    heading: sub.is_trial ? 'Your trial has ended' : 'Your plan has ended',
    paragraphs: [
      `${escapeHtml(what)} ended on ${escapeHtml(formatDay(sub.ends_at))}. Your account is now on the ${escapeHtml(freePlan.name)}.`,
      'All your invoices, quotations, customers and products are safe. Premium templates and the higher download limit come back as soon as you pick a plan.',
    ],
    button: { label: 'Choose a plan', url: appLink('account', { tab: 'overview' }) },
  })).catch(() => {});
}

// Emails 3 days before a paid plan or trial ends (or renews), once per period
async function sendPlanReminders() {
  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT us.user_id, us.ends_at, us.is_trial, us.auto_renew, us.billing_period, sp.id AS plan_id, sp.name AS plan_name,
            sp.price, sp.yearly_price, u.name, u.email
       FROM user_subscriptions us
       JOIN subscription_plans sp ON sp.id = us.plan_id
       JOIN users u ON u.id = us.user_id
      WHERE sp.key_name <> 'free' AND us.status = 'active' AND u.status = 'active'
        AND us.ends_at > NOW() AND us.ends_at <= (NOW() + INTERVAL '3 day')
        AND (us.reminder_sent_for IS NULL OR us.reminder_sent_for <> us.ends_at)`
  );
  for (const s of rows) {
    const [claim] = await pool.query(
      'UPDATE user_subscriptions SET reminder_sent_for = ends_at WHERE user_id = ? AND ends_at = ? AND (reminder_sent_for IS NULL OR reminder_sent_for <> ends_at)',
      [s.user_id, s.ends_at]
    );
    if (claim.affectedRows !== 1) continue;
    const day = formatDay(s.ends_at);
    let subject, heading, paragraphs, button;
    if (s.is_trial) {
      subject = `Your ${s.plan_name} trial ends on ${day}`;
      heading = 'Your trial ends soon';
      paragraphs = [`Your free ${escapeHtml(s.plan_name)} trial ends on <strong>${escapeHtml(day)}</strong>. After that your account moves to the Free plan; nothing is charged.`,
        'To keep premium templates and the higher download limit, choose a plan before then.'];
      button = { label: 'Choose a plan', url: appLink('account', { tab: 'overview' }) };
    } else if (s.auto_renew) {
      const amount = planPrice({ price: s.price, yearly_price: s.yearly_price }, s.billing_period);
      subject = `Your ${s.plan_name} renews on ${day}`;
      heading = 'Your plan renews soon';
      paragraphs = [`Your ${escapeHtml(s.plan_name)} (${BILLING_PERIODS[normPeriod(s.billing_period)].label.toLowerCase()}) renews automatically on <strong>${escapeHtml(day)}</strong> for <strong>${escapeHtml(formatInr(amount))}</strong>, charged to the payment method you used with Razorpay.`,
        'Nothing to do if you want to continue. To stop it, turn off auto-renew on your Account page before that date.'];
      button = { label: 'Manage my plan', url: appLink('account', { tab: 'billing' }) };
    } else {
      subject = `Your ${s.plan_name} ends on ${day}`;
      heading = 'Your plan ends soon';
      paragraphs = [`Your ${escapeHtml(s.plan_name)} ends on <strong>${escapeHtml(day)}</strong>. After that your account moves to the Free plan.`,
        'Renew now to keep premium templates and your download limit. Renewing early adds the new period to the end of the current one, so you lose nothing.'];
      button = { label: 'Renew my plan', url: appLink('account', { tab: 'overview' }) };
    }
    await deliver(s.email, (st) => noticeMail({ brand: st.brand, name: s.name, subject, heading, paragraphs, button }));
  }
  return rows.length;
}

// Ends plans that are past their end date even if the customer never comes back
async function expireDuePlans() {
  const pool = getPool();
  const freePlan = await getFreePlan(pool);
  if (!freePlan) return 0;
  const [rows] = await pool.query(
    `SELECT us.user_id, us.ends_at, us.is_trial, us.auto_renew, us.rzp_subscription_id, sp.id, sp.name
       FROM user_subscriptions us JOIN subscription_plans sp ON sp.id = us.plan_id
      WHERE sp.key_name <> 'free' AND us.ends_at IS NOT NULL
        AND us.ends_at < CASE WHEN us.auto_renew = 1 THEN NOW() - INTERVAL '2 day' ELSE NOW() END`
  );
  for (const s of rows) await expireSubscription(s.user_id, s, freePlan);
  return rows.length;
}

// ---------- Daily database backup (Step 5 item 24) ----------
// On in production (turn off with BACKUP_ENABLED=0), or anywhere with BACKUP_ENABLED=1.
const BACKUPS_ON = process.env.BACKUP_ENABLED === '1' || (IS_PROD && process.env.BACKUP_ENABLED !== '0');
let backupRunning = false;
let lastBackupError = null;

async function lastBackupInfo() {
  const latest = listBackups()[0] || null;
  return { enabled: BACKUPS_ON, dir: BACKUP_DIR, latest, running: backupRunning, lastError: lastBackupError };
}

async function backupNow() {
  if (backupRunning) throw Object.assign(new Error('A backup is already running.'), { status: 409 });
  backupRunning = true;
  try {
    const r = await runBackup();
    lastBackupError = null;
    console.log(`Backup saved: ${r.file} (${(r.bytes / 1024).toFixed(0)} KB, ${Object.keys(r.tables).length} tables, ${r.ms} ms)${r.removed.length ? `; removed ${r.removed.length} old` : ''}`);
    return r;
  } catch (err) {
    lastBackupError = { message: err.message, at: new Date().toISOString() };
    console.error('Database backup failed:', err);
    throw err;
  } finally {
    backupRunning = false;
  }
}

// Runs from the 30-minute job: a new backup once the latest is a day old
async function dailyBackupIfDue() {
  if (!BACKUPS_ON || backupRunning) return;
  const latest = listBackups()[0];
  if (latest && Date.now() - latest.created_at.getTime() < 24 * 60 * 60 * 1000) return;
  await backupNow().catch(() => {});
}

let billingJobsRunning = false;
async function runBillingJobs() {
  if (billingJobsRunning) return;
  billingJobsRunning = true;
  try {
    await expireDuePlans();
    await sendPlanReminders();
  } catch (err) {
    console.error('Billing jobs failed:', err);
  } finally {
    billingJobsRunning = false;
  }
  await dailyBackupIfDue();
}

// Emails the admin about a new or returning error (throttled in monitor.js)
async function sendErrorAlert(e) {
  const st = await mailSettings();
  const to = process.env.ALERT_EMAIL || st.email_support_address;
  if (!to) return;
  await deliver(to, (s2) => noticeMail({
    brand: s2.brand,
    subject: `[${s2.brand} error] ${e.message.slice(0, 80)}`,
    heading: e.isNew ? 'A new error happened' : 'An error is still happening',
    paragraphs: [`<strong>${escapeHtml(e.message)}</strong>`, `Seen ${e.count} time(s). Where: ${escapeHtml(e.context || e.source)}.`],
    rows: e.stack ? [['First line', String(e.stack).split('\n').slice(0, 2).join(' ').slice(0, 300)]] : undefined,
    button: { label: 'Open Admin → Errors', url: appLink('admin', { tab: 'errors' }) },
  }));
}

// Step 1: create an order. Price is computed here, never trusted from the client.
app.post('/api/subscriptions/razorpay-order', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const { planId, couponCode } = req.body;
  const billingPeriod = normPeriod(req.body.billingPeriod);
  if (!planId) {
    return res.status(400).json({ error: 'planId is required.' });
  }

  const pool = getPool();
  try {
    const [plans] = await pool.query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    if (plans.length === 0) {
      return res.status(400).json({ error: 'Target plan does not exist.' });
    }
    const plan = plans[0];
    if (Number(plan.price) <= 0) {
      return res.status(400).json({ error: 'The Free plan does not require a payment.' });
    }

    let coupon = null;
    if (couponCode) {
      try {
        coupon = await resolveCoupon(couponCode, req.user.id, { planId: plan.id });
      } catch (err) {
        if (err.status) return res.status(err.status).json({ error: err.message });
        throw err;
      }
    }

    // Razorpay works in paise; minimum order is ₹1
    const amountPaise = Math.round(applyCoupon(planPrice(plan, billingPeriod), coupon) * 100);
    if (amountPaise < 100) {
      return res.status(400).json({ error: 'Order total must be at least ₹1 after discounts.' });
    }

    let orderId;
    let gateway;
    if (PAYMENT_MODE === 'mock') {
      orderId = `order_mock_${crypto.randomUUID().replace(/-/g, '')}`;
      gateway = 'mock';
    } else {
      if (!razorpayInstance) {
        return res.status(503).json({ error: 'Payments are not configured yet. Please contact support.' });
      }
      try {
        const order = await razorpayInstance.orders.create({
          amount: amountPaise,
          currency: 'INR',
          receipt: `u${req.user.id}_p${plan.id}_${Date.now()}`, // Razorpay limit: 40 chars
          notes: { user_id: String(req.user.id), plan_id: String(plan.id), period: billingPeriod, coupon: coupon?.code || '' }
        });
        orderId = order.id;
        gateway = 'razorpay';
      } catch (sdkError) {
        console.error('Razorpay order creation failed:', sdkError?.error || sdkError);
        return res.status(502).json({ error: 'Could not start the payment with Razorpay. Please try again.' });
      }
    }

    await pool.query(
      `INSERT INTO payment_orders (order_id, user_id, plan_id, billing_period, amount_paise, currency, coupon_code, gateway, status)
       VALUES (?, ?, ?, ?, ?, 'INR', ?, ?, 'created')`,
      [orderId, req.user.id, plan.id, billingPeriod, amountPaise, coupon?.code || null, gateway]
    );

    res.json({
      success: true,
      is_mock: gateway === 'mock',
      key_id: gateway === 'razorpay' ? RAZORPAY_KEY_ID : null,
      order_id: orderId,
      amount: amountPaise,
      currency: 'INR',
      plan_name: plan.name,
      billing_period: billingPeriod
    });
  } catch (err) {
    console.error('Error creating Razorpay order:', err);
    res.status(500).json({ error: 'Internal server error creating Razorpay order.' });
  }
});

// Step 2: verify the payment for an order this user created, then activate the plan.
// The plan and amount come from the stored order - not from the request.
app.post('/api/subscriptions/upgrade', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;
  if (!razorpay_order_id) {
    return res.status(400).json({ error: 'razorpay_order_id is required.' });
  }

  const pool = getPool();
  try {
    const [orders] = await pool.query(
      'SELECT * FROM payment_orders WHERE order_id = ? AND user_id = ?',
      [razorpay_order_id, req.user.id]
    );
    if (orders.length === 0) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    const order = orders[0];
    if (order.status === 'paid') {
      return res.json({ success: true, message: 'Plan already activated.', transactionId: order.payment_id });
    }

    let paymentId;
    if (order.gateway === 'mock') {
      if (PAYMENT_MODE !== 'mock') {
        return res.status(400).json({ error: 'Mock orders cannot be completed while real payments are enabled.' });
      }
      paymentId = `pay_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    } else {
      if (!razorpay_payment_id || !razorpay_signature) {
        return res.status(400).json({ error: 'razorpay_payment_id and razorpay_signature are required.' });
      }
      if (!razorpayInstance) {
        return res.status(503).json({ error: 'Payments are not configured.' });
      }

      const expected = crypto
        .createHmac('sha256', RAZORPAY_KEY_SECRET)
        .update(`${order.order_id}|${razorpay_payment_id}`)
        .digest('hex');
      if (!safeEqualHex(expected, razorpay_signature)) {
        return res.status(400).json({ error: 'Payment signature verification failed.' });
      }

      // Confirm with Razorpay that this payment belongs to this order and the full amount was paid
      const payment = await razorpayInstance.payments.fetch(razorpay_payment_id);
      if (payment.order_id !== order.order_id || Number(payment.amount) !== Number(order.amount_paise)) {
        return res.status(400).json({ error: 'Payment does not match this order.' });
      }
      if (payment.status === 'authorized') {
        await razorpayInstance.payments.capture(razorpay_payment_id, order.amount_paise, order.currency);
      } else if (payment.status !== 'captured') {
        return res.status(400).json({ error: `Payment is not complete (status: ${payment.status}).` });
      }
      paymentId = razorpay_payment_id;
    }

    await fulfillOrder(order.order_id, paymentId);
    res.json({ success: true, message: 'Plan upgraded successfully.', transactionId: paymentId });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Subscription upgrade error:', err?.error || err);
    res.status(500).json({ error: 'Internal server error upgrading plan.' });
  }
});

// Auto-renewal, step 1: start a Razorpay subscription. The first charge happens in checkout;
// Razorpay then charges every month/year by itself (webhook: subscription.charged).
// Promo codes only work with a one-time payment.
app.post('/api/subscriptions/razorpay-subscription', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const planId = Number(req.body.planId);
  const billingPeriod = normPeriod(req.body.billingPeriod);
  try {
    const [[plan]] = await getPool().query('SELECT * FROM subscription_plans WHERE id = ?', [planId]);
    if (!plan) return res.status(400).json({ error: 'Target plan does not exist.' });
    if (Number(plan.price) <= 0) return res.status(400).json({ error: 'The Free plan does not require a payment.' });
    const amountPaise = Math.round(planPrice(plan, billingPeriod) * 100);
    if (amountPaise < 100) return res.status(400).json({ error: 'This plan has no price set for that period.' });

    const [[cur]] = await getPool().query(
      'SELECT plan_id, billing_period, auto_renew, ends_at FROM user_subscriptions WHERE user_id = ?', [req.user.id]
    );
    if (cur?.auto_renew && cur.plan_id === plan.id && cur.billing_period === billingPeriod && new Date(cur.ends_at) > new Date()) {
      return res.status(400).json({ error: 'Auto-renew is already on for this plan.' });
    }

    let subId;
    let gateway;
    if (PAYMENT_MODE === 'mock') {
      subId = `sub_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
      gateway = 'mock';
    } else {
      if (!razorpayInstance) return res.status(503).json({ error: 'Payments are not configured yet. Please contact support.' });
      try {
        const rzpPlanId = await ensureRzpPlan(plan, billingPeriod);
        const sub = await razorpayInstance.subscriptions.create({
          plan_id: rzpPlanId,
          total_count: billingPeriod === 'yearly' ? 10 : 120, // Razorpay needs an end; 10 years either way
          quantity: 1,
          customer_notify: 1,
          notes: { user_id: String(req.user.id), plan_id: String(plan.id), period: billingPeriod },
        });
        subId = sub.id;
        gateway = 'razorpay';
      } catch (sdkError) {
        console.error('Razorpay subscription creation failed:', sdkError?.error || sdkError);
        return res.status(502).json({ error: 'Could not start auto-renew with Razorpay. Please try again, or pay once instead.' });
      }
    }
    await getPool().query(
      'INSERT INTO rzp_subscriptions (id, user_id, plan_id, billing_period, amount_paise, status, gateway) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [subId, req.user.id, plan.id, billingPeriod, amountPaise, 'created', gateway]
    );
    res.json({
      success: true, is_mock: gateway === 'mock', key_id: gateway === 'razorpay' ? RAZORPAY_KEY_ID : null,
      subscription_id: subId, amount: amountPaise, currency: 'INR', plan_name: plan.name, billing_period: billingPeriod,
    });
  } catch (err) {
    console.error('Error creating subscription:', err);
    res.status(500).json({ error: 'Internal server error starting auto-renew.' });
  }
});

// Auto-renewal, step 2: checkout finished; verify the first payment and activate the plan
app.post('/api/subscriptions/verify-subscription', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const { razorpay_subscription_id: subId, razorpay_payment_id: payId, razorpay_signature: signature } = req.body;
  if (!subId) return res.status(400).json({ error: 'razorpay_subscription_id is required.' });
  try {
    const [[sub]] = await getPool().query('SELECT * FROM rzp_subscriptions WHERE id = ? AND user_id = ?', [subId, req.user.id]);
    if (!sub) return res.status(404).json({ error: 'Subscription not found.' });

    let paymentId = payId;
    let amountPaise = sub.amount_paise;
    if (sub.gateway === 'mock') {
      if (PAYMENT_MODE !== 'mock') return res.status(400).json({ error: 'Mock subscriptions cannot be completed while real payments are enabled.' });
      paymentId = `pay_mock_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    } else {
      if (!payId || !signature) return res.status(400).json({ error: 'razorpay_payment_id and razorpay_signature are required.' });
      const expected = crypto.createHmac('sha256', RAZORPAY_KEY_SECRET).update(`${payId}|${subId}`).digest('hex');
      if (!safeEqualHex(expected, signature)) return res.status(400).json({ error: 'Payment signature verification failed.' });
      const payment = await razorpayInstance.payments.fetch(payId);
      if (!['captured', 'authorized'].includes(payment.status)) {
        return res.status(400).json({ error: `Payment is not complete (status: ${payment.status}).` });
      }
      amountPaise = Number(payment.amount) || amountPaise;
    }
    await chargeSubscription(subId, paymentId, amountPaise);
    res.json({ success: true, message: 'Plan upgraded. It renews automatically.', transactionId: paymentId });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ error: err.message });
    console.error('Verify subscription error:', err?.error || err);
    res.status(500).json({ error: 'Internal server error confirming the payment.' });
  }
});

// Turns auto-renew off. The plan stays until the end of the period already paid for.
app.post('/api/subscriptions/cancel-auto-renew', authenticateToken, async (req, res) => {
  try {
    const [[cur]] = await getPool().query(
      'SELECT plan_id, auto_renew, rzp_subscription_id, ends_at FROM user_subscriptions WHERE user_id = ?', [req.user.id]
    );
    if (!cur?.auto_renew) return res.status(400).json({ error: 'Auto-renew is not on.' });
    await cancelRzpSubscription(cur.rzp_subscription_id);
    await getPool().query('UPDATE user_subscriptions SET auto_renew = 0, rzp_subscription_id = NULL WHERE user_id = ?', [req.user.id]);
    await logSubEvent(getPool(), req.user.id, cur.plan_id, 'auto_renew_off');
    await logAudit(req.user.id, 'AUTO_RENEW_OFF', `Turned off auto-renew (${cur.rzp_subscription_id || '-'})`);
    res.json({ success: true, message: `Auto-renew is off. Your plan stays active until ${formatDay(cur.ends_at)}.` });
  } catch (err) {
    console.error('Cancel auto-renew error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

async function trialDays() {
  const st = await getSettings(['trial_days']);
  const d = Number(st.trial_days);
  return Number.isInteger(d) && d >= 0 && d <= 60 ? d : 14;
}

// Free trial of Pro: once per account, only from the Free plan, no card needed
app.post('/api/subscriptions/start-trial', authenticateToken, requireVerifiedEmail, async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const days = await trialDays();
    if (!days) return res.status(400).json({ error: 'The free trial is not available right now.' });
    await conn.beginTransaction();
    const [[u]] = await conn.query('SELECT trial_used_at FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (u?.trial_used_at) {
      await conn.rollback();
      return res.status(400).json({ error: 'You have already used your free trial.' });
    }
    const current = await getEffectiveSubscription(req.user.id);
    if (current && current.key_name !== 'free') {
      await conn.rollback();
      return res.status(400).json({ error: 'The free trial is for accounts on the Free plan.' });
    }
    const [[pro]] = await conn.query("SELECT id, name FROM subscription_plans WHERE key_name = 'pro'");
    if (!pro) {
      await conn.rollback();
      return res.status(400).json({ error: 'The free trial is not available right now.' });
    }
    await conn.query(
      `INSERT INTO user_subscriptions (user_id, plan_id, status, billing_period, is_trial, auto_renew, rzp_subscription_id, starts_at, ends_at)
       VALUES (?, ?, 'active', 'trial', 1, 0, NULL, CURRENT_TIMESTAMP, (CURRENT_TIMESTAMP + ?::int * INTERVAL '1 day'))
       ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active', billing_period = 'trial', is_trial = 1,
         auto_renew = 0, rzp_subscription_id = NULL, starts_at = CURRENT_TIMESTAMP, ends_at = EXCLUDED.ends_at,
         reminder_sent_for = NULL, expired_notice_for = NULL`,
      [req.user.id, pro.id, days]
    );
    await conn.query('UPDATE users SET trial_used_at = CURRENT_TIMESTAMP WHERE id = ?', [req.user.id]);
    await logSubEvent(conn, req.user.id, pro.id, 'trial_start', 'trial');
    await conn.commit();
    await logAudit(req.user.id, 'TRIAL_STARTED', `${days}-day ${pro.name} trial`);
    const [[sub]] = await getPool().query('SELECT ends_at FROM user_subscriptions WHERE user_id = ?', [req.user.id]);
    deliver(req.user.email, (st) => noticeMail({
      brand: st.brand, name: req.user.name, subject: `Your ${days}-day ${pro.name} trial has started`,
      heading: 'Your free trial has started',
      paragraphs: [`You can use everything in the ${escapeHtml(pro.name)} until <strong>${escapeHtml(formatDay(sub.ends_at))}</strong>: premium templates and the higher download limit.`,
        'Nothing will be charged. When the trial ends your account goes back to the Free plan, unless you choose a plan.'],
      button: { label: 'Open InvoiceX', url: appLink('dashboard') },
    })).catch(() => {});
    res.json({ success: true, message: `Your ${days}-day ${pro.name} trial has started.`, ends_at: sub.ends_at });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('Start trial error:', err);
    res.status(500).json({ error: 'Internal server error starting the trial.' });
  } finally {
    conn.release();
  }
});

// GST invoice for one of the customer's subscription payments (created on first view for older payments)
app.get('/api/account/payments/:id/invoice', authenticateToken, async (req, res) => {
  const conn = await getPool().getConnection();
  try {
    const [[pay]] = await conn.query(
      `SELECT p.*, sp.name AS plan_name FROM payments p LEFT JOIN subscription_plans sp ON sp.id = p.plan_id
        WHERE p.id = ? AND (p.user_id = ? OR ? = 'superadmin')`,
      [req.params.id, req.user.id, req.user.role]
    );
    if (!pay) return res.status(404).json({ error: 'Payment not found.' });
    await conn.beginTransaction();
    const inv = await createSubscriptionInvoice(conn, {
      userId: pay.user_id, paymentRowId: pay.id, transactionId: pay.transaction_id, planName: pay.plan_name || 'Plan',
      period: pay.billing_period, total: pay.amount, issuedAt: pay.created_at,
    });
    await conn.commit();
    res.json({ invoice: subscriptionInvoiceJson(inv), paymentStatus: pay.status, gateway: pay.gateway });
  } catch (err) {
    await conn.rollback().catch(() => {});
    console.error('Subscription invoice error:', err);
    res.status(500).json({ error: 'Internal server error loading the invoice.' });
  } finally {
    conn.release();
  }
});

// Razorpay webhook: activates the plan even if the user closed the browser after paying.
// Configure in Razorpay Dashboard -> Webhooks -> URL: https://<your-domain>/api/webhooks/razorpay
// Events: payment.captured, order.paid, subscription.charged, subscription.cancelled,
// subscription.halted, subscription.completed. Secret -> RAZORPAY_WEBHOOK_SECRET in .env
app.post('/api/webhooks/razorpay', async (req, res) => {
  if (!RAZORPAY_WEBHOOK_SECRET) {
    return res.status(503).json({ error: 'Webhook not configured.' });
  }
  const signature = req.headers['x-razorpay-signature'];
  if (!signature || !req.rawBody) {
    return res.status(400).json({ error: 'Missing signature.' });
  }
  const expected = crypto.createHmac('sha256', RAZORPAY_WEBHOOK_SECRET).update(req.rawBody).digest('hex');
  if (!safeEqualHex(expected, signature)) {
    return res.status(400).json({ error: 'Invalid signature.' });
  }

  try {
    const event = req.body?.event;
    if (event === 'payment.captured' || event === 'order.paid') {
      const payment = req.body.payload?.payment?.entity;
      if (payment?.order_id) {
        const [orders] = await getPool().query('SELECT * FROM payment_orders WHERE order_id = ?', [payment.order_id]);
        const order = orders[0];
        if (order && order.gateway === 'razorpay' && Number(payment.amount) === Number(order.amount_paise)) {
          await fulfillOrder(order.order_id, payment.id);
        }
      }
    } else if (event === 'subscription.charged') {
      // Every auto-renewal charge (the first one too; recorded only once)
      const subEntity = req.body.payload?.subscription?.entity;
      const payment = req.body.payload?.payment?.entity;
      if (subEntity?.id && payment?.id) {
        const [[known]] = await getPool().query('SELECT id FROM rzp_subscriptions WHERE id = ?', [subEntity.id]);
        if (known) await chargeSubscription(subEntity.id, payment.id, payment.amount);
      }
    } else if (['subscription.cancelled', 'subscription.halted', 'subscription.completed'].includes(event)) {
      // No more charges will come: the plan simply runs to the end of the paid period
      const subEntity = req.body.payload?.subscription?.entity;
      if (subEntity?.id) {
        const status = event.split('.')[1];
        await getPool().query('UPDATE rzp_subscriptions SET status = ? WHERE id = ?', [status, subEntity.id]);
        const [[holder]] = await getPool().query('SELECT user_id, plan_id FROM user_subscriptions WHERE rzp_subscription_id = ?', [subEntity.id]);
        const [r] = await getPool().query(
          'UPDATE user_subscriptions SET auto_renew = 0, rzp_subscription_id = NULL WHERE rzp_subscription_id = ?', [subEntity.id]
        );
        if (r.affectedRows && holder) await logSubEvent(getPool(), holder.user_id, holder.plan_id, 'auto_renew_off');
        if (r.affectedRows && event === 'subscription.halted') {
          console.warn(`Auto-renewal ${subEntity.id} halted by Razorpay (repeated payment failures).`);
        }
      }
    }
    res.json({ received: true });
  } catch (err) {
    if (err.status === 409) return res.json({ received: true });
    console.error('Razorpay webhook error:', err);
    res.status(500).json({ error: 'Webhook processing failed.' }); // Razorpay will retry
  }
});

// Support Tickets client routes
app.get('/api/support-tickets', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM support_tickets WHERE user_id = ? ORDER BY created_at DESC', [req.user.id]);
    res.json(rows);
  } catch (err) {
    console.error('Error fetching support tickets:', err);
    res.status(500).json({ error: 'Internal server error fetching tickets.' });
  }
});

app.post('/api/support-tickets', authenticateToken, async (req, res) => {
  const subject = String(req.body?.subject || '').trim();
  const message = String(req.body?.message || '').trim();
  if (!subject || !message) {
    return res.status(400).json({ error: 'Subject and message are required.' });
  }
  if (subject.length > 200 || message.length > 5000) {
    return res.status(400).json({ error: 'Please keep the subject under 200 and the message under 5000 characters.' });
  }

  const pool = getPool();
  try {
    await pool.query('INSERT INTO support_tickets (user_id, subject, message) VALUES (?, ?, ?)', [req.user.id, subject, message]);
    // Let the support mailbox know
    mailSettings().then(st => {
      if (st.email_support_address) {
        return deliver(st.email_support_address, newTicketMail({ brand: st.brand, from: `${req.user.name} <${req.user.email}>`, subject, message }));
      }
    }).catch(() => {});
    res.json({ success: true, message: 'Support ticket submitted successfully.' });
  } catch (err) {
    console.error('Error creating support ticket:', err);
    res.status(500).json({ error: 'Internal server error creating ticket.' });
  }
});

// Newsletter subscribers signup endpoint
app.post('/api/newsletter/subscribe', async (req, res) => {
  const { email } = req.body;
  if (!email) {
    return res.status(400).json({ error: 'Email address is required.' });
  }

  // Basic email validation regex
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(email)) {
    return res.status(400).json({ error: 'Please provide a valid email address.' });
  }

  const pool = getPool();
  try {
    // Check if subscriber exists already
    const [existing] = await pool.query('SELECT id FROM newsletter_subscribers WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(409).json({ error: 'You are already subscribed to our newsletter!' });
    }

    await pool.query('INSERT INTO newsletter_subscribers (email) VALUES (?)', [email]);
    res.json({ success: true, message: 'Successfully subscribed! Thank you for staying connected.' });
  } catch (err) {
    console.error('Newsletter subscription error:', err);
    res.status(500).json({ error: 'Internal server error processing subscription.' });
  }
});

// Notifications/Announcements active view
app.get('/api/notifications/active', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    // Fetch active notifications
    const [rows] = await pool.query('SELECT * FROM notifications WHERE is_active = 1 ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching active notifications:', err);
    res.status(500).json({ error: 'Internal server error fetching announcements.' });
  }
});

// Fetch active feature flags for authenticated users
app.get('/api/feature-flags', authenticateToken, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT flag_key, is_enabled FROM feature_flags');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching feature flags:', err);
    res.status(500).json({ error: 'Internal server error fetching feature flags.' });
  }
});

// ==========================================
// SUPER ADMIN ROUTING / ADMINISTRATIVE ENDPOINTS
// ==========================================

// User list & plan summary
app.get('/api/admin/users', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [users] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.status, u.created_at, u.totp_enabled, 
              sp.name as plan_name, sp.key_name as plan_key,
              us.ends_at as plan_ends_at, sp.download_limit,
              (SELECT COUNT(*) FROM download_logs dl
                 WHERE dl.user_id = u.id AND dl.downloaded_at > (NOW() - INTERVAL '30 day')) as downloads_30d
       FROM users u
       LEFT JOIN user_subscriptions us ON u.id = us.user_id
       LEFT JOIN subscription_plans sp ON us.plan_id = sp.id
       ORDER BY u.created_at DESC`
    );
    res.json(users);
  } catch (err) {
    console.error('Admin fetch users error:', err);
    res.status(500).json({ error: 'Internal server error fetching users.' });
  }
});

// Add user admin control
app.post('/api/admin/users', authenticateAdmin, async (req, res) => {
  const { name, email, password, role, status } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const pool = getPool();
  try {
    // Check if email exists
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      return res.status(400).json({ error: 'Email is already in use.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password, role, status, email_verified) VALUES (?, ?, ?, ?, ?, 1)',
      [name || email.split('@')[0], email, hashedPassword, role || 'user', status || 'active']
    );

    const userId = result.insertId;

    // Default company profile
    await pool.query(
      'INSERT INTO company_profiles (user_id, name, email) VALUES (?, ?, ?)',
      [userId, name || email.split('@')[0], email]
    );

    // Link user to Free Plan
    const [freePlans] = await pool.query("SELECT id FROM subscription_plans WHERE key_name = 'free'");
    if (freePlans.length > 0) {
      await pool.query(
        'INSERT INTO user_subscriptions (user_id, plan_id, status) VALUES (?, ?, ?)',
        [userId, freePlans[0].id, 'active']
      );
    }

    await logAudit(req.user.id, 'ADD_USER', `Added user ${email} (ID: ${userId})`);

    res.json({ success: true, message: 'User created successfully.', userId });
  } catch (err) {
    console.error('Admin create user error:', err);
    res.status(500).json({ error: 'Internal server error creating user.' });
  }
});

// Edit user admin details
app.put('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, email, role, status, planKey } = req.body;
  if (!String(name || '').trim() || !EMAIL_RE.test(String(email || '').trim()) || !role || !status) {
    return res.status(400).json({ error: 'Name, a valid email, role and status are required.' });
  }

  const pool = getPool();
  try {
    // Update core details
    await pool.query(
      'UPDATE users SET name = ?, email = ?, role = ?, status = ? WHERE id = ?',
      [name, email, role, status, id]
    );

    // Manual plan assignment if requested
    if (planKey) {
      const [plans] = await pool.query('SELECT id FROM subscription_plans WHERE key_name = ?', [planKey]);
      if (plans.length > 0) {
        const [[cur]] = await pool.query('SELECT plan_id, rzp_subscription_id FROM user_subscriptions WHERE user_id = ?', [id]);
        const changing = !cur || cur.plan_id !== plans[0].id;
        await pool.query(
          `INSERT INTO user_subscriptions (user_id, plan_id, status)
           VALUES (?, ?, 'active')
           ON CONFLICT (user_id) DO UPDATE SET plan_id = EXCLUDED.plan_id, status = 'active',
             is_trial = CASE WHEN ? = 1 THEN 0 ELSE user_subscriptions.is_trial END,
             auto_renew = CASE WHEN ? = 1 THEN 0 ELSE user_subscriptions.auto_renew END,
             rzp_subscription_id = CASE WHEN ? = 1 THEN NULL ELSE user_subscriptions.rzp_subscription_id END`,
          [id, plans[0].id, changing, changing, changing]
        );
        if (changing) await logSubEvent(pool, Number(id), plans[0].id, 'admin_change');
        // A different plan given by hand: the old plan's auto-renewal must stop charging
        if (changing && cur?.rzp_subscription_id) cancelRzpSubscription(cur.rzp_subscription_id).catch(() => {});
      }
    }

    await logAudit(req.user.id, 'EDIT_USER', `Edited user ID: ${id}. Status: ${status}, Role: ${role}, Plan: ${planKey || 'No change'}`);

    res.json({ success: true, message: 'User updated successfully.' });
  } catch (err) {
    if (isDuplicateKey(err)) return res.status(409).json({ error: 'Another account already uses this email.' });
    console.error('Admin edit user error:', err);
    res.status(500).json({ error: 'Internal server error updating user.' });
  }
});

// Delete user admin control
app.delete('/api/admin/users/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  if (Number(id) === req.user.id) {
    return res.status(400).json({ error: 'You cannot delete your own administrative account.' });
  }

  try {
    await deleteUserAccount(Number(id)); // also stops any auto-renewal
    await logAudit(req.user.id, 'DELETE_USER', `Deleted user ID: ${id}`);
    res.json({ success: true, message: 'User deleted successfully.' });
  } catch (err) {
    console.error('Admin delete user error:', err);
    res.status(500).json({ error: 'Internal server error deleting user.' });
  }
});

// Fetch detailed login activities and downloads of a user
// Support: turns off two-factor login for a customer who lost their phone and backup codes.
// Their other sessions end too, and they get an email about it.
app.post('/api/admin/users/:id/reset-2fa', authenticateAdmin, async (req, res) => {
  try {
    const [[u]] = await getPool().query('SELECT id, name, email, totp_enabled FROM users WHERE id = ?', [req.params.id]);
    if (!u) return res.status(404).json({ error: 'User not found.' });
    if (!u.totp_enabled) return res.status(400).json({ error: 'Two-factor login is not on for this user.' });
    await getPool().query(
      `UPDATE users SET totp_enabled = 0, totp_secret = NULL, totp_pending = NULL, totp_backup_codes = NULL,
              totp_last_step = NULL, sessions_revoked_at = NOW() WHERE id = ?`, [u.id]
    );
    await logAudit(req.user.id, 'ADMIN_RESET_2FA', `Turned off two-factor login for user ${u.id} (${u.email})`);
    securityAlert(u, 'Two-factor login was turned off by support', 'Two-factor login was turned off',
      ['At your request, our support team turned off two-factor login for your account, and signed out all devices. You can turn it on again on your Account page.']);
    res.json({ success: true, message: `Two-factor login turned off for ${u.email}.` });
  } catch (err) {
    console.error('Admin reset 2FA error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.get('/api/admin/users/:id/activity', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    const [logins] = await pool.query('SELECT * FROM login_history WHERE user_id = ? ORDER BY logged_in_at DESC LIMIT 50', [id]);
    const [downloads] = await pool.query('SELECT * FROM download_logs WHERE user_id = ? ORDER BY downloaded_at DESC LIMIT 50', [id]);
    const [docs] = await pool.query('SELECT id, title, type, amount, date FROM documents WHERE user_id = ? ORDER BY created_at DESC', [id]);
    res.json({ logins, downloads, docs });
  } catch (err) {
    console.error('Admin activity fetch error:', err);
    res.status(500).json({ error: 'Internal server error fetching activities.' });
  }
});

// Fetch metrics for a specific Company (Business Report)
app.get('/api/admin/users/:id/business-report', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    // Total invoice/quotation count and total valuations
    const [totals] = await pool.query(
      `SELECT 
         SUM(CASE WHEN type = 'invoice' THEN 1 ELSE 0 END) as invoice_count,
         SUM(CASE WHEN type = 'quotation' THEN 1 ELSE 0 END) as quotation_count,
         SUM(CASE WHEN type = 'invoice' THEN amount ELSE 0.00 END) as total_invoice_value,
         SUM(CASE WHEN type = 'invoice' AND status = 'Paid' THEN amount ELSE 0.00 END) as paid_invoice_value,
         SUM(CASE WHEN type = 'invoice' AND status != 'Paid' AND status != 'Cancelled' THEN amount ELSE 0.00 END) as outstanding_invoice_value
       FROM documents 
       WHERE user_id = ?`,
      [id]
    );

    // Paid vs Unpaid status breakdown
    const [statusStats] = await pool.query(
      `SELECT status, COUNT(*) as count, SUM(amount) as value 
       FROM documents 
       WHERE user_id = ? AND type = 'invoice'
       GROUP BY status`,
      [id]
    );

    // Monthly invoicing metrics
    const [monthlyRevenue] = await pool.query(
      `SELECT TO_CHAR(date, 'YYYY-MM') as month, SUM(amount) as revenue, COUNT(*) as count
       FROM documents
       WHERE user_id = ? AND type = 'invoice'
       GROUP BY month
       ORDER BY month DESC
       LIMIT 12`,
      [id]
    );

    // Customer summary
    const [customers] = await pool.query(
      `SELECT clientName, COUNT(*) as docs_count, SUM(amount) as total_amount
       FROM documents
       WHERE user_id = ?
       GROUP BY clientName
       ORDER BY total_amount DESC
       LIMIT 10`,
      [id]
    );

    res.json({
      metrics: totals[0] || { invoice_count: 0, quotation_count: 0, total_invoice_value: 0, paid_invoice_value: 0, outstanding_invoice_value: 0 },
      statuses: statusStats,
      monthly: monthlyRevenue,
      customers
    });
  } catch (err) {
    console.error('Error compiling company report:', err);
    res.status(500).json({ error: 'Internal server error generating business report.' });
  }
});

// Plans Admin Operations
app.get('/api/admin/plans', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [plans] = await pool.query('SELECT * FROM subscription_plans ORDER BY price ASC');
    res.json(plans.map(p => ({ ...p, tier: planTier(p) })));
  } catch (err) {
    console.error('Admin plans fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/plans/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, price, storage_limit_mb, download_limit, tier } = req.body;
  const tierNum = Number(tier);
  if (!Number.isInteger(tierNum) || tierNum < 0 || tierNum > 10) {
    return res.status(400).json({ error: 'Plan level (tier) must be a whole number between 0 and 10.' });
  }
  // Empty yearly price = 10 x monthly (two months free)
  const yearly = req.body.yearly_price === '' || req.body.yearly_price === null || req.body.yearly_price === undefined
    ? null : Number(req.body.yearly_price);
  if (yearly !== null && (!Number.isFinite(yearly) || yearly < 0)) {
    return res.status(400).json({ error: 'Yearly price must be a number of 0 or more, or empty.' });
  }
  const pool = getPool();
  try {
    // premium_templates is kept in sync for display: Pro level (2) and above
    await pool.query(
      `UPDATE subscription_plans 
       SET -- a new price needs new Razorpay plans for auto-renewal (existing auto-renewals keep their price).
           -- Every expression here sees the row as it was before this update.
           rzp_plan_monthly = CASE WHEN price = ? AND name IS NOT DISTINCT FROM ? THEN rzp_plan_monthly END,
           rzp_plan_yearly = CASE WHEN price = ? AND yearly_price IS NOT DISTINCT FROM ?::numeric AND name IS NOT DISTINCT FROM ? THEN rzp_plan_yearly END,
           name = ?, price = ?, yearly_price = ?, storage_limit_mb = ?, download_limit = ?, tier = ?, premium_templates = ?
       WHERE id = ?`,
      [price, name, price, yearly, name, name, price, yearly, storage_limit_mb, download_limit, tierNum, tierNum >= 2 ? 1 : 0, id]
    );
    await logAudit(req.user.id, 'EDIT_PLAN', `Modified plan details of Plan ID: ${id}`);
    res.json({ success: true, message: 'Subscription plan updated successfully.' });
  } catch (err) {
    console.error('Admin update plans error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Payments Transaction History list & refund admin controllers
app.get('/api/admin/payments', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query(
      `SELECT p.*, COALESCE(u.name, 'Deleted account') as user_name, COALESCE(u.email, '') as user_email, sp.name as plan_name, si.invoice_number
       FROM payments p
       LEFT JOIN users u ON p.user_id = u.id
       JOIN subscription_plans sp ON p.plan_id = sp.id
       LEFT JOIN subscription_invoices si ON si.transaction_id = p.transaction_id
       ORDER BY p.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin fetch payments error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/admin/payments/:id/refund', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM payments WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Payment not found.' });
    }
    const payment = rows[0];
    if (payment.status === 'refunded') {
      return res.status(400).json({ error: 'This payment is already refunded.' });
    }

    // Real money back for Razorpay payments
    if (payment.gateway === 'Razorpay') {
      if (!razorpayInstance) {
        return res.status(503).json({ error: 'Razorpay is not configured; cannot issue the refund.' });
      }
      try {
        await razorpayInstance.payments.refund(payment.transaction_id, {
          amount: Math.round(Number(payment.amount) * 100),
          notes: { refunded_by_admin: String(req.user.id) }
        });
      } catch (rzpErr) {
        console.error('Razorpay refund failed:', rzpErr?.error || rzpErr);
        return res.status(502).json({ error: `Razorpay refund failed: ${rzpErr?.error?.description || 'unknown error'}` });
      }
    }

    await pool.query("UPDATE payments SET status = 'refunded' WHERE id = ?", [id]);
    await logSubEvent(pool, payment.user_id, payment.plan_id, 'refunded', payment.billing_period);
    // Extras delivered with this payment (promo-code rewards) go with it
    if (payment.order_id) {
      await pool.query('UPDATE user_extras SET revoked_at = NOW() WHERE order_id = ? AND revoked_at IS NULL', [payment.order_id]);
    }

    // Remove the plan this payment bought, if the user is still on it
    const freePlan = await getFreePlan(pool);
    if (freePlan) {
      const [[cur]] = await pool.query('SELECT plan_id, rzp_subscription_id FROM user_subscriptions WHERE user_id = ?', [payment.user_id]);
      await pool.query(
        `UPDATE user_subscriptions SET plan_id = ?, status = 'active', starts_at = CURRENT_TIMESTAMP, ends_at = NULL,
                billing_period = 'monthly', is_trial = 0, auto_renew = 0, rzp_subscription_id = NULL
          WHERE user_id = ? AND plan_id = ?`,
        [freePlan.id, payment.user_id, payment.plan_id]
      );
      // A refunded plan must not renew again
      if (cur?.plan_id === payment.plan_id && cur.rzp_subscription_id) cancelRzpSubscription(cur.rzp_subscription_id).catch(() => {});
    }

    await logAudit(req.user.id, 'REFUND_PAYMENT', `Refunded payment ID ${id} (${payment.transaction_id}), user ${payment.user_id} moved to Free`);
    const [[refUser]] = await pool.query('SELECT name, email FROM users WHERE id = ?', [payment.user_id]);
    if (refUser) {
      const [[refPlan]] = await pool.query('SELECT name FROM subscription_plans WHERE id = ?', [payment.plan_id]);
      deliver(refUser.email, (st) => refundMail({
        name: refUser.name, brand: st.brand, supportEmail: st.email_support_address,
        rows: [['Plan', refPlan?.name || '-'], ['Amount refunded', formatInr(payment.amount)], ['Payment ID', payment.transaction_id], ['Date', formatDay(new Date())]],
      })).catch(() => {});
    }
    res.json({ success: true, message: 'Payment refunded and the plan was removed.' });
  } catch (err) {
    console.error('Admin refund transaction error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// min_plan_tier from the request; falls back to the old is_premium flag (premium = Pro level)
function parseMinTier(body) {
  if (body.min_plan_tier !== undefined && body.min_plan_tier !== null && body.min_plan_tier !== '') {
    const t = Number(body.min_plan_tier);
    if (Number.isInteger(t) && t >= 0 && t <= 10) return t;
  }
  return body.is_premium ? 2 : 0;
}

function validateCouponInput(discountType, discountValue, maxUses) {
  if (!['percent', 'flat'].includes(discountType)) return 'discount_type must be "percent" or "flat".';
  const v = Number(discountValue);
  if (!(v >= 0)) return 'Discount value cannot be negative.';
  if (discountType === 'percent' && v >= 100) return 'Percentage discount must be below 100%.';
  if (maxUses !== undefined && maxUses !== null && maxUses !== '' && !(Number.isInteger(Number(maxUses)) && Number(maxUses) > 0)) {
    return 'Max uses must be a positive whole number (or empty for unlimited).';
  }
  return null;
}

// Templates admin operations
app.post('/api/admin/templates', authenticateAdmin, async (req, res) => {
  const { id, name, type, tag, description, bg_gradient, border_color, layout_type, bg_image, header_banner, footer_banner } = req.body;
  if (!id || !name || !type) {
    return res.status(400).json({ error: 'Template id, name, and type are required.' });
  }
  if (!TEMPLATE_ID_RE.test(id)) {
    return res.status(400).json({ error: 'Template id may only contain lowercase letters, numbers, "-" and "_" (2-64 chars).' });
  }
  const minTier = parseMinTier(req.body);

  const pool = getPool();
  try {
    await pool.query(
      `INSERT INTO templates (id, name, type, tag, description, is_premium, min_plan_tier, bg_gradient, border_color, layout_type, bg_image, header_banner, footer_banner)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name, type, tag || '', description || '', minTier > 0 ? 1 : 0, minTier, bg_gradient || '', border_color || '', layout_type || 'gst-invoice', bg_image || null, header_banner || null, footer_banner || null]
    );
    await logAudit(req.user.id, 'ADD_TEMPLATE', `Added template ${name} (ID: ${id})`);
    res.json({ success: true, message: 'Template registered successfully.' });
  } catch (err) {
    console.error('Admin template registry error:', err);
    res.status(500).json({ error: 'Internal server error registering template.' });
  }
});

app.put('/api/admin/templates/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { name, type, tag, description, bg_gradient, border_color, layout_type, bg_image, header_banner, footer_banner } = req.body;
  const minTier = parseMinTier(req.body);

  const pool = getPool();
  try {
    await pool.query(
      `UPDATE templates 
       SET name = ?, type = ?, tag = ?, description = ?, is_premium = ?, min_plan_tier = ?, bg_gradient = ?, border_color = ?, layout_type = ?, bg_image = ?, header_banner = ?, footer_banner = ?
       WHERE id = ?`,
      [name, type, tag, description, minTier > 0 ? 1 : 0, minTier, bg_gradient, border_color, layout_type, bg_image || null, header_banner || null, footer_banner || null, id]
    );
    await logAudit(req.user.id, 'EDIT_TEMPLATE', `Edited template ID: ${id}`);
    res.json({ success: true, message: 'Template updated successfully.' });
  } catch (err) {
    console.error('Admin edit template error:', err);
    res.status(500).json({ error: 'Internal server error editing template.' });
  }
});

app.delete('/api/admin/templates/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    // template_placeholders cascade from template_versions; assets/usage cascade from templates
    await pool.query('UPDATE templates SET current_version_id = NULL WHERE id = ?', [id]);
    await pool.query('DELETE FROM template_versions WHERE template_id = ?', [id]);
    await pool.query('DELETE FROM templates WHERE id = ?', [id]);

    // Remove uploaded files (only for safe ids, and only inside public/templates)
    if (TEMPLATE_ID_RE.test(id)) {
      await fs.promises.rm(path.join(TEMPLATES_ROOT, id), { recursive: true, force: true });
    }

    await logAudit(req.user.id, 'DELETE_TEMPLATE', `Deleted template ID: ${id}`);
    res.json({ success: true, message: 'Template deleted successfully.' });
  } catch (err) {
    console.error('Admin delete template error:', err);
    res.status(500).json({ error: 'Internal server error deleting template.' });
  }
});

// Coupons admin operations
// Reads the reward/restriction part of the coupon form. Throws { status, message } when invalid.
async function parseCouponExtras(body, discountValue) {
  const rewards = [];
  for (const r of Array.isArray(body.rewards) ? body.rewards : []) rewards.push(await validateExtraSpec(r));
  if (rewards.length > 10) throw { status: 400, message: 'A code can carry at most 10 rewards.' };
  const planIds = (Array.isArray(body.allowed_plan_ids) ? body.allowed_plan_ids : [])
    .map(Number).filter(n => Number.isInteger(n) && n > 0);
  if (planIds.length) {
    const [rows] = await getPool().query("SELECT id FROM subscription_plans WHERE id IN (?) AND key_name <> 'free'", [planIds]);
    if (rows.length !== new Set(planIds).size) throw { status: 400, message: 'Choose paid plans only.' };
  }
  const gift = body.redeem_without_purchase ? 1 : 0;
  if (Number(discountValue) <= 0 && rewards.length === 0) {
    throw { status: 400, message: 'A code needs a discount, at least one reward, or both.' };
  }
  if (gift && rewards.length === 0) throw { status: 400, message: 'A gift code needs at least one reward.' };
  if (gift && rewards.some(r => r.type === 'plan_days')) {
    throw { status: 400, message: 'Extra plan days can only be given with a purchase, not by a gift code.' };
  }
  return { rewards, allowed: planIds.length ? [...new Set(planIds)].join(',') : null, gift };
}

async function saveCouponRewards(conn, couponId, rewards) {
  await conn.query('DELETE FROM coupon_rewards WHERE coupon_id = ?', [couponId]);
  for (const r of rewards) {
    await conn.query(
      'INSERT INTO coupon_rewards (coupon_id, type, amount, template_id, duration_days) VALUES (?, ?, ?, ?, ?)',
      [couponId, r.type, r.amount, r.template_id, r.duration_days]
    );
  }
}

app.get('/api/admin/coupons', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM coupons ORDER BY created_at DESC');
    const [rewards] = await pool.query(
      `SELECT r.*, t.name AS template_name FROM coupon_rewards r LEFT JOIN templates t ON t.id = r.template_id ORDER BY r.id`
    );
    res.json(rows.map(c => ({
      ...c,
      allowed_plan_ids: String(c.allowed_plan_ids || '').split(',').map(Number).filter(Boolean),
      rewards: rewards.filter(r => r.coupon_id === c.id),
    })));
  } catch (err) {
    console.error('Admin fetch coupons error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

async function saveCoupon(req, res, id) {
  const { code, discount_type, discount_value, expiry_date, is_active, max_uses, once_per_user } = req.body;
  if (!code || !discount_type) {
    return res.status(400).json({ error: 'code and discount_type are required.' });
  }
  const discount = Number(discount_value) || 0;
  const couponError = validateCouponInput(discount_type, discount, max_uses);
  if (couponError) return res.status(400).json({ error: couponError });

  const conn = await getPool().getConnection();
  try {
    const extra = await parseCouponExtras(req.body, discount);
    await conn.beginTransaction();
    const values = [String(code).trim().toUpperCase(), discount_type, discount, expiry_date || null, is_active ? 1 : 0,
      max_uses ? Number(max_uses) : null, once_per_user === undefined ? 1 : (once_per_user ? 1 : 0), extra.allowed, extra.gift];
    let couponId = id;
    if (id) {
      await conn.query(
        `UPDATE coupons SET code = ?, discount_type = ?, discount_value = ?, expiry_date = ?, is_active = ?, max_uses = ?,
           once_per_user = ?, allowed_plan_ids = ?, redeem_without_purchase = ? WHERE id = ?`,
        [...values, id]
      );
    } else {
      const [r] = await conn.query(
        `INSERT INTO coupons (code, discount_type, discount_value, expiry_date, is_active, max_uses, once_per_user,
           allowed_plan_ids, redeem_without_purchase) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        values
      );
      couponId = r.insertId;
    }
    await saveCouponRewards(conn, couponId, extra.rewards);
    await conn.commit();
    await logAudit(req.user.id, id ? 'EDIT_COUPON' : 'CREATE_COUPON',
      `${id ? 'Edited' : 'Created'} coupon ${values[0]} (${extra.rewards.length} reward(s)${extra.gift ? ', gift code' : ''})`);
    res.json({ success: true, message: id ? 'Coupon updated successfully.' : 'Coupon created successfully.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    if (isDuplicateKey(err)) return res.status(400).json({ error: 'A coupon with this code already exists.' });
    console.error('Admin save coupon error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  } finally {
    conn.release();
  }
}

app.post('/api/admin/coupons', authenticateAdmin, (req, res) => saveCoupon(req, res, null));
app.put('/api/admin/coupons/:id', authenticateAdmin, (req, res) => saveCoupon(req, res, Number(req.params.id)));

app.delete('/api/admin/coupons/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM coupons WHERE id = ?', [id]); // its rewards go with it; extras already given stay
    await logAudit(req.user.id, 'DELETE_COUPON', `Deleted coupon ID: ${id}`);
    res.json({ success: true, message: 'Coupon deleted successfully.' });
  } catch (err) {
    console.error('Admin delete coupon error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// ---------- Super admin: extras for one customer ----------
app.get('/api/admin/users/:id/extras', authenticateAdmin, async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT e.*, t.name AS template_name, c.code AS coupon_code, a.name AS granted_by_name,
              CASE WHEN e.revoked_at IS NOT NULL THEN 'revoked'
                   WHEN e.type = 'plan_days' THEN 'applied'
                   WHEN e.expires_at IS NOT NULL AND e.expires_at <= NOW() THEN 'expired'
                   WHEN e.type = 'extra_downloads' AND e.used >= e.amount THEN 'used up'
                   WHEN e.type = 'template' AND t.id IS NULL THEN 'template deleted'
                   ELSE 'active' END AS state
         FROM user_extras e
         LEFT JOIN templates t ON t.id = e.template_id
         LEFT JOIN coupons c ON c.id = e.coupon_id
         LEFT JOIN users a ON a.id = e.granted_by
        WHERE e.user_id = ? ORDER BY e.created_at DESC`,
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin extras list error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/admin/users/:id/extras', authenticateAdmin, async (req, res) => {
  const userId = Number(req.params.id);
  const conn = await getPool().getConnection();
  try {
    const [[target]] = await conn.query('SELECT id, email FROM users WHERE id = ?', [userId]);
    if (!target) return res.status(404).json({ error: 'User not found.' });
    const spec = await validateExtraSpec(req.body, conn);
    const note = String(req.body.note || '').slice(0, 255) || null;
    await conn.beginTransaction();
    await grantExtras(conn, userId, [spec], { source: 'admin', granted_by: req.user.id, note });
    await conn.commit();
    await logAudit(req.user.id, 'GRANT_EXTRA',
      `Gave ${spec.type}${spec.amount ? ' ' + spec.amount : ''}${spec.template_id ? ' ' + spec.template_id : ''} to ${target.email}${note ? ` (${note})` : ''}`);
    res.json({ success: true, message: 'Extra given.' });
  } catch (err) {
    await conn.rollback().catch(() => {});
    if (err && err.status) return res.status(err.status).json({ error: err.message });
    console.error('Admin grant extra error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  } finally {
    conn.release();
  }
});

app.delete('/api/admin/user-extras/:id', authenticateAdmin, async (req, res) => {
  try {
    const [r] = await getPool().query(
      "UPDATE user_extras SET revoked_at = NOW() WHERE id = ? AND revoked_at IS NULL AND type <> 'plan_days'", [req.params.id]
    );
    if (r.affectedRows === 0) return res.status(400).json({ error: 'This extra is already removed, or is plan days that were already added.' });
    await logAudit(req.user.id, 'REVOKE_EXTRA', `Removed extra ID ${req.params.id}`);
    res.json({ success: true, message: 'Extra removed.' });
  } catch (err) {
    console.error('Admin revoke extra error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Notifications / Announcements administrative routes
app.get('/api/admin/notifications', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM notifications ORDER BY created_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Admin notifications fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.post('/api/admin/notifications', authenticateAdmin, async (req, res) => {
  const { title, message, type, is_active, target_plan } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'title and message are required.' });
  }

  const pool = getPool();
  try {
    await pool.query(
      `INSERT INTO notifications (title, message, type, is_active, target_plan)
       VALUES (?, ?, ?, ?, ?)`,
      [title, message, type || 'info', is_active ? 1 : 0, target_plan || 'all']
    );
    await logAudit(req.user.id, 'CREATE_NOTIFICATION', `Created notification: ${title}`);
    res.json({ success: true, message: 'Notification created successfully.' });
  } catch (err) {
    console.error('Admin create notification error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/notifications/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { title, message, type, is_active, target_plan } = req.body;

  const pool = getPool();
  try {
    await pool.query(
      `UPDATE notifications 
       SET title = ?, message = ?, type = ?, is_active = ?, target_plan = ?
       WHERE id = ?`,
      [title, message, type, is_active ? 1 : 0, target_plan, id]
    );
    await logAudit(req.user.id, 'EDIT_NOTIFICATION', `Edited notification record ID: ${id}`);
    res.json({ success: true, message: 'Notification updated successfully.' });
  } catch (err) {
    console.error('Admin edit notification error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.delete('/api/admin/notifications/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM notifications WHERE id = ?', [id]);
    await logAudit(req.user.id, 'DELETE_NOTIFICATION', `Deleted notification ID: ${id}`);
    res.json({ success: true, message: 'Notification deleted successfully.' });
  } catch (err) {
    console.error('Admin delete notification error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Support ticket administrative replies and management
app.get('/api/admin/support-tickets', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query(
      `SELECT st.*, u.name as user_name, u.email as user_email
       FROM support_tickets st
       JOIN users u ON st.user_id = u.id
       ORDER BY st.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin support tickets fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/support-tickets/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const { reply, status } = req.body;

  const pool = getPool();
  try {
    const [[before]] = await pool.query(
      'SELECT t.reply, t.subject, t.message, u.name, u.email FROM support_tickets t JOIN users u ON u.id = t.user_id WHERE t.id = ?', [id]
    );
    if (!before) return res.status(404).json({ error: 'Ticket not found.' });
    await pool.query(
      'UPDATE support_tickets SET reply = ?, status = ? WHERE id = ?',
      [reply, status, id]
    );
    await logAudit(req.user.id, 'REPLY_TICKET', `Replied to support ticket ID: ${id}. Status set to: ${status}`);
    // The customer gets new or changed replies by email
    let emailed = false;
    if (reply && String(reply).trim() && reply !== before.reply) {
      emailed = await deliver(before.email, (st) => ticketReplyMail({
        name: before.name, brand: st.brand, subject: before.subject, message: before.message, reply: String(reply).trim(), supportEmail: st.email_support_address,
      }));
    }
    res.json({ success: true, emailed, message: emailed ? 'Reply saved and emailed to the customer.' : 'Support ticket updated successfully.' });
  } catch (err) {
    console.error('Admin ticket response error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Feature flags administrative routes
app.get('/api/admin/feature-flags', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM feature_flags');
    res.json(rows);
  } catch (err) {
    console.error('Admin feature flags fetch error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/feature-flags/:key', authenticateAdmin, async (req, res) => {
  const { key } = req.params;
  const { is_enabled } = req.body;

  const pool = getPool();
  try {
    await pool.query('UPDATE feature_flags SET is_enabled = ? WHERE flag_key = ?', [is_enabled ? 1 : 0, key]);
    await logAudit(req.user.id, 'TOGGLE_FLAG', `Toggled feature flag: ${key} to ${is_enabled ? 'ENABLED' : 'DISABLED'}`);
    res.json({ success: true, message: 'Feature flag updated successfully.' });
  } catch (err) {
    console.error('Admin update feature flag error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// System Settings admin operations
app.get('/api/admin/settings', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM system_settings');
    const settingsObj = {};
    rows.forEach(r => {
      settingsObj[r.settings_key] = r.settings_value;
    });
    res.json(settingsObj);
  } catch (err) {
    console.error('Admin fetch settings error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/admin/settings', authenticateAdmin, async (req, res) => {
  const ALLOWED = ['email_sender_name', 'email_support_address', 'maintenance_mode', 'legal_business_name', 'legal_address', 'legal_phone', 'legal_city', 'refund_window_days',
    'billing_gstin', 'billing_state', 'billing_sac', 'billing_gst_rate', 'billing_invoice_prefix', 'trial_days'];
  const settings = Object.fromEntries(Object.entries(req.body || {}).filter(([k]) => ALLOWED.includes(k)));
  if (settings.billing_gstin !== undefined) {
    settings.billing_gstin = String(settings.billing_gstin).trim().toUpperCase();
    if (settings.billing_gstin && !GSTIN_RE.test(settings.billing_gstin)) return res.status(400).json({ error: 'That GSTIN does not look right (15 characters, e.g. 29ABCDE1234F1Z5).' });
  }
  if (settings.billing_sac !== undefined && !/^\d{4,8}$/.test(String(settings.billing_sac).trim())) {
    return res.status(400).json({ error: 'SAC code must be 4 to 8 digits.' });
  }
  if (settings.billing_gst_rate !== undefined && ![0, 5, 12, 18, 28].includes(Number(settings.billing_gst_rate))) {
    return res.status(400).json({ error: 'GST rate must be 0, 5, 12, 18 or 28.' });
  }
  if (settings.billing_invoice_prefix !== undefined && !/^[A-Za-z0-9]{1,4}$/.test(String(settings.billing_invoice_prefix).trim())) {
    return res.status(400).json({ error: 'Invoice prefix must be 1 to 4 letters or digits (GST invoice numbers are limited to 16 characters).' });
  }
  if (settings.trial_days !== undefined) {
    const t = Number(settings.trial_days);
    if (!Number.isInteger(t) || t < 0 || t > 60) return res.status(400).json({ error: 'Trial length must be 0 to 60 days (0 turns the trial off).' });
  }
  if (settings.refund_window_days !== undefined) {
    const d = Number(settings.refund_window_days);
    if (!Number.isInteger(d) || d < 0 || d > 90) return res.status(400).json({ error: 'Refund window must be 0 to 90 days.' });
  }
  if (settings.email_support_address && !EMAIL_RE.test(settings.email_support_address)) {
    return res.status(400).json({ error: 'Support email is not a valid email address.' });
  }
  for (const k of Object.keys(settings)) {
    if (String(settings[k]).length > 1000) return res.status(400).json({ error: `${k} is too long.` });
  }
  const pool = getPool();
  try {
    for (const key of Object.keys(settings)) {
      await pool.query(
        `INSERT INTO system_settings (settings_key, settings_value)
         VALUES (?, ?)
         ON CONFLICT (settings_key) DO UPDATE SET settings_value = EXCLUDED.settings_value`,
        [key, String(settings[key])]
      );
    }
    await logAudit(req.user.id, 'EDIT_SETTINGS', `Updated system configuration settings.`);
    res.json({ success: true, message: 'Settings saved successfully.' });
  } catch (err) {
    console.error('Admin update settings error:', err);
    res.status(500).json({ error: 'Internal server error saving settings.' });
  }
});

// Audit Logs retrieval admin operations
app.get('/api/admin/audit-logs', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query(
      `SELECT al.*, u.name as user_name, u.email as user_email
       FROM audit_logs al
       JOIN users u ON al.user_id = u.id
       ORDER BY al.created_at DESC
       LIMIT 100`
    );
    res.json(rows);
  } catch (err) {
    console.error('Admin fetch audit logs error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Admin GET all newsletter subscribers
app.get('/api/admin/newsletter-subscribers', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const [rows] = await pool.query('SELECT * FROM newsletter_subscribers ORDER BY subscribed_at DESC');
    res.json(rows);
  } catch (err) {
    console.error('Error fetching newsletter subscribers:', err);
    res.status(500).json({ error: 'Internal server error fetching newsletter subscribers.' });
  }
});

// Admin DELETE newsletter subscriber
app.delete('/api/admin/newsletter-subscribers/:id', authenticateAdmin, async (req, res) => {
  const { id } = req.params;
  const pool = getPool();
  try {
    await pool.query('DELETE FROM newsletter_subscribers WHERE id = ?', [id]);
    res.json({ success: true, message: 'Subscriber deleted successfully.' });
  } catch (err) {
    console.error('Error deleting newsletter subscriber:', err);
    res.status(505).json({ error: 'Internal server error deleting subscriber.' });
  }
});

// Super Admin analytics reports & KPI Dashboard metrics
app.get('/api/admin/analytics', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  try {
    // 1. Core KPIs
    const [usersCount] = await pool.query('SELECT COUNT(*) as count FROM users');
    const [activeUsers] = await pool.query(`SELECT COUNT(DISTINCT user_id) as count FROM login_history WHERE logged_in_at > (NOW() - INTERVAL '30 day')`);
    const [activeSubCount] = await pool.query("SELECT COUNT(*) as count FROM user_subscriptions us JOIN subscription_plans sp ON us.plan_id = sp.id WHERE us.status = 'active' AND sp.key_name != 'free'");
    const [totalRevenue] = await pool.query("SELECT SUM(amount) as total FROM payments WHERE status = 'successful'");
    const [totalDocs] = await pool.query('SELECT COUNT(*) as count FROM documents');
    const [totalDownloads] = await pool.query('SELECT COUNT(*) as count FROM download_logs');

    // 2. Revenue grouped by plan
    const [revByPlan] = await pool.query(
      `SELECT sp.name as plan_name, SUM(p.amount) as total
       FROM payments p
       JOIN subscription_plans sp ON p.plan_id = sp.id
       WHERE p.status = 'successful'
       GROUP BY sp.id`
    );

    // 3. User growth metrics by day (last 30 days)
    const [growth] = await pool.query(
      `SELECT TO_CHAR(created_at, 'YYYY-MM-DD') as date, COUNT(*) as count
       FROM users
       WHERE created_at > (CURRENT_DATE - INTERVAL '30 day')
       GROUP BY date
       ORDER BY date ASC`
    );

    // 4. Monthly/Daily revenue metrics (last 12 months)
    const [revTrend] = await pool.query(
      `SELECT TO_CHAR(created_at, 'YYYY-MM') as period, SUM(amount) as revenue
       FROM payments
       WHERE status = 'successful' AND created_at >= (DATE_TRUNC('month', CURRENT_DATE) - INTERVAL '11 month')
       GROUP BY period
       ORDER BY period ASC`
    );

    // 5. Template usage metrics
    const [templateUsage] = await pool.query(
      `SELECT templateId, COUNT(*) as count 
       FROM documents 
       GROUP BY templateId 
       ORDER BY count DESC`
    );

    // 6. Subscription Conversion: plans counts distribution
    const [subConversion] = await pool.query(
      `SELECT sp.name as plan_name, COUNT(*) as count
       FROM user_subscriptions us
       JOIN subscription_plans sp ON us.plan_id = sp.id
       GROUP BY sp.id`
    );

    res.json({
      kpis: {
        totalUsers: usersCount[0].count,
        activeUsers30d: activeUsers[0].count,
        subscriptionsCount: activeSubCount[0].count,
        revenue: totalRevenue[0].total || 0,
        documents: totalDocs[0].count,
        downloads: totalDownloads[0].count
      },
      revenueByPlan: revByPlan,
      userGrowth: growth,
      revenueTrend: revTrend,
      templateUsage: templateUsage,
      subscriptionConversion: subConversion
    });
  } catch (err) {
    console.error('Admin metrics analytic compiler error:', err);
    res.status(500).json({ error: 'Internal server error compiling analytics.' });
  }
});

// ---------- Admin: revenue & renewals (Step 5 item 21) ----------

// Months as YYYY-MM, oldest first, ending with the current month
function lastMonths(n) {
  const out = [];
  const d = new Date();
  d.setDate(1);
  for (let i = 0; i < n; i++) {
    out.unshift(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    d.setMonth(d.getMonth() - 1);
  }
  return out;
}
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

app.get('/api/admin/business-metrics', authenticateAdmin, async (req, res) => {
  const pool = getPool();
  const months = lastMonths(Math.min(Math.max(parseInt(req.query.months, 10) || 12, 3), 24));
  try {
    // Who is on what right now
    const [subs] = await pool.query(
      `SELECT us.user_id, us.billing_period, us.is_trial, us.auto_renew, us.ends_at, sp.name, sp.price, sp.yearly_price
         FROM user_subscriptions us
         JOIN subscription_plans sp ON sp.id = us.plan_id
         JOIN users u ON u.id = us.user_id
        WHERE sp.key_name <> 'free' AND us.status = 'active' AND u.role <> 'superadmin'
          AND (us.ends_at IS NULL OR us.ends_at > NOW())`
    );
    const paying = subs.filter(s => !s.is_trial && s.ends_at);
    const mrr = paying.reduce((sum, s) => {
      const p = normPeriod(s.billing_period);
      return sum + planPrice(s, p) / BILLING_PERIODS[p].months;
    }, 0);
    const byPlan = {};
    for (const s of paying) {
      const k = `${s.name} (${BILLING_PERIODS[normPeriod(s.billing_period)].label.toLowerCase()})`;
      byPlan[k] = (byPlan[k] || 0) + 1;
    }

    const first = `${months[0]}-01`;
    const [revRows] = await pool.query(
      `SELECT TO_CHAR(created_at, 'YYYY-MM') AS m, status, COUNT(*) AS n, SUM(amount) AS total
         FROM payments WHERE created_at >= ? GROUP BY m, status`, [first]
    );
    const [evRows] = await pool.query(
      `SELECT TO_CHAR(created_at, 'YYYY-MM') AS m, event, COUNT(*) AS n
         FROM subscription_events WHERE created_at >= ? GROUP BY m, event`, [first]
    );
    const ev = (m, e) => Number(evRows.find(r => r.m === m && r.event === e)?.n || 0);
    const rev = (m, st) => revRows.find(r => r.m === m && r.status === st);

    // Paying customers at the start of each month, rebuilt backwards from today
    const rows = months.map(m => {
      const gained = ev(m, 'new') + ev(m, 'trial_converted');
      const lost = ev(m, 'ended') + ev(m, 'refunded');
      const renewals = ev(m, 'renewal');
      return {
        month: m,
        revenue: Number(rev(m, 'successful')?.total || 0),
        payments: Number(rev(m, 'successful')?.n || 0),
        refunded: Number(rev(m, 'refunded')?.total || 0),
        newCustomers: gained,
        renewals,
        ended: ev(m, 'ended'),
        refunds: ev(m, 'refunded'),
        autoRenewOff: ev(m, 'auto_renew_off'),
        trialsStarted: ev(m, 'trial_start'),
        trialsConverted: ev(m, 'trial_converted'),
        lost,
      };
    });
    let end = paying.length;
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      r.payingAtEnd = end;
      r.payingAtStart = Math.max(0, end - r.newCustomers + r.lost);
      r.cancellationRate = pct(r.lost, r.payingAtStart);
      r.renewalRate = pct(r.renewals, r.renewals + r.ended);
      end = r.payingAtStart;
    }

    // Last 30 days and all-time trial conversion
    const [[d30]] = await pool.query(
      `SELECT COUNT(*) FILTER (WHERE event = 'renewal') AS renewals, COUNT(*) FILTER (WHERE event = 'ended') AS ended,
              COUNT(*) FILTER (WHERE event = 'refunded') AS refunds, COUNT(*) FILTER (WHERE event IN ('new', 'trial_converted')) AS gained,
              COUNT(*) FILTER (WHERE event = 'auto_renew_off') AS auto_off
         FROM subscription_events WHERE created_at > (NOW() - INTERVAL '30 day')`
    );
    const [[rev30]] = await pool.query(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM payments WHERE status = 'successful' AND created_at > (NOW() - INTERVAL '30 day')"
    );
    const [[trialAll]] = await pool.query(
      "SELECT COUNT(*) FILTER (WHERE event = 'trial_converted') AS converted, COUNT(*) FILTER (WHERE event = 'trial_ended') AS ended FROM subscription_events"
    );
    const n = (v) => Number(v || 0);
    const lost30 = n(d30.ended) + n(d30.refunds);
    const start30 = Math.max(0, paying.length - n(d30.gained) + lost30);
    res.json({
      now: {
        mrr: Math.round(mrr * 100) / 100,
        arr: Math.round(mrr * 12 * 100) / 100,
        payingCustomers: paying.length,
        onTrial: subs.filter(s => s.is_trial).length,
        complimentary: subs.filter(s => !s.is_trial && !s.ends_at).length,
        autoRenewOn: paying.filter(s => s.auto_renew).length,
        arpu: paying.length ? Math.round((mrr / paying.length) * 100) / 100 : 0,
        byPlan,
      },
      last30: {
        revenue: Number(rev30.total),
        renewals: n(d30.renewals),
        ended: n(d30.ended),
        refunds: n(d30.refunds),
        newCustomers: n(d30.gained),
        autoRenewOff: n(d30.auto_off),
        renewalRate: pct(n(d30.renewals), n(d30.renewals) + n(d30.ended)),
        cancellationRate: pct(lost30, start30),
      },
      trialConversion: pct(n(trialAll.converted), n(trialAll.converted) + n(trialAll.ended)),
      months: rows,
    });
  } catch (err) {
    console.error('Business metrics error:', err);
    res.status(500).json({ error: 'Could not compile the revenue report.' });
  }
});

// ---------- Admin: "View as this user" (read-only support view) ----------
app.post('/api/admin/users/:id/view-as', authenticateAdmin, async (req, res) => {
  try {
    const [[u]] = await getPool().query('SELECT id, name, email, role, status, email_verified FROM users WHERE id = ?', [req.params.id]);
    if (!u) return res.status(404).json({ error: 'User not found.' });
    if (u.role === 'superadmin') return res.status(400).json({ error: 'You cannot view another admin account.' });
    const token = jwt.sign(
      { id: u.id, name: u.name, email: u.email, role: u.role, status: u.status, ims: Date.now(), viewAs: req.user.id },
      JWT_SECRET, { expiresIn: '30m' }
    );
    await logAudit(req.user.id, 'VIEW_AS_USER', `Opened a read-only view of user ${u.id} (${u.email})`);
    res.json({ token, user: publicUser(u), expiresInMinutes: 30 });
  } catch (err) {
    console.error('View as user error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// ---------- Email announcements (with opt-out) ----------
const ANNOUNCE_AUDIENCES = {
  all: '1 = 1',
  paid: "sp.key_name <> 'free' AND us.is_trial = 0 AND (us.ends_at IS NULL OR us.ends_at > NOW())",
  trial: "us.is_trial = 1 AND us.ends_at > NOW()",
  free: "(sp.key_name IS NULL OR sp.key_name = 'free' OR (us.ends_at IS NOT NULL AND us.ends_at <= NOW()))",
};
const unsubSig = (userId) => crypto.createHmac('sha256', `${JWT_SECRET}:unsubscribe`).update(String(userId)).digest('hex').slice(0, 32);

async function announcementRecipients(audience) {
  const [rows] = await getPool().query(
    `SELECT u.id, u.name, u.email
       FROM users u
       LEFT JOIN user_subscriptions us ON us.user_id = u.id
       LEFT JOIN subscription_plans sp ON sp.id = us.plan_id
      WHERE u.status = 'active' AND u.email_verified = 1 AND u.announcements_opt_out = 0 AND u.role <> 'superadmin'
        AND ${ANNOUNCE_AUDIENCES[audience]}
      ORDER BY u.id`
  );
  return rows;
}

function announcementMail(a, user, st) {
  const unsubscribe = appLink('unsubscribe', { u: user.id, t: unsubSig(user.id) });
  const paragraphs = String(a.message).split(/\n\s*\n/).map(p => escapeHtml(p.trim()).replace(/\n/g, '<br>')).filter(Boolean);
  const mail = noticeMail({
    brand: st.brand, name: user.name, subject: a.subject, heading: a.subject, paragraphs,
    button: a.button_label && a.button_url ? { label: a.button_label, url: a.button_url } : undefined,
    footer: `You get product news because you have a ${escapeHtml(st.brand)} account. <a href="${escapeHtml(unsubscribe)}" style="color:#64748b">Unsubscribe</a> (account emails such as receipts still arrive).`,
  });
  // RFC 8058 one-click unsubscribe (Gmail / Yahoo show an "Unsubscribe" button)
  const oneClick = `${appLink('').split('/#/')[0]}/api/announcements/unsubscribe?u=${user.id}&t=${unsubSig(user.id)}`;
  return { ...mail, headers: { 'List-Unsubscribe': `<${oneClick}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' } };
}

function cleanAnnouncement(b) {
  const a = {
    subject: String(b.subject || '').trim().slice(0, 150),
    message: String(b.message || '').trim().slice(0, 10000),
    button_label: String(b.buttonLabel || '').trim().slice(0, 40) || null,
    button_url: String(b.buttonUrl || '').trim().slice(0, 500) || null,
    audience: ANNOUNCE_AUDIENCES[b.audience] ? b.audience : 'all',
  };
  if (a.subject.length < 3) return { error: 'Write a subject (at least 3 characters).' };
  if (a.message.length < 10) return { error: 'Write the message (at least 10 characters).' };
  if (!!a.button_label !== !!a.button_url) return { error: 'Give both the button text and its link, or neither.' };
  if (a.button_url && !/^https:\/\/[^\s<>"]+$/.test(a.button_url)) return { error: 'The button link must start with https://' };
  return { a };
}

app.get('/api/admin/announcements', authenticateAdmin, async (req, res) => {
  try {
    const [rows] = await getPool().query(
      `SELECT a.*, u.name AS sent_by_name FROM announcements a LEFT JOIN users u ON u.id = a.sent_by ORDER BY a.id DESC LIMIT 50`
    );
    const counts = {};
    for (const k of Object.keys(ANNOUNCE_AUDIENCES)) counts[k] = (await announcementRecipients(k)).length;
    const [[opt]] = await getPool().query("SELECT COUNT(*) AS n FROM users WHERE announcements_opt_out = 1 AND role <> 'superadmin'");
    res.json({ announcements: rows, audienceCounts: counts, optedOut: opt.n });
  } catch (err) {
    console.error('Announcements list error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Sends a test copy to the admin only
app.post('/api/admin/announcements/test', authenticateAdmin, async (req, res) => {
  const { a, error } = cleanAnnouncement(req.body || {});
  if (error) return res.status(400).json({ error });
  const to = String(req.body.testEmail || '').trim() || req.user.email;
  if (!EMAIL_RE.test(to)) return res.status(400).json({ error: 'Enter a valid email address for the test.' });
  const ok = await deliver(to, (st) => announcementMail({ ...a, subject: `[Test] ${a.subject}` }, { id: req.user.id, name: req.user.name }, st));
  if (!ok) return res.status(502).json({ error: 'The test email could not be sent. Check the email settings.' });
  res.json({ success: true, message: `Test sent to ${to}.` });
});

let announcementSending = false;
async function sendAnnouncement(id, recipients) {
  announcementSending = true;
  const pool = getPool();
  try {
    const [[a]] = await pool.query('SELECT * FROM announcements WHERE id = ?', [id]);
    let sent = 0, failed = 0;
    for (const user of recipients) {
      const ok = await deliver(user.email, (st) => announcementMail(a, user, st));
      if (ok) sent++; else failed++;
      if ((sent + failed) % 10 === 0) await pool.query('UPDATE announcements SET sent_count = ?, failed_count = ? WHERE id = ?', [sent, failed, id]);
      await new Promise(r => setTimeout(r, Number(process.env.ANNOUNCE_DELAY_MS ?? 300))); // gentle on the mail server
    }
    await pool.query("UPDATE announcements SET sent_count = ?, failed_count = ?, status = 'sent', finished_at = NOW() WHERE id = ?", [sent, failed, id]);
  } catch (err) {
    console.error('Announcement sending failed:', err);
    await pool.query("UPDATE announcements SET status = 'sent', finished_at = NOW() WHERE id = ?", [id]).catch(() => {});
  } finally {
    announcementSending = false;
  }
}

app.post('/api/admin/announcements', authenticateAdmin, async (req, res) => {
  const { a, error } = cleanAnnouncement(req.body || {});
  if (error) return res.status(400).json({ error });
  if (announcementSending) return res.status(409).json({ error: 'Another announcement is still being sent. Try again when it finishes.' });
  try {
    const recipients = await announcementRecipients(a.audience);
    if (!recipients.length) return res.status(400).json({ error: 'Nobody in this group can receive announcements.' });
    const [ins] = await getPool().query(
      `INSERT INTO announcements (subject, message, button_label, button_url, audience, sent_by, recipients)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [a.subject, a.message, a.button_label, a.button_url, a.audience, req.user.id, recipients.length]
    );
    await logAudit(req.user.id, 'ANNOUNCEMENT_SENT', `Announcement ${ins.insertId} "${a.subject}" to ${recipients.length} user(s) (${a.audience})`);
    sendAnnouncement(ins.insertId, recipients); // runs in the background
    res.json({ success: true, id: ins.insertId, recipients: recipients.length, message: `Sending to ${recipients.length} user(s).` });
  } catch (err) {
    console.error('Announcement error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// One-click unsubscribe from the link in an announcement (no sign-in needed)
app.post('/api/announcements/unsubscribe', async (req, res) => {
  const id = parseInt(req.body?.u ?? req.query.u, 10);
  const sig = String(req.body?.t ?? req.query.t ?? '');
  const expected = Number.isInteger(id) ? unsubSig(id) : '';
  if (!expected || sig.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    return res.status(400).json({ error: 'This unsubscribe link is not valid.' });
  }
  try {
    const [r] = await getPool().query('UPDATE users SET announcements_opt_out = 1 WHERE id = ?', [id]);
    if (!r.affectedRows) return res.status(404).json({ error: 'This account no longer exists.' });
    res.json({ success: true, message: 'You will no longer get product news and announcements. Account emails such as receipts still arrive.' });
  } catch (err) {
    console.error('Unsubscribe error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// The first-login setup wizard was finished or skipped: don't show it again (on any device)
app.post('/api/account/onboarding-done', authenticateToken, async (req, res) => {
  try {
    await getPool().query('UPDATE users SET onboarded_at = COALESCE(onboarded_at, NOW()) WHERE id = ?', [req.user.id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Onboarding flag error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

app.put('/api/account/email-preferences', authenticateToken, async (req, res) => {
  try {
    const on = !!req.body?.announcements;
    await getPool().query('UPDATE users SET announcements_opt_out = ? WHERE id = ?', [on ? 0 : 1, req.user.id]);
    res.json({ success: true, announcements: on });
  } catch (err) {
    console.error('Email preferences error:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Get template version details (version = "latest" or e.g. "1.0.0")
app.get('/api/templates/:id/version/:version', async (req, res) => {
  const { id, version } = req.params;
  if (!TEMPLATE_ID_RE.test(id) || (version !== 'latest' && !TEMPLATE_VERSION_RE.test(version))) {
    return res.status(400).json({ error: 'Invalid template id or version.' });
  }
  try {
    const versionData = await getTemplateVersionRow(id, version);
    if (!versionData) {
      return res.status(404).json({ error: 'Template version not found' });
    }
    const { html, css } = await readTemplateFiles(versionData);

    res.json({
      template_id: id,
      version: versionData.version,
      html,
      css,
      manifest: typeof versionData.manifest_json === 'string' ? JSON.parse(versionData.manifest_json) : versionData.manifest_json
    });
  } catch (err) {
    console.error('Error fetching template version content:', err);
    res.status(500).json({ error: 'Internal server error fetching template files.' });
  }
});

// Collect {{ var }}, {% for x in list %} and {% if var %} names used by a template
function extractPlaceholders(html) {
  const keys = new Set();
  const loopVars = new Set();
  for (const m of html.matchAll(/\{%\s*for\s+(\w+)\s+in\s+([\w.]+)\s*%\}/g)) {
    loopVars.add(m[1]);
    keys.add(m[2]);
  }
  for (const m of html.matchAll(/\{%\s*if\s+([\w.]+)\s*%\}/g)) {
    if (!loopVars.has(m[1].split('.')[0])) keys.add(m[1]);
  }
  for (const m of html.matchAll(/\{\{\s*([\w.]+)\s*\}\}/g)) {
    if (!loopVars.has(m[1].split('.')[0])) keys.add(m[1]);
  }
  return [...keys].slice(0, 200);
}

// Reject markup that can run code in users' browsers (templates are rendered inside the app)
function findUnsafeTemplateMarkup(html) {
  if (/<script\b/i.test(html)) return '<script> tags are not allowed in templates.';
  if (/<(iframe|object|embed|base|meta|link)\b/i.test(html)) return 'iframe/object/embed/base/meta/link tags are not allowed in templates.';
  if (/\son[a-z]+\s*=/i.test(html)) return 'Inline event handlers (onclick=, onerror=, ...) are not allowed in templates.';
  if (/javascript\s*:/i.test(html)) return 'javascript: URLs are not allowed in templates.';
  return null;
}

// Admin template upload payload (combines metadata + files)
app.post('/api/admin/templates/upload', authenticateAdmin, async (req, res) => {
  const { id, name, type, tag, description, version, html, css, metadata } = req.body;

  if (!id || !name || !type || !version || !html || !css) {
    return res.status(400).json({ error: 'id, name, type, version, html, and css are required.' });
  }
  if (!TEMPLATE_ID_RE.test(id)) {
    return res.status(400).json({ error: 'Template id may only contain lowercase letters, numbers, "-" and "_" (2-64 chars).' });
  }
  if (BUILT_IN_TEMPLATE_IDS.has(id)) {
    return res.status(400).json({ error: `"${id}" is a built-in template id. Please choose a different id.` });
  }
  if (!TEMPLATE_VERSION_RE.test(version)) {
    return res.status(400).json({ error: 'Version must look like 1.0.0' });
  }
  const unsafe = findUnsafeTemplateMarkup(html);
  if (unsafe) {
    return res.status(400).json({ error: unsafe });
  }
  if (/<\/style/i.test(css) || /expression\s*\(|javascript\s*:/i.test(css)) {
    return res.status(400).json({ error: 'The CSS contains disallowed content.' });
  }
  const minTier = parseMinTier(req.body);

  const pool = getPool();
  try {
    // 1. Write files under public/templates/<id>/<version>/
    const targetDir = path.join(TEMPLATES_ROOT, id, version);
    await fs.promises.mkdir(targetDir, { recursive: true });
    await fs.promises.writeFile(path.join(targetDir, 'template.html'), html, 'utf8');
    await fs.promises.writeFile(path.join(targetDir, 'styles.css'), css, 'utf8');

    // 2. Insert or update the main template record
    await pool.query(`
      INSERT INTO templates (id, name, type, tag, description, is_premium, min_plan_tier, layout_type, preview_image)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (id) DO UPDATE SET
        name = EXCLUDED.name,
        type = EXCLUDED.type,
        tag = EXCLUDED.tag,
        description = EXCLUDED.description,
        is_premium = EXCLUDED.is_premium,
        min_plan_tier = EXCLUDED.min_plan_tier,
        layout_type = EXCLUDED.layout_type,
        preview_image = COALESCE(EXCLUDED.preview_image, templates.preview_image)
    `, [id, name, type, tag || null, description || null, minTier > 0 ? 1 : 0, minTier, id, req.body.preview_image || null]);

    // 3. Save template version record (unique per template+version; RETURNING gives the row's id either way)
    const placeholders = extractPlaceholders(html);
    const manifestJson = JSON.stringify({ ...(metadata || {}), placeholders });
    const [[versionRow]] = await pool.query(`
      INSERT INTO template_versions (template_id, version, html_path, css_path, manifest_json, changelog)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (template_id, version) DO UPDATE SET
        html_path = EXCLUDED.html_path,
        css_path = EXCLUDED.css_path,
        manifest_json = EXCLUDED.manifest_json,
        changelog = EXCLUDED.changelog
      RETURNING id
    `, [id, version, `public/templates/${id}/${version}/template.html`, `public/templates/${id}/${version}/styles.css`,
        manifestJson, req.body.changelog || `Version ${version}`]);

    const versionId = versionRow.id;

    // 4. Make it the current version and refresh its placeholder list
    await pool.query('UPDATE templates SET current_version_id = ? WHERE id = ?', [versionId, id]);
    await pool.query('DELETE FROM template_placeholders WHERE version_id = ?', [versionId]);
    for (const key of placeholders) {
      await pool.query(
        'INSERT INTO template_placeholders (version_id, placeholder_key, data_type) VALUES (?, ?, ?)',
        [versionId, key, 'string']
      );
    }

    await logAudit(req.user.id, 'UPLOAD_TEMPLATE', `Uploaded template ${name} (v${version})`);

    res.json({ success: true, message: `Template ${name} (v${version}) uploaded successfully.`, placeholders });
  } catch (err) {
    console.error('Error uploading template:', err);
    res.status(500).json({ error: 'Internal server error saving template.' });
  }
});

// Log template usage stats
// Template usage statistics: signed-in users only, counted as themselves, rate limited
const USAGE_ACTIONS = ['preview', 'select', 'customize', 'download'];
const usageLimit = makeLimiter({ windowMs: 10 * 60 * 1000, max: 60, key: req => `usage|${req.user?.id}` });
app.post('/api/templates/:id/log-usage', authenticateToken, usageLimit, async (req, res) => {
  const id = String(req.params.id || '');
  const action = USAGE_ACTIONS.includes(req.body?.action) ? req.body.action : 'preview';
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/i.test(id)) return res.status(400).json({ error: 'Unknown template.' });
  try {
    const [[tpl]] = await getPool().query('SELECT id FROM templates WHERE id = ?', [id]);
    if (!tpl) return res.status(404).json({ error: 'Unknown template.' });
    await getPool().query('INSERT INTO template_usage (template_id, user_id, action) VALUES (?, ?, ?)', [id, req.user.id, action]);
    res.json({ success: true });
  } catch (err) {
    console.error('Error logging template usage:', err);
    res.status(500).json({ error: 'Internal server error.' });
  }
});

// Unknown API paths: JSON 404 (not the app page)
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

// ---------- Production: serve the built app (npm run build -> dist/) with a content security policy ----------
const DIST_DIR = path.resolve('dist');
if (IS_PROD || process.env.SERVE_APP === '1') {
  if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
    console.warn('WARNING: dist/index.html not found. Run "npm run build" before starting in production.');
  }
  const csp = helmet.contentSecurityPolicy({
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", 'https://checkout.razorpay.com', 'https://cdn.razorpay.com', 'https://accounts.google.com/gsi/client'],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://accounts.google.com/gsi/style'],
      fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
      imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
      connectSrc: ["'self'", 'https://accounts.google.com/gsi/', 'https://lumberjack.razorpay.com', 'https://cdn.razorpay.com', 'https://api.razorpay.com'],
      frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com', 'https://accounts.google.com/gsi/'],
      workerSrc: ["'self'", 'blob:'],
      objectSrc: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
      frameAncestors: ["'self'"],
      ...(IS_PROD ? { upgradeInsecureRequests: [] } : {}),
    },
  });
  // Hashed build files never change: cache them for a year. index.html is always fresh.
  app.use('/assets', express.static(path.join(DIST_DIR, 'assets'), { immutable: true, maxAge: '365d', index: false }));
  app.use(csp, express.static(DIST_DIR, { index: false, maxAge: '1h' }));
  app.get(/^\/(?!api\/).*/, csp, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.use(errorHandler);

// Start Express Server & DB connection
async function startServer() {
  try {
    await initDB();
    initMonitoring({ pool: getPool, alert: sendErrorAlert });
    app.listen(PORT, () => {
      console.log(`===================================================`);
      console.log(`  InvoiceX Backend Server running on port ${PORT}`);
      console.log(`  Health Check: http://localhost:${PORT}/api/health`);
      console.log(`===================================================`);
    });
    // Plan expiry and reminder emails: shortly after start, then every 30 minutes
    if (process.env.DISABLE_JOBS !== '1') {
      setTimeout(runBillingJobs, Number(process.env.JOBS_START_DELAY_MS) || 60 * 1000).unref();
      setInterval(runBillingJobs, 30 * 60 * 1000).unref();
    }
  } catch (err) {
    console.error('Failed to initialize database or start server:', err);
    process.exit(1);
  }
}

startServer();
