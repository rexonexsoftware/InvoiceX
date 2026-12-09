// Step 5 item 17: subscriptions, yearly plans, trial, auto-renew, GST invoices, expiry jobs
import crypto from 'crypto';
import fs from 'fs';
import { ROOT, B, sleep, db, check, startServer, stopServer, api, lastHeaders, mailFiles, mailsFor, MAILBOX, totp, finish } from './lib.mjs';
await startServer();

const EM = `billtest${Date.now()}@example.com`;
const reg = await api('POST', '/register', null, { name: 'Bill Test', email: EM, password: 'Testpass123' });
const T = reg.token;
const [[u]] = await db.query('SELECT id FROM users WHERE email = ?', [EM]);
await db.query('UPDATE users SET email_verified = 1 WHERE id = ?', [u.id]);
await api('POST', '/profile', T, { name: 'Bill Test Traders', state: '27-Maharashtra', gstNumber: '27AAACB1234C1Z5', address: '1 Marine Drive, Mumbai' });
const plans = await (await fetch(`${B}/plans`)).json();
const basic = plans.find(p => p.key_name === 'basic'), pro = plans.find(p => p.key_name === 'pro');
check('plans list has yearly_total = 10 x monthly', Number(basic.yearly_total) === Number(basic.price) * 10, basic.yearly_total);
check('plans list hides Razorpay plan ids', !('rzp_plan_monthly' in basic));

// --- trial ---
let a = await api('GET', '/subscriptions/active', T);
check('new account: trial available', a.trial?.available === true && a.trial.days === 14, JSON.stringify(a.trial));
let r = await api('POST', '/subscriptions/start-trial', T);
check('start trial', r.status === 200, r.message || r.error);
a = await api('GET', '/subscriptions/active', T);
check('on Pro trial now', a.plan.key_name === 'pro' && a.plan.is_trial === true && a.trial.available === false, `${a.plan.key_name} trial=${a.plan.is_trial}`);
const trialDays = (new Date(a.plan.ends_at) - Date.now()) / 86400000;
check('trial ends in ~14 days', trialDays > 13.9 && trialDays <= 14.01, trialDays.toFixed(2));
r = await api('POST', '/subscriptions/start-trial', T);
check('second trial refused', r.status === 400, r.error);

// --- one-time yearly purchase of Basic (bill of supply: no GSTIN set for InvoiceX yet) ---
const saved = Object.fromEntries((await db.query("SELECT settings_key, settings_value FROM system_settings WHERE settings_key LIKE 'billing_%'"))[0].map(x => [x.settings_key, x.settings_value]));
await db.query("UPDATE system_settings SET settings_value = '' WHERE settings_key = 'billing_gstin'");
r = await api('POST', '/subscriptions/razorpay-order', T, { planId: basic.id, billingPeriod: 'yearly' });
check('yearly order amount', r.amount === Math.round(basic.yearly_total * 100) && r.billing_period === 'yearly', `${r.amount}`);
r = await api('POST', '/subscriptions/upgrade', T, { razorpay_order_id: r.order_id });
check('yearly payment completes', r.status === 200, r.message || r.error);
a = await api('GET', '/subscriptions/active', T);
const months = (new Date(a.plan.ends_at) - Date.now()) / (86400000 * 30.4);
check('now Basic yearly, trial flag cleared', a.plan.key_name === 'basic' && a.plan.billing_period === 'yearly' && !a.plan.is_trial, `${a.plan.key_name} ${a.plan.billing_period} ~${months.toFixed(1)} months`);
let pays = await api('GET', '/account/payments', T);
const p1 = pays[Object.keys(pays).find(k => !isNaN(k))] || pays[0];
check('payment has invoice number', /^IX\/\d\d-\d\d\/\d{5}$/.test(p1?.invoice_number || ''), p1?.invoice_number);
let inv = await api('GET', `/account/payments/${p1.id}/invoice`, T);
check('no GSTIN -> bill of supply without tax', inv.invoice.kind === 'bill_of_supply' && inv.invoice.cgst + inv.invoice.sgst + inv.invoice.igst === 0 && inv.invoice.total === Number(basic.yearly_total), `${inv.invoice.kind} total ${inv.invoice.total}`);
check('invoice number <= 16 chars', inv.invoice.number.length <= 16, inv.invoice.number);

// --- GST registered: buyer in Maharashtra, seller in Karnataka -> IGST ---
await db.query("UPDATE system_settings SET settings_value = '29ABCDE1234F1Z5' WHERE settings_key = 'billing_gstin'");
await db.query("UPDATE system_settings SET settings_value = '29-Karnataka' WHERE settings_key = 'billing_state'");
r = await api('POST', '/subscriptions/razorpay-order', T, { planId: basic.id, billingPeriod: 'monthly' });
const endsBefore = a.plan.ends_at;
r = await api('POST', '/subscriptions/upgrade', T, { razorpay_order_id: r.order_id });
a = await api('GET', '/subscriptions/active', T);
const addedDays = (new Date(a.plan.ends_at) - new Date(endsBefore)) / 86400000;
check('renewing same plan early adds a month to the end', addedDays >= 28 && addedDays <= 31, `${addedDays} days`);
pays = await api('GET', '/account/payments', T);
inv = await api('GET', `/account/payments/${pays[0].id}/invoice`, T);
const I = inv.invoice;
check('inter-state -> IGST 18%', I.kind === 'tax_invoice' && I.igst > 0 && I.cgst === 0 && I.gstRate === 18, `taxable ${I.taxableValue} igst ${I.igst} total ${I.total}`);
check('taxable + tax = total (GST included in price)', Math.abs(I.taxableValue + I.igst - I.total) < 0.001 && Math.abs(I.taxableValue * 1.18 - I.total) < 0.02);
check('buyer GSTIN on invoice', I.buyer.gstin === '27AAACB1234C1Z5');
check('consecutive numbers', Number(I.number.slice(-5)) === Number(p1.invoice_number.slice(-5)) + 1, `${p1.invoice_number} -> ${I.number}`);
// intra-state buyer
await api('POST', '/profile', T, { state: '29-Karnataka', gstNumber: '' });
await db.query('DELETE FROM subscription_invoices WHERE transaction_id = ?', [pays[0].transaction_id]);
inv = await api('GET', `/account/payments/${pays[0].id}/invoice`, T);
check('intra-state -> CGST + SGST (invoice re-created on view)', inv.invoice.cgst > 0 && inv.invoice.cgst === inv.invoice.sgst && inv.invoice.igst === 0, `cgst ${inv.invoice.cgst} sgst ${inv.invoice.sgst}`);
const other = await api('POST', '/register', null, { name: 'Other', email: `x${EM}`, password: 'Testpass123' });
r = await api('GET', `/account/payments/${pays[0].id}/invoice`, other.token);
check("another account can't open the invoice", r.status === 404, r.status);

// --- auto-renew (mock subscription) on Pro monthly ---
r = await api('POST', '/subscriptions/razorpay-subscription', T, { planId: pro.id, billingPeriod: 'monthly' });
check('auto-renew subscription created', r.status === 200 && r.subscription_id?.startsWith('sub_mock_'), r.subscription_id || r.error);
const subId = r.subscription_id;
r = await api('POST', '/subscriptions/verify-subscription', T, { razorpay_subscription_id: subId });
check('first auto-renew charge activates Pro', r.status === 200, r.message || r.error);
a = await api('GET', '/subscriptions/active', T);
check('Pro, auto-renew on', a.plan.key_name === 'pro' && a.plan.auto_renew === true, `${a.plan.key_name} auto=${a.plan.auto_renew}`);
r = await api('POST', '/subscriptions/razorpay-subscription', T, { planId: pro.id, billingPeriod: 'monthly' });
check('second auto-renew for the same plan refused', r.status === 400, r.error);

// webhook renewal
const hook = async (body) => {
  const raw = JSON.stringify(body);
  const sig = crypto.createHmac('sha256', 'whsec_test_only').update(raw).digest('hex');
  const res = await fetch(`${B}/webhooks/razorpay`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': sig }, body: raw });
  return res.status;
};
const ends1 = a.plan.ends_at;
const charged = { event: 'subscription.charged', payload: { subscription: { entity: { id: subId } }, payment: { entity: { id: `pay_renew_${Date.now()}`, amount: Math.round(pro.price * 100) } } } };
check('renewal webhook accepted', (await hook(charged)) === 200);
check('same webhook again accepted (no double charge)', (await hook(charged)) === 200);
a = await api('GET', '/subscriptions/active', T);
const renewDays = (new Date(a.plan.ends_at) - new Date(ends1)) / 86400000;
check('renewal extended the plan by one month (once)', renewDays >= 28 && renewDays <= 31, `${renewDays} days`);
const [[{ n: renewPays }]] = await db.query('SELECT COUNT(*) n FROM payments WHERE subscription_id = ?', [subId]);
check('two payments recorded for the subscription', renewPays === 2, renewPays);
const badSig = await fetch(`${B}/webhooks/razorpay`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'deadbeef' }, body: JSON.stringify(charged) });
check('webhook with a wrong signature refused', badSig.status === 400);

// turning auto-renew off
r = await api('POST', '/subscriptions/cancel-auto-renew', T);
check('auto-renew off', r.status === 200, r.message || r.error);
a = await api('GET', '/subscriptions/active', T);
check('plan kept until period end', a.plan.key_name === 'pro' && a.plan.auto_renew === false && new Date(a.plan.ends_at) > new Date());
const [[rs]] = await db.query('SELECT status FROM rzp_subscriptions WHERE id = ?', [subId]);
check('subscription marked cancelled', rs.status === 'cancelled', rs.status);
// webhook cancellation path
r = await api('POST', '/subscriptions/razorpay-subscription', T, { planId: pro.id, billingPeriod: 'yearly' });
const sub2 = r.subscription_id;
await api('POST', '/subscriptions/verify-subscription', T, { razorpay_subscription_id: sub2 });
await hook({ event: 'subscription.halted', payload: { subscription: { entity: { id: sub2 } } } });
a = await api('GET', '/subscriptions/active', T);
check('halted by Razorpay -> auto-renew off', a.plan.auto_renew === false && a.plan.billing_period === 'yearly');

// --- reminders and expiry (run by the background job) ---
await stopServer();
await db.query('UPDATE user_subscriptions SET ends_at = DATE_ADD(NOW(), INTERVAL 2 DAY), reminder_sent_for = NULL WHERE user_id = ?', [u.id]);
const before = mailsFor(EM).length;
await startServer({ DISABLE_JOBS: '0', JOBS_START_DELAY_MS: '500' });
await sleep(2500);
let mails = mailsFor(EM).slice(before);
check('reminder email 3 days before end', mails.some(m => /ends on/.test(m)), mails.join(' / '));
await stopServer();
await startServer({ DISABLE_JOBS: '0', JOBS_START_DELAY_MS: '500' });
await sleep(2500);
check('reminder not sent twice', mailsFor(EM).slice(before).filter(m => /ends on/.test(m)).length === 1);
await stopServer();
await db.query('UPDATE user_subscriptions SET ends_at = DATE_SUB(NOW(), INTERVAL 1 HOUR) WHERE user_id = ?', [u.id]);
await startServer({ DISABLE_JOBS: '0', JOBS_START_DELAY_MS: '500' });
await sleep(2500);
const [[after]] = await db.query('SELECT sp.key_name FROM user_subscriptions us JOIN subscription_plans sp ON sp.id = us.plan_id WHERE us.user_id = ?', [u.id]);
check('ended plan moved to Free by the job', after.key_name === 'free', after.key_name);
mails = mailsFor(EM).slice(before);
check('"plan has ended" email sent', mails.some(m => /has ended/.test(m)), mails.join(' / '));
a = await api('GET', '/subscriptions/active', T);
check('trial not offered again after use', a.trial.available === false && a.trial.used === true);

// auto-renew grace: an auto-renewing plan 1 hour past its end is NOT expired yet
await db.query('UPDATE user_subscriptions SET plan_id = ?, ends_at = DATE_SUB(NOW(), INTERVAL 1 HOUR), auto_renew = 1 WHERE user_id = ?', [pro.id, u.id]);
a = await api('GET', '/subscriptions/active', T);
check('auto-renewing plan kept during the 2-day grace', a.plan.key_name === 'pro');
await stopServer();

// restore settings
for (const [k, v] of Object.entries(saved)) await db.query('UPDATE system_settings SET settings_value = ? WHERE settings_key = ?', [v, k]);
await finish();
