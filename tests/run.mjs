// npm test: runs every tests/*.test.mjs against a fresh test database (DB_NAME + "_test",
// or TEST_DB_NAME). The real database is never used. Emails are saved to a temp folder, never sent.
import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mysql from 'mysql2/promise';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env') });
const realDb = process.env.DB_NAME;
const testDb = process.env.TEST_DB_NAME || `${realDb}_test`;
if (!testDb || testDb === realDb || !/_test$/.test(testDb)) {
  console.error(`Refusing to run: the test database must end in "_test" and differ from DB_NAME (got "${testDb}").`);
  process.exit(2);
}

const only = process.argv.slice(2);
const files = fs.readdirSync(path.join(ROOT, 'tests')).filter(f => f.endsWith('.test.mjs')).sort()
  .filter(f => !only.length || only.some(o => f.includes(o)));

// Fresh database each run; server.js creates the tables and the default data on start
const conn = await mysql.createConnection({ host: process.env.DB_HOST, user: process.env.DB_USER, password: process.env.DB_PASSWORD, port: Number(process.env.DB_PORT) || 3306 });
await conn.query(`DROP DATABASE IF EXISTS \`${testDb}\``);
await conn.query(`CREATE DATABASE \`${testDb}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
await conn.end();

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'invoicex-tests-'));
const env = {
  ...process.env,
  INVOICEX_TEST_RUN: '1',
  NODE_ENV: 'test',
  DB_NAME: testDb,
  SMTP_HOST: '', SMTP_USER: '', SMTP_PASS: '',   // never send real email from tests
  DEV_MAILBOX_DIR: path.join(tmp, 'mailbox'),
  BACKUP_DIR: path.join(tmp, 'backups'),
  RAZORPAY_KEY_ID: '', RAZORPAY_KEY_SECRET: '',
  TEST_PORT: process.env.TEST_PORT || '5071', // not 5060/5061: fetch() refuses those (SIP)
};

console.log(`Test database: ${testDb}\nTemp folder: ${tmp}\n`);
const results = [];
for (const f of files) {
  const log = path.join(tmp, `${f}.server.log`);
  const started = Date.now();
  process.stdout.write(`▶ ${f}\n`);
  const code = await new Promise((resolve) => {
    const child = spawn('node', [path.join(ROOT, 'tests', f)], { cwd: ROOT, env: { ...env, TEST_SERVER_LOG: log }, stdio: ['ignore', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', d => { out += d; process.stdout.write(String(d).split('\n').filter(l => l.startsWith('FAIL') || /passed, \d+ failed/.test(l)).map(l => `   ${l}\n`).join('')); });
    child.on('exit', (c) => { results.push({ f, code: c, ms: Date.now() - started, passed: Number(out.match(/(\d+) passed/)?.[1] || 0), failed: Number(out.match(/(\d+) failed/)?.[1] || 0), log }); resolve(c); });
  });
  if (code !== 0) console.log(`   server log: ${log}`);
}

const failedFiles = results.filter(r => r.code !== 0);
console.log('\nSummary');
for (const r of results) console.log(`  ${r.code === 0 ? '✔' : '✘'} ${r.f.padEnd(28)} ${String(r.passed).padStart(3)} passed ${r.failed ? `${r.failed} failed ` : ''}(${(r.ms / 1000).toFixed(1)}s)`);
const total = results.reduce((s, r) => s + r.passed, 0);
console.log(`\n${failedFiles.length ? `FAILED: ${failedFiles.length} of ${results.length} files` : `All ${results.length} files passed`} (${total} checks)`);
if (!failedFiles.length && !process.env.KEEP_TEST_FILES) fs.rmSync(tmp, { recursive: true, force: true });
process.exit(failedFiles.length ? 1 : 0);
