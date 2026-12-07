import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import Navbar from './Navbar';
import Footer from './Footer';
import { LEGAL_LINKS } from '../utils/legal';

// Shared page frame for the legal and contact pages
export default function LegalLayout({ title, updated, intro, children }) {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar />
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid lg:grid-cols-[220px_1fr] gap-8 items-start">
        <nav className="lg:sticky lg:top-24 bg-white border border-slate-200 rounded-2xl p-3 flex lg:flex-col gap-1 overflow-x-auto">
          {LEGAL_LINKS.map(l => (
            <Link key={l.to} to={l.to}
              className={`whitespace-nowrap px-3 py-2 rounded-xl text-xs font-bold transition-colors ${pathname === l.to ? 'bg-slate-950 text-white' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-950'}`}>
              {l.label}
            </Link>
          ))}
        </nav>

        <article className="bg-white border border-slate-200 rounded-[28px] p-6 sm:p-10 text-left">
          <h1 className="text-2xl sm:text-3xl font-black text-slate-950 tracking-tight">{title}</h1>
          {updated && <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mt-2">Last updated: {updated}</p>}
          {intro && <p className="text-sm text-slate-600 leading-relaxed mt-5">{intro}</p>}
          <div className="mt-6 space-y-8">{children}</div>
        </article>
      </main>
      <Footer />
    </div>
  );
}

export function Section({ title, children }) {
  return (
    <section>
      <h2 className="text-base font-extrabold text-slate-950 mb-2.5">{title}</h2>
      <div className="space-y-3 text-sm text-slate-600 leading-relaxed [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1.5 [&_a]:text-brand-blue [&_a]:font-semibold [&_a:hover]:underline [&_strong]:text-slate-800">
        {children}
      </div>
    </section>
  );
}
