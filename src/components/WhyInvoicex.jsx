import React from 'react';
import { Clock, ShieldCheck, Heart, Award, Cpu, Smartphone } from 'lucide-react';

export default function WhyInvoicex() {
  const points = [
    {
      title: 'Save Time',
      description: 'Taxes, totals and amount in words are calculated for you, and your business details fill in automatically on every new document.',
      icon: <Clock className="w-5 h-5 text-brand-blue" />
    },
    {
      title: 'Professional Branding',
      description: 'Strengthen client trust with highly polished invoices that match your brand fonts, colors, and logos.',
      icon: <Award className="w-5 h-5 text-brand-cyan" />
    },
    {
      title: 'Unlimited Invoices',
      description: 'Create and save as many invoices and quotations as you need on every plan. Plans differ only in downloads and templates.',
      icon: <Heart className="w-5 h-5 text-brand-mint" />
    },
    {
      title: 'Easy PDF Export',
      description: 'Download print-ready A4 documents as PDF, image, Word or Excel, ready to email or WhatsApp to your client.',
      icon: <Cpu className="w-5 h-5 text-purple-500" />
    },
    {
      title: 'Saved to Your Account',
      description: 'Your documents and drafts are stored in your account, not just your browser, and only you can see them.',
      icon: <ShieldCheck className="w-5 h-5 text-emerald-500" />
    },
    {
      title: 'Nothing to Install',
      description: 'InvoiceX runs in your web browser. Sign in from any computer to open, edit and download your documents.',
      icon: <Smartphone className="w-5 h-5 text-pink-500" />
    }
  ];

  return (
    <section id="why-choose-invoicex" className="w-full py-24 bg-white border-t border-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Title */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            Why Choose INVOICEX
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            Why choose INVOICEX over legacy invoicing platforms? The numbers speak for themselves.
          </p>
        </div>

        {/* Points Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 text-left">
          {points.map((point, idx) => (
            <div
              key={idx}
              className="p-6 sm:p-7 rounded-3xl border border-slate-100 bg-slate-50/50 hover:bg-white hover:shadow-xl hover:border-slate-200 transition-all duration-300"
            >
              {/* Icon */}
              <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/50 flex items-center justify-center shadow-sm mb-5">
                {point.icon}
              </div>
              
              {/* Title */}
              <h3 className="text-base font-extrabold text-slate-950 mb-2.5 tracking-tight">
                {point.title}
              </h3>
              
              {/* Description */}
              <p className="text-xs text-slate-600 leading-relaxed font-semibold">
                {point.description}
              </p>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
