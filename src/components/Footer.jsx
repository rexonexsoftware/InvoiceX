import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { goToSection } from '../utils/sections';
import { LEGAL_LINKS } from '../utils/legal';
import { useSiteInfo } from '../utils/siteInfo';

export default function Footer() {
  const navigate = useNavigate();
  const site = useSiteInfo();
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState(null); // 'loading', 'success', 'error'
  const [msg, setMsg] = useState('');

  const handleSubscribe = async (e) => {
    e.preventDefault();
    if (!email) return;
    setStatus('loading');
    setMsg('');
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email })
      });
      const data = await res.json();
      if (res.ok) {
        setStatus('success');
        setMsg(data.message || 'Thank you for joining!');
        setEmail('');
      } else {
        setStatus('error');
        setMsg(data.error || 'Failed to join.');
      }
    } catch {
      setStatus('error');
      setMsg('Connection error.');
    }
  };


  return (
    <footer className="w-full bg-slate-950 text-slate-400 py-16 border-t border-slate-900 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start pb-10 border-b border-slate-900">
          
          {/* Brand & Tagline */}
          <div className="lg:col-span-5 text-left">
            <div className="flex items-center mb-4">
              <img src="/logo-full-light.png" alt="INVOICEX - Digital Invoicing Partner" className="h-12 w-auto object-contain" />
            </div>
            <p className="text-xs sm:text-sm text-slate-400 max-w-sm leading-relaxed mb-6 font-semibold">
              Simple invoicing for Indian businesses: GST invoices and quotations with your branding, ready to download in minutes.
            </p>
          </div>

          {/* Links Grid */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-8 text-left">
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Product</h4>
              <ul className="space-y-3.5 text-xs font-semibold">
                <li><button type="button" onClick={() => goToSection(navigate, 'features')} className="hover:text-white transition-colors cursor-pointer">Features</button></li>
                <li><Link to="/templates" className="hover:text-white transition-colors">Templates</Link></li>
                <li><button type="button" onClick={() => goToSection(navigate, 'pricing')} className="hover:text-white transition-colors cursor-pointer">Pricing</button></li>
                <li><Link to="/help" className="hover:text-white transition-colors">Help</Link></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Company</h4>
              <ul className="space-y-3.5 text-xs font-semibold">
                {LEGAL_LINKS.map(l => (
                  <li key={l.to}><Link to={l.to} className="hover:text-white transition-colors">{l.label}</Link></li>
                ))}
              </ul>
            </div>
          </div>

          {/* Newsletter signup */}
          <div className="lg:col-span-3 text-left">
            <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Stay Connected</h4>
            <p className="text-xs text-slate-400 mb-4 font-semibold">Get updates and invoicing design tips directly in your inbox.</p>
            <form onSubmit={handleSubscribe} className="flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                className="w-full text-xs px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-800 text-white focus:outline-none focus:border-brand-blue"
              />
              <button
                type="submit"
                disabled={status === 'loading'}
                className="px-4.5 rounded-xl text-xs font-bold text-slate-950 bg-white hover:bg-brand-cyan transition-colors cursor-pointer disabled:bg-slate-700 disabled:cursor-not-allowed"
              >
                {status === 'loading' ? '...' : 'Join'}
              </button>
            </form>
            {msg && (
              <p className={`text-[10px] font-bold mt-2 ${status === 'success' ? 'text-emerald-450' : 'text-rose-450'}`}>
                {msg}
              </p>
            )}
          </div>

        </div>

        {/* Highlighted Corporate Copyright Section */}
        <div className="flex flex-col sm:flex-row justify-between items-center pt-8 text-xs text-slate-500 gap-4">
          <p>© {new Date().getFullYear()} INVOICEX. All rights reserved.</p>
          <p className="text-slate-400 font-semibold text-center sm:text-right">
            INVOICEX is a product of <span className="font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-mint">{site.company}</span>.
          </p>
        </div>

      </div>
    </footer>
  );
}
