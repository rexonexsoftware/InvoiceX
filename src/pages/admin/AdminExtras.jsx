import { useEffect, useState } from 'react';
import { Gift, Plus, Trash2, X } from 'lucide-react';
import { describeExtra } from '../../utils/planAccess';
import { rewardToPayload } from '../../utils/extras';

import { EXTRA_TYPE_OPTIONS, emptyReward } from '../../utils/extras';

const TIER_OPTIONS = [
  { value: 1, label: 'Basic' },
  { value: 2, label: 'Pro' },
  { value: 3, label: 'Enterprise' },
];

const inputCls = 'w-full text-xs px-3 py-2 border border-slate-200 bg-white rounded-xl focus:outline-none focus:border-brand-blue font-semibold';
const labelCls = 'block text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-1';

// One reward: type, then the value that type needs, then how long it lasts
export function RewardFields({ value, onChange, templates, allowPlanDays = true }) {
  const set = (patch) => onChange({ ...value, ...patch });
  const changeType = (type) => {
    const defaults = { extra_downloads: 10, template_tier: 2, plan_days: 7, template: '' };
    set({ type, amount: defaults[type], template_id: type === 'template' ? (templates[0]?.id || '') : '' });
  };
  const types = allowPlanDays ? EXTRA_TYPE_OPTIONS : EXTRA_TYPE_OPTIONS.filter(o => o.value !== 'plan_days');

  return (
    <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1.3fr_0.9fr] gap-2.5">
      <div>
        <label className={labelCls}>Reward</label>
        <select value={value.type} onChange={e => changeType(e.target.value)} className={`${inputCls} cursor-pointer`}>
          {types.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>

      <div>
        {value.type === 'extra_downloads' && (
          <>
            <label className={labelCls}>Downloads</label>
            <input type="number" min="1" max="100000" required value={value.amount}
              onChange={e => set({ amount: e.target.value })} className={inputCls} />
          </>
        )}
        {value.type === 'plan_days' && (
          <>
            <label className={labelCls}>Days added</label>
            <input type="number" min="1" max="365" required value={value.amount}
              onChange={e => set({ amount: e.target.value })} className={inputCls} />
          </>
        )}
        {value.type === 'template_tier' && (
          <>
            <label className={labelCls}>Template level</label>
            <select value={value.amount} onChange={e => set({ amount: Number(e.target.value) })} className={`${inputCls} cursor-pointer`}>
              {TIER_OPTIONS.map(o => <option key={o.value} value={o.value}>All {o.label}</option>)}
            </select>
          </>
        )}
        {value.type === 'template' && (
          <>
            <label className={labelCls}>Template</label>
            <select required value={value.template_id} onChange={e => set({ template_id: e.target.value })} className={`${inputCls} cursor-pointer`}>
              <option value="" disabled>Choose a template</option>
              {templates.map(t => <option key={t.id} value={t.id}>{t.name} ({t.type})</option>)}
            </select>
          </>
        )}
      </div>

      <div>
        {value.type === 'plan_days' ? (
          <>
            <label className={labelCls}>Lasts</label>
            <p className="text-[10px] text-slate-400 font-semibold leading-snug pt-1">Added to the plan's end date</p>
          </>
        ) : (
          <>
            <label className={labelCls}>Lasts (days)</label>
            <input type="number" min="1" max="3650" value={value.duration_days} placeholder="No end"
              onChange={e => set({ duration_days: e.target.value })} className={inputCls} />
          </>
        )}
      </div>
    </div>
  );
}

// Rewards list used in the coupon form
export function RewardsEditor({ rewards, onChange, templates, allowPlanDays }) {
  const update = (i, r) => onChange(rewards.map((x, j) => (j === i ? r : x)));
  const remove = (i) => onChange(rewards.filter((_, j) => j !== i));

  return (
    <div className="space-y-2.5">
      {rewards.map((r, i) => (
        <div key={i} className="relative border border-slate-200 bg-slate-50 rounded-2xl p-3 pr-9">
          <RewardFields value={r} onChange={v => update(i, v)} templates={templates} allowPlanDays={allowPlanDays} />
          <button type="button" onClick={() => remove(i)} title="Remove reward"
            className="absolute top-2.5 right-2.5 p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-50 cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      {rewards.length < 10 && (
        <button type="button" onClick={() => onChange([...rewards, emptyReward()])}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-dashed border-slate-300 text-[11px] font-bold text-slate-600 hover:border-brand-blue hover:text-brand-blue cursor-pointer">
          <Plus className="w-3.5 h-3.5" /> Add reward
        </button>
      )}
    </div>
  );
}

const STATE_STYLE = {
  active: 'bg-emerald-50 text-emerald-700',
  applied: 'bg-sky-50 text-sky-700',
  expired: 'bg-slate-100 text-slate-500',
  'used up': 'bg-slate-100 text-slate-500',
  revoked: 'bg-rose-50 text-rose-600',
  'template deleted': 'bg-amber-50 text-amber-700',
};

const SOURCE_LABEL = { admin: 'Given by admin', coupon: 'Promo code', gift: 'Gift code' };

function getHeaders() {
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.getItem('invoicex_token')}` };
}

function formatDate(d) {
  return d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : null;
}

// Customer detail: their extras, plus a form to give a new one
export function UserExtrasPanel({ userId, templates }) {
  const [items, setItems] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [draft, setDraft] = useState(emptyReward());
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null); // { type: 'error'|'ok', text }

  const [reloadKey, setReloadKey] = useState(0);
  const load = () => setReloadKey(k => k + 1);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/users/${userId}/extras`, { headers: getHeaders() })
      .then(res => (res.ok ? res.json() : []))
      .catch(() => [])
      .then(rows => { if (!cancelled) setItems(rows); });
    return () => { cancelled = true; };
  }, [userId, reloadKey]);

  const give = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch(`/api/admin/users/${userId}/extras`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ ...rewardToPayload(draft), note: note.trim() || null }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMessage({ type: 'error', text: data.error || 'Could not give this extra.' });
      } else {
        setMessage({ type: 'ok', text: 'Extra given. The customer sees it right away.' });
        setShowForm(false);
        setDraft(emptyReward());
        setNote('');
        load();
      }
    } catch {
      setMessage({ type: 'error', text: 'Network error. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (item) => {
    if (!confirm(`Remove "${describeExtra(item, { withDuration: false })}" from this customer?`)) return;
    setMessage(null);
    const res = await fetch(`/api/admin/user-extras/${item.id}`, { method: 'DELETE', headers: getHeaders() });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) setMessage({ type: 'error', text: data.error || 'Could not remove it.' });
    load();
  };

  return (
    <div className="border border-slate-200 rounded-3xl p-5 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h4 className="flex items-center gap-2 text-xs font-black text-slate-950 uppercase tracking-widest">
          <Gift className="w-4 h-4 text-brand-blue" /> Extras
        </h4>
        {!showForm && (
          <button type="button" onClick={() => { setShowForm(true); setMessage(null); }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-[11px] font-bold cursor-pointer transition-colors">
            <Plus className="w-3.5 h-3.5" /> Give extra
          </button>
        )}
      </div>

      {message && (
        <p className={`text-[11px] font-bold px-3 py-2 rounded-xl ${message.type === 'error' ? 'bg-rose-50 text-rose-600' : 'bg-emerald-50 text-emerald-700'}`}>
          {message.text}
        </p>
      )}

      {showForm && (
        <form onSubmit={give} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
          <RewardFields value={draft} onChange={setDraft} templates={templates} />
          <div>
            <label className={labelCls}>Note (only admins see this)</label>
            <input type="text" maxLength={255} value={note} onChange={e => setNote(e.target.value)}
              placeholder="e.g. Compensation for downtime" className={inputCls} />
          </div>
          {draft.type === 'plan_days' && (
            <p className="text-[10px] text-slate-500 font-semibold">Plan days only work if the customer has a paid plan running.</p>
          )}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)}
              className="px-4 py-2 border border-slate-200 hover:bg-white text-[11px] font-bold text-slate-600 rounded-full cursor-pointer">Cancel</button>
            <button type="submit" disabled={busy}
              className="px-5 py-2 bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-[11px] font-bold rounded-full cursor-pointer transition-colors">
              {busy ? 'Giving…' : 'Give to customer'}
            </button>
          </div>
        </form>
      )}

      {items === null ? (
        <p className="text-xs text-slate-400 font-semibold">Loading…</p>
      ) : items.length === 0 ? (
        <p className="text-xs text-slate-400 font-semibold italic">No extras yet.</p>
      ) : (
        <div className="divide-y divide-slate-100">
          {items.map(item => {
            const canRevoke = item.state !== 'revoked' && item.type !== 'plan_days';
            const details = [
              item.type === 'extra_downloads' ? `${item.used} of ${item.amount} used` : null,
              item.type === 'plan_days' ? null : item.expires_at ? `Until ${formatDate(item.expires_at)}` : 'No end date',
              item.coupon_code ? `${SOURCE_LABEL[item.source]} ${item.coupon_code}` : SOURCE_LABEL[item.source],
              item.granted_by_name ? `by ${item.granted_by_name}` : null,
              formatDate(item.created_at),
            ].filter(Boolean);
            return (
              <div key={item.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-slate-900">{describeExtra(item, { withDuration: false })}</span>
                    <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${STATE_STYLE[item.state] || STATE_STYLE.expired}`}>{item.state}</span>
                  </div>
                  <p className="text-[10px] text-slate-500 font-semibold mt-0.5">{details.join(' · ')}</p>
                  {item.note && <p className="text-[10px] text-slate-400 font-semibold italic mt-0.5">{item.note}</p>}
                </div>
                {canRevoke && (
                  <button type="button" onClick={() => revoke(item)} title="Remove extra"
                    className="shrink-0 p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
