import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { goToSection } from '../utils/sections';

export default function Footer() {
  const navigate = useNavigate();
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
    } catch (err) {
      setStatus('error');
      setMsg('Connection error.');
    }
  };

  const socialLinks = [
    {
      name: 'LinkedIn',
      href: 'https://linkedin.com',
      svg: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
          <rect x="2" y="9" width="4" height="12" />
          <circle cx="4" cy="4" r="2" />
        </svg>
      )
    },
    {
      name: 'Instagram',
      href: 'https://instagram.com',
      svg: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
          <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
        </svg>
      )
    },
    {
      name: 'Facebook',
      href: 'https://facebook.com',
      svg: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
        </svg>
      )
    },
    {
      name: 'Twitter',
      href: 'https://twitter.com',
      svg: (
        <svg className="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 4s-.7 2.1-2 3.4c1.6 10-9.4 17.3-18 11.6 2.2.1 4.4-.6 6-2C3 15.5.5 9.6 3 5c2.2 2.6 5.6 4.1 9 4-.9-4.2 4-6.6 7-3.8 1.1 0 3-1.2 3-1.2z" />
        </svg>
      )
    }
  ];

  return (
    <footer className="w-full bg-slate-950 text-slate-400 py-16 border-t border-slate-900 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start pb-10 border-b border-slate-900">
          
          {/* Brand & Tagline */}
          <div className="lg:col-span-5 text-left">
            <div className="flex items-center gap-2 mb-4">
              <img 
                src="/logo.png" 
                alt="INVOICEX Logo" 
                className="h-9 w-auto object-contain" 
              />
            </div>
            <p className="text-xs sm:text-sm text-slate-400 max-w-sm leading-relaxed mb-6 font-semibold">
              Create professional, compliant billing document flow sheets. Beautifully simple invoicing software for freelancers, agencies and modern businesses.
            </p>
            
            {/* Social Icons */}
            <div className="flex gap-3">
              {socialLinks.map((soc) => (
                <a
                  key={soc.name}
                  href={soc.href}
                  target="_blank"
                  rel="noreferrer"
                  className="w-8.5 h-8.5 rounded-full bg-slate-900 hover:bg-white hover:text-slate-950 flex items-center justify-center text-slate-400 transition-all shadow-sm"
                  aria-label={soc.name}
                >
                  {soc.svg}
                </a>
              ))}
            </div>
          </div>

          {/* Links Grid */}
          <div className="lg:col-span-4 grid grid-cols-2 gap-8 text-left">
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Product</h4>
              <ul className="space-y-3.5 text-xs font-semibold">
                <li><button type="button" onClick={() => goToSection(navigate, 'features')} className="hover:text-white transition-colors cursor-pointer">Features</button></li>
                <li><Link to="/templates" className="hover:text-white transition-colors">Templates</Link></li>
                <li><button type="button" onClick={() => goToSection(navigate, 'pricing')} className="hover:text-white transition-colors cursor-pointer">Pricing</button></li>
              </ul>
            </div>
            <div>
              <h4 className="text-xs font-bold text-white uppercase tracking-wider mb-4">Company</h4>
              <ul className="space-y-3.5 text-xs font-semibold">
                <li><a href="#home" className="hover:text-white transition-colors">About</a></li>
                <li><a href="#home" className="hover:text-white transition-colors">Privacy Policy</a></li>
                <li><a href="#home" className="hover:text-white transition-colors">Terms & Conditions</a></li>
                <li><a href="#home" className="hover:text-white transition-colors">Contact</a></li>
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
          <p>© 2026 INVOICEX. All rights reserved.</p>
          <p className="text-slate-400 font-semibold text-center sm:text-right">
            INVOICEX is a product of <span className="font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-mint">RexoneX Private Limited</span>.
          </p>
        </div>

      </div>
    </footer>
  );
}
