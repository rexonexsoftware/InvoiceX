// Step 5 item 20: data export and account deletion
import fs from 'fs';
import { ROOT, B, sleep, db, check, startServer, stopServer, api, lastHeaders, mailFiles, mailsFor, MAILBOX, totp, finish } from './lib.mjs';
await startServer();

const PW = 'Testpass123';
const EM = `datatest${Date.now()}@example.com`;
let T = (await api('POST', '/register', null, { name: 'Data Test', email: EM, password: PW })).token;
const [[u]] = await db.query('SELECT id FROM users WHERE email = ?', [EM]);
const doc = (id, number) => ({ id, templateId: 'modern-blue', company: { name: 'Data Co', state: '29-Karnataka' }, client: { name: 'Client D', state: '29-Karnataka' },
  details: { docType: 'invoice', number, date: '2026-12-01', dueDate: '2026-12-31', currency: '₹', gstEnabled: true }, items: [{ name: 'Work', quantity: 1, price: 1000, tax: 18 }] });
let r = await api('POST', '/documents', T, doc('doc-dt1', 'INV-D1'));
check('document saved', r.status < 300, r.error || r.status);
r = await api('POST', '/customers', T, { name: 'Saved Cust', email: 'c@example.com' });
check('customer saved', r.status < 300, r.error || r.status);
r = await api('POST', '/products', T, { name: 'Widget', price: 50 });
check('product saved', r.status < 300, r.error || r.status);
// a paid plan invoice and an active auto-renewal, made directly
const [[plan]] = await db.query("SELECT id FROM subscription_plans WHERE price > 0 ORDER BY price LIMIT 1");
const [pay] = await db.query("INSERT INTO payments (user_id, plan_id, amount, currency, gateway, transaction_id, status) VALUES (?, ?, 499, 'INR', 'test', ?, 'success')", [u.id, plan.id, `dt_${Date.now()}`]);
const [[mx]] = await db.query("SELECT COALESCE(MAX(seq),0)+1 n FROM subscription_invoices WHERE fy = '26-27'");
const invNo = `TST/26-27/${String(mx.n).padStart(5, '0')}`;
await db.query("INSERT INTO subscription_invoices (user_id, payment_id, transaction_id, fy, seq, invoice_number, seller, buyer, plan_name, billing_period, sac, taxable_value, total, issued_at) VALUES (?, ?, ?, '26-27', ?, ?, '{}', '{}', 'Test', 'monthly', '997331', 422.88, 499, NOW())",
  [u.id, pay.insertId, `dt_inv_${Date.now()}`, mx.n, invNo]).catch(e => console.log('invoice insert:', e.message));
const SUB = `sub_dt${Date.now()}`;
await db.query("INSERT INTO rzp_subscriptions (id, user_id, plan_id, billing_period, amount_paise, status) VALUES (?, ?, ?, 'monthly', 49900, 'active')", [SUB, u.id, plan.id]).catch(e => console.log('sub insert:', e.message));

// a share link: its code must not appear in the export, and the public view must not carry internal ids
const share = await api('POST', '/documents/doc-dt1/share', T);
const shareTok = share.link?.url?.split('/').pop() || '';
check('share link made', !!shareTok, JSON.stringify(share).slice(0, 120));
const pub = await api('GET', `/public/documents/${shareTok}`);
check('public view has no internal ids', pub.status < 300 && pub.document && !('documentId' in pub.document.details) && !('customerId' in pub.document.client)
  && !/doc-dt1/.test(JSON.stringify(pub)), pub.error || '');
const [[tplRow]] = await db.query('SELECT id FROM templates LIMIT 1');
const TPL = tplRow?.id || 'none';
// template usage logging needs a sign-in and counts the signed-in user
r = await api('POST', `/templates/${TPL}/log-usage`, null, { action: 'preview', userId: 1 });
check('usage logging needs sign-in', r.status === 401);
r = await api('POST', `/templates/${TPL}/log-usage`, T, { action: 'preview', userId: 1 });
const [[usage]] = await db.query('SELECT user_id FROM template_usage WHERE template_id = ? ORDER BY id DESC LIMIT 1', [TPL]);
check('usage logged as the real user', r.status < 300 && usage?.user_id === u.id, r.error || usage?.user_id);

// export
let raw = await fetch(`${B}/account/export`, { headers: { Authorization: `Bearer ${T}` } });
check('export is a JSON download', raw.status === 200 && /attachment; filename="invoicex-data-\d{4}-\d\d-\d\d\.json"/.test(raw.headers.get('content-disposition')), raw.headers.get('content-disposition'));
const text = await raw.text(); const data = JSON.parse(text);
check('export has the account', data.account.email === EM && data.account.two_factor_enabled === false);
check('export has documents with their content', data.documents.length === 1 && data.documents[0].number === 'INV-D1'
  && data.documents[0].to?.name === 'Client D' && data.documents[0].items?.[0]?.name === 'Work', JSON.stringify(data.documents[0]).slice(0, 200));
check('export has customers and products', data.customers.some(c => c.name === 'Saved Cust') && data.products.some(p => p.name === 'Widget'));
check('export has plan payments and invoices', data.plan_payments.length === 1 && data.plan_invoices.length === 1, `${data.plan_payments.length}/${data.plan_invoices.length}`);
check('export has sign-ins', Array.isArray(data.sign_ins) && data.sign_ins.length > 0 && !!data.sign_ins[0].at);
// no internal ids and no share-link codes
const ids = []; (function walk(o, path) { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) {
  if (/^(id|user_id|customer_id|customerId|documentId|plan_id|template_id|role)$/.test(k)) ids.push(`${path}.${k}`); walk(v, `${path}.${k}`); } })(data, '');
check('export has no internal ids', ids.length === 0, ids.slice(0, 5).join(', '));
check('export has no layout or styling settings', !/"layout"|"styling"|"watermark/.test(text));
check('export has no share-link codes', !/"token"/.test(text) && !(shareTok && text.includes(shareTok)));
const [[pwRow]] = await db.query('SELECT password FROM users WHERE id = ?', [u.id]);
check('no password hash or 2FA secret in export', !text.includes(pwRow.password) && !/"password"\s*:|totp_secret|backup_codes/.test(text));
r = await api('GET', '/account/export');
check('export needs sign-in', r.status === 401);

// delete: refusals
r = await api('DELETE', '/account', T, { confirmEmail: 'wrong@example.com', password: PW });
check('wrong email refused', r.status === 400, r.error);
r = await api('DELETE', '/account', T, { confirmEmail: EM, password: 'nope' });
check('wrong password refused', r.status === 400, r.error);
// turn on 2FA, then a missing code must be refused
r = await api('POST', '/account/2fa/setup', T);
const sec = r.secret;
await api('POST', '/account/2fa/enable', T, { code: totp(sec) });
r = await api('DELETE', '/account', T, { confirmEmail: EM, password: PW });
check('missing 2FA code refused', r.status === 400, r.error);
const [[still]] = await db.query('SELECT COUNT(*) n FROM users WHERE id = ?', [u.id]);
check('account still there after refusals', still.n === 1);
// superadmin
const su = await api('POST', '/login', null, { email: 'superadmin@invoicex.com', password: 'Password@123' });
if (su.token) {
  r = await api('DELETE', '/account', su.token, { confirmEmail: 'superadmin@invoicex.com', password: 'Password@123' });
  check('superadmin cannot delete itself', r.status === 400, r.error);
} else console.log('(superadmin login needs 2FA or failed — skipped)', su.error || '');

// delete for real (backup-free: next TOTP code)
const [[secRow]] = await db.query('SELECT id FROM users WHERE id = ?', [u.id]); void secRow;
r = await api('DELETE', '/account', T, { confirmEmail: ` ${EM.toUpperCase()} `, password: PW, code: totp(sec, 1) });
check('deletion succeeds', r.status === 200, r.error || '');
const counts = {};
for (const t of ['users', 'documents', 'customers', 'products', 'company_profiles', 'login_history']) {
  const col = t === 'users' ? 'id' : 'user_id';
  counts[t] = (await db.query(`SELECT COUNT(*) n FROM ${t} WHERE ${col} = ?`, [u.id]))[0][0].n;
}
check('account and its rows are gone', Object.values(counts).every(n => n === 0), JSON.stringify(counts));
const [[kp]] = await db.query('SELECT user_id FROM payments WHERE id = ?', [pay.insertId]);
check('plan payment kept, unlinked (revenue history)', kp && kp.user_id === null, JSON.stringify(kp));
await db.query('DELETE FROM payments WHERE id = ?', [pay.insertId]);
const [[inv]] = await db.query('SELECT user_id FROM subscription_invoices WHERE invoice_number = ?', [invNo]);
check('GST invoice kept, unlinked', inv && inv.user_id === null, JSON.stringify(inv));
const [[sub]] = await db.query('SELECT status FROM rzp_subscriptions WHERE id = ?', [SUB]);
check('auto-renewal cancelled (or removed with the account)', !sub || sub.status === 'cancelled', JSON.stringify(sub));
r = await api('GET', '/account', T);
check('old session no longer works', r.status === 401 || r.status === 403 || r.status === 404, r.status);
r = await api('POST', '/login', null, { email: EM, password: PW });
check('cannot sign in any more', r.status >= 400, r.status);
// clean up the kept test invoice
await db.query('DELETE FROM subscription_invoices WHERE invoice_number = ?', [invNo]);
await finish();
