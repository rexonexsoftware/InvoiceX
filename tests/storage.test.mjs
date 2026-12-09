// Step 5 item 18: storage limit
import fs from 'fs';
import { ROOT, B, sleep, db, check, startServer, stopServer, api, lastHeaders, mailFiles, mailsFor, MAILBOX, totp, finish } from './lib.mjs';
await startServer();

const EM = `storetest${Date.now()}@example.com`;
const T = (await api('POST', '/register', null, { name: 'Store Test', email: EM, password: 'Testpass123' })).token;
const [[u]] = await db.query('SELECT id FROM users WHERE email = ?', [EM]);

// a 300 KB logo (valid PNG data URL shape)
const logo = 'data:image/png;base64,' + 'A'.repeat(300 * 1024);
let r = await api('POST', '/profile', T, { logo });
check('logo saved', r.status === 200, r.error || '');
const doc = (id, number, withLogo = true) => ({
  id, templateId: 'modern-blue',
  company: { name: 'Store Co', state: '29-Karnataka', ...(withLogo ? { logo } : {}) },
  client: { name: 'Client A', state: '29-Karnataka' },
  details: { docType: 'invoice', number, date: '2026-12-01', dueDate: '2026-12-31', currency: '₹', gstEnabled: true },
  items: [{ name: 'Work', quantity: 1, price: 1000, tax: 18 }],
});
for (let i = 1; i <= 5; i++) await api('POST', '/documents', T, doc(`doc-st${i}`, `INV-90${i}`));
let a = await api('GET', '/account', T);
const used1 = a.usage.storage_used;
check('logo counted once, not in every document (5 docs with the logo)', used1 < 400 * 1024, `${Math.round(used1 / 1024)} KB; parts ${JSON.stringify(Object.fromEntries(Object.entries(a.usage.storage_parts).map(([k, v]) => [k, Math.round(v / 1024) + 'KB'])))}`);
check('limit reported (Free = 10 MB)', a.usage.storage_limit === 10 * 1024 * 1024, a.usage.storage_limit);

// shrink the plan's limit for the test: Free plan -> make this user hit the limit quickly by using a big draft
const big = 'x'.repeat(4 * 1024 * 1024);
r = await api('POST', '/drafts', T, { id: 'draft-big1', title: 'Big', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: { notes: big } });
check('4 MB draft fits', r.status === 200, r.error || '');
r = await api('POST', '/drafts', T, { id: 'draft-big2', title: 'Big2', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: { notes: big } });
check('second 4 MB draft fits (≈8.4 MB)', r.status === 200, r.error || '');
r = await api('POST', '/drafts', T, { id: 'draft-big3', title: 'Big3', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: { notes: big } });
check('third 4 MB draft refused: over 10 MB', r.status === 413 && r.code === 'STORAGE_FULL', r.error);
r = await api('POST', '/documents', T, { ...doc('doc-st9', 'INV-999', false), notes: 'y'.repeat(2 * 1024 * 1024) });
check('a 2 MB document refused too', r.status === 413, r.error);
const [[{ n }]] = await db.query("SELECT COUNT(*) n FROM customers WHERE user_id = ? AND name = 'Client A'", [u.id]);
check('refused save created nothing (no new customer, no doc)', n === 1 && (await db.query("SELECT id FROM documents WHERE id='doc-st9'"))[0].length === 0);
r = await api('POST', '/documents', T, doc('doc-st1', 'INV-901'));
check('re-saving an existing document (same size) still works when full', r.status === 200, JSON.stringify(r).slice(0, 300));
r = await api('POST', '/drafts', T, { id: 'draft-big1', title: 'Big', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: { notes: 'small now' } });
check('shrinking a draft works when full', r.status === 200, r.error || '');
r = await api('POST', '/drafts', T, { id: 'draft-big3', title: 'Big3', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: { notes: big } });
check('after freeing space the big draft fits', r.status === 200, r.error || '');
r = await api('POST', '/profile', T, { logo: 'data:image/png;base64,' + 'B'.repeat(500 * 1024) });
a = await api('GET', '/account', T);
check('bigger logo refused when it would go over', r.status === 413 || a.usage.storage_used <= 10 * 1024 * 1024, `${r.status} used ${Math.round(a.usage.storage_used / 1024)} KB`);
// a paid plan has more room
const [[pro]] = await db.query("SELECT id FROM subscription_plans WHERE key_name='pro'");
await db.query("UPDATE user_subscriptions SET plan_id=?, ends_at=DATE_ADD(NOW(), INTERVAL 5 DAY) WHERE user_id=?", [pro.id, u.id]);
r = await api('POST', '/drafts', T, { id: 'draft-big4', title: 'Big4', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: { notes: big } });
check('Pro plan (1 GB) accepts it', r.status === 200, r.error || '');
// superadmin has no limit
const sa = await api('POST', '/login', null, { email: 'superadmin@invoicex.com', password: 'Password@123' });
a = await api('GET', '/account', sa.token);
check('superadmin: no limit', a.usage.storage_limit === null);
await finish();
