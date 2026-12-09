import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import MiniBarChart from './MiniBarChart';

const inr = (v) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const rate = (v) => (v === null || v === undefined ? '–' : `${v}%`);
const monthName = (m, long = false) => new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: long ? 'long' : 'short', year: long ? 'numeric' : '2-digit' });

function Tile({ label, value, note }) {
  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
      <p className="text-[10px] font-black uppercase tracking-wider text-slate-500">{label}</p>
      <p className="text-2xl font-black text-slate-950 mt-1 tracking-tight">{value}</p>
      {note && <p className="text-[10px] font-semibold text-slate-400 mt-1">{note}</p>}
    </div>
  );
}

// Admin → Revenue & Renewals: MRR, monthly revenue, renewal and cancellation rates
export default function AdminRevenue() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(() => fetch('/api/admin/business-metrics?months=12', { headers: { Authorization: `Bearer ${localStorage.getItem('invoicex_token')}` } })
    .then(async r => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || 'Could not load the report.');
      setError('');
      setData(d);
    })
    .catch(err => setError(err.message)), []);
  useEffect(() => { load(); }, [load]);

  if (error) return <p className="text-sm font-bold text-rose-600">{error}</p>;
  if (!data) return <p className="text-sm font-semibold text-slate-500">Loading the report…</p>;
  const { now, last30, months } = data;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <div>
          <h1 className="text-xl font-black text-slate-950 tracking-tight">Revenue & Renewals</h1>
          <p className="text-xs text-slate-500 mt-1 font-semibold">Plan revenue, paying customers, and how many renew or leave. Refunded payments are not counted as revenue.</p>
        </div>
        <button type="button" onClick={load} className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer" aria-label="Refresh">
          <RefreshCw className="w-4 h-4 text-slate-600" />
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Tile label="Monthly recurring revenue" value={inr(now.mrr)} note={`${inr(now.arr)} a year · yearly plans counted as 1/12`} />
        <Tile label="Paying customers" value={now.payingCustomers} note={`${now.autoRenewOn} on auto-renew · ${inr(now.arpu)} average a month`} />
        <Tile label="Revenue, last 30 days" value={inr(last30.revenue)} note={`${last30.newCustomers} new paying customer(s)`} />
        <Tile label="On free trial" value={now.onTrial} note={`Trials that became paid: ${rate(data.trialConversion)}`} />
        <Tile label="Renewal rate, last 30 days" value={rate(last30.renewalRate)} note={`${last30.renewals} renewed · ${last30.ended} ended without renewing`} />
        <Tile label="Cancellation rate, last 30 days" value={rate(last30.cancellationRate)} note={`${last30.ended} ended + ${last30.refunds} refunded, of paying customers 30 days ago`} />
        <Tile label="Auto-renew turned off, 30 days" value={last30.autoRenewOff} note="Plans that will end unless renewed by hand" />
        <Tile label="Free plans given by admin" value={now.complimentary} note="Not counted as paying" />
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
        <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest">Revenue by month</h3>
        <p className="text-[10px] text-slate-400 mt-0.5 mb-6 font-semibold">Successful plan payments, last 12 months (GST included).</p>
        <MiniBarChart color="#059669" format={inr}
          data={months.map(m => ({ label: monthName(m.month, true), short: monthName(m.month), value: m.revenue, tip: `${m.payments} payment(s)` }))}
          emptyText="No plan payments in the last 12 months." />
      </div>

      <div className="bg-white border border-slate-200 rounded-3xl shadow-sm overflow-hidden">
        <div className="p-6 pb-3">
          <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest">Month by month</h3>
          <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">
            Renewal rate = plans renewed ÷ plans that came up for renewal. Cancellation rate = paying customers lost (plan ended or refunded) ÷ paying customers at the start of the month.
            History starts from 8 Dec 2026, when this report was added.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-black">
              <tr>
                {['Month', 'Revenue', 'Paying at start', 'New', 'Renewed', 'Ended', 'Refunded', 'Auto-renew off', 'Trials', 'Renewal rate', 'Cancellation rate'].map(h => (
                  <th key={h} className="px-4 py-2.5 text-left whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-semibold text-slate-700">
              {[...months].reverse().map(m => (
                <tr key={m.month}>
                  <td className="px-4 py-2.5 font-bold text-slate-900 whitespace-nowrap">{monthName(m.month, true)}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{inr(m.revenue)}{m.refunded > 0 && <span className="text-slate-400"> ({inr(m.refunded)} refunded)</span>}</td>
                  <td className="px-4 py-2.5">{m.payingAtStart}</td>
                  <td className="px-4 py-2.5">{m.newCustomers}</td>
                  <td className="px-4 py-2.5">{m.renewals}</td>
                  <td className="px-4 py-2.5">{m.ended}</td>
                  <td className="px-4 py-2.5">{m.refunds}</td>
                  <td className="px-4 py-2.5">{m.autoRenewOff}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap">{m.trialsStarted} started · {m.trialsConverted} paid</td>
                  <td className="px-4 py-2.5 font-bold">{rate(m.renewalRate)}</td>
                  <td className="px-4 py-2.5 font-bold">{rate(m.cancellationRate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {Object.keys(now.byPlan).length > 0 && (
        <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
          <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest mb-3">Paying customers by plan</h3>
          <ul className="space-y-1.5 text-xs font-semibold text-slate-700">
            {Object.entries(now.byPlan).map(([k, v]) => <li key={k} className="flex justify-between max-w-sm"><span>{k}</span><span className="font-black">{v}</span></li>)}
          </ul>
        </div>
      )}
    </div>
  );
}
