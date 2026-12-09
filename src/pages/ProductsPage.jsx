import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Package, Plus, Search, Pencil, Trash2, X, Loader2 } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { useDocument } from '../context/DocumentContext';
import { useSavedList, listRequest, matches } from '../utils/savedLists';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const inputCls = 'w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-white';
const labelCls = 'block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5';
const GST_RATES = ['0', '0.25', '3', '5', '12', '18', '28'];

function ProductForm({ initial, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: initial?.name || '',
    description: initial?.description || '',
    hsnCode: initial?.hsnCode || '',
    price: initial ? String(initial.price) : '',
    taxRate: initial?.taxRate === null || initial?.taxRate === undefined ? '' : String(initial.taxRate),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const r = await listRequest(initial?.id ? `/api/products/${initial.id}` : '/api/products', {
      method: initial?.id ? 'PUT' : 'POST',
      body: { ...form, taxRate: form.taxRate === '' ? null : form.taxRate },
    });
    setBusy(false);
    if (r.ok) onSaved(r.data.product);
    else setError(r.error);
  };

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4" onMouseDown={onClose}>
      <form onSubmit={submit} onMouseDown={e => e.stopPropagation()}
        className="bg-white rounded-3xl max-w-lg w-full shadow-2xl text-left border border-slate-200 max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-950">{initial?.id ? `Edit ${initial.name}` : 'Add a product or service'}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div>
          <label className={labelCls}>Name *</label>
          <input value={form.name} onChange={e => set('name', e.target.value)} required maxLength={200} className={inputCls} placeholder="e.g. Website design" autoFocus />
        </div>
        <div>
          <label className={labelCls}>Description</label>
          <input value={form.description} onChange={e => set('description', e.target.value)} maxLength={500} className={inputCls} placeholder="Shown under the item name on the invoice" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className={labelCls}>Rate (₹) *</label>
            <input type="number" min="0" step="0.01" value={form.price} onChange={e => set('price', e.target.value)} required className={`${inputCls} text-right`} placeholder="0.00" />
          </div>
          <div>
            <label className={labelCls}>HSN / SAC</label>
            <input value={form.hsnCode} onChange={e => set('hsnCode', e.target.value.replace(/\D/g, ''))} maxLength={8} inputMode="numeric" className={inputCls} placeholder="998314" />
          </div>
          <div>
            <label className={labelCls}>GST rate</label>
            <select value={form.taxRate} onChange={e => set('taxRate', e.target.value)} className={inputCls}>
              <option value="">Use invoice rate</option>
              {form.taxRate && !GST_RATES.includes(form.taxRate) && <option value={form.taxRate}>{form.taxRate}%</option>}
              {GST_RATES.map(r => <option key={r} value={r}>{r}%</option>)}
            </select>
          </div>
        </div>
        <p className="text-[11px] font-semibold text-slate-500">HSN codes are for goods, SAC codes for services. Picking this item on an invoice fills in the name, description, rate, HSN/SAC and GST rate.</p>
        {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2.5">{error}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer">Cancel</button>
          <button type="submit" disabled={busy}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold rounded-full cursor-pointer transition-colors">
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />} {initial?.id ? 'Save changes' : 'Add'}
          </button>
        </div>
      </form>
    </div>
  );
}

export default function ProductsPage() {
  const navigate = useNavigate();
  const { user } = useDocument();
  const { items: products, loading, error, reload } = useSavedList('products');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState('');

  useEffect(() => { if (!user) navigate('/login'); }, [user, navigate]);

  const shown = useMemo(
    () => products.filter(p => matches(query, p.name, p.description, p.hsnCode)),
    [products, query]
  );

  const remove = async (p) => {
    if (!window.confirm(`Delete ${p.name} from your list? Invoices that already use it are not changed.`)) return;
    const r = await listRequest(`/api/products/${p.id}`, { method: 'DELETE' });
    if (r.ok) { setMessage(`${p.name} deleted.`); reload(); } else alert(r.error);
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-6 text-left">
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div className="flex items-center gap-3">
            <span className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-100 flex items-center justify-center"><Package className="w-5 h-5 text-emerald-600" /></span>
            <div>
              <h1 className="text-xl font-black text-slate-950">Products & services</h1>
              <p className="text-xs font-semibold text-slate-500 mt-0.5">
                {loading ? 'Loading…' : `${products.length} saved`}. Pick them when adding items to an invoice, or save a new item from the invoice form.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => { setMessage(''); setEditing({}); }}
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1.5 px-5 py-2.5 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-xl cursor-pointer transition-colors shadow-sm">
            <Plus className="w-4 h-4" /> Add product or service
          </button>
        </div>

        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name, description or HSN/SAC"
            className="w-full text-xs pl-10 pr-4 py-3 border border-slate-200 rounded-2xl bg-white focus:outline-none focus:border-brand-blue" />
        </div>

        {message && <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">{message}</p>}
        {error && <p className="text-xs font-bold text-rose-600 bg-rose-50 border border-rose-200 rounded-xl px-4 py-2.5">{error}</p>}

        <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
          {loading ? (
            <p className="p-8 text-center text-xs font-semibold text-slate-500"><Loader2 className="w-4 h-4 animate-spin inline mr-2" />Loading…</p>
          ) : shown.length === 0 ? (
            <p className="p-10 text-center text-sm font-semibold text-slate-400">
              {products.length ? `Nothing matches “${query}”.` : 'No products or services yet. Add the things you sell most often.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 text-[10px] font-black text-slate-500 uppercase tracking-wider">
                  <tr>
                    <th className="px-5 py-3 text-left">Name</th>
                    <th className="px-5 py-3 text-left">HSN / SAC</th>
                    <th className="px-5 py-3 text-right">GST</th>
                    <th className="px-5 py-3 text-right">Rate</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map(p => (
                    <tr key={p.id} className="border-t border-slate-100 hover:bg-slate-50/60">
                      <td className="px-5 py-3.5">
                        <span className="block font-extrabold text-slate-900">{p.name}</span>
                        {p.description && <span className="block text-[11px] font-semibold text-slate-500">{p.description}</span>}
                      </td>
                      <td className="px-5 py-3.5 font-mono text-[11px] text-slate-700">{p.hsnCode || '—'}</td>
                      <td className="px-5 py-3.5 text-right font-semibold text-slate-700">{p.taxRate === null ? 'Invoice rate' : `${p.taxRate}%`}</td>
                      <td className="px-5 py-3.5 text-right font-extrabold text-slate-900">{inr(p.price)}</td>
                      <td className="px-5 py-3.5">
                        <div className="flex justify-end gap-1.5">
                          <button type="button" onClick={() => { setMessage(''); setEditing(p); }} title="Edit" className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer"><Pencil className="w-3.5 h-3.5" /></button>
                          <button type="button" onClick={() => remove(p)} title="Delete" className="p-1.5 rounded-lg border border-slate-200 hover:bg-rose-50 hover:text-rose-600 text-slate-500 cursor-pointer"><Trash2 className="w-3.5 h-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>
      <Footer />

      {editing && (
        <ProductForm initial={editing.id ? editing : null} onClose={() => setEditing(null)}
          onSaved={(p) => { setEditing(null); setMessage(`${p.name} saved.`); reload(); }} />
      )}
    </div>
  );
}
