import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, Download, Loader2 } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import { listRequest } from '../utils/savedLists';
import { convertNumberToWords } from '../utils/templateData';
import { downloadAsPDF } from '../utils/exportUtils';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

// GST invoice (or bill of supply) for one of the customer's InvoiceX subscription payments
export default function BillingInvoicePage() {
  const { paymentId } = useParams();
  const navigate = useNavigate();
  const { user } = useDocument();
  const [state, setState] = useState({ loading: true });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) { navigate('/login'); return; }
    let cancelled = false;
    listRequest(`/api/account/payments/${encodeURIComponent(paymentId)}/invoice`).then(r => {
      if (!cancelled) setState(r.ok ? { data: r.data } : { error: r.error });
    });
    return () => { cancelled = true; };
  }, [paymentId, user, navigate]);

  if (state.loading) {
    return <div className="min-h-screen flex items-center justify-center text-xs font-bold text-slate-500"><Loader2 className="w-4 h-4 animate-spin mr-2" /> Loading invoice…</div>;
  }
  if (state.error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 text-center p-6">
        <p className="text-sm font-black text-slate-900">{state.error}</p>
        <Link to="/account?tab=billing" className="text-xs font-bold text-brand-blue hover:underline">Back to billing history</Link>
      </div>
    );
  }

  const { invoice: inv, paymentStatus } = state.data;
  const taxInvoice = inv.kind === 'tax_invoice';
  const intra = inv.igst === 0 && (inv.cgst > 0 || inv.sgst > 0);
  const halfRate = inv.gstRate / 2;
  const period = inv.billingPeriod === 'yearly' ? 'Yearly' : 'Monthly';
  const description = `InvoiceX ${inv.planName}, ${period.toLowerCase()} subscription`;
  const span = inv.periodStart && inv.periodEnd ? `${day(inv.periodStart)} to ${day(inv.periodEnd)}` : '';

  const handleDownload = async () => {
    setBusy(true);
    try {
      await downloadAsPDF(document.getElementById('billing-invoice-printable'), `${inv.number.replace(/\//g, '-')}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="w-full min-h-screen bg-slate-100 print:bg-white">
      <header className="bg-white border-b border-slate-200 print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <Link to="/account?tab=billing" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-950">
            <ArrowLeft className="w-3.5 h-3.5" /> Billing history
          </Link>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-xl cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button type="button" onClick={handleDownload} disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-950 hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold rounded-xl cursor-pointer">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Download PDF
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 sm:p-8 print:p-0 overflow-x-auto">
        <div id="billing-invoice-printable" className="doc-light bg-white min-w-[720px] p-10 text-left text-[12px] text-slate-800 shadow-sm print:shadow-none">
          <div className="flex justify-between items-start gap-6 border-b-2 border-slate-900 pb-5">
            <div>
              <img src="/logo-full.png" alt="InvoiceX" className="h-10 w-auto mb-3" />
              <p className="font-black text-slate-950 text-sm">{inv.seller.name}</p>
              {inv.seller.address && <p className="text-slate-600 whitespace-pre-line">{inv.seller.address}</p>}
              {inv.seller.gstin && <p className="mt-1"><b>GSTIN:</b> {inv.seller.gstin}</p>}
              {inv.seller.state && <p><b>State:</b> {inv.seller.state}</p>}
              {inv.seller.email && <p className="text-slate-600">{inv.seller.email}{inv.seller.phone ? ` · ${inv.seller.phone}` : ''}</p>}
            </div>
            <div className="text-right">
              <p className="text-xl font-black tracking-tight text-slate-950 uppercase">{taxInvoice ? 'Tax Invoice' : 'Bill of Supply'}</p>
              <p className="text-[10px] text-slate-500 font-semibold">Original for recipient</p>
              <table className="mt-3 ml-auto text-right">
                <tbody>
                  <tr><td className="pr-3 text-slate-500">Invoice no.</td><td className="font-bold text-slate-950">{inv.number}</td></tr>
                  <tr><td className="pr-3 text-slate-500">Date</td><td className="font-bold text-slate-950">{day(inv.issuedAt)}</td></tr>
                  {taxInvoice && <tr><td className="pr-3 text-slate-500">Place of supply</td><td className="font-bold text-slate-950">{inv.buyer.state || inv.seller.state || '-'}</td></tr>}
                </tbody>
              </table>
            </div>
          </div>

          <div className="py-5 border-b border-slate-200">
            <p className="text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1">Billed to</p>
            <p className="font-black text-slate-950 text-sm">{inv.buyer.name || inv.buyer.contact}</p>
            {inv.buyer.contact && inv.buyer.contact !== inv.buyer.name && <p>{inv.buyer.contact}</p>}
            {inv.buyer.address && <p className="text-slate-600 whitespace-pre-line">{inv.buyer.address}</p>}
            {inv.buyer.email && <p className="text-slate-600">{inv.buyer.email}</p>}
            {inv.buyer.gstin && <p className="mt-1"><b>GSTIN:</b> {inv.buyer.gstin}</p>}
            {inv.buyer.state && <p><b>State:</b> {inv.buyer.state}</p>}
          </div>

          <table className="w-full mt-5 border border-slate-300">
            <thead className="bg-slate-100 text-[10px] uppercase tracking-wider text-slate-600">
              <tr>
                <th className="text-left p-2.5 border-b border-slate-300">#</th>
                <th className="text-left p-2.5 border-b border-slate-300">Description</th>
                <th className="text-left p-2.5 border-b border-slate-300">SAC</th>
                <th className="text-right p-2.5 border-b border-slate-300">{taxInvoice ? 'Taxable value' : 'Amount'}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="p-2.5 align-top">1</td>
                <td className="p-2.5">
                  <p className="font-bold text-slate-950">{description}</p>
                  {span && <p className="text-slate-500">Service period: {span}</p>}
                </td>
                <td className="p-2.5 align-top">{inv.sac}</td>
                <td className="p-2.5 text-right align-top font-bold">{inr(inv.taxableValue)}</td>
              </tr>
            </tbody>
          </table>

          <div className="flex justify-end mt-4">
            <table className="w-72">
              <tbody>
                <tr><td className="py-1 text-slate-500">{taxInvoice ? 'Taxable value' : 'Amount'}</td><td className="py-1 text-right font-semibold">{inr(inv.taxableValue)}</td></tr>
                {taxInvoice && intra && <>
                  <tr><td className="py-1 text-slate-500">CGST @ {halfRate}%</td><td className="py-1 text-right font-semibold">{inr(inv.cgst)}</td></tr>
                  <tr><td className="py-1 text-slate-500">SGST @ {halfRate}%</td><td className="py-1 text-right font-semibold">{inr(inv.sgst)}</td></tr>
                </>}
                {taxInvoice && !intra && <tr><td className="py-1 text-slate-500">IGST @ {inv.gstRate}%</td><td className="py-1 text-right font-semibold">{inr(inv.igst)}</td></tr>}
                <tr className="border-t-2 border-slate-900"><td className="pt-2 font-black text-slate-950">Total</td><td className="pt-2 text-right font-black text-slate-950 text-sm">{inr(inv.total)}</td></tr>
              </tbody>
            </table>
          </div>

          <p className="mt-4"><b>Amount in words:</b> {convertNumberToWords(inv.total)}</p>
          <p className="mt-1 text-slate-600">
            Paid online through Razorpay · Payment ID {inv.transactionId}
            {paymentStatus === 'refunded' && <b className="text-amber-700"> · This payment has been refunded</b>}
          </p>
          {taxInvoice
            ? <p className="mt-1 text-slate-600">Tax payable on reverse charge: No</p>
            : <p className="mt-1 text-slate-600">GST is not charged: the supplier is not registered under GST.</p>}

          <p className="mt-10 pt-4 border-t border-slate-200 text-[10px] text-slate-400">This is a computer-generated invoice and does not need a signature.</p>
        </div>
      </main>
    </div>
  );
}
