import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, Database, Bug, CheckCircle2 } from 'lucide-react';

const auth = () => ({ Authorization: `Bearer ${localStorage.getItem('invoicex_token')}` });
const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '–');
const size = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

// Admin → Errors & Backups: grouped errors from server and browsers, and the database backups
export default function AdminHealth() {
  const [status, setStatus] = useState('open');
  const [data, setData] = useState(null);
  const [backups, setBackups] = useState(null);
  const [openId, setOpenId] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => Promise.all([
    fetch(`/api/admin/errors?status=${status}`, { headers: auth() }).then(r => (r.ok ? r.json() : null)),
    fetch('/api/admin/backups', { headers: auth() }).then(r => (r.ok ? r.json() : null)),
  ]).then(([e, b]) => {
    if (e) setData(e);
    // over 26 hours old = the daily backup did not run
    if (b) setBackups({ ...b, stale: !!b.latest && Date.now() - new Date(b.latest.created_at).getTime() > 26 * 3600000 });
  }).catch(() => {}), [status]);
  useEffect(() => { load(); }, [load]);

  const resolve = async (id) => {
    await fetch(`/api/admin/errors/${id}/resolve`, { method: 'POST', headers: auth() });
    load();
  };

  const backupNow = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/admin/backups', { method: 'POST', headers: auth() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Backup failed.');
      setMsg({ ok: true, text: `Saved ${d.file} (${size(d.bytes)}, ${d.tables} tables).` });
      load();
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const latest = backups?.latest;
  const stale = backups?.stale;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-slate-950 tracking-tight">Errors & Backups</h1>
          <p className="text-xs text-slate-500 mt-1 font-semibold">Problems seen by the server and in customers' browsers, grouped so each bug shows once. New errors are also emailed to the alert address.</p>
        </div>
        <button type="button" onClick={load} className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer" aria-label="Refresh">
          <RefreshCw className="w-4 h-4 text-slate-600" />
        </button>
      </div>

      <section className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0"><Database className="w-5 h-5" /></div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-950">Database backups</h3>
              {!backups ? <p className="text-xs text-slate-500 font-semibold mt-1">Loading…</p> : (
                <p className="text-xs text-slate-500 font-semibold mt-1">
                  {backups.enabled ? 'A backup is taken every day automatically.' : 'Daily backups are off here (they run in production, or with BACKUP_ENABLED=1).'}{' '}
                  {latest ? <>Latest: <strong className={stale ? 'text-rose-600' : 'text-slate-800'}>{when(latest.created_at)}</strong> ({size(latest.bytes)}).</> : 'No backup yet.'}
                  {backups.lastError && <span className="block text-rose-600 font-bold mt-1">Last attempt failed: {backups.lastError.message}</span>}
                  <span className="block text-slate-400 mt-1">Saved in {backups.dir}. Copy them off this server too.</span>
                </p>
              )}
              {msg && <p className={`text-xs font-bold mt-2 ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</p>}
            </div>
          </div>
          <button type="button" onClick={backupNow} disabled={busy}
            className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap">
            {busy ? 'Backing up…' : 'Back up now'}
          </button>
        </div>
        {backups?.backups?.length > 0 && (
          <details className="mt-4">
            <summary className="text-xs font-bold text-slate-600 cursor-pointer">All backups ({backups.backups.length})</summary>
            <ul className="mt-2 text-xs font-semibold text-slate-600 space-y-1">
              {backups.backups.map(b => <li key={b.file} className="flex justify-between max-w-xl"><span className="font-mono">{b.file}</span><span>{size(b.bytes)}</span></li>)}
            </ul>
          </details>
        )}
      </section>

      <section className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
        <div className="p-6 pb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-rose-500" />
            <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest">Errors</h3>
            {data && <span className="text-[11px] font-bold text-slate-500">{data.open} open · {data.last24h} in the last 24 hours</span>}
          </div>
          <div className="flex gap-2">
            {[['open', 'Open'], ['resolved', 'Fixed']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setStatus(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${status === k ? 'bg-slate-950 text-white border-slate-950' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>{label}</button>
            ))}
            {status === 'open' && data?.errors?.length > 0 && (
              <button type="button" onClick={() => { if (confirm('Mark every open error as fixed? Any that happen again will reopen.')) resolve('all'); }}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer">Mark all fixed</button>
            )}
          </div>
        </div>
        {!data ? <p className="px-6 pb-6 text-xs text-slate-500 font-semibold">Loading…</p> : data.errors.length === 0 ? (
          <p className="px-6 pb-6 text-xs font-semibold text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />{status === 'open' ? 'No open errors.' : 'Nothing marked as fixed yet.'}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {data.errors.map(e => (
              <li key={e.id} className="px-6 py-4">
                <div className="flex items-start justify-between gap-4">
                  <button type="button" onClick={() => setOpenId(openId === e.id ? null : e.id)} className="text-left flex-1 cursor-pointer min-w-0">
                    <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-black uppercase mr-2 ${e.source === 'client' ? 'bg-violet-50 text-violet-700' : 'bg-rose-50 text-rose-700'}`}>{e.source === 'client' ? 'Browser' : 'Server'}</span>
                    <span className="text-sm font-bold text-slate-900 break-words">{e.message}</span>
                    <span className="block text-[11px] font-semibold text-slate-500 mt-1">
                      {e.count}× · last {when(e.last_seen)} · first {when(e.first_seen)}{e.context ? ` · ${e.context}` : ''}{e.user_email ? ` · ${e.user_email}` : ''}
                    </span>
                  </button>
                  {status === 'open' && (
                    <button type="button" onClick={() => resolve(e.id)} className="px-3 py-1.5 rounded-lg text-xs font-bold border border-slate-200 text-slate-600 hover:bg-emerald-50 hover:text-emerald-700 cursor-pointer whitespace-nowrap">Mark fixed</button>
                  )}
                </div>
                {openId === e.id && (
                  <div className="mt-3 space-y-2">
                    {e.user_agent && <p className="text-[11px] font-semibold text-slate-500">Browser: {e.user_agent}</p>}
                    <pre className="text-[11px] bg-slate-950 text-slate-100 rounded-xl p-4 overflow-x-auto whitespace-pre-wrap">{e.stack || 'No stack trace.'}</pre>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
