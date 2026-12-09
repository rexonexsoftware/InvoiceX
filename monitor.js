// Error monitoring (Step 5 item 24): errors from the server and from browsers are stored in
// error_logs, grouped by a fingerprint so one bug = one row with a count. A new (or returning)
// error emails the alert address, at most once an hour per error and 20 times a day in total.
import crypto from 'crypto';
import { AsyncLocalStorage } from 'async_hooks';

const store = new AsyncLocalStorage();
const originalConsoleError = console.error.bind(console);
let getPool = null;
let sendAlert = null;
const recent = []; // timestamps of recent writes (flood guard)
let alertsToday = { day: '', n: 0 };

const MAX_WRITES_PER_MIN = 120;
const MAX_ALERTS_PER_DAY = 20;

// A request URL that is safe to write to logs: codes that open something (password-reset and
// email links, share links, unsubscribe signatures, payment ids) are replaced with "***".
const SECRET_PARAMS = /^(token|sig|signature|code|key|secret|ticket|password|otp|razorpay_[a-z_]+)$/i;
const SECRET_PATHS = [/^(\/api\/public\/documents\/)[^/?]+/i, /^(\/view\/)[^/?]+/i];
export function safeUrl(url) {
  const [path, query] = String(url || '').split(/\?(.*)/s);
  let out = path;
  for (const re of SECRET_PATHS) out = out.replace(re, '$1***');
  if (!query) return out;
  const params = new URLSearchParams(query);
  for (const k of [...params.keys()]) if (SECRET_PARAMS.test(k)) params.set(k, '***');
  return `${out}?${params.toString().replace(/%2A%2A%2A/g, '***')}`;
}

// Express middleware: remembers the request so errors logged while handling it know the route and user
export function requestContext(req, res, next) {
  store.run({ req }, next);
}

function contextFromRequest() {
  const req = store.getStore()?.req;
  if (!req) return { context: null, userId: null, userAgent: null };
  return {
    context: `${req.method} ${safeUrl(req.originalUrl.split('?')[0])}`.slice(0, 500),
    userId: req.user?.id || null,
    userAgent: String(req.headers['user-agent'] || '').slice(0, 300) || null,
  };
}

// Same bug, same fingerprint: numbers and ids in the message are ignored, plus the first stack line
function fingerprint(source, message, stack) {
  const norm = String(message).replace(/0x[0-9a-f]+/gi, '#').replace(/\d+/g, '#').slice(0, 300);
  const frame = String(stack || '').split('\n').find(l => /^\s*at\s/.test(l))?.trim().replace(/:\d+:\d+\)?$/, '') || '';
  return crypto.createHash('sha1').update(`${source}|${norm}|${frame}`).digest('hex');
}

export async function recordError({ source = 'server', message, stack = null, context = null, userId = null, userAgent = null }) {
  if (!getPool) return;
  const now = Date.now();
  while (recent.length && recent[0] < now - 60000) recent.shift();
  if (recent.length >= MAX_WRITES_PER_MIN) return;
  recent.push(now);
  try {
    const msg = String(message || 'Unknown error').slice(0, 500);
    const fp = fingerprint(source, msg, stack);
    const pool = getPool();
    const [[r]] = await pool.query(
      `INSERT INTO error_logs (fingerprint, source, message, stack, context, user_id, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (fingerprint) DO UPDATE SET count = error_logs.count + 1, last_seen = NOW(), message = EXCLUDED.message,
         stack = EXCLUDED.stack, context = EXCLUDED.context, user_id = EXCLUDED.user_id, user_agent = EXCLUDED.user_agent,
         resolved_at = NULL
       RETURNING (xmax = 0) AS inserted`,
      [fp, source, msg, stack ? String(stack).slice(0, 8000) : null, context, userId, userAgent]
    );
    // inserted: a new error (not one seen before). Alert on new errors and on ones not alerted in the last hour.
    const [[row]] = await pool.query(
      `SELECT id, count, alerted_at, (alerted_at IS NULL OR alerted_at < (NOW() - INTERVAL '1 hour')) AS due FROM error_logs WHERE fingerprint = ?`, [fp]
    );
    const day = new Date().toISOString().slice(0, 10);
    if (alertsToday.day !== day) alertsToday = { day, n: 0 };
    if (sendAlert && row?.due && alertsToday.n < MAX_ALERTS_PER_DAY) {
      alertsToday.n++;
      await pool.query('UPDATE error_logs SET alerted_at = NOW() WHERE id = ?', [row.id]);
      Promise.resolve(sendAlert({ id: row.id, source, message: msg, stack, context, count: row.count, isNew: !!r?.inserted })).catch(() => {});
    }
  } catch (err) {
    originalConsoleError('[monitor] could not store an error:', err.message);
  }
}

// console.error(..., err) anywhere in the server is recorded when an Error object is logged
function patchConsole() {
  console.error = (...args) => {
    originalConsoleError(...args);
    const err = args.find(a => a instanceof Error);
    if (!err) return;
    const label = typeof args[0] === 'string' ? args[0].replace(/:\s*$/, '') : '';
    const { context, userId, userAgent } = contextFromRequest();
    recordError({ source: 'server', message: label ? `${label}: ${err.message}` : err.message, stack: err.stack, context, userId, userAgent });
  };
}

export function initMonitoring({ pool, alert }) {
  getPool = pool;
  sendAlert = alert || null;
  patchConsole();
  process.on('unhandledRejection', (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    console.error('Unhandled promise rejection:', err);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught exception (server will restart):', err);
    setTimeout(() => process.exit(1), 1500).unref(); // let the error be stored; pm2 restarts the server
  });
}

// Last stop for errors thrown inside routes (and bad JSON bodies)
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
  console.error(`Unhandled route error (${req.method} ${safeUrl(req.originalUrl.split('?')[0])}):`, err instanceof Error ? err : new Error(String(err)));
  res.status(500).json({ error: 'Internal server error.' });
}
