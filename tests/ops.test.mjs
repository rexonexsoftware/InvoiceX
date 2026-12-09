// Step 5 item 24: error monitoring, backups, API 404
import fs from 'fs';
import { db, check, startServer, api, B, sleep, finish } from './lib.mjs';
await startServer();
const su = await api('POST', '/login', null, { email: 'superadmin@invoicex.com', password: 'Password@123' });
const S = su.token;

let r = await api('GET', '/no-such-route');
check('unknown API path gives JSON 404', r.status === 404 && r.error === 'Not found.');

const msg = `TypeError: x is undefined ${Date.now()}`;
for (let i = 0; i < 2; i++) {
  await fetch(`${B}/log`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'UNHANDLED_ERROR', message: msg.replace(/\d+$/, String(i)), stack: 'TypeError\n    at render (app.js:10:5)', url: 'http://x/#/reset-password?token=SECRET123' }) });
}
await sleep(300);
const [rows] = await db.query("SELECT id, count, context FROM error_logs WHERE source = 'client' AND message LIKE 'TypeError: x is undefined%'");
check('browser errors grouped (numbers ignored)', rows.length === 1 && rows[0].count === 2, JSON.stringify(rows));
check('secrets stripped from the page address', rows[0] && !rows[0].context.includes('SECRET123'), rows[0]?.context);

r = await api('GET', '/admin/errors', S);
check('admin sees open errors', r.status === 200 && r.errors.some(e => e.id === rows[0].id) && r.open >= 1);
check('only admin can see errors', (await api('GET', '/admin/errors', (await api('POST', '/register', null, { name: 'Ops', email: `ops${Date.now()}@example.com`, password: 'Testpass123' })).token)).status === 403);
r = await api('POST', `/admin/errors/${rows[0].id}/resolve`, S);
r = await api('GET', '/admin/errors', S);
check('marked fixed leaves the open list', !r.errors.some(e => e.id === rows[0].id));
await fetch(`${B}/log`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ message: msg.replace(/\d+$/, '7'), stack: 'TypeError\n    at render (app.js:10:5)' }) });
await sleep(300);
const [[again]] = await db.query('SELECT resolved_at, count FROM error_logs WHERE id = ?', [rows[0].id]);
check('the same error coming back reopens it', again.resolved_at === null && again.count === 3);

r = await api('POST', '/admin/backups', S);
check('backup now', r.status === 200 && /^invoicex-.*\.sql\.gz$/.test(r.file) && r.tables > 30, r.error || r.file);
r = await api('GET', '/admin/backups', S);
check('backup listed', r.backups.length >= 1 && fs.existsSync(`${r.dir}/${r.backups[0].file}`));
await finish();
