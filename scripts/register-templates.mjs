/**
 * Registers (or updates) every template under public/templates/<id>/<version>/ that has a meta.json,
 * by calling the admin upload API - the same path the admin dashboard uses.
 *
 * Usage:
 *   ADMIN_EMAIL=... ADMIN_PASSWORD=... node scripts/register-templates.mjs [apiBase] [templateId ...]
 *   apiBase defaults to http://localhost:5050
 */
import fs from 'fs';
import path from 'path';

const args = process.argv.slice(2);
const apiBase = args[0]?.startsWith('http') ? args.shift() : 'http://localhost:5050';
const only = new Set(args);
const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD (a superadmin account).');
  process.exit(1);
}

const root = path.resolve('public/templates');
const entries = [];
for (const id of fs.readdirSync(root)) {
  if (only.size && !only.has(id)) continue;
  for (const version of fs.readdirSync(path.join(root, id))) {
    const dir = path.join(root, id, version);
    const metaPath = path.join(dir, 'meta.json');
    if (fs.existsSync(metaPath)) entries.push({ dir, meta: JSON.parse(fs.readFileSync(metaPath, 'utf8')) });
  }
}
if (entries.length === 0) {
  console.error('No templates with meta.json found.');
  process.exit(1);
}

const login = await fetch(`${apiBase}/api/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
});
const { token, error } = await login.json();
if (!token) {
  console.error('Login failed:', error);
  process.exit(1);
}

let failed = 0;
for (const { dir, meta } of entries) {
  const res = await fetch(`${apiBase}/api/admin/templates/upload`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({
      ...meta,
      html: fs.readFileSync(path.join(dir, 'template.html'), 'utf8'),
      css: fs.readFileSync(path.join(dir, 'styles.css'), 'utf8'),
    }),
  });
  const body = await res.json().catch(() => ({}));
  if (res.ok) {
    console.log(`OK    ${meta.id}@${meta.version}  (${body.placeholders?.length ?? 0} placeholders)`);
  } else {
    failed++;
    console.log(`FAIL  ${meta.id}@${meta.version}  ${res.status} ${body.error || ''}`);
  }
}
process.exit(failed ? 1 : 0);
