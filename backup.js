// Database backups (Step 5 item 24): a gzipped SQL dump of every table, taken from one consistent
// snapshot, written to BACKUP_DIR and kept for BACKUP_KEEP_DAYS. Pure Node (no mysqldump needed).
// Restore:  gunzip -c <file>.sql.gz | mysql -u <user> -p <database>
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import mysql from 'mysql2/promise';

export const BACKUP_DIR = path.resolve(process.env.BACKUP_DIR || 'backups');
const KEEP_DAYS = Math.max(1, Number(process.env.BACKUP_KEEP_DAYS) || 14);
const PREFIX = 'invoicex-';
const ROWS_PER_INSERT = 200;

const pad = (n) => String(n).padStart(2, '0');
function stamp(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}_${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
}

export function listBackups(dir = BACKUP_DIR) {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter(f => f.startsWith(PREFIX) && f.endsWith('.sql.gz'))
    .map(f => {
      const st = fs.statSync(path.join(dir, f));
      return { file: f, bytes: st.size, created_at: st.mtime };
    })
    .sort((a, b) => b.created_at - a.created_at);
}

function connect(database) {
  return mysql.createConnection({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: database || process.env.DB_NAME,
    dateStrings: true,            // dates exactly as stored, no time zone shifts
    supportBigNumbers: true,
    bigNumberStrings: true,
    typeCast(field, next) {       // JSON as its text, not parsed
      if (field.type === 'JSON') return field.string('utf8');
      return next();
    },
  });
}

// Writes with back-pressure so a big table doesn't fill memory
function writer(stream) {
  return (chunk) => (stream.write(chunk) ? Promise.resolve() : new Promise(r => stream.once('drain', r)));
}

export async function runBackup({ dir = BACKUP_DIR, database } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const name = `${PREFIX}${stamp()}.sql.gz`;
  const partial = path.join(dir, `${name}.partial`);
  const started = Date.now();
  const conn = await connect(database);
  const gzip = zlib.createGzip({ level: 6 });
  const out = fs.createWriteStream(partial);
  const done = new Promise((resolve, reject) => { out.on('finish', resolve); out.on('error', reject); gzip.on('error', reject); });
  gzip.pipe(out);
  const write = writer(gzip);
  const tables = {};
  try {
    await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    const [[{ db }]] = await conn.query('SELECT DATABASE() AS db');
    await write(`-- InvoiceX database backup\n-- Database: ${db}\n-- Taken: ${new Date().toISOString()}\n\n`);
    await write('SET NAMES utf8mb4;\nSET FOREIGN_KEY_CHECKS = 0;\nSET UNIQUE_CHECKS = 0;\nSET SQL_MODE = \'NO_AUTO_VALUE_ON_ZERO\';\n\n');
    const [list] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
    for (const t of list.map(r => Object.values(r)[0])) {
      const [[create]] = await conn.query(`SHOW CREATE TABLE \`${t}\``);
      await write(`DROP TABLE IF EXISTS \`${t}\`;\n${create['Create Table']};\n\n`);
      const [keys] = await conn.query(`SHOW KEYS FROM \`${t}\` WHERE Key_name = 'PRIMARY'`);
      const order = keys.length ? ` ORDER BY ${keys.map(k => `\`${k.Column_name}\``).join(', ')}` : '';
      let offset = 0;
      let count = 0;
      for (;;) {
        const [rows, fields] = await conn.query(`SELECT * FROM \`${t}\`${order} LIMIT ${ROWS_PER_INSERT} OFFSET ${offset}`);
        if (!rows.length) break;
        const cols = fields.map(f => `\`${f.name}\``).join(', ');
        const values = rows.map(row => `(${fields.map(f => conn.escape(row[f.name])).join(', ')})`).join(',\n');
        await write(`INSERT INTO \`${t}\` (${cols}) VALUES\n${values};\n`);
        count += rows.length;
        offset += rows.length;
        if (rows.length < ROWS_PER_INSERT) break;
      }
      tables[t] = count;
      await write('\n');
    }
    await write('SET FOREIGN_KEY_CHECKS = 1;\nSET UNIQUE_CHECKS = 1;\n');
    await conn.query('COMMIT');
    gzip.end();
    await done;
    fs.renameSync(partial, path.join(dir, name));
  } catch (err) {
    gzip.destroy();
    out.destroy();
    fs.rmSync(partial, { force: true });
    throw err;
  } finally {
    await conn.end().catch(() => {});
  }
  const removed = pruneBackups(dir);
  const bytes = fs.statSync(path.join(dir, name)).size;
  return { file: name, path: path.join(dir, name), bytes, tables, ms: Date.now() - started, removed };
}

// Deletes backups older than KEEP_DAYS, but always keeps the newest 3
export function pruneBackups(dir = BACKUP_DIR, keepDays = KEEP_DAYS) {
  const cutoff = Date.now() - keepDays * 86400000;
  const removed = [];
  listBackups(dir).slice(3).forEach(b => {
    if (b.created_at.getTime() < cutoff) {
      fs.rmSync(path.join(dir, b.file), { force: true });
      removed.push(b.file);
    }
  });
  return removed;
}
