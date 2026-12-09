import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Building2, Image as ImageIcon, PartyPopper, X, FileText, Users, LifeBuoy, ArrowRight, ArrowLeft } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import { GSTIN_STATES, stateFromGstin } from '../utils/gstStates';

const MAX_LOGO_BYTES = 500 * 1024;
const GSTIN_RE = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const inputCls = 'w-full text-sm sm:text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl bg-white focus:outline-none focus:border-brand-blue';
const STEPS = [
  { title: 'Your business', icon: Building2 },
  { title: 'Logo & payments', icon: ImageIcon },
  { title: 'All set', icon: PartyPopper },
];

function Field({ label, hint, children }) {
  return (
    <label className="block">
      <span className="block text-[11px] font-bold text-slate-700 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[10px] font-semibold text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}

const markDone = () => fetch('/api/account/onboarding-done', {
  method: 'POST', headers: { Authorization: `Bearer ${localStorage.getItem('invoicex_token')}` },
}).catch(() => {});

// First login: three short steps so the first invoice already carries the right business details
export default function SetupWizard({ name, onClose }) {
  const navigate = useNavigate();
  const { profile, saveProfile } = useDocument();
  const [step, setStep] = useState(0);
  const [form, setForm] = useState(() => ({
    name: profile?.name || '', gstNumber: profile?.gstNumber || '', state: profile?.state || '',
    phone: profile?.phone || '', email: profile?.email || '', address: profile?.address || '',
    logo: profile?.logo || '', upiId: profile?.upiId || '', bankDetails: profile?.bankDetails || '',
  }));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const set = (k) => (e) => setForm(f => ({ ...f, [k]: e.target.value }));

  const close = (to) => {
    markDone();
    onClose();
    if (to) navigate(to);
  };

  const setGstin = (e) => {
    const v = e.target.value.toUpperCase().replace(/\s/g, '');
    setForm(f => ({ ...f, gstNumber: v, state: GSTIN_RE.test(v) ? stateFromGstin(v) || f.state : f.state }));
  };

  const handleLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp|gif)$/.test(file.type)) return setError('The logo must be a PNG, JPG, WEBP or GIF image.');
    if (file.size > MAX_LOGO_BYTES) return setError('The logo must be smaller than 500 KB.');
    setError('');
    const reader = new FileReader();
    reader.onloadend = () => setForm(f => ({ ...f, logo: reader.result }));
    reader.readAsDataURL(file);
  };

  const next = async (e) => {
    e.preventDefault();
    setError('');
    let payload;
    if (step === 0) {
      if (!form.name.trim()) return setError('Enter your business name.');
      if (form.gstNumber && !GSTIN_RE.test(form.gstNumber)) return setError('That GSTIN does not look right. It has 15 characters, like 29ABCDE1234F1Z5. Leave it empty if you are not registered.');
      payload = { name: form.name.trim(), gstNumber: form.gstNumber, state: form.state, phone: form.phone, email: form.email, address: form.address };
    } else {
      payload = { logo: form.logo, upiId: form.upiId.trim(), bankDetails: form.bankDetails };
    }
    setSaving(true);
    const r = await saveProfile(payload);
    setSaving(false);
    if (!r.ok) return setError(r.error);
    if (step === 1) markDone();
    setStep(step + 1);
  };

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950/50 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4" role="dialog" aria-modal="true" aria-label="Set up your account">
      <div className="bg-white w-full sm:max-w-xl max-h-[95vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl shadow-2xl">
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-brand-blue">Step {step + 1} of 3</p>
            <h2 className="text-lg font-black text-slate-950 mt-1">
              {step === 0 ? `Welcome${name ? `, ${name.split(' ')[0]}` : ''}! Let's set up your invoices` : STEPS[step].title}
            </h2>
            <div className="flex gap-1.5 mt-3">
              {STEPS.map((s, i) => <span key={s.title} className={`h-1.5 w-12 rounded-full ${i <= step ? 'bg-brand-blue' : 'bg-slate-200'}`} />)}
            </div>
          </div>
          {step < 2 && (
            <button type="button" onClick={() => close()} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 cursor-pointer" aria-label="Skip setup">
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {step < 2 ? (
          <form onSubmit={next} className="px-6 py-5 space-y-4">
            {step === 0 ? (
              <>
                <p className="text-xs font-semibold text-slate-500">These go in the "From" part of every invoice and quotation. You can change them any time in Account → Business.</p>
                <Field label="Business name *">
                  <input value={form.name} onChange={set('name')} className={inputCls} placeholder="Kumar Traders" maxLength={255} autoFocus />
                </Field>
                <div className="grid sm:grid-cols-2 gap-4">
                  <Field label="GSTIN" hint="Leave empty if you're not GST-registered.">
                    <input value={form.gstNumber} onChange={setGstin} className={`${inputCls} uppercase`} placeholder="29ABCDE1234F1Z5" maxLength={15} />
                  </Field>
                  <Field label="State" hint="Decides CGST + SGST or IGST.">
                    <select value={form.state} onChange={set('state')} className={inputCls}>
                      <option value="">Select state</option>
                      {GSTIN_STATES.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </Field>
                  <Field label="Phone">
                    <input value={form.phone} onChange={set('phone')} className={inputCls} placeholder="98765 43210" maxLength={50} inputMode="tel" />
                  </Field>
                  <Field label="Business email">
                    <input value={form.email} onChange={set('email')} className={inputCls} placeholder="accounts@kumartraders.in" maxLength={255} type="email" />
                  </Field>
                </div>
                <Field label="Address">
                  <textarea value={form.address} onChange={set('address')} rows={2} className={inputCls} placeholder="Shop 4, MG Road, Bengaluru 560001" maxLength={2000} />
                </Field>
              </>
            ) : (
              <>
                <p className="text-xs font-semibold text-slate-500">All optional. Your logo goes at the top of every document; the UPI ID adds a scan-to-pay QR code to invoices.</p>
                <div className="flex items-center gap-4">
                  <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden shrink-0">
                    {form.logo ? <img src={form.logo} alt="Your logo" className="max-w-full max-h-full object-contain" /> : <ImageIcon className="w-6 h-6 text-slate-300" />}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer">
                      {form.logo ? 'Change logo' : 'Upload logo'}
                      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={handleLogo} className="hidden" />
                    </label>
                    {form.logo && <button type="button" onClick={() => setForm(f => ({ ...f, logo: '' }))} className="px-3 py-2.5 rounded-xl text-rose-600 hover:bg-rose-50 text-xs font-bold cursor-pointer">Remove</button>}
                    <p className="w-full text-[10px] font-semibold text-slate-400">PNG, JPG, WEBP or GIF, under 500 KB.</p>
                  </div>
                </div>
                <Field label="UPI ID" hint="Customers scan the QR on your invoice and pay the exact amount.">
                  <input value={form.upiId} onChange={set('upiId')} className={inputCls} placeholder="kumartraders@okhdfcbank" maxLength={100} />
                </Field>
                <Field label="Bank details" hint="Printed on invoices for bank transfers.">
                  <textarea value={form.bankDetails} onChange={set('bankDetails')} rows={3} className={inputCls} maxLength={2000}
                    placeholder={'Bank: HDFC Bank\nA/c no: 50100123456789\nIFSC: HDFC0001234'} />
                </Field>
              </>
            )}
            {error && <p className="text-xs font-bold text-rose-600">{error}</p>}
            <div className="flex items-center justify-between gap-2 pt-2">
              {step === 1
                ? <button type="button" onClick={() => setStep(0)} className="px-3 py-2.5 rounded-xl text-slate-500 hover:bg-slate-50 text-xs font-bold cursor-pointer"><ArrowLeft className="w-3.5 h-3.5 inline mr-1" />Back</button>
                : <button type="button" onClick={() => close()} className="px-3 py-2.5 rounded-xl text-slate-500 hover:bg-slate-50 text-xs font-bold cursor-pointer">Skip for now</button>}
              <button type="submit" disabled={saving} className="px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold cursor-pointer">
                {saving ? 'Saving…' : step === 0 ? 'Save and continue' : 'Save and finish'}<ArrowRight className="w-3.5 h-3.5 inline ml-1" />
              </button>
            </div>
          </form>
        ) : (
          <div className="px-6 py-5">
            <p className="text-sm font-semibold text-slate-600">Your business details are saved. What would you like to do first?</p>
            <div className="grid gap-3 mt-5">
              {[
                { icon: FileText, title: 'Create my first invoice', text: 'Pick a template, add items; GST is worked out for you.', to: '/templates' },
                { icon: Users, title: 'Add my customers', text: 'Save them once, pick them on any invoice.', to: '/customers' },
                { icon: LifeBuoy, title: 'Read the quick guide', text: 'Short answers on GST, payments, sharing and more.', to: '/help' },
              ].map(({ icon: Icon, title, text, to }) => (
                <button key={to} type="button" onClick={() => close(to)}
                  className="flex items-center gap-3 p-4 rounded-2xl border border-slate-200 hover:border-brand-blue hover:bg-blue-50/40 text-left cursor-pointer">
                  <span className="w-10 h-10 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0"><Icon className="w-5 h-5" /></span>
                  <span className="flex-1">
                    <span className="block text-sm font-bold text-slate-900">{title}</span>
                    <span className="block text-xs font-semibold text-slate-500">{text}</span>
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
            <button type="button" onClick={() => close()} className="mt-4 w-full py-2.5 rounded-xl text-slate-500 hover:bg-slate-50 text-xs font-bold cursor-pointer">Go to my dashboard</button>
          </div>
        )}
      </div>
    </div>
  );
}
