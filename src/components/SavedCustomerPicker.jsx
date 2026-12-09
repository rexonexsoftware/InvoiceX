import { useMemo, useRef, useState, useEffect } from 'react';
import { Search, UserCheck, UserPlus, RefreshCw, X, ExternalLink } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import { useSavedList, listRequest, matches, CUSTOMER_FIELDS } from '../utils/savedLists';

const same = (a, b) => String(a || '').trim() === String(b || '').trim();

// Client step of the builder: pick a saved customer to fill in "Billed to" in one go
export default function SavedCustomerPicker() {
  const { client, updateClient } = useDocument();
  const { items: customers, loading, reload } = useSavedList('customers');
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const boxRef = useRef(null);

  useEffect(() => {
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const results = useMemo(
    () => customers.filter(c => matches(query, c.name, c.companyName, c.gstNumber, c.phone, c.email)).slice(0, 8),
    [customers, query]
  );

  const linked = customers.find(c => c.id === client.customerId && same(c.name, client.name));
  const sameName = !linked && client.name ? customers.find(c => c.name.toLowerCase() === client.name.trim().toLowerCase()) : null;
  const changed = linked && CUSTOMER_FIELDS.some(f => !same(linked[f], client[f]));

  const pick = (c) => {
    CUSTOMER_FIELDS.forEach(f => updateClient(f, c[f] || ''));
    updateClient('customerId', c.id);
    setQuery('');
    setOpen(false);
    setNote(null);
  };

  const clear = () => {
    CUSTOMER_FIELDS.forEach(f => updateClient(f, ''));
    updateClient('customerId', null);
    setNote(null);
  };

  const saveChanges = async () => {
    setBusy(true);
    const body = { ...linked };
    CUSTOMER_FIELDS.forEach(f => { body[f] = client[f] || ''; });
    const r = await listRequest(`/api/customers/${linked.id}`, { method: 'PUT', body });
    setBusy(false);
    setNote(r.ok ? { ok: true, text: 'Saved customer updated.' } : { ok: false, text: r.error });
    if (r.ok) reload();
  };

  return (
    <div ref={boxRef} className="bg-blue-50/50 border border-blue-100 rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-bold text-slate-700 uppercase tracking-wide">Saved customer</label>
        <a href="#/customers" target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-blue hover:underline">
          Manage customers <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          placeholder={loading ? 'Loading your customers…' : customers.length ? `Search ${customers.length} saved customer${customers.length === 1 ? '' : 's'} by name, company, GSTIN or phone` : 'No saved customers yet'}
          disabled={!loading && customers.length === 0}
          className="w-full text-xs pl-9 pr-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-white disabled:bg-slate-50"
        />
        {open && customers.length > 0 && (
          <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-72 overflow-y-auto">
            {results.length === 0 ? (
              <p className="px-4 py-3 text-xs font-semibold text-slate-500">No customer matches “{query}”.</p>
            ) : results.map(c => (
              <button key={c.id} type="button" onClick={() => pick(c)}
                className="w-full text-left px-4 py-2.5 hover:bg-slate-50 border-b border-slate-100 last:border-0 cursor-pointer">
                <span className="block text-xs font-bold text-slate-900">{c.name}{c.companyName && <span className="font-semibold text-slate-500"> · {c.companyName}</span>}</span>
                <span className="block text-[11px] font-semibold text-slate-500 mt-0.5">
                  {[c.gstNumber && `GSTIN ${c.gstNumber}`, c.state, c.phone].filter(Boolean).join(' · ') || 'No GSTIN or phone saved'}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {linked ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[11px] font-semibold text-slate-600">
          <span className="inline-flex items-center gap-1.5 text-emerald-700 font-bold"><UserCheck className="w-3.5 h-3.5" /> Billing {linked.name}</span>
          {changed && (
            <button type="button" onClick={saveChanges} disabled={busy}
              className="inline-flex items-center gap-1 text-brand-blue font-bold hover:underline cursor-pointer disabled:opacity-60">
              <RefreshCw className="w-3 h-3" /> {busy ? 'Saving…' : 'Save these changes to the customer'}
            </button>
          )}
          <button type="button" onClick={clear} className="inline-flex items-center gap-1 text-slate-500 hover:text-rose-600 font-bold cursor-pointer">
            <X className="w-3 h-3" /> Clear
          </button>
        </div>
      ) : sameName ? (
        <p className="text-[11px] font-semibold text-slate-600">
          You have a saved customer called {sameName.name}.{' '}
          <button type="button" onClick={() => pick(sameName)} className="text-brand-blue font-bold hover:underline cursor-pointer">Use their saved details</button>
        </p>
      ) : client.name?.trim() ? (
        <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
          <UserPlus className="w-3.5 h-3.5" /> New client: added to your customers when this document is saved.
        </p>
      ) : null}
      {note && <p className={`text-[11px] font-bold ${note.ok ? 'text-emerald-700' : 'text-rose-600'}`}>{note.text}</p>}
    </div>
  );
}
