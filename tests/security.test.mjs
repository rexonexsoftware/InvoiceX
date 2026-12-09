// Step 5 item 19: two-factor login, log out all devices, security headers
import fs from 'fs';
import { ROOT, B, sleep, db, check, startServer, stopServer, api, lastHeaders, mailFiles, mailsFor, MAILBOX, totp, finish } from './lib.mjs';
await startServer();

const EM = `sectest${Date.now()}@example.com`;
const PW = 'Testpass123';
let T = (await api('POST', '/register', null, { name: 'Sec Test', email: EM, password: PW })).token;

let r = await api('GET', '/health');
check('nosniff header', lastHeaders.get('x-content-type-options') === 'nosniff');
check('frame protection header', !!lastHeaders.get('x-frame-options'), lastHeaders.get('x-frame-options'));
check('no x-powered-by', !lastHeaders.get('x-powered-by'));
check('referrer policy', !!lastHeaders.get('referrer-policy'), lastHeaders.get('referrer-policy'));

r = await api('GET', '/account/security', T);
check('2FA off at first', r.twoFactor?.enabled === false);
r = await api('POST', '/account/2fa/setup', T);
const secret = r.secret;
check('setup gives a secret and otpauth link', /^[A-Z2-7 ]{20,}$/.test(secret) && r.otpauthUrl.startsWith('otpauth://totp/'), r.otpauthUrl?.slice(0, 60));
r = await api('POST', '/account/2fa/enable', T, { code: '000000' });
check('wrong code does not enable', r.status === 400, r.error);
r = await api('POST', '/account/2fa/enable', T, { code: totp(secret) });
check('right code enables, 10 backup codes', r.status === 200 && r.backupCodes?.length === 10, r.backupCodes?.[0]);
const backups = r.backupCodes;
const [[row]] = await db.query('SELECT totp_secret, totp_backup_codes FROM users WHERE email = ?', [EM]);
check('secret stored encrypted, backup codes hashed', row.totp_secret.startsWith('v1:') && !row.totp_secret.includes(secret.replace(/ /g, '')) && !JSON.stringify(row.totp_backup_codes).includes(backups[0]));

r = await api('POST', '/login', null, { email: EM, password: PW });
check('login asks for the second step', r.twoFactorRequired === true && !r.token && !!r.ticket);
const ticket = r.ticket;
r = await api('GET', '/account', ticket);
check('the ticket is not a session', r.status === 401);
r = await api('POST', '/login/2fa', null, { ticket, code: '123456' });
check('wrong code refused', r.status === 400, r.error);
r = await api('POST', '/login/2fa', null, { ticket, code: totp(secret) });
check('code already used at setup is refused (no reuse)', r.status === 400);
r = await api('POST', '/login/2fa', null, { ticket, code: totp(secret, 1) });
check('next code signs in', r.status === 200 && !!r.token, r.error || '');
const T2 = r.token;
r = await api('POST', '/login/2fa', null, { ticket, code: totp(secret, 1) });
check('same code cannot be used twice', r.status === 400);
r = await api('POST', '/login', null, { email: EM, password: PW });
r = await api('POST', '/login/2fa', null, { ticket: r.ticket, code: backups[0].toLowerCase().replace('-', ' ') });
check('backup code signs in (any case / spacing)', r.status === 200 && !!r.token, r.error || '');
r = await api('POST', '/login', null, { email: EM, password: PW });
r = await api('POST', '/login/2fa', null, { ticket: r.ticket, code: backups[0] });
check('backup code works only once', r.status === 400);
r = await api('GET', '/account/security', T2);
check('9 backup codes left; sign-ins listed with method', r.twoFactor.backupCodesLeft === 9 && r.logins.some(l => l.method === 'password+2fa'), JSON.stringify(r.logins.slice(0, 2).map(l => l.method)));
const forged = jwt => jwt; void forged;
const expiredTicket = (await import(`${ROOT}/node_modules/jsonwebtoken/index.js`)).default.sign({ id: 1, purpose: '2fa' }, 'wrong-secret');
r = await api('POST', '/login/2fa', null, { ticket: expiredTicket, code: '123456' });
check('forged ticket refused', r.status === 401);

// log out all devices
await sleep(1100);
r = await api('POST', '/account/logout-all', T2);
check('log out all: new token for this device', r.status === 200 && !!r.token, r.message);
const T3 = r.token;
r = await api('GET', '/account', T);
check('old session (other device) ended', r.status === 401 && r.code === 'SESSION_EXPIRED', r.error);
r = await api('GET', '/account', T3);
check('this device stays signed in', r.status === 200);

// turning it off
r = await api('POST', '/account/2fa/disable', T3, { password: 'wrongpass1', code: totp(secret, 2) });
check('disable needs the right password', r.status === 400, r.error);
r = await api('POST', '/account/2fa/disable', T3, { password: PW, code: backups[1] });
check('disable with password + backup code', r.status === 200, r.error || r.message);
r = await api('POST', '/login', null, { email: EM, password: PW });
check('login without second step again', !!r.token && !r.twoFactorRequired);

// admin reset
T = r.token;
r = await api('POST', '/account/2fa/setup', T);
const s2 = r.secret;
await api('POST', '/account/2fa/enable', T, { code: totp(s2) });
const sa = await api('POST', '/login', null, { email: 'superadmin@invoicex.com', password: 'Password@123' });
const [[uu]] = await db.query('SELECT id FROM users WHERE email = ?', [EM]);
r = await api('POST', `/admin/users/${uu.id}/reset-2fa`, sa.token);
check('admin turns off 2FA for a user', r.status === 200, r.message || r.error);
r = await api('GET', '/account', T);
check('...and that user is signed out everywhere', r.status === 401);
r = await api('POST', `/admin/users/${uu.id}/reset-2fa`, T);
check('non-admin cannot reset 2FA', r.status === 401 || r.status === 403);
const mails = fs.readdirSync(`${MAILBOX}`).filter(f => f.includes(EM)).map(f => fs.readFileSync(`${MAILBOX}/${f}`, 'utf8').match(/Subject: ([^|]*?) -->/)?.[1]);
check('security emails sent (on, backup code used, off, reset)', mails.length >= 4, mails.join(' / '));

await finish();
