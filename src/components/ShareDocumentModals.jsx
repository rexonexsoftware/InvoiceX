import { useCallback, useEffect, useState } from 'react';
import { X, Link2, Copy, Check, MessageCircle, Mail, Share2, Loader2, ExternalLink, Ban } from 'lucide-react';
import { pdfBlob, blobToBase64 } from '../utils/exportUtils';

const authHeaders = (json) => ({
  ...(json ? { 'Content-Type': 'application/json' } : {}),
  Authorization: `Bearer ${localStorage.getItem('invoicex_token')}`,
});

const inputCls = 'w-full px-3.5 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500';
const labelCls = 'block text-[10px] font-black text-slate-500 uppercase tracking-wider mb-1.5';

function docLabel(details) {
  return `${details.docType === 'quotation' ? 'Quotation' : 'Invoice'} ${details.number || ''}`.trim();
}

function formatAmount(details, totals) {
  return `${details.currency || '₹'}${Number(totals.grandTotal || 0).toLocaleString('en-IN')}`;
}

// Indian 10-digit mobile numbers get the 91 country code; other numbers are used as typed
function whatsappNumber(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  if (digits.length === 10) digits = `91${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : '';
}

function useShareStatus(docId) {
  const [status, setStatus] = useState({ loading: true, link: null, emails: [], emailEnabled: true, error: '' });

  const load = useCallback(async (create) => {
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/share`, {
        method: create ? 'POST' : 'GET',
        headers: authHeaders(false),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not load sharing details.');
      setStatus(prev => ({ ...prev, loading: false, error: '', ...data }));
      return data;
    } catch (err) {
      setStatus(prev => ({ ...prev, loading: false, error: err.message }));
      return null;
    }
  }, [docId]);

  return { status, setStatus, load };
}

function ModalFrame({ title, icon: Icon, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4 print:hidden" onMouseDown={onClose}>
      <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl text-left border border-slate-200 max-h-[92vh] overflow-y-auto" onMouseDown={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-6 pb-4">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 bg-blue-50 rounded-full flex items-center justify-center border border-blue-100">
              <Icon className="w-4 h-4 text-blue-600" />
            </span>
            <h3 className="text-base font-black text-slate-950">{title}</h3>
          </div>
          <button type="button" onClick={onClose} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 cursor-pointer" aria-label="Close">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-6 pb-6 space-y-5">{children}</div>
      </div>
    </div>
  );
}

function Notice({ kind, children }) {
  const cls = kind === 'ok' ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
    : kind === 'warn' ? 'bg-amber-50 border-amber-200 text-amber-800'
      : 'bg-rose-50 border-rose-200 text-rose-700';
  return <div className={`border rounded-xl px-3.5 py-2.5 text-[11px] font-bold ${cls}`}>{children}</div>;
}

const when = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

/**
 * Share: a link the client can open without logging in, sent over WhatsApp or any app.
 */
export function ShareModal({ docId, details, client, company, totals, templateId, checkAndLogDownload, onLimit, onClose }) {
  const { status, setStatus, load } = useShareStatus(docId);
  const [copied, setCopied] = useState(false);
  const [phone, setPhone] = useState(client.phone || '');
  const [editedMessage, setEditedMessage] = useState(null);
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState(null);
  const canShareFiles = typeof navigator !== 'undefined' && !!navigator.canShare
    && (() => { try { return navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); } catch { return false; } })();

  // Opening Share creates the link (or reuses the one already made for this document)
  useEffect(() => { load(true); }, [load]);

  const url = status.link?.url || '';
  const label = docLabel(details);

  // The message follows the link until the user edits it
  const greeting = client.name ? `Hi ${client.name},` : 'Hi,';
  const from = company.name ? ` from ${company.name}` : '';
  const defaultMessage = `${greeting}\n\nPlease find ${label} for ${formatAmount(details, totals)}${from}.\n\nView and download: ${url}`;
  const message = editedMessage ?? defaultMessage;
  const setMessage = setEditedMessage;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const openWhatsApp = () => {
    const num = whatsappNumber(phone);
    if (phone.trim() && !num) {
      setNote({ kind: 'error', text: 'That phone number does not look right. Use a 10-digit mobile number, or include the country code.' });
      return;
    }
    setNote(null);
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(message)}`, '_blank', 'noopener');
  };

  const revoke = async () => {
    if (!window.confirm('Turn off this link? Anyone who has it will no longer be able to open the document.')) return;
    setBusy('revoke');
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/share`, { method: 'DELETE', headers: authHeaders(false) });
      if (!res.ok) throw new Error();
      setStatus(prev => ({ ...prev, link: null }));
      setNote({ kind: 'ok', text: 'Link turned off. You can create a new one at any time.' });
    } catch {
      setNote({ kind: 'error', text: 'Could not turn off the link. Please try again.' });
    } finally {
      setBusy('');
    }
  };

  const createAgain = async () => {
    setBusy('create');
    setNote(null);
    setEditedMessage(null);
    await load(true);
    setBusy('');
  };

  // Shares the PDF itself through the phone's share sheet (WhatsApp, Gmail, Telegram…)
  const sharePdf = async () => {
    setBusy('pdf');
    setNote(null);
    try {
      const check = await checkAndLogDownload(docId, 'share', templateId);
      if (!check.success) {
        onLimit(check.error);
        return;
      }
      const blob = await pdfBlob(document.getElementById('invoice-mockup-printable'));
      const file = new File([blob], `${String(details.number || 'document').replace(/[^a-z0-9._-]+/gi, '_')}.pdf`, { type: 'application/pdf' });
      await navigator.share({ files: [file], title: label, text: message });
    } catch (err) {
      if (err?.name !== 'AbortError') setNote({ kind: 'error', text: `Could not share the PDF: ${err.message || err}` });
    } finally {
      setBusy('');
    }
  };

  return (
    <ModalFrame title={`Share ${label}`} icon={Share2} onClose={onClose}>
      {status.loading ? (
        <div className="flex items-center gap-2 text-xs font-bold text-slate-500"><Loader2 className="w-4 h-4 animate-spin" /> Creating link…</div>
      ) : status.error ? (
        <Notice kind="error">{status.error}</Notice>
      ) : !url ? (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-600">There is no active link for this document.</p>
          <button type="button" onClick={createAgain} disabled={busy === 'create'}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-950 hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold rounded-xl cursor-pointer">
            <Link2 className="w-3.5 h-3.5" /> {busy === 'create' ? 'Creating…' : 'Create a new link'}
          </button>
        </div>
      ) : (
        <>
          <div>
            <label className={labelCls}>Link for your client</label>
            <div className="flex gap-2">
              <input readOnly value={url} onFocus={e => e.target.select()} className={`${inputCls} font-mono text-[11px] text-slate-600`} />
              <button type="button" onClick={copy}
                className="shrink-0 inline-flex items-center gap-1.5 px-3.5 py-2 bg-slate-950 hover:bg-blue-600 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors">
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="text-[10px] font-semibold text-slate-500 mt-1.5">
              Anyone with this link can view, print and download this {details.docType === 'quotation' ? 'quotation' : 'invoice'} without logging in.
              {' '}Opened {status.link.views} {status.link.views === 1 ? 'time' : 'times'}{status.link.last_viewed_at ? `, last on ${when(status.link.last_viewed_at)}` : ''}.
            </p>
            <div className="flex flex-wrap gap-3 mt-2">
              <a href={`${url}?preview=1`} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:underline">
                <ExternalLink className="w-3 h-3" /> See what your client sees
              </a>
              <button type="button" onClick={revoke} disabled={busy === 'revoke'}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:underline cursor-pointer disabled:opacity-60">
                <Ban className="w-3 h-3" /> {busy === 'revoke' ? 'Turning off…' : 'Turn off link'}
              </button>
            </div>
          </div>

          <div className="border-t border-slate-100 pt-5 space-y-3">
            <p className="text-xs font-black text-slate-900 flex items-center gap-1.5"><MessageCircle className="w-4 h-4 text-emerald-600" /> Send on WhatsApp</p>
            <div>
              <label className={labelCls}>Client's WhatsApp number</label>
              <input value={phone} onChange={e => setPhone(e.target.value)} placeholder="10-digit mobile, or leave empty to pick a chat" className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Message</label>
              <textarea value={message} onChange={e => setMessage(e.target.value)} rows={5} className={`${inputCls} resize-y`} />
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={openWhatsApp}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl cursor-pointer transition-colors">
                <MessageCircle className="w-3.5 h-3.5" /> Open WhatsApp
              </button>
              {canShareFiles && (
                <button type="button" onClick={sharePdf} disabled={busy === 'pdf'}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-200 hover:bg-slate-50 disabled:opacity-60 text-slate-700 text-xs font-bold rounded-xl cursor-pointer">
                  {busy === 'pdf' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Share2 className="w-3.5 h-3.5" />}
                  Share PDF to another app
                </button>
              )}
            </div>
            {canShareFiles && <p className="text-[10px] font-semibold text-slate-500">Sharing the PDF file counts as one download on your plan. The link does not.</p>}
          </div>
        </>
      )}
      {note && <Notice kind={note.kind}>{note.text}</Notice>}
    </ModalFrame>
  );
}

/**
 * Email: sends the PDF as an attachment (and optionally the link) from the app.
 */
export function EmailModal({ docId, user, details, client, company, totals, onClose }) {
  const { status, load } = useShareStatus(docId);
  const label = docLabel(details);
  const [to, setTo] = useState(client.email || '');
  const [cc, setCc] = useState('');
  const [subject, setSubject] = useState(`${label}${company.name ? ` from ${company.name}` : ''}`);
  const [message, setMessage] = useState(() => {
    const greeting = client.name ? `Hi ${client.name},` : 'Hi,';
    const due = details.docType !== 'quotation' && details.dueDate ? ` The due date is ${details.dueDate}.` : '';
    return `${greeting}\n\nPlease find attached ${label} for ${formatAmount(details, totals)}.${due}\n\nThank you,\n${company.name || user?.name || ''}`.trim();
  });
  const [includeLink, setIncludeLink] = useState(true);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);
  const unverified = user && user.role !== 'superadmin' && (user.email_verified === 0 || user.email_verified === false);

  useEffect(() => { load(false); }, [load]);

  const send = async (e) => {
    e.preventDefault();
    setSending(true);
    setResult(null);
    try {
      const blob = await pdfBlob(document.getElementById('invoice-mockup-printable'));
      const pdfBase64 = await blobToBase64(blob);
      const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/email`, {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({ to, cc, subject, message, pdfBase64, includeLink }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setResult({ kind: 'error', text: data.error || 'The email could not be sent.' });
      } else {
        setResult({ kind: data.delivered ? 'ok' : 'warn', text: data.message });
        load(false);
      }
    } catch (err) {
      setResult({ kind: 'error', text: `Could not send: ${err.message || err}` });
    } finally {
      setSending(false);
    }
  };

  return (
    <ModalFrame title={`Email ${label}`} icon={Mail} onClose={onClose}>
      {unverified && (
        <Notice kind="warn">Please confirm your email address first (check your inbox for our link, or use “Resend link” on the dashboard). After that you can email documents.</Notice>
      )}
      {!status.loading && !status.emailEnabled && (
        <Notice kind="warn">Email sending is not set up on this server yet, so emails will not reach your client.</Notice>
      )}
      <form onSubmit={send} className="space-y-3.5">
        <div>
          <label className={labelCls}>To</label>
          <input value={to} onChange={e => setTo(e.target.value)} required placeholder="client@example.com" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>CC <span className="normal-case font-semibold text-slate-400">(optional, separate with commas)</span></label>
          <input value={cc} onChange={e => setCc(e.target.value)} placeholder="accounts@example.com" className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Subject</label>
          <input value={subject} onChange={e => setSubject(e.target.value)} required maxLength={200} className={inputCls} />
        </div>
        <div>
          <label className={labelCls}>Message</label>
          <textarea value={message} onChange={e => setMessage(e.target.value)} rows={6} maxLength={5000} className={`${inputCls} resize-y`} />
        </div>
        <label className="flex items-start gap-2 text-[11px] font-semibold text-slate-600 cursor-pointer">
          <input type="checkbox" checked={includeLink} onChange={e => setIncludeLink(e.target.checked)} className="mt-0.5 accent-blue-600" />
          <span>Include a link so the client can view the {details.docType === 'quotation' ? 'quotation' : 'invoice'} online</span>
        </label>
        <p className="text-[10px] font-semibold text-slate-500">
          The PDF is attached. Replies go to {user?.email || 'your email address'}. Sending counts as one download on your plan.
        </p>
        {result && <Notice kind={result.kind}>{result.text}</Notice>}
        <div className="flex justify-end gap-2.5 pt-1">
          <button type="button" onClick={onClose} className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer">
            {result?.kind === 'ok' ? 'Done' : 'Cancel'}
          </button>
          <button type="submit" disabled={sending || unverified}
            className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-950 hover:bg-blue-600 disabled:opacity-60 text-white text-xs font-bold rounded-full cursor-pointer transition-colors">
            {sending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Mail className="w-3.5 h-3.5" />}
            {sending ? 'Sending…' : 'Send email'}
          </button>
        </div>
      </form>

      {status.emails?.length > 0 && (
        <div className="border-t border-slate-100 pt-4">
          <p className={labelCls}>Sent before</p>
          <ul className="space-y-1.5">
            {status.emails.map((m, i) => (
              <li key={i} className="text-[11px] font-semibold text-slate-600 flex justify-between gap-3">
                <span className="truncate">{m.recipients}</span>
                <span className="shrink-0 text-slate-400">{when(m.created_at)}{m.delivered ? '' : ' · not delivered'}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </ModalFrame>
  );
}
