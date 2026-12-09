import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { Download, Printer, FileWarning, Loader2, Smartphone } from 'lucide-react';
import { DocumentContext, useDocument } from '../context/DocumentContext';
import InvoiceMockup from '../components/InvoiceMockup';
import A4Page from '../components/A4Page';
import { downloadAsPDF } from '../utils/exportUtils';
import { upiQrForDocument } from '../utils/upi';

// What a client sees when they open a shared link: no login needed
export default function SharedDocumentPage() {
  const { token } = useParams();
  const [params] = useSearchParams();
  const isOwnerPreview = params.get('preview') === '1';
  const parent = useDocument();
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [busy, setBusy] = useState(false);
  const [downloadError, setDownloadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/public/documents/${encodeURIComponent(token)}${isOwnerPreview ? '?preview=1' : ''}`)
      .then(async res => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) setState({ loading: false, error: data.error || 'This document could not be opened.', data: null });
        else setState({ loading: false, error: '', data });
      })
      .catch(() => !cancelled && setState({ loading: false, error: 'Could not reach the server. Please try again.', data: null }));
    return () => { cancelled = true; };
  }, [token, isOwnerPreview]);

  const doc = state.data?.document;
  const value = useMemo(() => {
    if (!doc) return parent;
    return {
      ...parent,
      templateId: doc.templateId,
      company: doc.company,
      client: doc.client,
      details: doc.details,
      items: doc.items,
      totals: doc.totals,
      notes: doc.notes,
      terms: doc.terms,
      signature: doc.signature,
      layout: doc.layout || parent.layout,
      styling: { ...parent.styling, ...doc.styling },
    };
  }, [parent, doc]);

  const label = state.data ? `${state.data.type === 'quotation' ? 'Quotation' : 'Invoice'} ${state.data.number}` : '';
  const businessName = doc?.company?.name || '';
  const currency = doc?.details?.currency || '₹';
  const upi = useMemo(() => (doc ? upiQrForDocument(doc) : null), [doc]);

  useEffect(() => {
    if (label) document.title = `${label}${businessName ? ` from ${businessName}` : ''}`;
  }, [label, businessName]);

  const handleDownload = async () => {
    setBusy(true);
    setDownloadError('');
    try {
      const res = await fetch(`/api/public/documents/${encodeURIComponent(token)}/download`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDownloadError(data.error || 'Downloading is not available right now. You can still print this page.');
        return;
      }
      const element = document.getElementById('invoice-mockup-printable');
      await downloadAsPDF(element, `${String(state.data.number || 'document').replace(/[^a-z0-9._-]+/gi, '_')}.pdf`);
    } catch (err) {
      setDownloadError(`Could not create the PDF: ${err.message || err}`);
    } finally {
      setBusy(false);
    }
  };

  if (state.loading) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center">
        <Loader2 className="w-6 h-6 text-slate-400 animate-spin" />
      </div>
    );
  }

  if (state.error) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white border border-slate-200 rounded-3xl p-8 max-w-md w-full text-center shadow-sm">
          <span className="w-12 h-12 mx-auto rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center">
            <FileWarning className="w-6 h-6 text-amber-600" />
          </span>
          <h1 className="text-lg font-black text-slate-950 mt-4">Document not available</h1>
          <p className="text-xs font-semibold text-slate-500 mt-2">{state.error}</p>
          <p className="text-xs font-semibold text-slate-500 mt-1">Please ask the sender for a new link.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full min-h-screen bg-slate-100 flex flex-col print:bg-white">
      <header className="w-full bg-white border-b border-slate-200 sticky top-0 z-40 print:hidden">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-left min-w-0">
            <p className="text-sm font-black text-slate-950 truncate">{label}{businessName && <span className="text-slate-500 font-bold"> from {businessName}</span>}</p>
            <p className="text-[11px] font-bold text-slate-500 mt-0.5">
              Amount: {currency} {Number(state.data.amount || 0).toLocaleString('en-IN')}
              {doc.details?.dueDate && state.data.type !== 'quotation' && <> · Due {doc.details.dueDate}</>}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {upi && (
              // UPI apps open from this link on phones; on a computer the QR on the invoice is the way to pay.
              <a href={upi.link}
                className="sm:hidden inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl">
                <Smartphone className="w-3.5 h-3.5" /> Pay {currency} {upi.amount.toLocaleString('en-IN', { minimumFractionDigits: 2 })} with UPI
              </a>
            )}
            <button type="button" onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 rounded-xl cursor-pointer">
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
            <button type="button" onClick={handleDownload} disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-950 hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors">
              {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              {busy ? 'Preparing…' : 'Download PDF'}
            </button>
          </div>
        </div>
        {(downloadError || isOwnerPreview) && (
          <div className={`border-t ${downloadError ? 'bg-rose-50 border-rose-200' : 'bg-blue-50 border-blue-100'}`}>
            <p className={`max-w-5xl mx-auto px-4 sm:px-6 py-2 text-[11px] font-bold text-left ${downloadError ? 'text-rose-700' : 'text-blue-700'}`}>
              {downloadError || 'This is what your client sees. Your own visits are not counted as views.'}
            </p>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-[1080px] mx-auto px-3 py-4 sm:p-8 print:p-0 print:max-w-none">
        <A4Page>
          <DocumentContext.Provider value={value}>
            <InvoiceMockup />
          </DocumentContext.Provider>
        </A4Page>
      </main>

      <footer className="py-6 text-center text-[11px] font-semibold text-slate-400 print:hidden">
        Sent with <Link to="/" className="font-bold text-slate-500 hover:text-slate-800">InvoiceX</Link>
      </footer>
    </div>
  );
}
