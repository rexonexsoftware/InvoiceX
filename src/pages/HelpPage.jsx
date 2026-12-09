import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Rocket, FileText, Percent, Users, IndianRupee, Send, Crown, ShieldCheck, LifeBuoy, ChevronDown } from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

// Each answer: short, plain, and says where to click. `to` adds a "Go there" link.
const TOPICS = [
  {
    id: 'start', title: 'Getting started', icon: Rocket, items: [
      { q: 'How do I make my first invoice?', a: 'Open Templates, pick a design and click it. Fill in your customer and the items, then save. Your business details, logo and numbering are filled in for you from Account → Business.', to: '/templates', link: 'Choose a template' },
      { q: 'Where do I put my business name, GSTIN, logo and bank details?', a: 'Account → Business & defaults. Everything there is used on every new invoice and quotation, so you only enter it once.', to: '/account?tab=business', link: 'Open business details' },
      { q: 'How is the invoice number chosen?', a: 'Each new invoice takes the next number in your series, for example INV-0001, INV-0002. Change the prefix or the next number in Account → Business & defaults → Numbering.', to: '/account?tab=business', link: 'Open numbering' },
      { q: 'Can I use it on my phone?', a: 'Yes. Everything works in the phone browser: create, download, share and record payments. Add the site to your home screen for quick access.' },
    ],
  },
  {
    id: 'docs', title: 'Invoices & quotations', icon: FileText, items: [
      { q: 'How do I make a quotation and turn it into an invoice?', a: 'Make a quotation the same way as an invoice. When the customer agrees, set its status to Accepted on the Dashboard and click Convert: a tax invoice is made from it with the next invoice number.', to: '/dashboard', link: 'Go to dashboard' },
      { q: 'Can I edit an invoice after saving it?', a: 'Yes. Open it from the Dashboard and change what you need. The invoice number stays the same.' },
      { q: 'Which formats can I download?', a: 'PDF, image (PNG), Word and Excel, from the document preview.' },
      { q: 'What are drafts?', a: 'Work you have started but not saved as a document. They are kept so you can finish later, on any device.' },
    ],
  },
  {
    id: 'gst', title: 'GST', icon: Percent, items: [
      { q: 'How is CGST, SGST or IGST decided?', a: "By comparing your state with the customer's state (place of supply). Same state: CGST + SGST, half each. Different states: IGST. Set your state in Account → Business and the customer's state on the invoice or in Customers." },
      { q: "I'm not GST-registered. Can I still use it?", a: 'Yes. Leave the GSTIN empty and turn off GST on the invoice; no tax lines are shown.' },
      { q: 'Can I use different tax rates on different items?', a: 'Yes. Each item has its own GST rate, and the tax is worked out per item. Saved products bring their own rate with them.' },
    ],
  },
  {
    id: 'customers', title: 'Customers & products', icon: Users, items: [
      { q: 'How do I save customers so I don\'t type them every time?', a: 'Add them in Customers. New clients are also saved for you when you save an invoice. Next time, pick the customer on the invoice: GSTIN, state and address fill in.', to: '/customers', link: 'Open customers' },
      { q: 'Can I save products with prices?', a: 'Yes, in Products: name, HSN/SAC, price and GST rate. On an invoice, type the item name and pick it.', to: '/products', link: 'Open products' },
      { q: 'How do I see how much a customer owes?', a: 'The Customers page shows how much each customer still owes, from their unpaid invoices, and the total owed to you.' },
    ],
  },
  {
    id: 'payments', title: 'Getting paid', icon: IndianRupee, items: [
      { q: 'How do I mark an invoice as paid?', a: 'On the Dashboard, click the payments button on the invoice and record the payment (amount, date, method). The status becomes Paid or Partially Paid by itself, and overdue invoices are marked Overdue.', to: '/dashboard', link: 'Go to dashboard' },
      { q: 'Can I give the customer a receipt?', a: 'Yes. Every recorded payment gets a numbered receipt you can print, download as PDF or email.' },
      { q: 'How does the UPI QR code work?', a: 'Add your UPI ID in Account → Business. Invoices then show a QR code for the amount still due; the customer scans it with any UPI app and pays. You can hide it on a single invoice in its payment details.', to: '/account?tab=business', link: 'Add my UPI ID' },
    ],
  },
  {
    id: 'share', title: 'Sending & sharing', icon: Send, items: [
      { q: 'How do I send an invoice to a customer?', a: 'From the preview: "Email to client" sends it with the PDF attached, or "Share link / WhatsApp" gives a link the customer can open without an account. On a phone, the link page also has a "Pay with UPI" button.' },
      { q: 'Can I stop a shared link from working?', a: 'Yes. Open the share options for that document and turn the link off. Anyone who opens it afterwards sees that it is no longer available.' },
    ],
  },
  {
    id: 'plans', title: 'Plans & billing', icon: Crown, items: [
      { q: 'What do the paid plans add?', a: 'Premium templates, more downloads each month and more storage. See the plan cards on the Templates page or the Pricing section.', to: '/account?tab=overview', link: 'See my plan' },
      { q: 'Is there a free trial?', a: 'Yes, once per account, from the Free plan. No card is needed, and nothing is charged when it ends: you simply go back to the Free plan.' },
      { q: 'Monthly or yearly?', a: 'Both. Yearly costs the same as 10 months. With auto-renew on, your plan renews by itself through Razorpay; you get an email 3 days before.' },
      { q: 'How do I stop auto-renew?', a: 'Account → Plan & usage → Turn off auto-renew. The plan stays active until the end of the period you paid for.', to: '/account?tab=overview', link: 'Open my plan' },
      { q: 'Do I get a GST invoice for my plan?', a: 'Yes, for every payment, in Account → Billing history.', to: '/account?tab=billing', link: 'Open billing history' },
      { q: 'What uses storage?', a: 'Saved documents, drafts, your logo and signature, customers, products and payments. Account → Plan & usage shows what you use. When it is full you can still open and download everything, but not save more until you delete something or upgrade.' },
    ],
  },
  {
    id: 'security', title: 'Account, security & your data', icon: ShieldCheck, items: [
      { q: 'How do I turn on two-factor login?', a: 'Account → Security → Turn on. Scan the QR with an authenticator app (Google Authenticator, Microsoft Authenticator, Authy…) and keep the backup codes safe.', to: '/account?tab=security', link: 'Open security' },
      { q: 'I think someone else is signed in to my account.', a: 'Change your password, then Account → Security → "Log out all other devices". Recent sign-ins are listed there too.', to: '/account?tab=security', link: 'Open security' },
      { q: 'How do I download all my data or delete my account?', a: 'Account → Your data. The download is one file with everything. Deleting is immediate and permanent.', to: '/account?tab=data', link: 'Open your data' },
      { q: 'How do I stop product news emails?', a: 'Use the Unsubscribe link in any of those emails, or untick it in Account → Profile. Receipts and security emails still arrive.', to: '/account?tab=profile', link: 'Open profile' },
    ],
  },
];

export default function HelpPage() {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(null);
  const q = query.trim().toLowerCase();
  const topics = useMemo(() => TOPICS
    .map(t => ({ ...t, items: q ? t.items.filter(i => `${i.q} ${i.a}`.toLowerCase().includes(q)) : t.items }))
    .filter(t => t.items.length), [q]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-28 pb-16">
        <div className="text-center">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">Help & quick guide</h1>
          <p className="text-sm font-semibold text-slate-500 mt-2">Short answers on making invoices, GST, getting paid and your account.</p>
          <div className="relative max-w-lg mx-auto mt-6">
            <Search className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search, e.g. IGST, receipt, UPI"
              className="w-full pl-11 pr-4 py-3 rounded-2xl border border-slate-200 bg-white text-sm font-semibold focus:outline-none focus:border-brand-blue" aria-label="Search help" />
          </div>
        </div>

        {!q && (
          <nav className="flex flex-wrap justify-center gap-2 mt-8" aria-label="Help topics">
            {TOPICS.map(({ id, title, icon: Icon }) => (
              <a key={id} href={`#help-${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`help-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:border-brand-blue hover:text-brand-blue">
                <Icon className="w-3.5 h-3.5" />{title}
              </a>
            ))}
          </nav>
        )}

        <div className="mt-10 space-y-8">
          {topics.length === 0 && (
            <p className="text-center text-sm font-semibold text-slate-500">Nothing matches “{query}”. Try another word, or ask us below.</p>
          )}
          {topics.map(({ id, title, icon: Icon, items }) => (
            <section key={id} id={`help-${id}`} className="scroll-mt-28">
              <h2 className="flex items-center gap-2 text-sm font-black text-slate-950 uppercase tracking-widest mb-3"><Icon className="w-4 h-4 text-brand-blue" />{title}</h2>
              <div className="bg-white border border-slate-200 rounded-3xl divide-y divide-slate-100 shadow-sm">
                {items.map(item => {
                  const key = `${id}:${item.q}`;
                  const isOpen = !!q || open === key;
                  return (
                    <div key={key}>
                      <button type="button" onClick={() => setOpen(isOpen && !q ? null : key)} aria-expanded={isOpen}
                        className="w-full flex items-center justify-between gap-4 px-5 py-4 text-left cursor-pointer">
                        <span className="text-sm font-bold text-slate-900">{item.q}</span>
                        <ChevronDown className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                      </button>
                      {isOpen && (
                        <div className="px-5 pb-4 -mt-1">
                          <p className="text-sm font-medium text-slate-600 leading-relaxed">{item.a}</p>
                          {item.to && <Link to={item.to} className="inline-block mt-2 text-xs font-bold text-brand-blue hover:underline">{item.link} →</Link>}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-12 bg-slate-950 text-white rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <LifeBuoy className="w-6 h-6 text-brand-cyan shrink-0" />
            <div>
              <p className="text-base font-black">Still stuck?</p>
              <p className="text-xs font-semibold text-slate-300 mt-1">Write to us and we'll reply by email.</p>
            </div>
          </div>
          <Link to="/contact" className="px-5 py-2.5 rounded-xl bg-white text-slate-950 hover:bg-slate-100 text-xs font-bold whitespace-nowrap">Contact support</Link>
        </div>
      </main>
      <Footer />
    </div>
  );
}
