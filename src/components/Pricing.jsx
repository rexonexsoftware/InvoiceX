import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Crown, Sparkles } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import { templateMinTier } from '../utils/planAccess';

// Short pitch per plan. Prices, limits and template counts come from the database,
// so changes made in Super Admin → Plans show up here automatically.
const PITCH = {
  free: 'For trying InvoiceX and occasional invoices.',
  basic: 'For freelancers sending invoices every week.',
  pro: 'For growing businesses that want premium designs.',
  enterprise: 'For teams with high volume. No download limits.',
};

const COMMON = [
  'Invoices, quotations and drafts',
  'GST: CGST/SGST/IGST, HSN/SAC, amount in words',
  'Your logo, business details and numbering',
];

function formatPrice(price) {
  const n = Number(price) || 0;
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

export default function Pricing() {
  const navigate = useNavigate();
  const { user, subscription } = useDocument();
  const [plans, setPlans] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch('/api/plans').then(r => (r.ok ? r.json() : Promise.reject())),
      fetch('/api/templates').then(r => (r.ok ? r.json() : [])).catch(() => []),
    ])
      .then(([p, t]) => {
        setPlans([...p].sort((a, b) => (a.tier ?? 0) - (b.tier ?? 0)));
        setTemplates(Array.isArray(t) ? t : []);
      })
      .catch(() => setFailed(true));
  }, []);

  const currentPlanId = subscription?.plan?.id;

  const choose = (plan) => {
    if (plan.key_name === 'free') {
      navigate(user ? '/dashboard' : '/register');
      return;
    }
    if (!user) {
      // Everyone starts on Free; they can upgrade right after signing up
      navigate('/register');
      return;
    }
    localStorage.setItem('invoicex_open_upgrade', '1');
    localStorage.setItem('invoicex_upgrade_plan', String(plan.id));
    navigate('/templates');
  };

  if (failed) return null;

  return (
    <section id="pricing" className="w-full py-24 border-t border-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-14">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-brand-blue bg-brand-blue/10 px-3 py-1 rounded-full mb-4">
            <Sparkles className="w-3.5 h-3.5" /> Simple pricing
          </span>
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            Start free. Upgrade when you grow.
          </h2>
          <p className="text-base sm:text-lg text-slate-600 max-w-2xl mx-auto">
            No card needed for the Free plan. Paid plans are monthly, with no automatic renewal.
          </p>
        </div>

        {plans.length === 0 ? (
          <p className="text-center text-sm text-slate-400 font-semibold">Loading plans…</p>
        ) : (
          <div className={`grid gap-6 items-stretch sm:grid-cols-2 ${plans.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
            {plans.map(plan => {
              const tier = Number(plan.tier) || 0;
              const popular = plan.key_name === 'pro';
              const isFree = plan.key_name === 'free';
              const isCurrent = user && currentPlanId === plan.id;
              const included = templates.filter(t => templateMinTier(t) <= tier).length;
              const unlimited = Number(plan.download_limit) === -1;

              const features = [
                unlimited ? 'Unlimited downloads' : `${plan.download_limit} downloads every 30 days`,
                templates.length
                  ? (included === templates.length ? `All ${included} templates` : `${included} of ${templates.length} templates`)
                  : (tier >= 2 ? 'Premium templates' : 'Standard templates'),
                'PDF, image, Word and Excel export',
                Number(plan.storage_limit_mb) < 0
                  ? 'No storage limit'
                  : `${Number(plan.storage_limit_mb) >= 1024 ? `${Number(plan.storage_limit_mb) / 1024} GB` : `${plan.storage_limit_mb} MB`} storage (thousands of invoices)`,
                ...COMMON,
              ];

              return (
                <div key={plan.id}
                  className={`relative flex flex-col rounded-3xl p-6 border transition-shadow ${popular
                    ? 'bg-slate-950 text-white border-slate-950 shadow-xl lg:-translate-y-2'
                    : 'bg-white border-slate-200 shadow-sm hover:shadow-md'}`}>
                  {popular && (
                    <span className="absolute -top-3 left-6 inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider bg-gradient-to-r from-amber-500 to-yellow-400 text-white px-3 py-1 rounded-full shadow">
                      <Crown className="w-3 h-3" /> Most popular
                    </span>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={`text-base font-extrabold ${popular ? 'text-white' : 'text-slate-950'}`}>{plan.name.replace(/\s*plan$/i, '')}</h3>
                    {isCurrent && (
                      <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${popular ? 'bg-white/15 text-white' : 'bg-emerald-50 text-emerald-700'}`}>Your plan</span>
                    )}
                  </div>
                  <p className={`text-xs font-semibold mt-1.5 min-h-[32px] ${popular ? 'text-slate-300' : 'text-slate-500'}`}>{PITCH[plan.key_name] || ''}</p>

                  <div className="mt-5 flex items-end gap-1">
                    <span className={`text-4xl font-black tracking-tight ${popular ? 'text-white' : 'text-slate-950'}`}>₹{formatPrice(plan.price)}</span>
                    <span className={`text-xs font-semibold mb-1.5 ${popular ? 'text-slate-400' : 'text-slate-500'}`}>{isFree ? 'forever' : '/ month'}</span>
                  </div>

                  <button
                    type="button"
                    onClick={() => choose(plan)}
                    className={`mt-6 w-full py-3 rounded-xl text-xs font-bold cursor-pointer transition-colors ${popular
                      ? 'bg-white text-slate-950 hover:bg-slate-100'
                      : isFree
                        ? 'bg-slate-100 text-slate-900 hover:bg-slate-200'
                        : 'bg-slate-950 text-white hover:bg-brand-blue'}`}
                  >
                    {isFree
                      ? (user ? 'Go to dashboard' : 'Start free')
                      : isCurrent ? 'Renew plan' : user ? `Choose ${plan.name.replace(/\s*plan$/i, '')}` : 'Start free, upgrade anytime'}
                  </button>

                  <ul className="mt-6 space-y-2.5 flex-1">
                    {features.map(f => (
                      <li key={f} className={`flex items-start gap-2 text-xs font-semibold ${popular ? 'text-slate-200' : 'text-slate-600'}`}>
                        <Check className={`w-4 h-4 shrink-0 ${popular ? 'text-brand-cyan' : 'text-emerald-500'}`} />
                        <span>{f}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>
        )}

        <p className="text-center text-[11px] text-slate-400 font-semibold mt-8">
          Prices in INR. Payments are processed securely by Razorpay.
        </p>
      </div>
    </section>
  );
}
