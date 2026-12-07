import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import AuthCard, { Notice } from '../components/AuthCard';
import { authInputCls, authButtonCls } from '../utils/authStyles';

export default function ForgotPasswordPage() {
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || '');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { kind, text }

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      setMessage(res.ok
        ? { kind: 'ok', text: `${data.message} Check your spam folder if it doesn't arrive in a few minutes.` }
        : { kind: 'error', text: data.error || 'Something went wrong. Please try again.' });
    } catch {
      setMessage({ kind: 'error', text: 'Could not reach the server. Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard
      icon={<KeyRound className="w-5 h-5" />}
      title="Forgot your password?"
      subtitle="Enter the email you signed up with and we'll send you a link to choose a new password. If you sign in with Google, this lets you set a password too."
    >
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Email address</label>
          <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)}
            className={authInputCls} placeholder="name@company.com" />
        </div>
        <button type="submit" disabled={busy} className={authButtonCls}>
          {busy ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
      <p className="text-[11px] text-slate-500 font-semibold mt-6 text-center">
        Remembered it? <Link to="/login" className="text-brand-blue font-bold hover:underline">Back to log in</Link>
      </p>
    </AuthCard>
  );
}
