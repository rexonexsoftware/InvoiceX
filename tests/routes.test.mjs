// Every API route answers without a server error (status < 500), as the super admin and as a
// normal user, after making one of each kind of record. Catches database mistakes in routes the
// other test files don't reach.
import fs from 'fs';
import { ROOT, db, check, startServer, api, finish, register, uniqueEmail } from './lib.mjs';
await startServer();

const S = (await api('POST', '/login', null, { email: 'superadmin@invoicex.com', password: 'Password@123' })).token;
const U = await register('Route User', uniqueEmail('routes'), 'Testpass123', { verified: true });
const T = U.token;
const fails = [];
async function call(method, path, token, body, expect) {
  const r = await api(method, path, token, body);
  if (r.status >= 500) fails.push(`${method} ${path} -> ${r.status} ${r.error || ''}`);
  if (expect && r.status >= 300) fails.push(`${method} ${path} -> ${r.status} ${r.error || ''} (expected success)`);
  return r;
}

// --- one of each record ---
const docBody = (id, number, docType) => ({
  id, templateId: 'modern-blue',
  company: { name: 'Route Co', state: '29-Karnataka' }, client: { name: 'Route Client', state: '27-Maharashtra', email: 'rc@example.com' },
  details: { docType, number, date: '2026-12-01', dueDate: '2026-12-31', validityDate: '2026-12-31', currency: '₹', gstEnabled: true, taxPercentage: 18 },
  items: [{ name: 'Design', quantity: 2, price: 1500, tax: 18 }],
});
await call('POST', '/documents', T, docBody('doc-rt-inv', 'INV-RT1', 'invoice'), true);
await call('POST', '/documents', T, docBody('doc-rt-qt', 'QT-RT1', 'quotation'), true);
await call('POST', '/drafts', T, { id: 'draft-rt', title: 'Draft RT', type: 'invoice', date: '2026-12-01', templateId: 'modern-blue', data: docBody('x', 'INV-RT9', 'invoice') }, true);
const cust = await call('POST', '/customers', T, { name: 'Saved RT', email: 'srt@example.com', gstin: '29ABCDE1234F1Z5', state: '29-Karnataka' }, true);
const prod = await call('POST', '/products', T, { name: 'Widget RT', price: 99, tax_rate: 18, hsn_code: '9983' }, true);
const pay = await call('POST', '/documents/doc-rt-inv/payments', T, { amount: 500, paidOn: '2026-12-02', method: 'UPI', reference: 'UTR1' }, true);
const share = await call('POST', '/documents/doc-rt-inv/share', T, null, true);
const token = share.link?.url?.split('/').pop();
await call('POST', '/support-tickets', T, { subject: 'Help with RT', message: 'Something needs checking here.' }, true);
await call('POST', '/newsletter/subscribe', null, { email: uniqueEmail('news') });
await call('POST', '/calculate', T, docBody('c', 'INV-C', 'invoice'));
await call('POST', '/profile', T, { name: 'Route Co', state: '29-Karnataka', gstNumber: '29ABCDE1234F1Z5', invoice_prefix: 'RT-' });
await call('PUT', '/account', T, { name: 'Route User 2' });
await call('PUT', '/account/email-preferences', T, { announcements: false }, true);
await call('POST', '/account/onboarding-done', T, null, true);
await call('POST', '/downloads/check-and-log', T, { documentId: 'doc-rt-inv', format: 'pdf' });
await call('PATCH', '/documents/doc-rt-inv/status', T, { status: 'Issued' });
await call('POST', '/documents/convert/doc-rt-qt', T, null, true);
await call('POST', '/subscriptions/validate-coupon', T, { code: 'promo20', planId: 2 });
await call('POST', '/account/redeem-code', T, { code: 'NOPE' });

// admin records
const coupon = await call('POST', '/admin/coupons', S, { code: `RT${Date.now() % 100000}`, discount_type: 'percent', discount_value: 10, expiry_date: '2028-01-01', is_active: true, max_uses: 5, once_per_user: true }, true);
const [[cp]] = await db.query('SELECT id FROM coupons ORDER BY id DESC LIMIT 1');
await call('PUT', `/admin/coupons/${cp.id}`, S, { code: `RT${Date.now() % 100000}`, discount_type: 'flat', discount_value: 50, is_active: false }, true);
await call('POST', '/admin/notifications', S, { title: 'RT note', message: 'Hello', type: 'info', is_active: true, target_plan: 'all' }, true);
const [[nt]] = await db.query('SELECT id FROM notifications ORDER BY id DESC LIMIT 1');
await call('PUT', `/admin/notifications/${nt.id}`, S, { title: 'RT note 2', message: 'Hello again', type: 'banner', is_active: false, target_plan: 'all' });
await call('PUT', '/admin/feature-flags/quotations_module', S, { is_enabled: true }, true);
const [[basic]] = await db.query("SELECT * FROM subscription_plans WHERE key_name = 'basic'");
await call('PUT', `/admin/plans/${basic.id}`, S, { name: basic.name, price: basic.price, yearly_price: 2990, storage_limit_mb: basic.storage_limit_mb, download_limit: basic.download_limit, tier: basic.tier }, true);
await call('PUT', '/admin/settings', S, { legal_city: 'Bengaluru' }, true);
await call('POST', '/admin/templates', S, { id: 'rt-template', name: 'RT Template', type: 'Invoice', is_premium: true }, true);
await call('PUT', '/admin/templates/rt-template', S, { name: 'RT Template 2', type: 'Invoice', min_plan_tier: 1 });
await call('POST', '/admin/templates/upload', S, { id: 'rt-upload', name: 'RT Upload', type: 'Invoice', version: '1.0.0', html: '<div>{{company.name}}</div>', css: 'div{color:#111}', metadata: {} }, true);
await call('POST', '/admin/templates/upload', S, { id: 'rt-upload', name: 'RT Upload', type: 'Invoice', version: '1.0.0', html: '<div>{{client.name}}</div>', css: 'div{color:#222}', metadata: {} }, true);
const newUser = await call('POST', '/admin/users', S, { name: 'Made By Admin', email: uniqueEmail('made'), password: 'Testpass123', role: 'user', status: 'active' }, true);
const [[made]] = await db.query("SELECT id FROM users WHERE name = 'Made By Admin' ORDER BY id DESC LIMIT 1");
await call('PUT', `/admin/users/${made.id}`, S, { name: 'Made By Admin 2', email: uniqueEmail('made2'), planKey: 'pro', status: 'active', role: 'user' }, true);
await call('POST', `/admin/users/${U.id}/extras`, S, { type: 'extra_downloads', amount: 5, note: 'RT' }, true);
const [[ex]] = await db.query('SELECT id FROM user_extras WHERE user_id = ? ORDER BY id DESC LIMIT 1', [U.id]);
const [[ticket]] = await db.query('SELECT id FROM support_tickets ORDER BY id DESC LIMIT 1');
await call('PUT', `/admin/support-tickets/${ticket.id}`, S, { reply: 'Done', status: 'closed' }, true);
// a paid plan through the mock gateway, so refunds and plan invoices have data
const [[pro]] = await db.query("SELECT id FROM subscription_plans WHERE key_name = 'pro'");
const order = await call('POST', '/subscriptions/razorpay-order', T, { planId: pro.id, billingPeriod: 'monthly' });
if (order.order_id || order.orderId) await call('POST', '/subscriptions/upgrade', T, { planId: pro.id, billingPeriod: 'monthly', razorpay_order_id: order.order_id || order.orderId, razorpay_payment_id: `pay_rt${Date.now()}`, razorpay_signature: 'mock' });
const [[payment]] = await db.query('SELECT id FROM payments ORDER BY id DESC LIMIT 1');

// --- every GET route, with the ids made above ---
const ids = {
  ':id': 'doc-rt-inv', ':token': token, ':quotationId': 'doc-rt-qt', ':paymentId': pay.paymentId, ':key': 'quotations_module', ':version': '1.0.0',
};
const routes = [...fs.readFileSync(`${ROOT}/server.js`, 'utf8').matchAll(/app\.get\('(\/api\/[^']+)'/g)].map(m => m[1]);
const special = {
  '/api/customers/:id': `/api/customers/${cust.customer?.id}`,
  '/api/admin/users/:id/activity': `/api/admin/users/${U.id}/activity`,
  '/api/admin/users/:id/business-report': `/api/admin/users/${U.id}/business-report`,
  '/api/admin/users/:id/extras': `/api/admin/users/${U.id}/extras`,
  '/api/account/payments/:id/invoice': `/api/account/payments/${payment?.id || 1}/invoice`,
  '/api/templates/:id/version/:version': '/api/templates/rt-upload/version/1.0.0',
};
let gets = 0;
for (const route of routes) {
  const p = (special[route] || route.replace(/:\w+/g, k => encodeURIComponent(ids[k] ?? '1'))).replace(/^\/api/, '');
  for (const tk of [S, T]) { await call('GET', p, tk); gets++; }
}
check(`all ${routes.length} GET routes answer (${gets} calls)`, gets >= 80 && !fails.some(f => f.startsWith('GET')), fails.filter(f => f.startsWith('GET')).join(' | '));

// --- the rest of the writes, then deletes ---
await call('POST', `/documents/doc-rt-inv/payments/${pay.paymentId}/email`, T, { to: 'rc@example.com' });
await call('POST', '/documents/doc-rt-inv/email', T, { to: ['rc@example.com'], subject: 'Invoice', message: 'Please find it attached.', pdfBase64: 'JVBERi0xLjQK' });
await call('POST', `/public/documents/${token}/download`, null, {});
await call('POST', '/templates/rt-upload/log-usage', T, { action: 'preview' }, true);
if (payment) await call('POST', `/admin/payments/${payment.id}/refund`, S, { reason: 'RT' });
await call('POST', '/admin/errors/all/resolve', S);
await call('POST', `/admin/users/${made.id}/reset-2fa`, S);
await call('POST', `/admin/users/${U.id}/view-as`, S, null, true);
await call('DELETE', `/admin/user-extras/${ex.id}`, S, null, true);
await call('DELETE', `/documents/doc-rt-inv/payments/${pay.paymentId}`, T, null, true);
await call('DELETE', '/documents/doc-rt-inv/share', T, null, true);
await call('DELETE', `/products/${prod.product?.id}`, T, null, true);
await call('DELETE', `/customers/${cust.customer?.id}`, T, null, true);
await call('DELETE', '/drafts/draft-rt', T, null, true);
const bad = await call('GET', '/customers/abc', T);
check('a non-number record id is "not found"', bad.status === 404, bad.status);
await call('DELETE', '/documents/doc-rt-inv', T, null, true);
await call('DELETE', `/admin/coupons/${cp.id}`, S, null, true);
await call('DELETE', `/admin/notifications/${nt.id}`, S, null, true);
await call('DELETE', '/admin/templates/rt-template', S, null, true);
await call('DELETE', '/admin/templates/rt-upload', S, null, true);
const [[sub]] = await db.query('SELECT id FROM newsletter_subscribers ORDER BY id DESC LIMIT 1');
if (sub) await call('DELETE', `/admin/newsletter-subscribers/${sub.id}`, S, null, true);
await call('DELETE', `/admin/users/${made.id}`, S, null, true);
check('every write and delete route answers', !fails.length, fails.join(' | '));
check('coupon, user and template routes made their records', coupon.status < 300 && newUser.status < 300);
await finish();
