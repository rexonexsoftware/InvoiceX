import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft, Crown, Download, FileText, Layout, FolderSync, User, Lock, Building, Receipt,
  CheckCircle2, AlertTriangle, Upload, Trash2, Hash, Gift, Sparkles, RefreshCw, ShieldCheck, Database,
} from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import { describeExtra } from '../utils/planAccess';
import VerifyEmailBanner from '../components/VerifyEmailBanner';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import SecurityTab from '../components/SecurityTab';
import DataTab from '../components/DataTab';

const TABS = [
  { id: 'overview', name: 'Plan & usage', icon: Crown },
  { id: 'profile', name: 'Profile & password', icon: User },
  { id: 'business', name: 'Business & defaults', icon: Building },
  { id: 'security', name: 'Security', icon: ShieldCheck },
  { id: 'billing', name: 'Billing history', icon: Receipt },
  { id: 'data', name: 'Your data', icon: Database },
];

const PAYMENT_TERMS = [
  ['due-on-receipt', 'Due on receipt'],
  ['net-15', 'Net 15 days'],
  ['net-30', 'Net 30 days'],
  ['net-45', 'Net 45 days'],
  ['net-60', 'Net 60 days'],
];
const CURRENCIES = ['₹', '$', '€', '£', 'AED', 'SGD'];
const MAX_LOGO_BYTES = 500 * 1024;

const authHeaders = () => ({ 'Authorization': `Bearer ${localStorage.getItem('invoicex_token')}` });
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');
const fmtMoney = (n, cur = 'INR') => `${cur === 'INR' ? '₹' : cur + ' '}${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmtSize = (b) => {
  const n = Number(b) || 0;
  if (n < 1024 * 1024) return `${Math.max(n / 1024, n ? 0.1 : 0).toFixed(1)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 2 : 1)} MB`;
  return `${(n / 1024 ** 3).toFixed(1)} GB`;
};
const STORAGE_PARTS = [['documents', 'Documents'], ['drafts', 'Drafts'], ['branding', 'Logo'], ['customers', 'Customers'], ['products', 'Products'], ['payments', 'Payment records']];
const numberPreview = (prefix, n) => `${prefix || ''}${String(n || 1).padStart(4, '0')}`;

// ---------- Small UI pieces ----------
const inputCls = 'w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-brand-blue';
const labelCls = 'block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5';

function Card({ title, subtitle, children, action }) {
  return (
    <section className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
      {(title || action) && (
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h3 className="text-sm font-extrabold text-slate-950">{title}</h3>
            {subtitle && <p className="text-[11px] text-slate-500 font-semibold mt-1">{subtitle}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

function Notice({ kind, children }) {
  if (!children) return null;
  const ok = kind === 'ok';
  return (
    <div className={`flex items-start gap-2 text-xs font-semibold rounded-xl px-3.5 py-2.5 border ${ok ? 'bg-emerald-50 text-emerald-700 border-emerald-100' : 'bg-rose-50 text-rose-700 border-rose-100'}`}>
      {ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
      <span>{children}</span>
    </div>
  );
}

function Field({ label, children, hint }) {
  return (
    <div>
      <label className={labelCls}>{label}</label>
      {children}
      {hint && <p className="text-[10px] text-slate-400 font-semibold mt-1">{hint}</p>}
    </div>
  );
}

function Stat({ icon: Icon, label, value, sub, tone = 'blue' }) {
  const tones = {
    blue: 'bg-blue-50 text-blue-600', violet: 'bg-violet-50 text-violet-600',
    amber: 'bg-amber-50 text-amber-600', emerald: 'bg-emerald-50 text-emerald-600',
  };
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-sm">
      <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${tones[tone]}`}>
        <Icon className="w-4.5 h-4.5" />
      </div>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-xl font-extrabold text-slate-950 mt-0.5">{value}</p>
      {sub && <p className="text-[11px] text-slate-500 font-semibold mt-0.5">{sub}</p>}
    </div>
  );
}

// ---------- Extras (given by the admin or a code) + gift-code redemption ----------
function ExtrasCard({ extras, onRedeemed }) {
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const redeem = async (e) => {
    e.preventDefault();
    if (!code.trim()) return;
    setBusy(true); setMsg(null);
    try {
      const res = await fetch('/api/account/redeem-code', {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not redeem this code.');
      setCode('');
      setMsg({ kind: 'ok', text: `Redeemed: ${(data.rewards || []).map(r => describeExtra(r)).join(', ')}` });
      onRedeemed();
    } catch (err) {
      setMsg({ kind: 'error', text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Your extras" subtitle="Bonuses on top of your plan, from InvoiceX or a promo code.">
      {extras.length === 0 ? (
        <p className="text-xs text-slate-500 font-semibold">No extras right now.</p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {extras.map(x => (
            <li key={x.id} className="py-2.5 flex items-center justify-between gap-4">
              <span className="flex items-center gap-2 text-xs font-bold text-slate-900">
                <Gift className="w-4 h-4 text-violet-500 shrink-0" />
                {x.type === 'extra_downloads'
                  ? `${Math.max(0, x.amount - x.used)} of ${x.amount} extra downloads left`
                  : describeExtra(x, { withDuration: false })}
              </span>
              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap">
                {x.expires_at ? `until ${fmtDate(x.expires_at)}` : 'no end date'}
              </span>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={redeem} className="mt-5 pt-5 border-t border-slate-100">
        <label className={labelCls}>Have a gift code?</label>
        <div className="flex gap-2 max-w-md">
          <input className={`${inputCls} uppercase`} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. WELCOME50" />
          <button type="submit" disabled={busy || !code.trim()}
            className="px-4 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-40 text-white text-xs font-bold cursor-pointer whitespace-nowrap">
            {busy ? 'Checking…' : 'Redeem'}
          </button>
        </div>
        <p className="text-[10px] text-slate-400 font-semibold mt-1.5">Discount codes for plans are entered in the upgrade window instead.</p>
        {msg && <div className="mt-3"><Notice kind={msg.kind}>{msg.text}</Notice></div>}
      </form>
    </Card>
  );
}

// ---------- Plan & usage ----------
// Free Pro trial offer (once per account, from the Free plan)
function TrialCard({ trial, onStarted }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const start = async () => {
    setBusy(true); setMsg(null);
    try {
      const r = await fetch('/api/subscriptions/start-trial', { method: 'POST', headers: authHeaders() });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Could not start the trial.');
      onStarted();
    } catch (err) {
      setMsg(err.message);
      setBusy(false);
    }
  };
  return (
    <div className="rounded-3xl border border-violet-200 bg-gradient-to-r from-violet-50 to-sky-50 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-white border border-violet-100 flex items-center justify-center shrink-0">
          <Sparkles className="w-5 h-5 text-violet-600" />
        </div>
        <div>
          <p className="text-sm font-extrabold text-slate-950">Try the {trial.plan_name} free for {trial.days} days</p>
          <p className="text-xs text-slate-600 font-semibold mt-1">Premium templates and the higher download limit. No card needed, nothing is charged. You go back to Free when it ends.</p>
          {msg && <p className="text-xs text-rose-600 font-bold mt-2">{msg}</p>}
        </div>
      </div>
      <button onClick={start} disabled={busy}
        className="px-5 py-3 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer whitespace-nowrap">
        {busy ? 'Starting…' : 'Start free trial'}
      </button>
    </div>
  );
}

function OverviewTab({ account, onUpgrade, onRedeemed, onPlanChanged }) {
  const { plan, usage, templates } = account;
  const [renewMsg, setRenewMsg] = useState(null);
  const [renewBusy, setRenewBusy] = useState(false);
  const periodLabel = plan.billing_period === 'yearly' ? 'yearly' : 'monthly';
  const turnOffAutoRenew = async () => {
    if (!window.confirm(`Turn off auto-renew? Your plan stays active until ${fmtDate(plan.ends_at)} and is not charged again.`)) return;
    setRenewBusy(true); setRenewMsg(null);
    try {
      const r = await fetch('/api/subscriptions/cancel-auto-renew', { method: 'POST', headers: authHeaders() });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data.error || 'Could not turn off auto-renew.');
      setRenewMsg({ kind: 'ok', text: data.message });
      onPlanChanged();
    } catch (err) {
      setRenewMsg({ kind: 'error', text: err.message });
    } finally {
      setRenewBusy(false);
    }
  };
  const unlimited = plan.download_limit === -1;
  const pct = unlimited ? 0 : Math.min(100, (usage.downloads_30d / Math.max(1, plan.download_limit)) * 100);
  const nearLimit = !unlimited && pct >= 80;
  const isFree = plan.key_name === 'free';

  return (
    <div className="space-y-6">
      {plan.expired_plan && (
        <Notice kind="error">Your {plan.expired_plan} ended, so your account is back on the {plan.name}. Renew to get your features back.</Notice>
      )}
      {account.trial?.available && <TrialCard trial={account.trial} onStarted={onPlanChanged} />}
      {renewMsg && <Notice kind={renewMsg.kind}>{renewMsg.text}</Notice>}

      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
        <div className="absolute top-[-20%] right-[-5%] w-56 h-56 bg-brand-cyan/20 rounded-full blur-3xl pointer-events-none" />
        <div className="relative flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Current plan</p>
            <h2 className="text-2xl font-extrabold mt-1 flex items-center gap-2 flex-wrap">
              {!isFree && <Crown className="w-5 h-5 text-amber-400" />} {plan.name}
              {plan.is_trial && <span className="text-[10px] font-bold uppercase tracking-wider bg-violet-400/20 text-violet-200 px-2 py-0.5 rounded-full">Free trial</span>}
              {!isFree && !plan.is_trial && plan.ends_at && <span className="text-[10px] font-bold uppercase tracking-wider bg-white/10 text-slate-200 px-2 py-0.5 rounded-full">{periodLabel}</span>}
            </h2>
            <p className="text-xs text-slate-300 font-semibold mt-2">
              {isFree
                ? 'Free forever. Upgrade for more downloads and premium templates.'
                : !plan.ends_at
                  ? 'No end date (assigned by the administrator).'
                  : plan.is_trial
                    ? <>Trial ends on <b className="text-white">{fmtDate(plan.ends_at)}</b> · {plan.days_left} day{plan.days_left === 1 ? '' : 's'} left</>
                    : plan.auto_renew
                      ? <>Renews automatically on <b className="text-white">{fmtDate(plan.ends_at)}</b></>
                      : <>Valid until <b className="text-white">{fmtDate(plan.ends_at)}</b> · {plan.days_left} day{plan.days_left === 1 ? '' : 's'} left</>}
            </p>
            {!isFree && plan.ends_at && (
              <p className="text-[11px] text-slate-400 font-semibold mt-1 flex items-center gap-1.5 flex-wrap">
                {plan.is_trial
                  ? 'Nothing is charged. Choose a plan before the trial ends to keep these features.'
                  : plan.auto_renew
                    ? <><RefreshCw className="w-3 h-3" /> Auto-renew is on ({periodLabel}), charged through Razorpay.
                        <button onClick={turnOffAutoRenew} disabled={renewBusy}
                          className="underline underline-offset-2 text-slate-200 hover:text-white cursor-pointer disabled:opacity-60">
                          {renewBusy ? 'Turning off…' : 'Turn off auto-renew'}
                        </button></>
                    : 'Auto-renew is off. Renew before the end date to keep your plan, or turn on auto-renew when you renew.'}
              </p>
            )}
          </div>
          <button
            onClick={onUpgrade}
            className="px-5 py-3 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold shadow cursor-pointer whitespace-nowrap"
          >
            {isFree || plan.is_trial ? 'Upgrade plan' : 'Renew or change plan'}
          </button>
        </div>

        <div className="relative mt-8">
          <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
            <span>Downloads in the last 30 days</span>
            <span className="text-white font-bold">
              {unlimited ? `${usage.downloads_30d} used · Unlimited` : `${usage.downloads_30d} of ${plan.download_limit} used · ${usage.downloads_remaining} left`}
            </span>
          </div>
          {!unlimited && (
            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
              <div className={`h-full rounded-full ${nearLimit ? 'bg-amber-400' : 'bg-brand-cyan'}`} style={{ width: `${pct}%` }} />
            </div>
          )}
          {usage.extra_downloads_remaining > 0 && (
            <p className="text-[11px] text-brand-cyan font-semibold mt-2">
              + {usage.extra_downloads_remaining} extra download{usage.extra_downloads_remaining === 1 ? '' : 's'} available. Used automatically once your plan's limit is reached.
            </p>
          )}
          {nearLimit && !usage.extra_downloads_remaining && (
            <p className="text-[11px] text-amber-300 font-semibold mt-2">
              You're close to your download limit. Older downloads stop counting after 30 days, or you can upgrade.
            </p>
          )}
        </div>

        {usage.storage_used !== undefined && (() => {
          const limit = usage.storage_limit;
          const spct = limit ? Math.min(100, (usage.storage_used / Math.max(1, limit)) * 100) : 0;
          const parts = STORAGE_PARTS.filter(([k]) => (usage.storage_parts?.[k] || 0) > 0);
          return (
            <div className="relative mt-6">
              <div className="flex justify-between text-xs font-semibold text-slate-300 mb-2">
                <span>Storage</span>
                <span className="text-white font-bold">
                  {limit === null ? `${fmtSize(usage.storage_used)} used · No limit` : `${fmtSize(usage.storage_used)} of ${fmtSize(limit)} used`}
                </span>
              </div>
              {limit !== null && (
                <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                  <div className={`h-full rounded-full ${spct >= 90 ? 'bg-rose-400' : spct >= 75 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${Math.max(spct, usage.storage_used ? 1 : 0)}%` }} />
                </div>
              )}
              {parts.length > 0 && (
                <p className="text-[11px] text-slate-400 font-semibold mt-2">
                  {parts.map(([k, label]) => `${label} ${fmtSize(usage.storage_parts[k])}`).join(' · ')}
                </p>
              )}
              {limit !== null && spct >= 90 && (
                <p className="text-[11px] text-rose-300 font-semibold mt-1">
                  {spct >= 100 ? 'Storage is full: new documents and drafts cannot be saved.' : 'Storage is almost full.'} Delete drafts or documents you no longer need, or upgrade for more space.
                </p>
              )}
            </div>
          );
        })()}
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat icon={FileText} label="Invoices" value={usage.invoices} sub="saved" tone="blue" />
        <Stat icon={FileText} label="Quotations" value={usage.quotations} sub="saved" tone="violet" />
        <Stat icon={FolderSync} label="Drafts" value={usage.drafts} sub="in progress" tone="amber" />
        <Stat icon={Layout} label="Templates" value={`${templates.included} / ${templates.total}`} sub="included in your plan" tone="emerald" />
      </div>

      <ExtrasCard extras={account.extras || []} onRedeemed={onRedeemed} />

      <Card title="What your plan includes">
        <ul className="grid sm:grid-cols-2 gap-3 text-xs font-semibold text-slate-700">
          <li className="flex items-center gap-2"><Download className="w-4 h-4 text-slate-400" />
            {unlimited ? 'Unlimited downloads' : `${plan.download_limit} downloads every 30 days`} (PDF, image, Word, Excel)</li>
          <li className="flex items-center gap-2"><Layout className="w-4 h-4 text-slate-400" />
            {templates.included} of {templates.total} templates</li>
          <li className="flex items-center gap-2"><FileText className="w-4 h-4 text-slate-400" />Invoices, quotations and drafts (up to your storage)</li>
          <li className="flex items-center gap-2"><Building className="w-4 h-4 text-slate-400" />Your saved business details on every document</li>
          {usage.storage_limit !== undefined && (
            <li className="flex items-center gap-2"><FolderSync className="w-4 h-4 text-slate-400" />
              {usage.storage_limit === null ? 'No storage limit' : `${fmtSize(usage.storage_limit)} of storage for documents, drafts and your logo`}</li>
          )}
        </ul>
        <div className="mt-5 flex gap-3">
          <Link to="/templates" className="text-xs font-bold text-slate-700 hover:text-slate-950 underline underline-offset-2">Browse templates</Link>
          <Link to="/dashboard" className="text-xs font-bold text-slate-700 hover:text-slate-950 underline underline-offset-2">Your documents</Link>
        </div>
      </Card>
    </div>
  );
}

// ---------- Profile & password ----------
// Product news / announcement emails (account emails such as receipts always arrive)
function EmailPrefs({ initial }) {
  const [on, setOn] = useState(initial);
  const [saving, setSaving] = useState(false);
  const toggle = async () => {
    setSaving(true);
    try {
      const r = await fetch('/api/account/email-preferences', {
        method: 'PUT',
        headers: { Authorization: `Bearer ${localStorage.getItem('invoicex_token')}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ announcements: !on }),
      });
      if (r.ok) setOn(!on);
    } finally {
      setSaving(false);
    }
  };
  return (
    <label className="mt-5 pt-5 border-t border-slate-100 flex items-start gap-3 cursor-pointer">
      <input type="checkbox" checked={on} onChange={toggle} disabled={saving} className="mt-0.5 w-4 h-4 accent-brand-blue cursor-pointer" />
      <span>
        <span className="block text-xs font-bold text-slate-800">Email me product news and announcements</span>
        <span className="block text-[11px] font-semibold text-slate-500 mt-0.5">A few emails a year about new features. Receipts, security and plan emails always arrive.</span>
      </span>
    </label>
  );
}

function ProfileTab({ account, onNameSaved, onPasswordSet }) {
  const [name, setName] = useState(account.user.name);
  const [nameMsg, setNameMsg] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwMsg, setPwMsg] = useState(null);
  const [savingPw, setSavingPw] = useState(false);
  const hasPassword = account.user.password_set;

  const saveName = async (e) => {
    e.preventDefault();
    setSavingName(true); setNameMsg(null);
    try {
      const res = await fetch('/api/account', {
        method: 'PUT', headers: { ...authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save.');
      onNameSaved(data.user.name);
      setNameMsg({ kind: 'ok', text: 'Name updated.' });
    } catch (err) {
      setNameMsg({ kind: 'error', text: err.message });
    } finally {
      setSavingName(false);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setPwMsg(null);
    if (pw.next.length < 8) return setPwMsg({ kind: 'error', text: 'The new password must be at least 8 characters.' });
    if (pw.next !== pw.confirm) return setPwMsg({ kind: 'error', text: "The new passwords don't match." });
    setSavingPw(true);
    try {
      const res = await fetch('/api/account/password', {
        method: 'POST', headers: { ...authHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword: pw.current, newPassword: pw.next }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not change the password.');
      // Other devices are signed out; keep this one signed in with the fresh session
      if (data.token) localStorage.setItem('invoicex_token', data.token);
      setPw({ current: '', next: '', confirm: '' });
      setPwMsg({ kind: 'ok', text: hasPassword ? 'Password changed. Other devices have been signed out.' : 'Password set. You can now also log in with your email and password.' });
      onPasswordSet();
    } catch (err) {
      setPwMsg({ kind: 'error', text: err.message });
    } finally {
      setSavingPw(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6 items-start">
      <Card title="Your profile" subtitle="Your name appears in the app and on emails from InvoiceX.">
        <form onSubmit={saveName} className="space-y-4">
          <Field label="Full name">
            <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required />
          </Field>
          <Field label="Email" hint="Your login email can't be changed here. Contact support if you need to change it.">
            <input className={`${inputCls} bg-slate-50 text-slate-500`} value={account.user.email} disabled />
          </Field>
          <Field label="Member since">
            <input className={`${inputCls} bg-slate-50 text-slate-500`} value={fmtDate(account.user.created_at)} disabled />
          </Field>
          {nameMsg && <Notice kind={nameMsg.kind}>{nameMsg.text}</Notice>}
          <button type="submit" disabled={savingName || name.trim() === account.user.name}
            className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-40 text-white text-xs font-bold cursor-pointer">
            {savingName ? 'Saving…' : 'Save name'}
          </button>
        </form>
        <EmailPrefs initial={account.user.announcements !== false} />
      </Card>

      <Card title={hasPassword ? 'Change password' : 'Set a password'}
        subtitle={hasPassword ? 'Use at least 8 characters.' : 'You signed up with Google. Set a password if you also want to log in with your email.'}>
        <form onSubmit={savePassword} className="space-y-4">
          {hasPassword && (
            <Field label="Current password">
              <input type="password" autoComplete="current-password" className={inputCls} value={pw.current}
                onChange={(e) => setPw({ ...pw, current: e.target.value })} required />
            </Field>
          )}
          <Field label="New password">
            <input type="password" autoComplete="new-password" className={inputCls} value={pw.next}
              onChange={(e) => setPw({ ...pw, next: e.target.value })} required minLength={8} />
          </Field>
          <Field label="Confirm new password">
            <input type="password" autoComplete="new-password" className={inputCls} value={pw.confirm}
              onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required minLength={8} />
          </Field>
          {pwMsg && <Notice kind={pwMsg.kind}>{pwMsg.text}</Notice>}
          <button type="submit" disabled={savingPw}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-40 text-white text-xs font-bold cursor-pointer">
            <Lock className="w-3.5 h-3.5" /> {savingPw ? 'Saving…' : hasPassword ? 'Change password' : 'Set password'}
          </button>
        </form>
      </Card>
    </div>
  );
}

// ---------- Business details, document defaults, numbering ----------
function BusinessTab({ profile, onSave }) {
  const [form, setForm] = useState(() => ({
    name: profile.name, gstNumber: profile.gstNumber, state: profile.state, address: profile.address,
    phone: profile.phone, email: profile.email, website: profile.website, bankDetails: profile.bankDetails, upiId: profile.upiId || '',
    logo: profile.logo, signature: profile.signature,
    defaults: { ...profile.defaults },
    invoicePrefix: profile.invoicePrefix, nextInvoiceNumber: profile.nextInvoiceNumber,
    quotationPrefix: profile.quotationPrefix, nextQuotationNumber: profile.nextQuotationNumber,
  }));
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  const set = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const setDefault = (key, value) => setForm(f => ({ ...f, defaults: { ...f.defaults, [key]: value } }));

  const handleLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) {
      setMsg({ kind: 'error', text: 'The logo must be a PNG, JPG, WEBP or GIF image.' });
      return;
    }
    if (file.size > MAX_LOGO_BYTES) {
      setMsg({ kind: 'error', text: 'The logo must be smaller than 500 KB.' });
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => set('logo', reader.result);
    reader.readAsDataURL(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true); setMsg(null);
    const result = await onSave({
      ...form,
      defaults: {
        ...form.defaults,
        taxPercentage: Number(form.defaults.taxPercentage) || 0,
        dueDays: Number(form.defaults.dueDays) || 0,
        validityDays: Number(form.defaults.validityDays) || 1,
      },
      nextInvoiceNumber: Number(form.nextInvoiceNumber) || 1,
      nextQuotationNumber: Number(form.nextQuotationNumber) || 1,
    });
    setSaving(false);
    setMsg(result.ok
      ? { kind: 'ok', text: 'Saved. New invoices and quotations will start with these details.' }
      : { kind: 'error', text: result.error });
  };

  const d = form.defaults;

  return (
    <form onSubmit={submit} className="space-y-6">
      <Card title="Business details" subtitle="Shown in the “From” section of every new invoice and quotation.">
        <div className="grid sm:grid-cols-[auto_1fr] gap-6 items-start">
          <div className="flex flex-col items-center gap-2">
            <div className="w-28 h-28 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden">
              {form.logo
                ? <img src={form.logo} alt="Company logo" className="max-w-full max-h-full object-contain" />
                : <span className="text-[10px] font-bold text-slate-400 uppercase">No logo</span>}
            </div>
            <label className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-700 hover:text-slate-950 cursor-pointer">
              <Upload className="w-3.5 h-3.5" /> {form.logo ? 'Change' : 'Upload'} logo
              <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleLogo} />
            </label>
            {form.logo && (
              <button type="button" onClick={() => set('logo', '')}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer">
                <Trash2 className="w-3.5 h-3.5" /> Remove
              </button>
            )}
            <p className="text-[10px] text-slate-400 font-semibold text-center">PNG / JPG, max 500 KB</p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Company name"><input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
            <Field label="GSTIN"><input className={inputCls} value={form.gstNumber} onChange={(e) => set('gstNumber', e.target.value.toUpperCase())} placeholder="e.g. 29ABCDE1234F1Z5" /></Field>
            <Field label="State" hint="Use “code-name”, e.g. 29-Karnataka. Decides CGST+SGST vs IGST.">
              <input className={inputCls} value={form.state} onChange={(e) => set('state', e.target.value)} placeholder="e.g. 29-Karnataka" />
            </Field>
            <div className="sm:col-span-3">
              <Field label="Address"><textarea rows={2} className={inputCls} value={form.address} onChange={(e) => set('address', e.target.value)} /></Field>
            </div>
            <Field label="Phone"><input className={inputCls} value={form.phone} onChange={(e) => set('phone', e.target.value)} /></Field>
            <Field label="Billing email"><input type="email" className={inputCls} value={form.email} onChange={(e) => set('email', e.target.value)} /></Field>
            <Field label="Website"><input className={inputCls} value={form.website} onChange={(e) => set('website', e.target.value)} /></Field>
            <div className="sm:col-span-2">
              <Field label="Bank details" hint="Bank name, account number, IFSC, branch.">
                <textarea rows={3} className={inputCls} value={form.bankDetails} onChange={(e) => set('bankDetails', e.target.value)} />
              </Field>
            </div>
            <Field label="UPI ID" hint="Invoices show a QR code for this UPI ID, so clients can scan and pay the balance.">
              <input className={inputCls} value={form.upiId} onChange={(e) => set('upiId', e.target.value.trim())} placeholder="e.g. yourbusiness@okhdfcbank" />
            </Field>
            <Field label="Signature name" hint="Printed in the signature area.">
              <input className={inputCls} value={form.signature} onChange={(e) => set('signature', e.target.value)} placeholder="e.g. Rahul Mehta" />
            </Field>
          </div>
        </div>
      </Card>

      <Card title="Document defaults" subtitle="Every new document starts with these values. You can still change them on each document.">
        <div className="grid sm:grid-cols-4 gap-4">
          <Field label="Currency">
            <select className={inputCls} value={d.currency} onChange={(e) => setDefault('currency', e.target.value)}>
              {CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
          <Field label="GST">
            <select className={inputCls} value={d.gstEnabled ? 'yes' : 'no'} onChange={(e) => setDefault('gstEnabled', e.target.value === 'yes')}>
              <option value="yes">GST applies</option>
              <option value="no">No GST</option>
            </select>
          </Field>
          <Field label="Default tax rate (%)">
            <input type="number" min="0" max="100" step="0.01" className={inputCls} value={d.taxPercentage} onChange={(e) => setDefault('taxPercentage', e.target.value)} />
          </Field>
          <Field label="Payment terms">
            <select className={inputCls} value={d.paymentTerms} onChange={(e) => setDefault('paymentTerms', e.target.value)}>
              {PAYMENT_TERMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Invoice due in (days)">
            <input type="number" min="0" max="365" className={inputCls} value={d.dueDays} onChange={(e) => setDefault('dueDays', e.target.value)} />
          </Field>
          <Field label="Quotation valid for (days)">
            <input type="number" min="1" max="365" className={inputCls} value={d.validityDays} onChange={(e) => setDefault('validityDays', e.target.value)} />
          </Field>
          <div className="sm:col-span-2" />
          <div className="sm:col-span-2">
            <Field label="Notes"><textarea rows={4} className={inputCls} value={d.notes} onChange={(e) => setDefault('notes', e.target.value)} placeholder="e.g. Thank you for your business!" /></Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Terms & conditions"><textarea rows={4} className={inputCls} value={d.terms} onChange={(e) => setDefault('terms', e.target.value)} placeholder="e.g. Payment due within 30 days." /></Field>
          </div>
        </div>
      </Card>

      <Card title="Numbering" subtitle="New documents get the next number automatically. It moves on once a document with that number is saved.">
        <div className="grid sm:grid-cols-2 gap-6">
          {[
            ['Invoices', 'invoicePrefix', 'nextInvoiceNumber'],
            ['Quotations', 'quotationPrefix', 'nextQuotationNumber'],
          ].map(([label, prefixKey, nextKey]) => (
            <div key={label} className="rounded-2xl border border-slate-200 p-4">
              <p className="text-xs font-extrabold text-slate-900 mb-3 flex items-center gap-1.5"><Hash className="w-3.5 h-3.5 text-slate-400" />{label}</p>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Prefix"><input className={inputCls} value={form[prefixKey]} maxLength={20} onChange={(e) => set(prefixKey, e.target.value)} /></Field>
                <Field label="Next number"><input type="number" min="1" className={inputCls} value={form[nextKey]} onChange={(e) => set(nextKey, e.target.value)} /></Field>
              </div>
              <p className="text-[11px] text-slate-500 font-semibold mt-3">
                Next {label.toLowerCase().slice(0, -1)}: <span className="font-mono font-bold text-slate-900">{numberPreview(form[prefixKey], form[nextKey])}</span>
              </p>
            </div>
          ))}
        </div>
      </Card>

      <div className="flex items-center gap-4 flex-wrap">
        <button type="submit" disabled={saving}
          className="px-6 py-3 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-40 text-white text-xs font-bold cursor-pointer shadow-sm">
          {saving ? 'Saving…' : 'Save business details & defaults'}
        </button>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>
    </form>
  );
}

// ---------- Billing history ----------
function BillingTab({ payments, onUpgrade }) {
  if (payments === null) return <p className="text-xs text-slate-500 font-semibold">Loading…</p>;
  if (payments.length === 0) {
    return (
      <Card>
        <div className="text-center py-8">
          <Receipt className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-extrabold text-slate-900">No payments yet</p>
          <p className="text-xs text-slate-500 font-semibold mt-1">When you buy or renew a plan, the payment shows up here.</p>
          <button onClick={onUpgrade} className="mt-4 px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold cursor-pointer">See plans</button>
        </div>
      </Card>
    );
  }
  const statusCls = (s) => (s === 'successful' ? 'bg-emerald-50 text-emerald-700' : s === 'refunded' ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-600');
  return (
    <Card title="Billing history" subtitle="Payments are processed securely by Razorpay. Each payment has a GST invoice you can print or download.">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <th className="py-2.5 pr-4 font-bold">Date</th>
              <th className="py-2.5 pr-4 font-bold">Plan</th>
              <th className="py-2.5 pr-4 font-bold text-right">Amount</th>
              <th className="py-2.5 pr-4 font-bold">Status</th>
              <th className="py-2.5 pr-4 font-bold">Invoice</th>
              <th className="py-2.5 font-bold">Payment ID</th>
            </tr>
          </thead>
          <tbody>
            {payments.map(p => (
              <tr key={p.id} className="border-b border-slate-100 last:border-0">
                <td className="py-3 pr-4 font-semibold text-slate-700 whitespace-nowrap">{fmtDate(p.created_at)}</td>
                <td className="py-3 pr-4 font-bold text-slate-900">
                  {p.plan_name || '—'}
                  <span className="block text-[10px] font-semibold text-slate-500 capitalize">{p.billing_period || 'monthly'}{p.auto_renewal ? ' · auto-renew' : ''}</span>
                </td>
                <td className="py-3 pr-4 font-bold text-slate-900 text-right whitespace-nowrap">{fmtMoney(p.amount, p.currency)}</td>
                <td className="py-3 pr-4"><span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${statusCls(p.status)}`}>{p.status}</span></td>
                <td className="py-3 pr-4 whitespace-nowrap">
                  <Link to={`/billing-invoice/${p.id}`} className="inline-flex items-center gap-1 font-bold text-brand-blue hover:underline">
                    <FileText className="w-3.5 h-3.5" /> {p.invoice_number || 'View'}
                  </Link>
                </td>
                <td className="py-3 font-mono text-[11px] text-slate-500">{p.transaction_id}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

// ---------- Page ----------
export default function AccountPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, setUser, profile, saveProfile, setProfile, fetchSubscriptionActive } = useDocument();
  const tab = TABS.some(t => t.id === searchParams.get('tab')) ? searchParams.get('tab') : 'overview';

  const [account, setAccount] = useState(null);
  const [payments, setPayments] = useState(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0); // bump to reload plan/usage/extras

  useEffect(() => {
    if (!user) navigate('/login');
  }, [user, navigate]);

  useEffect(() => {
    if (!user) return;
    fetch('/api/account', { headers: authHeaders() })
      .then(async r => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || 'Could not load your account.');
        setAccount(data);
      })
      .catch(err => setError(err.message));
    if (reloadKey > 0) return; // payments don't change when extras do
    fetch('/api/account/payments', { headers: authHeaders() })
      .then(r => (r.ok ? r.json() : []))
      .then(setPayments)
      .catch(() => setPayments([]));
  }, [user, reloadKey]);

  // The profile normally loads with the app; fetch it here if it hasn't yet
  const profileLoaded = !!profile;
  useEffect(() => {
    if (!user || profileLoaded) return;
    fetch('/api/profile', { headers: authHeaders() })
      .then(r => (r.ok ? r.json() : null))
      .then(p => p && setProfile(p))
      .catch(() => {});
  }, [user, profileLoaded, setProfile]);

  const openUpgrade = () => {
    localStorage.setItem('invoicex_open_upgrade', '1');
    navigate('/templates');
  };

  const handleNameSaved = (name) => {
    const updated = { ...user, name };
    setUser(updated);
    localStorage.setItem('invoicex_user', JSON.stringify(updated));
    setAccount(a => ({ ...a, user: { ...a.user, name } }));
  };

  if (!user) return null;

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col relative font-sans">
      <Navbar />
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 text-left">
        <Link to="/dashboard" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 mb-4">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Dashboard
        </Link>
        <h1 className="text-3xl font-extrabold text-slate-950 tracking-tight">My account</h1>
        <p className="text-sm text-slate-500 font-semibold mt-1">Your plan, usage, profile and the defaults used on new documents.</p>

        {account && !account.user.email_verified && account.user.role !== 'superadmin' && (
          <div className="mt-6"><VerifyEmailBanner email={account.user.email} /></div>
        )}

        <div className="mt-8 grid lg:grid-cols-[220px_1fr] gap-8 items-start">
          <nav className="flex lg:flex-col gap-1 overflow-x-auto bg-white border border-slate-200 rounded-2xl p-2 shadow-sm">
            {TABS.map(t => {
              const Icon = t.icon;
              const active = tab === t.id;
              return (
                <button key={t.id} onClick={() => setSearchParams({ tab: t.id })}
                  className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${active ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-950'}`}>
                  <Icon className="w-4 h-4" /> {t.name}
                </button>
              );
            })}
          </nav>

          <div className="min-w-0">
            {error && <Notice kind="error">{error}</Notice>}
            {!error && !account && <p className="text-xs text-slate-500 font-semibold">Loading your account…</p>}
            {account && tab === 'overview' && <OverviewTab account={account} onUpgrade={openUpgrade}
              onRedeemed={() => { setReloadKey(k => k + 1); fetchSubscriptionActive(); }}
              onPlanChanged={() => { setReloadKey(k => k + 1); fetchSubscriptionActive(); }} />}
            {account && tab === 'profile' && <ProfileTab account={account} onNameSaved={handleNameSaved}
              onPasswordSet={() => setAccount(a => ({ ...a, user: { ...a.user, password_set: true } }))} />}
            {tab === 'business' && (profile
              ? <BusinessTab profile={profile} onSave={saveProfile} />
              : <p className="text-xs text-slate-500 font-semibold">Loading your business details…</p>)}
            {tab === 'billing' && <BillingTab payments={payments} onUpgrade={openUpgrade} />}
            {tab === 'security' && <SecurityTab />}
            {account && tab === 'data' && <DataTab account={account} />}
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
