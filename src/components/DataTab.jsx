import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, Trash2, FileJson, AlertTriangle } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';

const token = () => localStorage.getItem('invoicex_token');
const inputCls = 'w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-rose-400';

// Account page → "Your data": download everything, or delete the account (DPDP Act 2023)
export default function DataTab({ account }) {
  const navigate = useNavigate();
  const { logout } = useDocument();
  const [exporting, setExporting] = useState(false);
  const [exportMsg, setExportMsg] = useState(null);
  const [open, setOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [twoFactor, setTwoFactor] = useState(false);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState(false);
  const isSuperadmin = account.user.role === 'superadmin';

  useEffect(() => {
    fetch('/api/account/security', { headers: { Authorization: `Bearer ${token()}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(d => setTwoFactor(!!d?.twoFactor?.enabled))
      .catch(() => {});
  }, []);

  const downloadAll = async () => {
    setExporting(true); setExportMsg(null);
    try {
      const r = await fetch('/api/account/export', { headers: { Authorization: `Bearer ${token()}` } });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Could not prepare your data.');
      const blob = await r.blob();
      const name = (r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'invoicex-data.json';
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
      setExportMsg({ ok: true, text: `Downloaded ${name} (${(blob.size / 1024).toFixed(0)} KB).` });
    } catch (err) {
      setExportMsg({ ok: false, text: err.message });
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = async (e) => {
    e.preventDefault();
    setDeleting(true); setError('');
    try {
      const r = await fetch('/api/account', {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token()}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirmEmail, password, code }),
      });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Could not delete the account.');
      sessionStorage.setItem('invoicex_login_notice', 'Your account and all its data have been deleted.');
      await logout();
      navigate('/login');
    } catch (err) {
      setError(err.message);
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0"><FileJson className="w-5 h-5" /></div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">Download all your data</h3>
              <p className="text-xs text-slate-500 font-semibold mt-1 max-w-xl">
                One file with everything in your account: business details, every invoice and quotation, drafts, customers, products,
                payments you recorded, plan payments and their GST invoices, and your sign-in history. It is a JSON file, which other software can read.
              </p>
              {exportMsg && <p className={`text-xs font-bold mt-2 ${exportMsg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{exportMsg.text}</p>}
            </div>
          </div>
          <button type="button" onClick={downloadAll} disabled={exporting}
            className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap">
            <Download className="w-3.5 h-3.5 inline mr-1" />{exporting ? 'Preparing…' : 'Download my data'}
          </button>
        </div>
      </section>

      <section className="bg-white border border-rose-200 rounded-3xl p-6 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0"><Trash2 className="w-5 h-5" /></div>
          <div className="flex-1">
            <h3 className="text-sm font-extrabold text-slate-950">Delete my account</h3>
            <p className="text-xs text-slate-500 font-semibold mt-1 max-w-xl">
              Deletes your account and everything in it, straight away and for good: documents, drafts, customers, products, business details and share links.
              Any auto-renewal is stopped, and no refund is made for time left on a plan. We keep only the records of plan payments and their GST invoices, because tax law requires it.
              Download your data first if you may need it.
            </p>
            {isSuperadmin ? (
              <p className="text-xs font-bold text-slate-500 mt-3">The super admin account cannot be deleted.</p>
            ) : !open ? (
              <button type="button" onClick={() => setOpen(true)}
                className="mt-4 px-4 py-2.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold cursor-pointer">
                Delete my account…
              </button>
            ) : (
              <form onSubmit={deleteAccount} className="mt-4 space-y-3 max-w-md">
                <div className="flex items-start gap-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-100 rounded-xl p-3">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> This cannot be undone.
                </div>
                <label className="block text-[11px] font-bold text-slate-700">
                  Type your email address, <span className="font-black">{account.user.email}</span>, to confirm
                  <input value={confirmEmail} onChange={(e) => setConfirmEmail(e.target.value)} className={`${inputCls} mt-1.5`} autoComplete="off" />
                </label>
                {account.user.password_set && (
                  <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Your password" className={inputCls} />
                )}
                {twoFactor && (
                  <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Code from your authenticator app" className={inputCls} />
                )}
                {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
                <div className="flex gap-2">
                  <button type="submit" disabled={deleting || confirmEmail.trim().toLowerCase() !== account.user.email.toLowerCase()}
                    className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer">
                    {deleting ? 'Deleting…' : 'Delete my account for good'}
                  </button>
                  <button type="button" onClick={() => { setOpen(false); setError(''); }}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer">Cancel</button>
                </div>
              </form>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
