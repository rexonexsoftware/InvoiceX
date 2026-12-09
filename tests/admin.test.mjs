// Step 5 item 21: revenue metrics, view as user, announcements
import fs from 'fs';
import { ROOT, B, sleep, db, check, startServer, stopServer, api, lastHeaders, mailFiles, mailsFor, MAILBOX, totp, finish } from './lib.mjs';
await startServer();

const stamp = Date.now();
const EMA = `admtestA${stamp}@example.com`, EMB = `admtestB${stamp}@example.com`;
const TA = (await api('POST', '/register', null, { name: 'Adm A', email: EMA, password: 'Testpass123' })).token;
const TB = (await api('POST', '/register', null, { name: 'Adm B', email: EMB, password: 'Testpass123' })).token;
await db.query('UPDATE users SET email_verified = 1 WHERE email IN (?, ?)', [EMA, EMB]);
const [[A]] = await db.query('SELECT id FROM users WHERE email = ?', [EMA]);
const [[Bu]] = await db.query('SELECT id FROM users WHERE email = ?', [EMB]);
const su = await api('POST', '/login', null, { email: 'superadmin@invoicex.com', password: 'Password@123' });
const S = su.token;
check('superadmin signs in', !!S, su.error || '');
const [[basic]] = await db.query("SELECT id, price FROM subscription_plans WHERE key_name = 'basic'");
const [[pro]] = await db.query("SELECT id, price FROM subscription_plans WHERE key_name = 'pro'");

// ---------- revenue metrics ----------
let m0 = await api('GET', '/admin/business-metrics', S);
check('metrics need admin', (await api('GET', '/admin/business-metrics', TA)).status === 403);
check('metrics shape', m0.status === 200 && m0.months.length === 12 && typeof m0.now.mrr === 'number', JSON.stringify(m0.now).slice(0, 120));
const cur = m0.months.at(-1);

let r = await api('POST', '/subscriptions/start-trial', TA);
check('A starts trial', r.status === 200, r.error || '');
r = await api('POST', '/subscriptions/razorpay-order', TA, { planId: basic.id, billingPeriod: 'monthly' });
r = await api('POST', '/subscriptions/upgrade', TA, { razorpay_order_id: r.order_id });
check('A pays Basic monthly (trial converted)', r.status === 200, r.error || '');
r = await api('POST', '/subscriptions/razorpay-order', TA, { planId: basic.id, billingPeriod: 'monthly' });
r = await api('POST', '/subscriptions/upgrade', TA, { razorpay_order_id: r.order_id });
check('A renews Basic', r.status === 200, r.error || '');
r = await api('POST', '/subscriptions/razorpay-subscription', TB, { planId: pro.id, billingPeriod: 'yearly' });
r = await api('POST', '/subscriptions/verify-subscription', TB, { razorpay_subscription_id: r.subscription_id });
check('B starts Pro yearly with auto-renew', r.status === 200, r.error || '');
r = await api('POST', '/subscriptions/cancel-auto-renew', TB);
check('B turns off auto-renew', r.status === 200, r.error || '');

const [evs] = await db.query('SELECT user_id, event FROM subscription_events WHERE user_id IN (?, ?) ORDER BY id', [A.id, Bu.id]);
check('plan history recorded', evs.map(e => e.event).join(',') === 'trial_start,trial_converted,renewal,new,auto_renew_off', evs.map(e => e.event).join(','));

let m1 = await api('GET', '/admin/business-metrics', S);
const c1 = m1.months.at(-1);
const [[proPlan]] = await db.query('SELECT price, yearly_price FROM subscription_plans WHERE id = ?', [pro.id]);
const proYear = Number(proPlan.yearly_price) > 0 ? Number(proPlan.yearly_price) : Number(proPlan.price) * 10;
const expMrrDelta = Number(basic.price) + proYear / 12;
check('paying customers +2', m1.now.payingCustomers - m0.now.payingCustomers === 2, `${m0.now.payingCustomers} -> ${m1.now.payingCustomers}`);
check('MRR grows by Basic monthly + Pro yearly/12', Math.abs(m1.now.mrr - m0.now.mrr - expMrrDelta) < 0.05, `${m1.now.mrr - m0.now.mrr} vs ${expMrrDelta}`);
check('this month: revenue up by the 3 payments', Math.abs(c1.revenue - cur.revenue - (2 * Number(basic.price) + proYear)) < 0.05, `${c1.revenue - cur.revenue}`);
check('this month: +2 new, +1 renewal, +1 auto-renew off, +1 trial', c1.newCustomers - cur.newCustomers === 2 && c1.renewals - cur.renewals === 1 && c1.autoRenewOff - cur.autoRenewOff === 1 && c1.trialsStarted - cur.trialsStarted === 1,
  `${c1.newCustomers - cur.newCustomers}/${c1.renewals - cur.renewals}/${c1.autoRenewOff - cur.autoRenewOff}/${c1.trialsStarted - cur.trialsStarted}`);
check('paying at end of month = paying now', c1.payingAtEnd === m1.now.payingCustomers);

// A's plan runs out -> background job ends it
await db.query('UPDATE user_subscriptions SET ends_at = DATE_SUB(NOW(), INTERVAL 1 HOUR) WHERE user_id = ?', [A.id]);
await startServer({ DISABLE_JOBS: '0', JOBS_START_DELAY_MS: '300' });
await sleep(2500);
const m2 = await api('GET', '/admin/business-metrics', S);
const c2 = m2.months.at(-1);
check('expired plan counted as ended', c2.ended - c1.ended === 1 && m2.now.payingCustomers === m1.now.payingCustomers - 1, `${c2.ended - c1.ended}, paying ${m2.now.payingCustomers}`);
check('renewal rate = renewed / (renewed + ended)', c2.renewalRate === Math.round(c2.renewals / (c2.renewals + c2.ended) * 1000) / 10, `${c2.renewalRate}%`);
check('cancellation rate computed', c2.payingAtStart === 0 ? c2.cancellationRate === null : c2.cancellationRate === Math.round(c2.lost / c2.payingAtStart * 1000) / 10, `${c2.cancellationRate}`);
await startServer();

// ---------- view as this user ----------
r = await api('POST', `/admin/users/${A.id}/view-as`, TA);
check('only admin can open a support view', r.status === 403);
const [[suRow]] = await db.query("SELECT id FROM users WHERE email = 'superadmin@invoicex.com'");
r = await api('POST', `/admin/users/${suRow.id}/view-as`, S);
check('admin account cannot be viewed', r.status === 400, r.error);
r = await api('POST', `/admin/users/${A.id}/view-as`, S);
const V = r.token;
check('support view token issued', r.status === 200 && !!V && r.user.email === EMA);
r = await api('GET', '/account', V);
check('view shows the customer account', r.status === 200 && r.user.email === EMA, r.error || '');
r = await api('GET', '/documents', V);
check('can read documents', r.status === 200);
r = await api('POST', '/customers', V, { name: 'Should not save' });
check('changes are blocked (read-only)', r.status === 403 && r.code === 'VIEW_ONLY', r.error);
r = await api('DELETE', '/account', V, { confirmEmail: EMA, password: 'Testpass123' });
check('cannot delete the account in a view', r.status === 403);
r = await api('GET', '/account/export', V);
check('cannot export the data in a view', r.status === 403);
r = await api('GET', '/admin/users', V);
check('view token has no admin rights', r.status === 403);
const [[aud]] = await db.query("SELECT COUNT(*) n FROM audit_logs WHERE action = 'VIEW_AS_USER' AND details LIKE ?", [`%${EMA}%`]);
check('support view is in the audit log', aud.n === 1);
const jwt = (await import(`${ROOT}/node_modules/jsonwebtoken/index.js`)).default;
const forged = jwt.sign({ id: A.id, viewAs: Bu.id, ims: Date.now() }, process.env.JWT_SECRET, { expiresIn: '5m' });
r = await api('GET', '/account', forged);
check('a view issued by a non-admin is refused', r.status === 401);

// ---------- announcements ----------
r = await api('GET', '/admin/announcements', S);
const countAll = r.audienceCounts?.all;
check('audience counts', r.status === 200 && countAll >= 2, JSON.stringify(r.audienceCounts));
r = await api('POST', '/admin/announcements', S, { subject: 'Hi', message: 'short' });
check('too short refused', r.status === 400, r.error);
r = await api('POST', '/admin/announcements', S, { subject: 'Hello there', message: 'A long enough message.', buttonLabel: 'Go', buttonUrl: 'http://x.com' });
check('non-https button link refused', r.status === 400, r.error);
r = await api('POST', '/admin/announcements', TA, { subject: 'Hello there', message: 'A long enough message.' });
check('only admin can send', r.status === 403);
r = await api('POST', '/admin/announcements/test', S, { subject: 'Test news', message: 'Line one\n\nLine <b>two</b>', testEmail: 'qa@example.com' });
check('test email sent', r.status === 200, r.message || r.error);
// only A and B for the real send: audience "paid" after making everyone else's flags irrelevant -> use trial audience
const before = fs.existsSync(`${MAILBOX}`) ? new Set(fs.readdirSync(`${MAILBOX}`)) : new Set();
r = await api('GET', '/admin/announcements', S);
const paidCount = r.audienceCounts.paid;
r = await api('POST', '/admin/announcements', S, { subject: `News ${stamp}`, message: 'We added things.\n\nHave a look <script>', buttonLabel: 'See', buttonUrl: 'https://example.com/new', audience: 'paid' });
check('announcement queued for paying users', r.status === 200 && r.recipients === paidCount, r.message || r.error);
const annId = r.id;
await sleep(1500 + paidCount * 50);
const [[ann]] = await db.query('SELECT status, sent_count, failed_count, recipients FROM announcements WHERE id = ?', [annId]);
check('all sent', ann.status === 'sent' && ann.sent_count === ann.recipients, JSON.stringify(ann));
const newFiles = fs.readdirSync(`${MAILBOX}`).filter(f => !before.has(f) && f.endsWith('.html'));
const bFile = newFiles.find(f => f.includes(EMB.replace(/[^a-z0-9@.]/gi, '_')));
check('B (paying) got it', !!bFile);
check('A (plan ended) did not get the paid-only email', !newFiles.some(f => f.includes(EMA.replace(/[^a-z0-9@.]/gi, '_')) && fs.readFileSync(`${MAILBOX}/${f}`, 'utf8').includes(`News ${stamp}`)));
const html = fs.readFileSync(`${MAILBOX}/${bFile}`, 'utf8');
check('message escaped, greeting, button', html.includes('&lt;script&gt;') && html.includes('Hi Adm B') && html.includes('https://example.com/new'));
const link = html.match(/unsubscribe\?u=(\d+)&amp;t=([a-f0-9]+)/);
check('unsubscribe link in email', !!link && Number(link[1]) === Bu.id);
r = await api('POST', '/announcements/unsubscribe', null, { u: Bu.id, t: '0'.repeat(32) });
check('bad unsubscribe signature refused', r.status === 400);
r = await api('POST', '/announcements/unsubscribe', null, { u: link[1], t: link[2] });
check('unsubscribe works', r.status === 200, r.error || '');
r = await api('GET', '/admin/announcements', S);
check('B no longer in audience', r.audienceCounts.paid === paidCount - 1, `${paidCount} -> ${r.audienceCounts.paid}`);
r = await api('GET', '/account', TB);
check('account shows news off', r.user.announcements === false);
r = await api('PUT', '/account/email-preferences', TB, { announcements: true });
r = await api('GET', '/account', TB);
check('turned back on in account', r.user.announcements === true);
// one-click (RFC 8058) form: POST with the query string
const oc = await fetch(`${B}/announcements/unsubscribe?u=${link[1]}&t=${link[2]}`, { method: 'POST' });
check('one-click unsubscribe (query string) works', oc.status === 200);

// clean up the test announcement rows and mails
await db.query('DELETE FROM announcements WHERE id = ?', [annId]);
for (const f of newFiles) fs.rmSync(`${MAILBOX}/${f}`, { force: true });
await finish();
