import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail, Phone, MapPin, Building2, LifeBuoy } from 'lucide-react';
import LegalLayout from '../../components/LegalLayout';
import { useSiteInfo } from '../../utils/siteInfo';
import { useDocument } from '../../context/DocumentContext';

function Row({ icon, label, children }) {
  return (
    <div className="flex items-start gap-3 p-4 border border-slate-200 rounded-2xl">
      <span className="w-9 h-9 shrink-0 rounded-xl bg-brand-blue/10 text-brand-blue flex items-center justify-center">{icon}</span>
      <div>
        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{label}</p>
        <div className="text-sm font-bold text-slate-900 mt-0.5 whitespace-pre-line">{children}</div>
      </div>
    </div>
  );
}

export default function ContactPage() {
  const site = useSiteInfo();
  const { user, createSupportTicket } = useDocument();
  const [form, setForm] = useState({ subject: '', message: '' });
  const [status, setStatus] = useState(null); // { kind, text }
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const r = await createSupportTicket(form.subject.trim(), form.message.trim());
      if (!r?.success) throw new Error(r?.error);
      setForm({ subject: '', message: '' });
      setStatus({ kind: 'ok', text: "Thanks, we've received your message and will reply by email." });
    } catch {
      setStatus({ kind: 'error', text: `Could not send your message. Please email us${site.email ? ` at ${site.email}` : ''} instead.` });
    } finally {
      setBusy(false);
    }
  };

  return (
    <LegalLayout
      title="Contact Us"
      intro={`Questions about ${site.brand}, your plan or a payment? We're happy to help. We usually reply within 1 to 2 working days.`}
    >
      <div className="grid sm:grid-cols-2 gap-3">
        <Row icon={<Building2 className="w-4 h-4" />} label="Business">{site.company}</Row>
        {site.email && (
          <Row icon={<Mail className="w-4 h-4" />} label="Email">
            <a href={`mailto:${site.email}`} className="text-brand-blue hover:underline">{site.email}</a>
          </Row>
        )}
        {site.phone && (
          <Row icon={<Phone className="w-4 h-4" />} label="Phone">
            <a href={`tel:${site.phone.replace(/\s+/g, '')}`} className="hover:underline">{site.phone}</a>
          </Row>
        )}
        {site.address && <Row icon={<MapPin className="w-4 h-4" />} label="Address">{site.address}</Row>}
      </div>

      <div className="border-t border-slate-100 pt-8">
        <h2 className="flex items-center gap-2 text-base font-extrabold text-slate-950 mb-1">
          <LifeBuoy className="w-4 h-4 text-brand-blue" /> Send us a message
        </h2>
        {user ? (
          <form onSubmit={submit} className="space-y-3 mt-4 max-w-xl">
            <p className="text-xs text-slate-500 font-semibold">We'll reply to {user.email}.</p>
            {status && (
              <p className={`text-[11px] font-bold px-3 py-2 rounded-xl ${status.kind === 'ok' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'}`}>{status.text}</p>
            )}
            <input required maxLength={200} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}
              placeholder="Subject" className="w-full text-sm px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue" />
            <textarea required rows={5} maxLength={5000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="How can we help? For payments, include the payment ID from your receipt."
              className="w-full text-sm px-4 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue" />
            <button type="submit" disabled={busy}
              className="px-6 py-3 rounded-xl bg-slate-950 hover:bg-brand-blue disabled:opacity-60 text-white text-xs font-bold cursor-pointer transition-colors">
              {busy ? 'Sending…' : 'Send message'}
            </button>
          </form>
        ) : (
          <p className="text-sm text-slate-600 mt-2">
            {site.email ? <>Email us at <a href={`mailto:${site.email}`} className="text-brand-blue font-semibold hover:underline">{site.email}</a>, or </> : null}
            <Link to="/login" className="text-brand-blue font-semibold hover:underline">log in</Link> to send a message from here.
          </p>
        )}
      </div>
    </LegalLayout>
  );
}
