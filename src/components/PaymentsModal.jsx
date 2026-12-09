import { useCallback, useEffect, useState } from 'react';
import { X, Wallet, Loader2, Trash2, Receipt, Plus } from 'lucide-react';
import { listRequest } from '../utils/savedLists';

const inputCls = 'w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-brand-blue';
const labelCls = 'block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5';
const money = (cur, n) => `${cur || '₹'}${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const nice = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

const STATUS_CLS = {
  Paid: 'bg-emerald-50 text-emerald-700 border-emerald-100',
  'Partially Paid': 'bg-amber-50 text-amber-700 border-amber-100',
  Overdue: 'bg-rose-50 text-rose-700 border-rose-100',
  Cancelled: 'bg-slate-100 text-slate-600 border-slate-200',
};

/**
 * Payments received against one invoice: summary, list with receipts, and a form to record a payment.
 * onChanged({ status, amountPaid }) lets the page update its list without reloading.
 */
export default function PaymentsModal({ docId, onClose, onChanged }) {
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async (resetForm) => {
    const r = await listRequest(`/api/documents/${encodeURIComponent(docId)}/payments`);
    if (!r.ok) { setState({ loading: false, error: r.error, data: null }); return; }
    setState({ loading: false, error: '', data: r.data });
    if (resetForm) {
      setForm({ amount: r.data.document.balance > 0 ? String(r.data.document.balance) : '', paidOn: r.data.today, method: 'UPI', reference: '', note: '' });
    }
  }, [docId]);

  useEffect(() => {
    let cancelled = false;
    listRequest(`/api/documents/${encodeURIComponent(docId)}/payments`).then(r => {
      if (cancelled) return;
      if (!r.ok) { setState({ loading: false, error: r.error, data: null }); return; }
      setState({ loading: false, error: '', data: r.data });
      setForm({ amount: r.data.document.balance > 0 ? String(r.data.document.balance) : '', paidOn: r.data.today, method: 'UPI', reference: '', note: '' });
    });
    return () => { cancelled = true; };
  }, [docId]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const record = async (e) => {
    e.preventDefault();
    setBusy(true);
    setFormError('');
    setNotice('');
    const r = await listRequest(`/api/documents/${encodeURIComponent(docId)}/payments`, { method: 'POST', body: { ...form, amount: Number(form.amount) } });
    setBusy(false);
    if (!r.ok) { setFormError(r.error); return; }
    setNotice(`Payment recorded. Receipt ${r.data.receiptNumber} is ready.`);
    onChanged?.({ status: r.data.status, amountPaid: r.data.amountPaid, paymentsCount: r.data.paymentsCount });
    load(true);
  };

  const remove = async (p) => {
    if (!window.confirm(`Delete payment ${p.receiptNumber} of ${money(doc.currency, p.amount)}? The invoice's balance goes back up. Its receipt number is not reused.`)) return;
    setNotice('');
    const r = await listRequest(`/api/documents/${encodeURIComponent(docId)}/payments/${p.id}`, { method: 'DELETE' });
    if (!r.ok) { setFormError(r.error); return; }
    setNotice(`${p.receiptNumber} deleted.`);
    onChanged?.({ status: r.data.status, amountPaid: r.data.amountPaid, paymentsCount: r.data.paymentsCount });
    load(true);
  };

  const doc = state.data?.document;
  const payments = state.data?.payments || [];
  const canRecord = doc && doc.type === 'invoice' && doc.status !== 'Cancelled' && doc.balance > 0;

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4" onMouseDown={onClose}>
      <div className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl text-left border border-slate-200 max-h-[92vh] overflow-y-auto" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 bg-emerald-50 rounded-full flex items-center justify-center border border-emerald-100"><Wallet className="w-4 h-4 text-emerald-600" /></span>
            <div>
              <h3 className="text-base font-black text-slate-950">Payments{doc ? ` · Invoice ${doc.number}` : ''}</h3>
              {doc && <p className="text-[11px] font-semibold text-slate-500">{doc.clientName || 'No client'}{doc.dueDate ? ` · due ${nice(doc.dueDate)}` : ''}</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>

        <div className="px-6 pb-6 space-y-5">
          {state.loading ? (
            <p className="text-xs font-semibold text-slate-500 flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> Loading…</p>
          ) : state.error ? (
            <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">{state.error}</p>
          ) : (
            <>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5">
                  <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Invoice total</p>
                  <p className="text-sm font-black text-slate-950 mt-1">{money(doc.currency, doc.amount)}</p>
                </div>
                <div className="bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3.5">
                  <p className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">Received</p>
                  <p className="text-sm font-black text-emerald-700 mt-1">{money(doc.currency, doc.amountPaid)}</p>
                </div>
                <div className={`border rounded-2xl p-3.5 ${doc.balance > 0 ? 'bg-rose-50/60 border-rose-100' : 'bg-slate-50 border-slate-200'}`}>
                  <p className={`text-[10px] font-black uppercase tracking-wider ${doc.balance > 0 ? 'text-rose-700' : 'text-slate-500'}`}>Balance due</p>
                  <p className={`text-sm font-black mt-1 ${doc.balance > 0 ? 'text-rose-700' : 'text-slate-950'}`}>{money(doc.currency, Math.max(0, doc.balance))}</p>
                </div>
              </div>
              <p className="text-[11px] font-bold text-slate-600">
                Status: <span className={`inline-block ml-1 px-2 py-0.5 rounded-full border text-[10px] ${STATUS_CLS[doc.status] || 'bg-blue-50 text-blue-700 border-blue-100'}`}>{doc.status}</span>
                <span className="font-semibold text-slate-500"> · changes automatically as payments are recorded{doc.dueDate ? ', and turns Overdue after the due date while money is owed' : ''}.</span>
              </p>

              {doc.typedPaidAmount > 0 && (
                <p className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  {money(doc.currency, doc.typedPaidAmount)} was marked as paid on this invoice without a payment record. Recording a payment replaces it with the payments you record here.
                </p>
              )}

              <div>
                <p className={labelCls}>Payments received</p>
                {payments.length === 0 ? (
                  <p className="text-xs font-semibold text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-3">No payments recorded yet.</p>
                ) : (
                  <div className="border border-slate-200 rounded-2xl overflow-hidden">
                    <table className="w-full text-xs">
                      <tbody>
                        {payments.map(p => (
                          <tr key={p.id} className="border-b border-slate-100 last:border-0">
                            <td className="px-3.5 py-2.5">
                              <span className="block font-bold text-slate-900">{p.receiptNumber}</span>
                              <span className="block text-[11px] font-semibold text-slate-500">{nice(p.paidOn)}</span>
                            </td>
                            <td className="px-3.5 py-2.5">
                              <span className="block font-semibold text-slate-700">{p.method}</span>
                              {(p.reference || p.note) && <span className="block text-[11px] font-semibold text-slate-500 truncate max-w-[180px]">{[p.reference, p.note].filter(Boolean).join(' · ')}</span>}
                            </td>
                            <td className="px-3.5 py-2.5 text-right font-extrabold text-slate-900">{money(doc.currency, p.amount)}</td>
                            <td className="px-3.5 py-2.5">
                              <div className="flex justify-end gap-1.5">
                                <a href={`#/receipt/${encodeURIComponent(docId)}/${p.id}`} target="_blank" rel="noopener noreferrer" title="Receipt: print, download or email"
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-brand-blue text-brand-blue hover:text-white font-bold transition-colors">
                                  <Receipt className="w-3.5 h-3.5" /> Receipt
                                </a>
                                <button type="button" onClick={() => remove(p)} title="Delete payment"
                                  className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-400 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {notice && <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">{notice}</p>}

              {canRecord && form ? (
                <form onSubmit={record} className="border-t border-slate-100 pt-5 space-y-3.5">
                  <p className="text-xs font-black text-slate-900 flex items-center gap-1.5"><Plus className="w-4 h-4" /> Record a payment</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className={labelCls}>Amount ({doc.currency})</label>
                      <input type="number" min="0.01" step="0.01" max={doc.balance} value={form.amount} onChange={e => set('amount', e.target.value)} required className={`${inputCls} text-right`} />
                    </div>
                    <div>
                      <label className={labelCls}>Received on</label>
                      <input type="date" value={form.paidOn} max={state.data.today} onChange={e => set('paidOn', e.target.value)} required className={inputCls} />
                    </div>
                    <div>
                      <label className={labelCls}>Method</label>
                      <select value={form.method} onChange={e => set('method', e.target.value)} className={inputCls}>
                        {state.data.methods.map(m => <option key={m} value={m}>{m}</option>)}
                      </select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className={labelCls}>Reference <span className="normal-case font-semibold text-slate-400">(UTR, cheque no.)</span></label>
                      <input value={form.reference} onChange={e => set('reference', e.target.value)} maxLength={100} className={inputCls} />
                    </div>
                    <div>
                      <label className={labelCls}>Note <span className="normal-case font-semibold text-slate-400">(optional)</span></label>
                      <input value={form.note} onChange={e => set('note', e.target.value)} maxLength={500} className={inputCls} />
                    </div>
                  </div>
                  {formError && <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">{formError}</p>}
                  <div className="flex justify-end">
                    <button type="submit" disabled={busy}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold rounded-full cursor-pointer transition-colors">
                      {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wallet className="w-3.5 h-3.5" />} Record payment
                    </button>
                  </div>
                </form>
              ) : (
                <p className="text-[11px] font-semibold text-slate-500 border-t border-slate-100 pt-4">
                  {doc.status === 'Cancelled'
                    ? 'This invoice is cancelled. Change its status back to Issued to record payments.'
                    : 'This invoice is fully paid.'}
                </p>
              )}
              {!canRecord && formError && <p className="text-xs font-bold text-rose-600">{formError}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
