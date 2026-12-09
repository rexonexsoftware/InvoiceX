import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck, ShieldOff, Smartphone, KeyRound, LogOut, Download, Copy, Monitor } from 'lucide-react';

const authHeaders = () => ({ 'Authorization': `Bearer ${localStorage.getItem('invoicex_token')}`, 'Content-Type': 'application/json' });
const inputCls = 'w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-brand-blue';
const btnDark = 'px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold cursor-pointer';
const btnLight = 'px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-bold cursor-pointer';

async function post(path, body) {
  const r = await fetch(path, { method: 'POST', headers: authHeaders(), body: JSON.stringify(body || {}) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

// Rough, readable device name from a browser's user-agent string
function deviceName(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone / iPad' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}
const methodLabel = (m) => ({ password: 'Password', google: 'Google', 'password+2fa': 'Password + code', 'google+2fa': 'Google + code' }[m] || 'Password');

function BackupCodes({ codes, onDone }) {
  const text = codes.join('\n');
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([`InvoiceX backup codes\nEach code works once.\n\n${text}\n`], { type: 'text/plain' }));
    a.download = 'invoicex-backup-codes.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  };
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5">
      <p className="text-sm font-extrabold text-amber-900">Save your backup codes now</p>
      <p className="text-xs text-amber-800 font-semibold mt-1">If you lose your phone, each of these codes lets you sign in once. They are shown only this time.</p>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mt-4">
        {codes.map(c => <code key={c} className="text-xs font-bold bg-white border border-amber-200 rounded-lg px-2 py-1.5 text-center text-slate-900">{c}</code>)}
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" onClick={download} className={btnLight}><Download className="w-3.5 h-3.5 inline mr-1" />Download</button>
        <button type="button" onClick={() => navigator.clipboard?.writeText(text)} className={btnLight}><Copy className="w-3.5 h-3.5 inline mr-1" />Copy</button>
        <button type="button" onClick={onDone} className={btnDark}>I have saved them</button>
      </div>
    </div>
  );
}

export default function SecurityTab({ onTokenChanged }) {
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [setup, setSetup] = useState(null); // { secret, qr }
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [mode, setMode] = useState(null); // 'disable' | 'codes'
  const [backupCodes, setBackupCodes] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch('/api/account/security', { headers: authHeaders() })
      .then(async r => { const d = await r.json(); if (!r.ok) throw new Error(d.error); setInfo(d); })
      .catch(err => setError(err.message || 'Could not load your security settings.'));
  }, []);
  useEffect(load, [load]);

  const run = async (fn) => {
    setBusy(true); setError(''); setMsg('');
    try { await fn(); } catch (err) { setError(err.message); } finally { setBusy(false); }
  };

  const startSetup = () => run(async () => {
    const d = await post('/api/account/2fa/setup');
    const qr = await QRCode.toDataURL(d.otpauthUrl, { margin: 1, width: 200 });
    setSetup({ secret: d.secret, qr });
    setCode('');
  });
  const confirmSetup = (e) => { e.preventDefault(); run(async () => {
    const d = await post('/api/account/2fa/enable', { code });
    setSetup(null); setCode(''); setBackupCodes(d.backupCodes); load();
  }); };
  const submitMode = (e) => { e.preventDefault(); run(async () => {
    if (mode === 'disable') {
      const d = await post('/api/account/2fa/disable', { password, code });
      setMsg(d.message);
    } else {
      const d = await post('/api/account/2fa/backup-codes', { password, code });
      setBackupCodes(d.backupCodes);
    }
    setMode(null); setPassword(''); setCode(''); load();
  }); };
  const logoutAll = () => {
    if (!window.confirm('Sign out on every other phone, tablet and computer? You stay signed in here.')) return;
    run(async () => {
      const d = await post('/api/account/logout-all');
      if (d.token) { localStorage.setItem('invoicex_token', d.token); onTokenChanged?.(); }
      setMsg(d.message); load();
    });
  };

  if (!info) return <p className="text-xs text-slate-500 font-semibold">{error || 'Loading your security settings…'}</p>;
  const on = info.twoFactor.enabled;

  return (
    <div className="space-y-6">
      {error && <div className="text-xs font-semibold rounded-xl px-3.5 py-2.5 border bg-rose-50 text-rose-700 border-rose-100">{error}</div>}
      {msg && <div className="text-xs font-semibold rounded-xl px-3.5 py-2.5 border bg-emerald-50 text-emerald-700 border-emerald-100">{msg}</div>}
      {backupCodes && <BackupCodes codes={backupCodes} onDone={() => setBackupCodes(null)} />}

      <section className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${on ? 'bg-emerald-50 text-emerald-600' : 'bg-slate-100 text-slate-500'}`}>
              {on ? <ShieldCheck className="w-5 h-5" /> : <ShieldOff className="w-5 h-5" />}
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">Two-factor login {on ? <span className="text-emerald-600">is on</span> : <span className="text-slate-500">is off</span>}</h3>
              <p className="text-xs text-slate-500 font-semibold mt-1 max-w-xl">
                {on
                  ? `Signing in needs your password and a code from your authenticator app. ${info.twoFactor.backupCodesLeft} backup code${info.twoFactor.backupCodesLeft === 1 ? '' : 's'} left.`
                  : 'Protect your invoices and client details: after your password, InvoiceX also asks for a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…).'}
              </p>
            </div>
          </div>
          {!on && !setup && <button type="button" onClick={startSetup} disabled={busy} className={`${btnDark} whitespace-nowrap`}>Turn on</button>}
          {on && !mode && (
            <div className="flex gap-2 shrink-0">
              <button type="button" onClick={() => { setMode('codes'); setError(''); }} className={btnLight}>New backup codes</button>
              <button type="button" onClick={() => { setMode('disable'); setError(''); }} className={btnLight}>Turn off</button>
            </div>
          )}
        </div>

        {setup && (
          <form onSubmit={confirmSetup} className="mt-6 grid sm:grid-cols-[200px_1fr] gap-6 items-start border-t border-slate-100 pt-6">
            <img src={setup.qr} alt="QR code for your authenticator app" className="w-[200px] h-[200px] border border-slate-200 rounded-xl" />
            <div className="space-y-3 text-xs font-semibold text-slate-600">
              <p className="flex items-start gap-2"><Smartphone className="w-4 h-4 shrink-0 text-slate-400" /> 1. In your authenticator app, add an account and scan this QR code.</p>
              <p className="pl-6">Can't scan? Enter this key: <code className="font-bold text-slate-900 bg-slate-100 rounded px-1.5 py-0.5 select-all">{setup.secret}</code></p>
              <p className="flex items-start gap-2"><KeyRound className="w-4 h-4 shrink-0 text-slate-400" /> 2. Enter the 6-digit code the app shows.</p>
              <div className="flex gap-2 pl-6">
                <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" maxLength={7} placeholder="123456" className={`${inputCls} max-w-[160px] text-center tracking-[0.3em] font-bold`} />
                <button type="submit" disabled={busy} className={btnDark}>Confirm</button>
                <button type="button" onClick={() => setSetup(null)} className={btnLight}>Cancel</button>
              </div>
            </div>
          </form>
        )}

        {mode && (
          <form onSubmit={submitMode} className="mt-6 border-t border-slate-100 pt-6 space-y-3 max-w-md">
            <p className="text-xs font-semibold text-slate-600">
              {mode === 'disable' ? 'To turn off two-factor login, confirm it is you.' : 'New backup codes replace the old ones. Confirm it is you.'}
            </p>
            {info.passwordSet && <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" className={inputCls} />}
            <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code from your app, or a backup code" className={inputCls} />
            <div className="flex gap-2">
              <button type="submit" disabled={busy} className={btnDark}>{mode === 'disable' ? 'Turn off two-factor login' : 'Make new codes'}</button>
              <button type="button" onClick={() => { setMode(null); setPassword(''); setCode(''); }} className={btnLight}>Cancel</button>
            </div>
          </form>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950">Signed-in devices</h3>
            <p className="text-xs text-slate-500 font-semibold mt-1">Lost a phone, or signed in on a shared computer? Sign out everywhere else.</p>
          </div>
          <button type="button" onClick={logoutAll} disabled={busy} className={`${btnLight} whitespace-nowrap`}><LogOut className="w-3.5 h-3.5 inline mr-1" />Log out all other devices</button>
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
                <th className="py-2 pr-4 font-bold">Recent sign-ins</th><th className="py-2 pr-4 font-bold">How</th><th className="py-2 pr-4 font-bold">IP address</th><th className="py-2 font-bold">When</th>
              </tr>
            </thead>
            <tbody>
              {info.logins.map((l, i) => (
                <tr key={i} className="border-b border-slate-100 last:border-0">
                  <td className="py-2.5 pr-4 font-bold text-slate-800"><Monitor className="w-3.5 h-3.5 inline mr-1.5 text-slate-400" />{deviceName(l.user_agent)}</td>
                  <td className="py-2.5 pr-4 font-semibold text-slate-600">{methodLabel(l.method)}</td>
                  <td className="py-2.5 pr-4 font-mono text-[11px] text-slate-500">{String(l.ip_address || "").replace(/^::ffff:/, "")}</td>
                  <td className="py-2.5 font-semibold text-slate-600 whitespace-nowrap">{new Date(l.logged_in_at).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                </tr>
              ))}
              {info.logins.length === 0 && <tr><td colSpan={4} className="py-3 text-slate-500 font-semibold">No sign-ins recorded yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
