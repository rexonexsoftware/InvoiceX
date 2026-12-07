import React, { useState } from 'react';
import { UserPlus, FileEdit, LayoutTemplate, Share2, Check, ArrowRight } from 'lucide-react';

export default function HowItWorks() {
  const [activeStep, setActiveStep] = useState(0);

  const steps = [
    {
      stepNum: '01',
      title: 'Add Customer Details',
      description: 'Fill in client contact information, email, GSTIN, and payment terms in seconds.',
      icon: <UserPlus className="w-5 h-5" />,
      color: 'text-brand-blue border-brand-blue/30 bg-brand-blue/10'
    },
    {
      stepNum: '02',
      title: 'Create Invoice or Quotation',
      description: 'Add line items, quantities, hourly rates, taxes, and automatic discounts.',
      icon: <FileEdit className="w-5 h-5" />,
      color: 'text-brand-cyan border-brand-cyan/30 bg-brand-cyan/10'
    },
    {
      stepNum: '03',
      title: 'Customize Template',
      description: 'Choose professional branding colors, upload your logo, and pick a sleek design layout.',
      icon: <LayoutTemplate className="w-5 h-5" />,
      color: 'text-brand-mint border-brand-mint/30 bg-brand-mint/10'
    },
    {
      stepNum: '04',
      title: 'Download or Share PDF',
      description: 'Download a print-ready PDF, image, Word or Excel file, then print it or send it to your client.',
      icon: <Share2 className="w-5 h-5" />,
      color: 'text-purple-500 border-purple-500/30 bg-purple-500/10'
    }
  ];

  const renderStepPreview = () => {
    switch (activeStep) {
      case 0:
        return (
          <div className="space-y-4 animate-fadeIn text-left">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Mock Client Form</h4>
            <div className="space-y-3 bg-white p-4 rounded-2xl border border-slate-200/50 shadow-sm">
              <div>
                <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Client Business Name</label>
                <div className="w-full text-xs font-bold text-slate-900 bg-slate-50 py-2 px-3 rounded-lg border border-slate-200">
                  Sunrise Traders
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Billing Email</label>
                  <div className="text-[11px] text-slate-700 py-2 px-2 bg-slate-50 rounded-lg overflow-hidden text-ellipsis whitespace-nowrap">
                    billing@supabase.io
                  </div>
                </div>
                <div>
                  <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">GST / VAT IN</label>
                  <div className="text-[11px] text-slate-700 py-2 px-2 bg-slate-50 rounded-lg">
                    27AAAAA1111A1Z1
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end items-center gap-1.5 text-xs text-brand-blue font-bold">
              <span>Next Step</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </div>
          </div>
        );
      case 1:
        return (
          <div className="space-y-4 animate-fadeIn text-left">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Line Items Manager</h4>
            <div className="bg-white rounded-2xl border border-slate-200/50 shadow-sm overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-bold border-b border-slate-100">
                    <th className="py-2.5 px-3">Item</th>
                    <th className="py-2.5 px-3 text-right">Hours</th>
                    <th className="py-2.5 px-3 text-right">Rate</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-800">
                  <tr>
                    <td className="py-2.5 px-3 font-semibold">UI Design consulting</td>
                    <td className="py-2.5 px-3 text-right">15 hrs</td>
                    <td className="py-2.5 px-3 text-right">₹3,000</td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-semibold">Backend integration</td>
                    <td className="py-2.5 px-3 text-right">24 hrs</td>
                    <td className="py-2.5 px-3 text-right">₹4,500</td>
                  </tr>
                  <tr className="bg-slate-50 font-bold text-slate-900">
                    <td className="py-2.5 px-3" colSpan="2">Taxable Value</td>
                    <td className="py-2.5 px-3 text-right">₹153,000</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        );
      case 2:
        return (
          <div className="space-y-4 animate-fadeIn text-left">
            <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest">Template Styler</h4>
            <div className="flex gap-2 mb-2">
              <span className="text-[9px] font-bold px-2.5 py-1 rounded bg-brand-blue/10 text-brand-blue border border-brand-blue/20">Modern Blue</span>
              <span className="text-[9px] font-bold px-2.5 py-1 rounded bg-slate-105 text-slate-600 border border-slate-200">Minimal</span>
              <span className="text-[9px] font-bold px-2.5 py-1 rounded bg-slate-105 text-slate-600 border border-slate-200">Elegant</span>
            </div>
            <div className="bg-white p-4 rounded-2xl border border-slate-200/50 shadow-sm">
              <div className="border-t-4 border-brand-blue pt-3">
                <div className="flex justify-between items-start">
                  <div>
                    <h5 className="font-extrabold text-sm text-slate-950 tracking-tight">INVOICE</h5>
                    <p className="text-[9px] text-slate-500">#INV-2026-004</p>
                  </div>
                  <div className="w-8 h-8 rounded bg-slate-900 flex items-center justify-center text-[8px] font-bold text-white">LOGO</div>
                </div>
                <div className="h-2 bg-slate-100 rounded-full mt-4 w-1/3"></div>
                <div className="h-2 bg-slate-100 rounded-full mt-2 w-1/2"></div>
                <div className="border-t border-slate-100 mt-4 pt-2 flex justify-between text-[10px] font-bold">
                  <span className="text-slate-600">Total Billed:</span>
                  <span className="text-brand-blue">₹1,53,000</span>
                </div>
              </div>
            </div>
          </div>
        );
      case 3:
        return (
          <div className="space-y-4 animate-fadeIn text-center flex flex-col items-center justify-center py-6">
            <div className="w-14 h-14 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-3 border border-emerald-500/20">
              <Check className="w-7 h-7" />
            </div>
            <h4 className="font-extrabold text-slate-950 text-sm">PDF Generated Successfully!</h4>
            <p className="text-xs text-slate-600 max-w-[200px] mb-4">
              Your high fidelity client PDF is ready. Download it or send invoice link directly.
            </p>
            <button className="px-5 py-2.5 rounded-full text-xs font-bold text-white bg-slate-950 hover:bg-emerald-500 hover:text-white transition-all shadow-md shadow-emerald-500/10 cursor-pointer">
              Download Print-Ready PDF
            </button>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <section id="how-it-works" className="w-full py-24 bg-white border-t border-slate-100 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="text-center max-w-3xl mx-auto mb-20">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            How It Works
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            Create professional billing flow sheets in 4 simple steps.
          </p>
        </div>

        {/* Timeline Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          
          {/* Left Column: Timeline Steps */}
          <div className="lg:col-span-7 space-y-3">
            {steps.map((step, idx) => {
              const isActive = activeStep === idx;
              return (
                <div
                  key={idx}
                  onClick={() => setActiveStep(idx)}
                  className={`flex gap-4 p-5 rounded-2xl border transition-all duration-300 cursor-pointer text-left ${
                    isActive
                      ? 'bg-slate-50 border-slate-300 shadow-sm scale-[1.01]'
                      : 'bg-transparent border-transparent hover:bg-slate-50/50 border-slate-100'
                  }`}
                >
                  {/* Step Circle */}
                  <div className="flex-shrink-0">
                    <div className={`w-9.5 h-9.5 rounded-full border flex items-center justify-center font-bold text-xs ${step.color}`}>
                      {isActive ? step.icon : <span>{step.stepNum}</span>}
                    </div>
                  </div>
                  
                  {/* Step Details */}
                  <div>
                    <h3 className={`text-base font-extrabold tracking-tight mb-1.5 transition-colors ${
                      isActive ? 'text-slate-950 font-black' : 'text-slate-700'
                    }`}>
                      {step.title}
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed font-semibold">
                      {step.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Right Column: Dynamic Mockup Container */}
          <div className="lg:col-span-5">
            <div className="relative p-[1px] rounded-3xl bg-gradient-to-tr from-slate-200/50 via-slate-200/50 to-slate-200/30 shadow-xl">
              <div className="bg-slate-50/95 rounded-[23px] p-6 text-left min-h-[280px] flex flex-col justify-center border border-white">
                {renderStepPreview()}
              </div>
            </div>
          </div>
        </div>

      </div>
    </section>
  );
}
