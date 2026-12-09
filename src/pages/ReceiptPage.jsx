import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer, Download, Mail, Loader2, X } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import { listRequest } from '../utils/savedLists';
import { convertNumberToWords } from '../utils/templateData';
import { downloadAsPDF, pdfBlob, blobToBase64 } from '../utils/exportUtils';

const money = (cur, n) => `${cur || '₹'}${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const nice = (iso) => (iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const inputCls = 'w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:border-brand-blue';
const labelCls = 'block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5';

function Row({ label, value, strong }) {
  return (
    <div className="flex justify-between gap-4 py-1.5">
      <span className="text-slate-500">{label}</span>
      <span className={strong ? 'font-black text-slate-950' : 'font-semibold text-slate-800'}>{value}</span>
    </div>
  );
}

function EmailReceipt({ docId, payment, doc, user, onClose }) {
  const [to, setTo] = useState(doc.client?.email || '');
  const [cc, setCc] = useState('');
  const [message, setMessage] = useState(
    `Dear ${doc.client?.name || 'customer'},\n\nThank you for your payment of ${money(doc.currency, payment.amount)} against invoice ${doc.number}. Please find the receipt attached.\n\nRegards,\n${doc.company?.name || user?.name || ''}`
  );
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  const send = async (e) => {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const blob = await pdfBlob(document.getElementById('receipt-printable'));
      const pdfBase64 = await blobToBase64(blob);
      const r = await listRequest(`/api/documents/${encodeURIComponent(docId)}/payments/${payment.id}/email`, {
        method: 'POST', body: { to, cc, message, pdfBase64 },
      });
      setResult(r.ok ? { kind: r.data.delivered ? 'ok' : 'warn', text: r.data.message } : { kind: 'error', text: r.error });
    } catch (err) {
      setResult({ kind: 'error', text: `Could not create the PDF: ${err.message || err}` });
    } finally {
      setBusy(false);
    }
  };

  const cls = { ok: 'bg-emerald-50 border-emerald-200 text-emerald-800', warn: 'bg-amber-50 border-amber-200 text-amber-800', error: 'bg-rose-50 border-rose-200 text-rose-700' };
  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 print:hidden" onMouseDown={onClose}>
      <form onSubmit={send} onMouseDown={e => e.stopPropagation()} className="bg-white rounded-3xl max-w-lg w-full shadow-2xl text-left border border-slate-200 p-6 space-y-3.5">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-black text-slate-950">Email receipt {payment.receiptNumber}</h3>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 cursor-pointer" aria-label="Close"><X className="w-4 h-4" /></button>
        </div>
        <div>
          <label className={labelCls}>To</label>
          <input value={to} onChange={e => setTo(e.target.value)} required className={inputCls} placeholder="client@example.com" />
        </div>
        <div>
          <label className={labelCls}>CC <span className="normal-case font-semibold text-slate-400">(optional)</span></label>
          <input value={cc} onChange={e => setCc(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Message</label>
          <textarea rows={6} value={message} onChange={e => setMessage(e.target.value)} maxLength={5000} className={`${inputCls} resize-y`} />
        </div>
        <p className="text-[10px] font-semibold text-slate-500">The receipt is attached as a PDF. Replies go to {user?.email || 'your email address'}.</p>
        {result && <p className={`border rounded-xl px-3.5 py-2.5 text-[11px] font-bold ${cls[result.kind]}`}>{result.text}</p>}
        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={onClose} className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer">{result?.kind === 'ok' ? 'Done' : 'Cancel'}</button>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold rounded-full cursor-pointer">
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />} {busy ? 'Sending…' : 'Send'}
          </button>
        </div>
      </form>
    </div>
  );
}

// A payment receipt the business can print, download or email to its client
export default function ReceiptPage() {
  const { docId, paymentId } = useParams();
  const navigate = useNavigate();
  const { user } = useDocument();
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [busy, setBusy] = useState(false);
  const [emailing, setEmailing] = useState(false);

  useEffect(() => { if (!user) navigate('/login'); }, [user, navigate]);

  useEffect(() => {
    let cancelled = false;
    listRequest(`/api/documents/${encodeURIComponent(docId)}/payments`).then(r => {
      if (!cancelled) setState(r.ok ? { loading: false, error: '', data: r.data } : { loading: false, error: r.error, data: null });
    });
    return () => { cancelled = true; };
  }, [docId]);

  const doc = state.data?.document;
  const payments = useMemo(() => state.data?.payments || [], [state.data]);
  const index = payments.findIndex(p => String(p.id) === String(paymentId));
  const payment = index >= 0 ? payments[index] : null;
  // Balance right after this payment (payments are in date order)
  const paidToDate = payments.slice(0, index + 1).reduce((s, p) => s + p.amount, 0);
  const balanceAfter = doc ? Math.max(0, Math.round((doc.amount - paidToDate) * 100) / 100) : 0;

  useEffect(() => {
    if (payment && doc) document.title = `${payment.receiptNumber} · ${doc.company?.name || 'Receipt'}`;
  }, [payment, doc]);

  const download = async () => {
    setBusy(true);
    try {
      await downloadAsPDF(document.getElementById('receipt-printable'), `${payment.receiptNumber}.pdf`);
    } catch (err) {
      alert(`Could not create the PDF: ${err.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) {
    return <div className="min-h-screen bg-slate-100 flex items-center justify-center"><Loader2 className="w-6 h-6 text-slate-400 animate-spin" /></div>;
  }
  if (state.error || !payment) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center">
          <h1 className="text-lg font-black text-slate-950">Receipt not found</h1>
          <p className="text-xs font-semibold text-slate-500 mt-2">{state.error || 'This payment may have been deleted.'}</p>
          <button type="button" onClick={() => navigate('/dashboard')} className="mt-5 px-5 py-2 bg-slate-950 text-white text-xs font-bold rounded-full cursor-pointer">Go to dashboard</button>
        </div>
      </div>
    );
  }

  const company = doc.company || {};
  const client = doc.client || {};
  return (
    <div className="w-full min-h-screen bg-slate-100 flex flex-col print:bg-white">
      <header className="w-full bg-white border-b border-slate-200 sticky top-0 z-40 print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <button type="button" onClick={() => navigate('/dashboard')} className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /> Dashboard
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={() => window.print()} className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-xl cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button type="button" onClick={() => setEmailing(true)} className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-xl cursor-pointer">
              <Mail className="w-3.5 h-3.5" /> Email to client
            </button>
            <button type="button" onClick={download} disabled={busy} className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-950 hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold rounded-xl cursor-pointer">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />} Download PDF
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 w-full max-w-[820px] mx-auto p-4 sm:p-8 print:p-0 overflow-x-auto">
        <div id="receipt-printable" className="doc-light bg-white shadow-xl print:shadow-none p-10 sm:p-12 text-left text-[13px] text-slate-800 min-w-[700px] font-sans">
          <div className="flex justify-between items-start gap-6 pb-6 border-b-2 border-slate-900">
            <div className="flex items-start gap-4 min-w-0">
              {company.logo && <img src={company.logo} alt="" className="h-14 w-auto max-w-[140px] object-contain" />}
              <div className="min-w-0">
                <p className="text-lg font-black text-slate-950">{company.name || 'Your business'}</p>
                {company.address && <p className="text-xs text-slate-600 whitespace-pre-line mt-1">{company.address}</p>}
                <p className="text-xs text-slate-600 mt-1">
                  {[company.phone, company.email].filter(Boolean).join(' · ')}
                </p>
                {company.gstNumber && <p className="text-xs text-slate-600 mt-0.5">GSTIN: {company.gstNumber}</p>}
              </div>
            </div>
            <div className="text-right shrink-0">
              <p className="text-2xl font-black tracking-tight text-slate-950">PAYMENT RECEIPT</p>
              <p className="text-xs font-bold text-slate-600 mt-2">Receipt no. <span className="text-slate-950">{payment.receiptNumber}</span></p>
              <p className="text-xs font-bold text-slate-600 mt-0.5">Date: <span className="text-slate-950">{nice(payment.paidOn)}</span></p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-8 py-6">
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5">Received from</p>
              <p className="font-extrabold text-slate-950">{client.name || doc.clientName || '—'}</p>
              {client.companyName && <p className="text-xs text-slate-600">{client.companyName}</p>}
              {client.address && <p className="text-xs text-slate-600 whitespace-pre-line mt-1">{client.address}</p>}
              {client.gstNumber && <p className="text-xs text-slate-600 mt-0.5">GSTIN: {client.gstNumber}</p>}
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5 text-center self-start">
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Amount received</p>
              <p className="text-3xl font-black text-emerald-700 mt-1">{money(doc.currency, payment.amount)}</p>
            </div>
          </div>

          <p className="text-xs text-slate-700 pb-5">
            <span className="font-bold">Amount in words:</span> {doc.currency === '₹' || !doc.currency ? convertNumberToWords(payment.amount) : `${doc.currency} ${payment.amount}`}
          </p>

          <div className="grid grid-cols-2 gap-8 border-t border-slate-200 pt-5 text-xs">
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Payment details</p>
              <Row label="Method" value={payment.method} />
              {payment.reference && <Row label="Reference" value={payment.reference} />}
              {payment.note && <Row label="Note" value={payment.note} />}
            </div>
            <div>
              <p className="text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1">Against invoice {doc.number}</p>
              <Row label="Invoice date" value={nice(doc.date)} />
              <Row label="Invoice total" value={money(doc.currency, doc.amount)} />
              <Row label="Received to date" value={money(doc.currency, paidToDate)} />
              <Row label="Balance due" value={balanceAfter > 0 ? money(doc.currency, balanceAfter) : 'Nil (fully paid)'} strong />
            </div>
          </div>

          <div className="flex justify-between items-end pt-16">
            <p className="text-[11px] text-slate-500 max-w-xs">This receipt confirms the payment shown above. It is not a tax invoice.</p>
            <div className="text-center">
              {doc.signature && <img src={doc.signature} alt="" className="h-12 mx-auto object-contain" />}
              <p className="text-xs font-bold text-slate-800 border-t border-slate-400 pt-1.5 mt-1 px-6">For {company.name || 'the business'}</p>
              <p className="text-[10px] text-slate-500">Authorised signatory</p>
            </div>
          </div>
        </div>
      </main>

      {emailing && <EmailReceipt docId={docId} payment={payment} doc={doc} user={user} onClose={() => setEmailing(false)} />}
    </div>
  );
}
