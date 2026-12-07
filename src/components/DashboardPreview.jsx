import React, { useState } from 'react';
import { LayoutDashboard, FileSpreadsheet, Users2, FileCheck, CircleDot, MoreHorizontal } from 'lucide-react';

export default function DashboardPreview() {
  const [activeTab, setActiveTab] = useState('dashboard');

  const tabs = [
    { id: 'dashboard', name: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'builder', name: 'Invoice Builder', icon: <FileSpreadsheet className="w-4 h-4" /> },
    { id: 'customers', name: 'Customer Page', icon: <Users2 className="w-4 h-4" /> },
    { id: 'pdf', name: 'PDF Preview', icon: <FileCheck className="w-4 h-4" /> }
  ];

  const renderTabContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return (
          <div className="space-y-4 animate-fadeIn">
            {/* Top Stats */}
            <div className="grid grid-cols-3 gap-3">
              <div className="bg-white/40 p-3 rounded-lg border border-white/60 shadow-sm">
                <span className="text-[9px] font-bold text-slate-500 uppercase">Received</span>
                <p className="text-sm font-extrabold text-slate-900 mt-1">₹4,20,000</p>
              </div>
              <div className="bg-white/40 p-3 rounded-lg border border-white/60 shadow-sm">
                <span className="text-[9px] font-bold text-slate-500 uppercase">Pending</span>
                <p className="text-sm font-extrabold text-slate-900 mt-1">₹89,000</p>
              </div>
              <div className="bg-white/40 p-3 rounded-lg border border-white/60 shadow-sm">
                <span className="text-[9px] font-bold text-slate-500 uppercase">Overdue</span>
                <p className="text-sm font-extrabold text-rose-500 mt-1">₹12,500</p>
              </div>
            </div>

            {/* Sales Chart Mockup */}
            <div className="bg-white/40 p-4 rounded-lg border border-white/60 shadow-sm">
              <div className="flex justify-between items-center mb-2">
                <span className="text-[10px] font-bold text-slate-700">Revenue Flow (Last 6 Months)</span>
                <span className="text-[9px] text-emerald-500 font-bold">+18.2% Growth</span>
              </div>
              {/* SVG line chart */}
              <svg className="w-full h-20" viewBox="0 0 300 80">
                <defs>
                  <linearGradient id="gradient-chart" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#007BFF" stopOpacity="0.3" />
                    <stop offset="100%" stopColor="#007BFF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M 0 60 Q 40 40 80 50 T 160 30 T 240 20 T 300 10 L 300 80 L 0 80 Z" fill="url(#gradient-chart)" />
                <path d="M 0 60 Q 40 40 80 50 T 160 30 T 240 20 T 300 10" fill="none" stroke="#007BFF" strokeWidth="2" />
                <circle cx="80" cy="50" r="3" fill="#007BFF" />
                <circle cx="160" cy="30" r="3" fill="#00C6FF" />
                <circle cx="240" cy="20" r="3" fill="#20E3B2" />
              </svg>
            </div>
          </div>
        );
      case 'builder':
        return (
          <div className="space-y-3 animate-fadeIn text-xs">
            <div className="bg-white/40 p-4 rounded-lg border border-white/60 shadow-sm space-y-3">
              <div className="flex justify-between items-center pb-2 border-b border-slate-200/40">
                <span className="font-extrabold text-slate-800">Edit Invoice #INV-2026-004</span>
                <span className="text-[10px] bg-brand-cyan/20 text-brand-blue px-2 py-0.5 rounded font-bold">Draft</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <span className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Template Theme</span>
                  <div className="p-1.5 bg-white border border-slate-200/50 rounded font-bold text-[10px]">
                    Modern Gradient Blue
                  </div>
                </div>
                <div>
                  <span className="block text-[9px] font-bold text-slate-500 uppercase mb-0.5">Currency</span>
                  <div className="p-1.5 bg-white border border-slate-200/50 rounded font-bold text-[10px]">
                    INR (₹) - Indian Rupee
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <span className="block text-[9px] font-bold text-slate-500 uppercase">Line Items</span>
                <div className="bg-white/60 p-2 rounded border border-slate-200 flex justify-between items-center font-semibold text-[10px]">
                  <span>Product Development Consultancy</span>
                  <span className="text-brand-blue font-bold">₹1,20,000</span>
                </div>
                <div className="bg-white/60 p-2 rounded border border-slate-200 flex justify-between items-center font-semibold text-[10px]">
                  <span>GST (18%)</span>
                  <span className="text-slate-700">₹21,600</span>
                </div>
              </div>
            </div>
          </div>
        );
      case 'customers':
        return (
          <div className="space-y-2.5 animate-fadeIn text-xs">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Client Directory</h4>
            <div className="bg-white/40 rounded-lg border border-white/60 shadow-sm overflow-hidden divide-y divide-slate-200/40">
              <div className="p-3 flex justify-between items-center">
                <div>
                  <p className="font-extrabold text-slate-950">Kaveri Textiles</p>
                  <p className="text-[9px] text-slate-500">contact@vercel.com</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-900">₹2,45,000 billed</p>
                  <span className="text-[8px] bg-emerald-500/10 text-emerald-600 px-1.5 py-0.5 rounded font-bold">Active</span>
                </div>
              </div>
              <div className="p-3 flex justify-between items-center">
                <div>
                  <p className="font-extrabold text-slate-950">Sunrise Traders</p>
                  <p className="text-[9px] text-slate-500">accounts@supabase.io</p>
                </div>
                <div className="text-right">
                  <p className="font-bold text-slate-900">₹89,000 billed</p>
                  <span className="text-[8px] bg-amber-500/10 text-amber-600 px-1.5 py-0.5 rounded font-bold">1 Overdue</span>
                </div>
              </div>
            </div>
          </div>
        );
      case 'pdf':
        return (
          <div className="animate-fadeIn p-4 bg-white border border-slate-200 rounded-lg max-w-[280px] mx-auto shadow-md text-[6px]">
            <div className="border-t-2 border-brand-cyan pt-2 flex justify-between items-start">
              <div>
                <span className="font-bold text-slate-900 text-[8px]">INVOICEX</span>
                <p className="text-[4px] text-slate-400">Your SaaS Partner</p>
              </div>
              <span className="text-slate-400">#IX-2026-9041</span>
            </div>
            <div className="my-3 border-y border-slate-100 py-1.5 space-y-1">
              <div className="flex justify-between">
                <span>Billed To: Acme Corp</span>
                <span>Date: June 18, 2026</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Item</span>
                <span>Amount</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Enterprise Billing Setup</span>
                <span>₹75,000</span>
              </div>
            </div>
            <div className="flex justify-between items-center text-[8px] font-extrabold text-slate-900">
              <span>Grand Total:</span>
              <span className="text-brand-cyan">₹75,000</span>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <section className="w-full py-20 bg-slate-50 transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Title */}
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2 className="text-3xl sm:text-4xl font-extrabold text-slate-950 tracking-tight mb-4">
            Stripe-Grade Web Application Workspace
          </h2>
          <p className="text-base sm:text-lg text-slate-600">
            A workspace designed for maximum efficiency. Explore the interface tabs below.
          </p>
        </div>

        {/* Outer Mockup Body */}
        <div className="max-w-4xl mx-auto rounded-3xl p-[1px] bg-gradient-to-br from-slate-200 via-white to-slate-200 shadow-2xl">
          <div className="w-full glassmorphism rounded-[23px] overflow-hidden flex flex-col md:flex-row min-h-[360px] border border-white/20">
            
            {/* Left sidebar inside Mockup */}
            <div className="w-full md:w-64 bg-slate-100/50 p-4 border-b md:border-b-0 md:border-r border-slate-200/50 flex flex-col justify-between">
              <div>
                {/* Brand Logo inside app */}
                <div className="flex items-center gap-2 mb-6">
                  <div className="w-7 h-7 rounded-md bg-brand-blue flex items-center justify-center font-bold text-white text-xs">IX</div>
                  <span className="font-extrabold text-sm text-slate-900 tracking-tight">INVOICEX Workspace</span>
                </div>

                {/* Tabs selection */}
                <div className="space-y-1.5">
                  {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-left text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-slate-950 text-white shadow-md shadow-slate-950/10'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/40'
                        }`}
                      >
                        {tab.icon}
                        {tab.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mock workspace profile info */}
              <div className="hidden md:flex items-center justify-between pt-4 border-t border-slate-200/50 mt-6">
                <div className="flex items-center gap-2 text-left">
                  <div className="w-7 h-7 rounded-full bg-brand-cyan/25 border border-brand-cyan/35 flex items-center justify-center font-bold text-[10px] text-brand-cyan">
                    JD
                  </div>
                  <div>
                    <h5 className="text-[10px] font-bold text-slate-900">John Doe Consulting</h5>
                    <p className="text-[8px] text-slate-500">Premium Account</p>
                  </div>
                </div>
                <MoreHorizontal className="w-3.5 h-3.5 text-slate-400" />
              </div>
            </div>

            {/* Right main workspace layout */}
            <div className="flex-1 p-5 sm:p-6 bg-slate-50/50 flex flex-col justify-center text-left">
              {renderTabContent()}
            </div>

          </div>
        </div>

      </div>
    </section>
  );
}
