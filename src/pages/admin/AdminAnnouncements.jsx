import { useCallback, useEffect, useState } from 'react';
import { Send, Mail } from 'lucide-react';

const AUDIENCES = [
  ['all', 'Everyone'],
  ['paid', 'Paying customers'],
  ['trial', 'On free trial'],
  ['free', 'Free plan'],
];
const inputCls = 'w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-brand-blue';
const empty = { subject: '', message: '', buttonLabel: '', buttonUrl: '', audience: 'all' };

// Admin → Email Announcements: product news to users who haven't opted out
export default function AdminAnnouncements() {
  const [list, setList] = useState(null);
  const [form, setForm] = useState(empty);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const headers = { Authorization: `Bearer ${localStorage.getItem('invoicex_token')}`, 'Content-Type': 'application/json' };

  const load = useCallback(() => fetch('/api/admin/announcements', { headers: { Authorization: `Bearer ${localStorage.getItem('invoicex_token')}` } })
    .then(r => (r.ok ? r.json() : null))
    .then(d => { if (d) setList(d); })
    .catch(() => {}), []);
  useEffect(() => { load(); }, [load]);
  // Refresh while one is still going out
  useEffect(() => {
    if (!list?.announcements?.some(a => a.status === 'sending')) return undefined;
    const t = setTimeout(load, 3000);
    return () => clearTimeout(t);
  }, [list, load]);

  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));
  const count = list?.audienceCounts?.[form.audience] ?? 0;

  const post = async (url, confirmText) => {
    if (confirmText && !confirm(confirmText)) return;
    setBusy(true); setMsg(null);
    try {
      const r = await fetch(url, { method: 'POST', headers, body: JSON.stringify(form) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Something went wrong.');
      setMsg({ ok: true, text: d.message });
      if (!url.endsWith('/test')) { setForm(empty); load(); }
    } catch (err) {
      setMsg({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <h1 className="text-xl font-black text-slate-950 tracking-tight">Email Announcements</h1>
        <p className="text-xs text-slate-500 mt-1 font-semibold">
          Send product news by email. Goes only to active users with a verified email who haven't unsubscribed
          {list ? ` (${list.optedOut} have)` : ''}. Every email has an unsubscribe link.
        </p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); post('/api/admin/announcements', `Send "${form.subject}" to ${count} user(s) now? This cannot be stopped once started.`); }}
        className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm space-y-4">
        <div>
          <p className="text-[11px] font-bold text-slate-700 mb-2">Send to</p>
          <div className="flex flex-wrap gap-2">
            {AUDIENCES.map(([k, label]) => (
              <button key={k} type="button" onClick={() => setForm(f => ({ ...f, audience: k }))}
                className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${form.audience === k ? 'bg-slate-950 text-white border-slate-950' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                {label} <span className="opacity-70">({list?.audienceCounts?.[k] ?? '…'})</span>
              </button>
            ))}
          </div>
        </div>
        <label className="block text-[11px] font-bold text-slate-700">Subject
          <input value={form.subject} onChange={set('subject')} maxLength={150} className={`${inputCls} mt-1.5`} placeholder="New: send invoices on WhatsApp" />
        </label>
        <label className="block text-[11px] font-bold text-slate-700">Message
          <textarea value={form.message} onChange={set('message')} rows={7} maxLength={10000} className={`${inputCls} mt-1.5`}
            placeholder={'Plain text. Leave an empty line between paragraphs.\nThe email starts with "Hi <name>," for you.'} />
        </label>
        <div className="grid sm:grid-cols-2 gap-3">
          <label className="block text-[11px] font-bold text-slate-700">Button text (optional)
            <input value={form.buttonLabel} onChange={set('buttonLabel')} maxLength={40} className={`${inputCls} mt-1.5`} placeholder="Try it now" />
          </label>
          <label className="block text-[11px] font-bold text-slate-700">Button link
            <input value={form.buttonUrl} onChange={set('buttonUrl')} className={`${inputCls} mt-1.5`} placeholder="https://…" />
          </label>
        </div>
        {msg && <p className={`text-xs font-bold ${msg.ok ? 'text-emerald-600' : 'text-rose-600'}`}>{msg.text}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => post('/api/admin/announcements/test')}
            className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer disabled:opacity-50">
            <Mail className="w-3.5 h-3.5 inline mr-1" />Send me a test
          </button>
          <button type="submit" disabled={busy || !count}
            className="px-4 py-2.5 rounded-xl bg-brand-blue hover:bg-blue-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50">
            <Send className="w-3.5 h-3.5 inline mr-1" />Send to {count} user(s)
          </button>
        </div>
      </form>

      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
        <h3 className="p-6 pb-3 text-xs font-black text-slate-950 uppercase tracking-widest">Sent</h3>
        {!list?.announcements?.length ? (
          <p className="px-6 pb-6 text-xs font-semibold text-slate-400">Nothing sent yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-black">
                <tr>{['Date', 'Subject', 'To', 'Delivered', 'Failed', 'By'].map(h => <th key={h} className="px-4 py-2.5 text-left">{h}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
                {list.announcements.map(a => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 whitespace-nowrap">{new Date(a.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</td>
                    <td className="px-4 py-2.5 font-bold text-slate-900">{a.subject}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap">{AUDIENCES.find(x => x[0] === a.audience)?.[1]} ({a.recipients})</td>
                    <td className="px-4 py-2.5">{a.status === 'sending' ? `Sending… ${a.sent_count}` : a.sent_count}</td>
                    <td className="px-4 py-2.5">{a.failed_count}</td>
                    <td className="px-4 py-2.5">{a.sent_by_name || '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
