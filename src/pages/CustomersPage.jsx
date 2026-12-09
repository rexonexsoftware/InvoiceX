import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Plus, Search, Pencil, Trash2, FilePlus2, X, Loader2, ArrowUpRight, ChevronRight } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useDocument } from '../context/DocumentContext';
import { useSavedList, listRequest, matches, rememberNextClient } from '../utils/savedLists';
import { GSTIN_STATES, stateFromGstin } from '../utils/gstStates';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const inputCls = 'w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-white';
const labelCls = 'block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5';
const EMPTY = { name: '', companyName: '', email: '', phone: '', gstNumber: '', state: '', address: '', shippingAddress: '', notes: '' };

function CustomerForm({ initial, onClose, onSaved }) {
  const [form, setForm] = useState({ ...EMPTY, ...(initial || {}) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await listRequest(initial?.id ? `/api/customers/${initial.id}` : '/api/customers', {
      method: initial?.id ? 'PUT' : 'POST',
      body: form,
    });
    setBusy(false);
    if (r.ok) onSaved(r.data.customer);
    else setError(r.error);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4" onMouseDown={onClose}>
      <form onSubmit={submit} onMouseDown={e => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-2xl w-full shadow-2xl text-left border border-slate-200 max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-950">{initial?.id ? `Edit ${initial.name}` : 'Add a customer'}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={labelCls}>Contact name *</label>
            <input value={form.name} onChange={e => set('name', e.target.value)} required maxLength={150} className={inputCls} placeholder="Ravi Kumar" autoFocus />
          </div>
          <div>
            <label className={labelCls}>Company name</label>
            <input value={form.companyName} onChange={e => set('companyName', e.target.value)} maxLength={150} className={inputCls} placeholder="Kumar Traders" />
          </div>
          <div>
            <label className={labelCls}>Email</label>
            <input type="email" value={form.email} onChange={e => set('email', e.target.value)} maxLength={254} className={inputCls} placeholder="accounts@kumartraders.in" />
          </div>
          <div>
            <label className={labelCls}>Phone / WhatsApp</label>
            <input value={form.phone} onChange={e => set('phone', e.target.value)} maxLength={30} className={inputCls} placeholder="98765 43210" />
          </div>
          <div>
            <label className={labelCls}>GSTIN</label>
            <input value={form.gstNumber}
              onChange={e => {
                const v = e.target.value.toUpperCase();
                set('gstNumber', v);
                const st = stateFromGstin(v);
                if (st) set('state', st);
              }}
              maxLength={15} className={`${inputCls} uppercase`} placeholder="29ABCDE1234F1Z5" />
          </div>
          <div>
            <label className={labelCls}>State (place of supply)</label>
            <select value={form.state} onChange={e => set('state', e.target.value)} className={inputCls}>
              <option value="">Select state</option>
              {form.state && !GSTIN_STATES.includes(form.state) && <option value={form.state}>{form.state}</option>}
              {GSTIN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <div>
          <label className={labelCls}>Billing address</label>
          <textarea rows={2} value={form.address} onChange={e => set('address', e.target.value)} maxLength={2000} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Shipping address <span className="normal-case font-semibold text-slate-400">(if different)</span></label>
          <textarea rows={2} value={form.shippingAddress} onChange={e => set('shippingAddress', e.target.value)} maxLength={2000} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Private notes <span className="normal-case font-semibold text-slate-400">(only you see these)</span></label>
          <input value={form.notes} onChange={e => set('notes', e.target.value)} maxLength={500} className={inputCls} placeholder="e.g. Pays by NEFT, prefers invoices on the 1st" />
        </div>
        {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">{error}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer">Cancel</button>
          <button type="submit" disabled={busy}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold rounded-full cursor-pointer transition-colors">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {initial?.id ? 'Save changes' : 'Add customer'}
          </button>
        </div>
      </form>
    </div>
  );
}

// One customer's documents, opened from the list
function CustomerDocuments({ customer, onOpen }) {
  const [state, setState] = useState({ loading: true, docs: [], error: '' });
  useEffect(() => {
    let cancelled = false;
    listRequest(`/api/customers/${customer.id}`).then(r => {
      if (!cancelled) setState(r.ok ? { loading: false, docs: r.data.documents, error: '' } : { loading: false, docs: [], error: r.error });
    });
    return () => { cancelled = true; };
  }, [customer.id]);

  if (state.loading) return <p className="px-5 py-4 text-xs font-semibold text-slate-500 flex items-center gap-2"><Loader2 className="w-3.5 h-3.5 animate-spin" /> Loading documents…</p>;
  if (state.error) return <p className="px-5 py-4 text-xs font-bold text-rose-600">{state.error}</p>;
  if (!state.docs.length) return <p className="px-5 py-4 text-xs font-semibold text-slate-500">No invoices or quotations for this customer yet.</p>;
  return (
    <ul className="divide-y divide-slate-100">
      {state.docs.map(d => (
        <li key={d.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
          <span className="font-bold text-slate-800">{d.type === 'quotation' ? 'Quotation' : 'Invoice'} {d.number}</span>
          <span className="text-slate-500 font-semibold hidden sm:inline">{d.date}</span>
          <span className={`font-semibold ${d.status === 'Overdue' ? 'text-rose-600' : 'text-slate-500'}`}>{d.status}</span>
          <span className="text-slate-500 font-semibold w-28 text-right hidden sm:inline">
            {d.type === 'invoice' && d.status !== 'Cancelled' && d.amount - d.amount_paid > 0 ? `${inr(d.amount - d.amount_paid)} owed` : ''}
          </span>
          <span className="font-extrabold text-slate-900 w-24 text-right">{inr(d.amount)}</span>
          <button type="button" onClick={() => onOpen(d)} title="Open"
            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"><ArrowUpRight className="w-3.5 h-3.5" /></button>
        </li>
      ))}
    </ul>
  );
}

export default function CustomersPage() {
  const navigate = useNavigate();
  const { user, setTemplateId } = useDocument();
  const { items: customers, loading, error, reload } = useSavedList('customers');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null); // null | {} (new) | customer
  const [expanded, setExpanded] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => { if (!user) navigate('/login'); }, [user, navigate]);

  const shown = useMemo(
    () => customers.filter(c => matches(query, c.name, c.companyName, c.gstNumber, c.phone, c.email, c.state)),
    [customers, query]
  );
  const totalInvoiced = customers.reduce((sum, c) => sum + (c.invoiced || 0), 0);
  const totalOwed = customers.reduce((sum, c) => sum + (c.outstanding || 0), 0);

  const remove = async (c) => {
    const docs = c.documents ? `\n\nTheir ${c.documents} saved document${c.documents === 1 ? '' : 's'} will be kept.` : '';
    if (!window.confirm(`Delete ${c.name} from your customers?${docs}`)) return;
    const r = await listRequest(`/api/customers/${c.id}`, { method: 'DELETE' });
    if (r.ok) { setMessage(`${c.name} deleted.`); reload(); } else alert(r.error);
  };

  const newDocumentFor = (c) => {
    rememberNextClient(c);
    navigate('/templates');
  };

  const openDocument = (d) => {
    const data = { ...(d.data || {}) };
    data.details = { ...(data.details || {}), documentId: d.id, status: d.status };
    localStorage.setItem('invoicex_draft', JSON.stringify(data));
    setTemplateId(d.templateId);
    navigate('/preview');
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6 text-left">
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-100 flex items-center justify-center"><Users className="w-5 h-5 text-brand-blue" /></span>
            <div>
              <h1 className="text-xl font-black text-slate-950">Customers</h1>
              <p className="text-xs font-semibold text-slate-500 mt-0.5">
                {loading ? 'Loading…' : `${customers.length} saved · ${inr(totalInvoiced)} invoiced · ${inr(totalOwed)} still owed`}. New clients are added automatically when you save an invoice.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => { setMessage(''); setEditing({}); }}
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-5 py-2.5 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-sm">
            <Plus className="w-4 h-4" /> Add customer
          </button>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name, company, GSTIN, phone or state"
            className="w-full text-xs pl-10 pr-4 py-3 border border-slate-200 rounded-2xl bg-white focus:outline-none focus:border-brand-blue" />
        </div>

        {message && <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">{message}</p>}
        {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">{error}</p>}

        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          {loading ? (
            <p className="p-8 text-center text-xs font-semibold text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading customers…</p>
          ) : shown.length === 0 ? (
            <p className="p-10 text-center text-sm font-semibold text-slate-400">
              {customers.length ? `No customer matches “${query}”.` : 'No customers yet. Add one, or save an invoice and its client is added here.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3 text-left">Customer</th>
                    <th className="px-5 py-3 text-left hidden md:table-cell">GSTIN / State</th>
                    <th className="px-5 py-3 text-left hidden lg:table-cell">Contact</th>
                    <th className="px-5 py-3 text-right">Documents</th>
                    <th className="px-5 py-3 text-right">Invoiced</th>
                    <th className="px-5 py-3 text-right">Still owed</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(c => (
                    <FragmentRow key={c.id} c={c} expanded={expanded === c.id}
                      onToggle={() => setExpanded(expanded === c.id ? null : c.id)}
                      onEdit={() => { setMessage(''); setEditing(c); }}
                      onDelete={() => remove(c)}
                      onNew={() => newDocumentFor(c)}
                      onOpen={openDocument} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
      <Footer />

      {editing && (
        <CustomerForm initial={editing.id ? editing : null} onClose={() => setEditing(null)}
          onSaved={(c) => { setEditing(null); setMessage(`${c.name} saved.`); reload(); }} />
      )}
    </div>
  );
}

function FragmentRow({ c, expanded, onToggle, onEdit, onDelete, onNew, onOpen }) {
  return (
    <>
      <tr className="border-t border-slate-100 hover:bg-slate-50/60">
        <td className="px-5 py-3.5">
          <button type="button" onClick={onToggle} className="flex items-center gap-2 text-left cursor-pointer">
            <ChevronRight className={`w-3.5 h-3.5 text-slate-400 transition-transform ${expanded ? 'rotate-90' : ''}`} />
            <span>
              <span className="block font-extrabold text-slate-900">{c.name}</span>
              {c.companyName && <span className="block text-[11px] font-semibold text-slate-500">{c.companyName}</span>}
            </span>
          </button>
        </td>
        <td className="px-5 py-3.5 hidden md:table-cell">
          <span className="block font-mono text-[11px] text-slate-700">{c.gstNumber || '—'}</span>
          <span className="block text-[11px] font-semibold text-slate-500">{c.state}</span>
        </td>
        <td className="px-5 py-3.5 hidden lg:table-cell">
          <span className="block font-semibold text-slate-700">{c.phone}</span>
          <span className="block text-[11px] font-semibold text-slate-500">{c.email}</span>
        </td>
        <td className="px-5 py-3.5 text-right font-bold text-slate-700">{c.documents}</td>
        <td className="px-5 py-3.5 text-right font-extrabold text-slate-900">{inr(c.invoiced)}</td>
        <td className={`px-5 py-3.5 text-right font-extrabold ${c.outstanding > 0 ? 'text-rose-600' : 'text-slate-400'}`}>{c.outstanding > 0 ? inr(c.outstanding) : '—'}</td>
        <td className="px-5 py-3.5">
          <div className="flex justify-end gap-1.5">
            <button type="button" onClick={onNew} title="New invoice or quotation for this customer"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-brand-blue text-brand-blue hover:text-white font-bold cursor-pointer transition-colors">
              <FilePlus2 className="w-3.5 h-3.5" /> <span className="hidden sm:inline">New</span>
            </button>
            <button type="button" onClick={onEdit} title="Edit" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
            <button type="button" onClick={onDelete} title="Delete" className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
          </div>
        </td>
      </tr>
      {expanded && (
        <tr className="bg-slate-50/60">
          <td colSpan={7} className="p-0 border-t border-slate-100">
            {c.notes && <p className="px-5 pt-3 text-[11px] font-semibold text-slate-500">Note: {c.notes}</p>}
            <CustomerDocuments customer={c} onOpen={onOpen} />
          </td>
        </tr>
      )}
    </>
  );
}
