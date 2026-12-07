import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import AuthCard, { Notice } from '../components/AuthCard';
import { authInputCls, authButtonCls } from '../utils/authStyles';
import { useDocument } from '../context/DocumentContext';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { user, logout } = useDocument();
  const [check, setCheck] = useState({ loading: true });
  const [pw, setPw] = useState({ next: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/auth/reset-password/check?token=${encodeURIComponent(token)}`)
      .then(r => r.json().then(d => ({ ok: r.ok, ...d })))
      .catch(() => ({ ok: false, error: 'Could not reach the server. Please try again.' }))
      .then(d => { if (!cancelled) setCheck({ loading: false, ...d }); });
    return () => { cancelled = true; };
  }, [token]);

  const submit = async (e) => {
    e.preventDefault();
    setMessage(null);
    if (pw.next.length < 8) return setMessage({ kind: 'error', text: 'Use at least 8 characters.' });
    if (pw.next !== pw.confirm) return setMessage({ kind: 'error', text: "The passwords don't match." });
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password: pw.next }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ kind: 'error', text: data.error || 'Could not change the password.' });
      } else {
        // Sessions started before the change no longer work, including this browser's
        if (user) await logout();
        setDone(true);
        setMessage({ kind: 'ok', text: data.message });
      }
    } catch {
      setMessage({ kind: 'error', text: 'Could not reach the server. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      icon={<LockKeyhole className="w-5 h-5" />}
      title="Choose a new password"
      subtitle={check.valid ? `For ${check.email}` : undefined}
    >
      {check.loading ? (
        <p className="text-xs text-slate-400 font-semibold">Checking your link…</p>
      ) : !check.valid ? (
        <>
          <Notice kind="error">{check.error || 'This link is not valid.'}</Notice>
          <Link to="/forgot-password" className={`${authButtonCls} block text-center`}>Send a new link</Link>
        </>
      ) : done ? (
        <>
          {message && <Notice kind={message.kind}>{message.text}</Notice>}
          <Link to="/login" className={`${authButtonCls} block text-center`}>Go to log in</Link>
        </>
      ) : (
        <>
          {message && <Notice kind={message.kind}>{message.text}</Notice>}
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">New password</label>
              <input type="password" required minLength={8} maxLength={128} autoFocus autoComplete="new-password"
                value={pw.next} onChange={(e) => setPw({ ...pw, next: e.target.value })} className={authInputCls} placeholder="At least 8 characters" />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Confirm new password</label>
              <input type="password" required minLength={8} maxLength={128} autoComplete="new-password"
                value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} className={authInputCls} />
            </div>
            <button type="submit" disabled={busy} className={authButtonCls}>{busy ? 'Saving…' : 'Change password'}</button>
            <p className="text-[10px] text-slate-400 font-semibold">You'll be signed out on all devices and can log in again with the new password.</p>
          </form>
        </>
      )}
    </AuthCard>
  );
}
