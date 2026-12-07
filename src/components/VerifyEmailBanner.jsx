import { useState } from 'react';
import { MailWarning } from 'lucide-react';

// Shown until the customer confirms their email address
export default function VerifyEmailBanner({ email }) {
  const [state, setState] = useState(null); // { kind, text }
  const [busy, setBusy] = useState(false);

  const resend = async () => {
    setBusy(true);
    setState(null);
    try {
      const res = await fetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { Authorization: `Bearer ${localStorage.getItem('invoicex_token')}` },
      });
      const data = await res.json().catch(() => ({}));
      setState({ kind: res.ok ? 'ok' : 'error', text: data.message || data.error || 'Something went wrong.' });
    } catch {
      setState({ kind: 'error', text: 'Could not reach the server.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 text-left">
      <MailWarning className="w-5 h-5 text-amber-600 shrink-0" />
      <div className="flex-1 min-w-0">
        <p className="text-xs font-extrabold text-amber-900">Please confirm your email address</p>
        <p className="text-[11px] font-semibold text-amber-800 mt-0.5">
          We sent a link to <span className="font-bold">{email}</span>. You need to confirm it before buying a plan or redeeming a code.
          {state && <span className={`block mt-1 font-bold ${state.kind === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>{state.text}</span>}
        </p>
      </div>
      <button type="button" onClick={resend} disabled={busy}
        className="self-start sm:self-auto shrink-0 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer transition-colors">
        {busy ? 'Sending…' : 'Resend link'}
      </button>
    </div>
  );
}
