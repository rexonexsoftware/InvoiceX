// Database backups: a gzipped SQL file with every table's definition and data, taken from one
// consistent snapshot, written to BACKUP_DIR and kept for BACKUP_KEEP_DAYS. Pure Node (no pg_dump needed).
//
// Restore into an EMPTY database (it replaces whatever is in the tables):
//   gunzip -c <file>.sql.gz | psql -h <host> -U <user> -d <database> -v ON_ERROR_STOP=1
// (or open the unzipped .sql file in DBeaver and run it as a script)
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import pg from 'pg';
import { dbConfig, schemaStatements } from './db.js';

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

// Every value is read and written as PostgreSQL's own text form, so nothing shifts (time zones, decimals)
const asText = { getTypeParser: () => (v) => v };
const literal = (v) => (v === null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);
const ident = (n) => `"${n.replace(/"/g, '""')}"`;

// Writes with back-pressure so a big table doesn't fill memory
function writer(stream) {
  return (chunk) => (stream.write(chunk) ? Promise.resolve() : new Promise(r => stream.once('drain', r)));
}

// Tables ordered so that each comes after the tables it refers to (for inserting)
async function tablesInOrder(client) {
  const { rows: tables } = await client.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = current_schema() AND table_type = 'BASE TABLE' ORDER BY table_name"
  );
  const { rows: refs } = await client.query(`
    SELECT DISTINCT tc.table_name AS t, ccu.table_name AS ref
      FROM information_schema.table_constraints tc
      JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
     WHERE tc.constraint_type = 'FOREIGN KEY' AND tc.table_schema = current_schema()`);
  const deps = new Map(tables.map(r => [r.t, new Set()]));
  refs.forEach(r => { if (r.t !== r.ref && deps.has(r.t)) deps.get(r.t).add(r.ref); });
  const order = [];
  const seen = new Set();
  const visit = (t) => { if (seen.has(t)) return; seen.add(t); deps.get(t)?.forEach(visit); order.push(t); };
  tables.forEach(r => visit(r.t));
  return order;
}

export async function runBackup({ dir = BACKUP_DIR, database } = {}) {
  fs.mkdirSync(dir, { recursive: true });
  const name = `${PREFIX}${stamp()}.sql.gz`;
  const partial = path.join(dir, `${name}.partial`);
  const started = Date.now();
  const client = new pg.Client({ ...dbConfig(database ? { database } : {}), types: asText });
  await client.connect();
  const gzip = zlib.createGzip({ level: 6 });
  const out = fs.createWriteStream(partial);
  const done = new Promise((resolve, reject) => { out.on('finish', resolve); out.on('error', reject); gzip.on('error', reject); });
  gzip.pipe(out);
  const write = writer(gzip);
  const tables = {};
  try {
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'); // one consistent snapshot
    const { rows: [{ db }] } = await client.query('SELECT current_database() AS db');
    const order = await tablesInOrder(client);
    await write(`-- InvoiceX database backup (PostgreSQL)\n-- Database: ${db}\n-- Taken: ${new Date().toISOString()}\n`);
    await write('-- Restore into an empty database: gunzip -c <file> | psql -h <host> -U <user> -d <database> -v ON_ERROR_STOP=1\n\n');
    await write("SET client_encoding = 'UTF8';\nBEGIN;\n\n-- Tables\n");
    for (const sql of schemaStatements()) await write(`${sql.trim()};\n\n`);
    await write(`-- Data (replaces what is in the tables)\nTRUNCATE ${order.map(ident).join(', ')} RESTART IDENTITY CASCADE;\n\n`);
    for (const t of order) {
      const { rows: pk } = await client.query(`
        SELECT a.attname AS c FROM pg_index i JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY(i.indkey)
         WHERE i.indrelid = $1::regclass AND i.indisprimary`, [ident(t)]);
      const orderBy = pk.length ? ` ORDER BY ${pk.map(r => ident(r.c)).join(', ')}` : '';
      let offset = 0;
      let count = 0;
      for (;;) {
        const res = await client.query(`SELECT * FROM ${ident(t)}${orderBy} LIMIT ${ROWS_PER_INSERT} OFFSET ${offset}`);
        if (!res.rows.length) break;
        const cols = res.fields.map(f => ident(f.name));
        const values = res.rows.map(row => `(${res.fields.map(f => literal(row[f.name])).join(', ')})`).join(',\n');
        await write(`INSERT INTO ${ident(t)} (${cols.join(', ')}) OVERRIDING SYSTEM VALUE VALUES\n${values};\n`);
        count += res.rows.length;
        offset += res.rows.length;
        if (res.rows.length < ROWS_PER_INSERT) break;
      }
      tables[t] = count;
      await write('\n');
    }
    // New rows continue numbering after the restored ones
    const { rows: seqs } = await client.query(`
      SELECT table_name AS t, column_name AS c FROM information_schema.columns
       WHERE table_schema = current_schema() AND is_identity = 'YES'`);
    await write('-- Continue id numbering after the restored rows\n');
    for (const { t, c } of seqs) {
      await write(`SELECT setval(pg_get_serial_sequence('${ident(t)}', '${c}'), COALESCE((SELECT MAX(${ident(c)}) FROM ${ident(t)}), 0) + 1, false);\n`);
    }
    await write('\nCOMMIT;\n');
    await client.query('COMMIT');
    gzip.end();
    await done;
    fs.renameSync(partial, path.join(dir, name));
  } catch (err) {
    gzip.destroy();
    out.destroy();
    fs.rmSync(partial, { force: true });
    throw err;
  } finally {
    await client.end().catch(() => {});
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
