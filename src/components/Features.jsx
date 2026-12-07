import React from 'react';
import { FileText, ClipboardCopy, Download, Palette, Activity, Users, Percent, Cloud } from 'lucide-react';

export default function Features() {
  const featuresList = [
    {
      title: 'Invoice Generator',
      description: 'Create professional, branded invoices in minutes, ready to download and send to clients.',
      icon: <FileText className="w-5 h-5 text-white" />,
      gradient: 'from-blue-600 to-cyan-500'
    },
    {
      title: 'Quotation Generator',
      description: 'Create professional price quotes and convert them to active invoices with one click.',
      icon: <ClipboardCopy className="w-5 h-5 text-white" />,
      gradient: 'from-cyan-500 to-teal-400'
    },
    {
      title: 'PDF Export',
      description: 'Download print-ready, high-resolution PDF files with localized formatting.',
      icon: <Download className="w-5 h-5 text-white" />,
      gradient: 'from-emerald-500 to-teal-400'
    },
    {
      title: 'Multiple Templates',
      description: 'Choose from a curated collection of elegant, clean and designer-grade invoice templates.',
      icon: <Palette className="w-5 h-5 text-white" />,
      gradient: 'from-indigo-600 to-blue-500'
    },
    {
      title: 'Status Tracking',
      description: 'Mark each invoice Issued, Paid, Partially Paid, Overdue or Cancelled, and each quotation Accepted or Rejected.',
      icon: <Activity className="w-5 h-5 text-white" />,
      gradient: 'from-purple-600 to-pink-500'
    },
    {
      title: 'Your Business Profile',
      description: 'Save your logo, GSTIN, address, bank details and numbering once; they fill in on every new document.',
      icon: <Users className="w-5 h-5 text-white" />,
      gradient: 'from-pink-500 to-rose-500'
    },
    {
      title: 'GST & Tax Support',
      description: 'Automatic CGST, SGST, IGST tax calculations, discounts, and itemized adjustments.',
      icon: <Percent className="w-5 h-5 text-white" />,
      gradient: 'from-amber-500 to-orange-500'
    },
    {
      title: 'Edit Anytime',
      description: 'Every document is saved to your account. Open it again from your dashboard to edit, re-download or duplicate it.',
      icon: <Cloud className="w-5 h-5 text-white" />,
      gradient: 'from-teal-500 to-emerald-400'
    }
  ];

  return (
    <section id="features" className="w-full py-24 bg-slate-50/50 border-t border-slate-100 relative overflow-hidden transition-colors">
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-brand-cyan/5 rounded-full blur-3xl pointer-events-none"></div>
      
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            Everything You Need to Get Paid Faster
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            INVOICEX combines beauty, simplicity, and speed. Designed with precision for modern creators.
          </p>
        </div>

        {/* Features Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {featuresList.map((feat, idx) => (
            <div
              key={idx}
              className="group relative bg-white border border-slate-200/60 rounded-3xl p-6 sm:p-7 shadow-sm transition-all duration-300 hover:shadow-xl hover:border-slate-300 hover:-translate-y-1.5 overflow-hidden text-left"
            >
              {/* Radial gradient background highlights on hover */}
              <span className="absolute -right-10 -top-10 w-28 h-28 rounded-full bg-brand-blue/5 group-hover:scale-150 transition-transform duration-500 ease-out z-0"></span>

              {/* Card Contents */}
              <div className="relative z-10">
                {/* Icon Container with Gradient Background */}
                <div className={`w-11 h-11 rounded-xl flex items-center justify-center bg-gradient-to-tr ${feat.gradient} shadow-md shadow-slate-200/50 mb-6 transform group-hover:scale-105 transition-transform`}>
                  {feat.icon}
                </div>
                
                {/* Feature Title */}
                <h3 className="text-base font-extrabold text-slate-950 mb-2.5 tracking-tight">
                  {feat.title}
                </h3>
                
                {/* Description */}
                <p className="text-xs text-slate-600 leading-relaxed font-semibold">
                  {feat.description}
                </p>
              </div>
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}
