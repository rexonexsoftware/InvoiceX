import { useMemo, useRef, useState, useEffect } from 'react';
import { BookmarkPlus, Check } from 'lucide-react';
import { listRequest, matches } from '../utils/savedLists';

const money = (n) => Number(n || 0).toLocaleString('en-IN');

/**
 * Item name field with suggestions from the saved products and services,
 * and a button to save a new item to that list.
 */
export default function ProductNameInput({ item, products, currency, gstEnabled, onChange, onPick, onSaved }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(null); // null | 'saving' | 'saved' | { error }
  const boxRef = useRef(null);

  useEffect(() => {
    const close = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const name = String(item.name || '');
  const results = useMemo(
    () => (name.trim() ? products.filter(p => matches(name, p.name, p.hsnCode, p.description)) : products).slice(0, 8),
    [products, name]
  );
  const exact = products.find(p => p.name.toLowerCase() === name.trim().toLowerCase());

  const save = async () => {
    setState('saving');
    const r = await listRequest('/api/products', {
      method: 'POST',
      body: {
        name: name.trim(),
        description: item.description || '',
        hsnCode: item.hsnCode || '',
        price: Number(item.price) || 0,
        taxRate: gstEnabled && item.tax !== '' && item.tax !== undefined ? Number(item.tax) : null,
      },
    });
    if (r.ok) {
      setState('saved');
      onSaved?.();
      setTimeout(() => setState(null), 2000);
    } else {
      setState({ error: r.error });
    }
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="flex gap-1.5">
        <input
          type="text"
          value={name}
          onChange={(e) => { onChange(e.target.value); setOpen(true); setState(null); }}
          onFocus={() => setOpen(true)}
          className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none"
          placeholder={products.length ? 'Type to search your products, or enter a new item' : 'e.g. Design Services'}
          autoComplete="off"
        />
        {name.trim() && !exact && (
          <button type="button" onClick={save} disabled={state === 'saving'}
            title="Save to my products & services"
            className="shrink-0 px-2 border border-slate-200 bg-white hover:bg-blue-50 hover:border-blue-200 text-slate-500 hover:text-brand-blue rounded-lg cursor-pointer disabled:opacity-60">
            <BookmarkPlus className="w-3.5 h-3.5" />
          </button>
        )}
        {state === 'saved' && (
          <span className="shrink-0 inline-flex items-center px-2 text-emerald-600" title="Saved"><Check className="w-3.5 h-3.5" /></span>
        )}
      </div>
      {state?.error && <p className="text-[10px] font-bold text-rose-600 mt-1">{state.error}</p>}
      {open && results.length > 0 && !(exact && results.length === 1) && (
        <div className="absolute z-30 left-0 right-0 mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden max-h-60 overflow-y-auto">
          {results.map(p => (
            <button key={p.id} type="button"
              onClick={() => { onPick(p); setOpen(false); }}
              className="w-full text-left px-3.5 py-2 hover:bg-slate-50 border-b border-slate-100 last:border-0 cursor-pointer flex justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-xs font-bold text-slate-900 truncate">{p.name}</span>
                <span className="block text-[10px] font-semibold text-slate-500 truncate">
                  {[p.hsnCode && `HSN/SAC ${p.hsnCode}`, p.taxRate !== null && `GST ${p.taxRate}%`, p.description].filter(Boolean).join(' · ') || '—'}
                </span>
              </span>
              <span className="shrink-0 text-xs font-bold text-slate-700">{currency} {money(p.price)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
