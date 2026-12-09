import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailX, CheckCircle2 } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

// Opened from the "Unsubscribe" link in an announcement email. Asks for one click, so
// link scanners in mail systems can't unsubscribe people by just opening the page.
export default function UnsubscribePage() {
  const [params] = useSearchParams();
  const [state, setState] = useState({ busy: false, done: false, error: '' });
  const valid = params.get('u') && params.get('t');

  const unsubscribe = async () => {
    setState({ busy: true, done: false, error: '' });
    try {
      const r = await fetch('/api/announcements/unsubscribe', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ u: params.get('u'), t: params.get('t') }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not unsubscribe.');
      setState({ busy: false, done: true, error: '' });
    } catch (err) {
      setState({ busy: false, done: false, error: err.message });
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />
      <main className="flex-1 flex items-center justify-center px-4 pt-28 pb-16">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-3xl p-8 shadow-sm text-center">
          {state.done ? (
            <>
              <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
              <h1 className="text-lg font-black text-slate-950 mt-4">You're unsubscribed</h1>
              <p className="text-xs font-semibold text-slate-500 mt-2">You won't get product news and announcements any more. Receipts, security and plan emails still arrive.
                You can turn news back on in <Link to="/account?tab=profile" className="text-brand-blue font-bold">your account</Link>.</p>
            </>
          ) : (
            <>
              <MailX className="w-10 h-10 text-slate-400 mx-auto" />
              <h1 className="text-lg font-black text-slate-950 mt-4">Stop product news emails?</h1>
              <p className="text-xs font-semibold text-slate-500 mt-2">You'll still get emails about your account, such as receipts and security alerts.</p>
              {!valid && <p className="text-xs font-bold text-rose-600 mt-4">This unsubscribe link is incomplete. Open it again from the email.</p>}
              {state.error && <p className="text-xs font-bold text-rose-600 mt-4">{state.error}</p>}
              <button type="button" onClick={unsubscribe} disabled={!valid || state.busy}
                className="mt-6 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-50 text-white text-xs font-bold cursor-pointer">
                {state.busy ? 'Unsubscribing…' : 'Unsubscribe'}
              </button>
            </>
          )}
        </div>
      </main>
      <Footer />
    </div>
  );
}
