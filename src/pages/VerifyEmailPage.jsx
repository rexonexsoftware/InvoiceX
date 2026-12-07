import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailCheck } from 'lucide-react';
import AuthCard, { Notice } from '../components/AuthCard';
import { authButtonCls } from '../utils/authStyles';
import { useDocument } from '../context/DocumentContext';

export default function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get('token') || '';
  const { user, setUser } = useDocument();
  const [state, setState] = useState({ loading: true });
  const sent = useRef(false); // the link works once, so don't send it twice (React dev mode runs effects twice)

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    fetch('/api/auth/verify-email', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(r => r.json().then(d => ({ ok: r.ok, ...d })))
      .catch(() => ({ ok: false, error: 'Could not reach the server. Please try again.' }))
      .then(d => setState({ loading: false, ...d }));
  }, [token]);

  // Keep the signed-in user's saved details in step
  useEffect(() => {
    if (state.ok && user && user.email === state.email && !user.email_verified) {
      const next = { ...user, email_verified: true };
      setUser(next);
      localStorage.setItem('invoicex_user', JSON.stringify(next));
    }
  }, [state, user, setUser]);

  return (
    <AuthCard icon={<MailCheck className="w-5 h-5" />} title="Confirm your email">
      {state.loading ? (
        <p className="text-xs text-slate-400 font-semibold">Confirming…</p>
      ) : state.ok ? (
        <>
          <Notice kind="ok">{state.message}</Notice>
          <Link to={user ? '/dashboard' : '/login'} className={`${authButtonCls} block text-center`}>
            {user ? 'Go to dashboard' : 'Log in'}
          </Link>
        </>
      ) : (
        <>
          <Notice kind="error">{state.error}</Notice>
          <Link to={user ? '/account' : '/login'} className={`${authButtonCls} block text-center`}>
            {user ? 'Go to my account' : 'Log in'}
          </Link>
        </>
      )}
    </AuthCard>
  );
}
