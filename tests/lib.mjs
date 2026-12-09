// Shared helpers for the API tests. Each test file starts its own backend (server.js) on TEST_PORT
// against the TEST database prepared by tests/run.mjs, so real data is never touched.
import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env') });
if (!process.env.INVOICEX_TEST_RUN) {
  console.error('Run the tests with "npm test" (it prepares a separate test database).');
  process.exit(2);
}
export const PORT = Number(process.env.TEST_PORT) || 5071;
export const B = `http://localhost:${PORT}/api`;
export const MAILBOX = process.env.DEV_MAILBOX_DIR;
export const LOG = process.env.TEST_SERVER_LOG;
export const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export const db = await mysql.createConnection({
  host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME, port: Number(process.env.DB_PORT) || 3306,
});

let ok = 0, bad = 0;
export function check(label, cond, extra = '') {
  if (cond) ok++; else bad++;
  console.log(`${cond ? 'PASS' : 'FAIL'}  ${label}${extra !== '' && extra !== undefined ? `  [${extra}]` : ''}`);
}

export let server = null;
export async function startServer(env = {}) {
  if (server) await stopServer();
  server = spawn('node', ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(PORT), PAYMENT_MODE: 'mock', DISABLE_JOBS: '1', RAZORPAY_WEBHOOK_SECRET: 'whsec_test_only', ANNOUNCE_DELAY_MS: '0', ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const log = (d) => { if (LOG) fs.appendFileSync(LOG, d); };
  server.stdout.on('data', log);
  server.stderr.on('data', log);
  let exited = false;
  server.once('exit', () => { exited = true; });
  for (let i = 0; i < 240 && !exited; i++) { // a fresh database takes a while to set up
    try { if ((await fetch(`${B}/health`)).ok) return; } catch { /* starting */ }
    await sleep(250);
  }
  await stopServer();
  throw new Error('The test server did not start (see the server log).');
}
export async function stopServer() {
  if (!server) return;
  const s = server;
  server = null;
  await new Promise(r => { s.once('exit', r); s.kill(); setTimeout(r, 3000); });
}

export let lastHeaders = null;
export async function api(method, p, token, body) {
  const r = await fetch(`${B}${p}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  lastHeaders = r.headers;
  return { ...(await r.json().catch(() => ({}))), status: r.status }; // HTTP status wins over a "status" field in the body
}

// Emails "sent" by the test server are saved as files (no SMTP in tests)
export function mailFiles() {
  return MAILBOX && fs.existsSync(MAILBOX) ? fs.readdirSync(MAILBOX).filter(f => f.endsWith('.html')) : [];
}
export function mailsFor(email) {
  const key = email.replace(/[^a-z0-9@.]/gi, '_');
  return mailFiles().filter(f => f.includes(key)).map(f => fs.readFileSync(path.join(MAILBOX, f), 'utf8').match(/Subject: ([^|]*?) -->/)?.[1] || f);
}

// Independent TOTP (RFC 6238) for two-factor tests
const b32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function b32decode(s) {
  let bits = 0, v = 0;
  const out = [];
  for (const ch of s.replace(/\s/g, '')) {
    v = (v << 5) | b32.indexOf(ch);
    bits += 5;
    if (bits >= 8) { out.push((v >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
export function totp(secret, offset = 0) {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + offset));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(c).digest();
  const o = h[h.length - 1] & 15;
  return String((((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1e6).padStart(6, '0');
}

export const uniqueEmail = (prefix) => `${prefix}${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`;

export async function register(name, email, password = 'Testpass123', { verified = false } = {}) {
  const r = await api('POST', '/register', null, { name, email, password });
  if (verified) await db.query('UPDATE users SET email_verified = 1 WHERE email = ?', [email]);
  const [[u]] = await db.query('SELECT id FROM users WHERE email = ?', [email]);
  return { token: r.token, id: u?.id, email };
}

// Never leave a test server running if a test file crashes
process.on('exit', () => { if (server) server.kill(); });
process.on('uncaughtException', (err) => { console.error(err); if (server) server.kill(); process.exit(1); });
process.on('unhandledRejection', (err) => { console.error(err); if (server) server.kill(); process.exit(1); });

export async function finish() {
  console.log(`\n${ok} passed, ${bad} failed`);
  await stopServer();
  await db.end();
  process.exit(bad ? 1 : 0);
}
