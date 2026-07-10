import React from 'react';
import { ArrowRight, FileCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';

export default function FinalCTA() {
  const navigate = useNavigate();
  const { user } = useDocument();
  
  const handleStartFree = () => {
    if (user) {
      navigate('/templates');
    } else {
      navigate('/login');
    }
  };

  return (
    <section className="w-full py-16 sm:py-24 bg-white border-t border-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Banner container with brand gradient */}
        <div className="relative rounded-[32px] overflow-hidden bg-slate-950 p-8 sm:p-16 text-center text-white shadow-2xl shadow-brand-blue/10 border border-slate-900">
          
          {/* Subtle decoration bubbles */}
          <div className="absolute top-0 right-0 w-80 h-80 bg-gradient-to-br from-brand-blue via-brand-cyan to-brand-mint opacity-15 rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 left-0 w-80 h-80 bg-gradient-to-tr from-brand-blue to-brand-mint opacity-10 rounded-full blur-3xl"></div>

          <div className="relative z-10 max-w-2xl mx-auto flex flex-col items-center">
            
            {/* Tag Icon */}
            <div className="w-11 h-11 rounded-2xl bg-white/5 flex items-center justify-center mb-6 border border-white/10">
              <FileCheck className="w-5 h-5 text-brand-cyan" />
            </div>

            {/* Headline */}
            <h2 className="text-3xl sm:text-5xl font-black tracking-tight mb-4 text-white leading-tight">
              Your Digital Invoice Partner
            </h2>

            {/* Subheading */}
            <p className="text-sm sm:text-base text-slate-300 mb-8 max-w-md font-semibold leading-relaxed">
              Start creating professional invoices and quotations today. No setup fees, no complex installations.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4 items-center justify-center">
              <button
                onClick={handleStartFree}
                className="relative inline-flex items-center gap-1.5 px-8 py-4 rounded-full text-xs font-bold text-slate-950 bg-white hover:bg-slate-100 hover:shadow-lg active:scale-98 transition-all duration-200 cursor-pointer"
              >
                Start Free
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => navigate(user ? '/templates' : '/login')}
                className="inline-flex items-center justify-center px-8 py-4 rounded-full text-xs font-bold text-white bg-white/5 hover:bg-white/10 border border-white/15 transition-all duration-200 cursor-pointer"
              >
                Explore Templates
              </button>
            </div>

          </div>

        </div>

      </div>
    </section>
  );
}
