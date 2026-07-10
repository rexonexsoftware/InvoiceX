import React from 'react';

export default function Trust() {
  const logos = [
    {
      name: 'Freelancers',
      svg: (
        <svg className="w-6 h-6 text-slate-400 group-hover:text-brand-blue transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
          <path d="M16 3.13a4 4 0 0 1 0 7.75" />
        </svg>
      )
    },
    {
      name: 'Startups',
      svg: (
        <svg className="w-6 h-6 text-slate-400 group-hover:text-brand-cyan transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M4.5 16.5c-1.5 1.26-2 2.5-2 3.5 1 0 2.5-.5 3.5-2" />
          <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-8h-2V7h2v2z" />
          <path d="M15 9h.01M9 15h.01M9 9h.01M15 15h.01" />
        </svg>
      )
    },
    {
      name: 'Agencies',
      svg: (
        <svg className="w-6 h-6 text-slate-400 group-hover:text-brand-mint transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <rect x="2" y="3" width="20" height="14" rx="2" ry="2" />
          <line x1="8" y1="21" x2="16" y2="21" />
          <line x1="12" y1="17" x2="12" y2="21" />
        </svg>
      )
    },
    {
      name: 'Consultants',
      svg: (
        <svg className="w-6 h-6 text-slate-400 group-hover:text-brand-blue transition-colors" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      )
    }
  ];

  return (
    <section className="w-full py-10 border-y border-slate-100 bg-slate-50/50 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <p className="text-xs sm:text-sm font-bold uppercase tracking-widest text-slate-500 text-center mb-8">
          Trusted by Freelancers, Agencies, Consultants and Small Businesses
        </p>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 items-center justify-items-center">
          {logos.map((logo) => (
            <div
              key={logo.name}
              className="flex items-center gap-3 group px-6 py-3.5 rounded-xl border border-slate-200 bg-white shadow-sm transition-all duration-350 hover:shadow-md hover:border-slate-300 hover:-translate-y-0.5"
            >
              {logo.svg}
              <span className="font-extrabold text-sm sm:text-base text-slate-600 group-hover:text-slate-950 transition-colors">
                {logo.name}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
