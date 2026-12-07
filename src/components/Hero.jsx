import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles, FileText, CheckCircle, Clock, AlertCircle, TrendingUp, RefreshCw, ArrowRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { useDocument } from '../context/DocumentContext';

export default function Hero() {
  const { user } = useDocument();
  const [clientName, setClientName] = useState('Acme Corp');
  const [amount, setAmount] = useState(45000);
  const [status, setStatus] = useState('Paid');
  const [invoices, setInvoices] = useState([
    { id: 1, client: 'Acme Corp', amount: 45000, status: 'Paid', date: 'June 18' },
    { id: 2, client: 'Sunrise Traders', amount: 89000, status: 'Pending', date: 'June 15' },
    { id: 3, client: 'Kaveri Textiles', amount: 125000, status: 'Overdue', date: 'June 02' }
  ]);

  const handleCreateInvoice = (e) => {
    e.preventDefault();
    if (!clientName) return;

    const newInv = {
      id: Date.now(),
      client: clientName,
      amount: Number(amount),
      status: status,
      date: 'Today'
    };

    setInvoices([newInv, ...invoices.slice(0, 2)]);
  };

  const getStatusColor = (s) => {
    switch (s) {
      case 'Paid': return 'bg-emerald-50 text-emerald-600 border border-emerald-100/50';
      case 'Pending': return 'bg-amber-50 text-amber-600 border border-amber-100/50';
      case 'Overdue': return 'bg-rose-50 text-rose-600 border border-rose-100/50';
      default: return 'bg-slate-50 text-slate-600';
    }
  };

  const getStatusIcon = (s) => {
    switch (s) {
      case 'Paid': return <CheckCircle className="w-3 h-3" />;
      case 'Pending': return <Clock className="w-3 h-3" />;
      case 'Overdue': return <AlertCircle className="w-3 h-3" />;
      default: return null;
    }
  };

  const totalRevenue = invoices.reduce((acc, curr) => {
    return curr.status === 'Paid' ? acc + curr.amount : acc;
  }, 324000);

  return (
    <section id="home" className="relative w-full pt-16 pb-24 lg:pt-28 lg:pb-36 overflow-hidden bg-white transition-colors duration-300">
      
      {/* Dynamic Background Gradients & Glow Circles */}
      <div className="absolute top-[-10%] left-[-5%] w-[450px] h-[450px] bg-brand-blue/5 rounded-full blur-[100px] pointer-events-none z-0"></div>
      <div className="absolute top-[20%] right-[-10%] w-[550px] h-[550px] bg-brand-cyan/5 rounded-full blur-[120px] pointer-events-none z-0"></div>
      <div className="absolute bottom-[-10%] left-[25%] w-[350px] h-[350px] bg-brand-mint/5 rounded-full blur-[90px] pointer-events-none z-0"></div>

      {/* Modern Floating Graphic Shapes */}
      <div className="hidden lg:block absolute top-20 left-16 w-8 h-8 border border-slate-200 rounded-xl rotate-12 animate-float"></div>
      <div className="hidden lg:block absolute top-1/2 right-12 w-6 h-6 border-2 border-brand-cyan/20 rounded-full animate-float-delayed"></div>
      <div className="hidden lg:block absolute bottom-20 left-12 w-10 h-10 border border-brand-mint/30 rounded-br-2xl rotate-45 animate-float"></div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-16 lg:gap-8 items-center text-left">
          
          {/* Left Column: Title, Subtitle, Actions, & Stats */}
          <div className="lg:col-span-5 flex flex-col justify-center">
            {/* Glowing Brand Tag */}
            <div className="inline-flex items-center gap-1.5 self-start px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-50 border border-slate-200 text-slate-800 mb-6 shadow-sm">
              <Sparkles className="w-3.5 h-3.5 text-brand-blue" />
              <span>Next Generation Invoicing</span>
            </div>

            {/* Title */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight text-slate-950 leading-[1.08] mb-6">
              Create Professional{' '}
              <span className="bg-gradient-to-r from-brand-blue via-brand-cyan to-brand-mint bg-clip-text text-transparent">
                Invoices & Quotations
              </span>{' '}
              in Minutes
            </h1>

            {/* Subtitle */}
            <p className="text-base sm:text-lg text-slate-600 mb-8 max-w-lg leading-relaxed font-medium">
              Generate, customize, and download beautiful invoices and quotations effortlessly.
            </p>

            {/* CTA Buttons */}
            <div className="flex flex-col sm:flex-row gap-4">
              <Link
                to={user ? "/templates" : "/login"}
                className="inline-flex items-center justify-center gap-2 px-8 py-4 rounded-full text-sm font-bold text-white bg-slate-950 hover:bg-brand-blue shadow-lg shadow-slate-950/10 hover:shadow-brand-blue/20 transition-all duration-200 active:scale-98"
              >
                Start Free
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={user ? "/templates" : "/login"}
                className="inline-flex items-center justify-center px-8 py-4 rounded-full text-sm font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-all duration-200"
              >
                Explore Templates
              </Link>
            </div>

            {/* What you get (facts about the product, not usage claims) */}
            <div className="grid grid-cols-3 gap-6 pt-10 border-t border-slate-200/60 mt-12">
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">₹0</div>
                <div className="text-[10px] font-bold text-slate-450 uppercase mt-1 tracking-wider">To start, no card</div>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">GST</div>
                <div className="text-[10px] font-bold text-slate-450 uppercase mt-1 tracking-wider">CGST · SGST · IGST</div>
              </div>
              <div>
                <div className="text-2xl font-black text-slate-900 tracking-tight">4</div>
                <div className="text-[10px] font-bold text-slate-450 uppercase mt-1 tracking-wider">Formats: PDF, image, Word, Excel</div>
              </div>
            </div>
          </div>

          {/* Right Column: Premium Glassmorphic Dashboard Panel */}
          <div className="lg:col-span-7 relative flex justify-center lg:justify-end">
            <div className="relative w-full max-w-[620px] rounded-3xl p-[1px] bg-gradient-to-br from-slate-200/80 via-slate-100 to-slate-200/80 shadow-2xl hover:shadow-brand-blue/5 transition-shadow duration-500">
              
              {/* Dashboard Canvas Panel */}
              <div className="w-full bg-white rounded-[23px] p-5 sm:p-6 text-left overflow-hidden relative">
                {/* Simulated Header */}
                <div className="flex items-center justify-between pb-4 mb-4 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200"></span>
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200"></span>
                      <span className="w-2.5 h-2.5 rounded-full bg-slate-200"></span>
                    </div>
                    <span className="text-[10px] font-semibold text-slate-400 ml-2 select-none font-mono">invoicex-app.io/dashboard</span>
                  </div>
                  <div className="px-2 py-0.5 rounded text-[8px] font-bold bg-brand-blue/10 text-brand-blue border border-brand-blue/15">Live Studio</div>
                </div>

                {/* Dashboard Grid split */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-5">
                  {/* Left Column: Quick Form Editor */}
                  <div className="sm:col-span-6 bg-slate-50/50 p-4 rounded-2xl border border-slate-200/50 shadow-sm flex flex-col justify-between">
                    <div>
                      <h3 className="text-[10px] font-black text-slate-900 mb-3 tracking-widest uppercase flex items-center gap-1.5">
                        <FileText className="w-3.5 h-3.5 text-brand-blue" />
                        Quick Generator
                      </h3>
                      <form onSubmit={handleCreateInvoice} className="space-y-3">
                        <div>
                          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Client Name</label>
                          <input
                            type="text"
                            value={clientName}
                            onChange={(e) => setClientName(e.target.value)}
                            className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/10 transition-all"
                            placeholder="e.g. Acme Corp"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Invoice Value (₹)</label>
                          <input
                            type="number"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                            className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/10 transition-all"
                            placeholder="Amount in INR"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Status</label>
                          <select
                            value={status}
                            onChange={(e) => setStatus(e.target.value)}
                            className="w-full text-xs px-2.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-brand-blue transition-all"
                          >
                            <option value="Paid">Paid</option>
                            <option value="Pending">Pending</option>
                            <option value="Overdue">Overdue</option>
                          </select>
                        </div>
                        <button
                          type="submit"
                          className="w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue hover:text-white transition-all cursor-pointer shadow-sm"
                        >
                          <RefreshCw className="w-3 h-3" />
                          Update Mockup
                        </button>
                      </form>
                    </div>
                  </div>

                  {/* Right Column: Statistics & Bar Graph */}
                  <div className="sm:col-span-6 flex flex-col gap-4">
                    {/* Stat Card */}
                    <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-200/50 shadow-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-bold text-slate-500 uppercase">Paid Revenue</span>
                        <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />
                      </div>
                      <div className="text-xl font-black text-slate-900 mt-1.5 transition-all tracking-tight">
                        ₹{totalRevenue.toLocaleString()}
                      </div>
                      <span className="text-[8px] font-extrabold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded mt-2 inline-block">
                        +12.4% vs last month
                      </span>
                    </div>

                    {/* Chart Mockup */}
                    <div className="bg-slate-50/50 p-4 rounded-2xl border border-slate-200/50 shadow-sm flex-1 flex flex-col justify-between">
                      <span className="text-[9px] font-bold text-slate-500 uppercase">Analytics Overview</span>
                      
                      {/* Bar graph */}
                      <div className="flex items-end justify-between h-14 pt-3 px-1">
                        <div className="w-5 bg-slate-200/70 rounded h-6 transition-all hover:bg-brand-blue"></div>
                        <div className="w-5 bg-slate-200/70 rounded h-10 transition-all hover:bg-brand-blue"></div>
                        <div className="w-5 bg-slate-200/70 rounded h-5 transition-all hover:bg-brand-blue"></div>
                        <div className="w-5 bg-brand-blue/70 rounded h-12 transition-all hover:bg-brand-cyan"></div>
                        <div className="w-5 bg-brand-cyan rounded h-8 transition-all hover:bg-brand-mint"></div>
                        <div className="w-5 bg-brand-mint rounded h-14 transition-all"></div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom: Invoice List */}
                <div className="mt-5 bg-slate-50/50 p-4 rounded-2xl border border-slate-200/50 shadow-sm">
                  <h4 className="text-[10px] font-black text-slate-900 tracking-wider uppercase mb-3">Recent Invoices</h4>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {invoices.map((inv) => (
                      <div
                        key={inv.id}
                        className="flex items-center justify-between text-xs py-2 px-3 border border-slate-100 bg-white hover:bg-slate-50 rounded-xl transition-all shadow-sm"
                      >
                        <div className="flex items-center gap-2">
                          <div className="w-6.5 h-6.5 rounded-lg bg-slate-100 flex items-center justify-center font-black text-[10px] text-slate-500">
                            {inv.client[0]}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900 text-[11px]">{inv.client}</p>
                            <p className="text-[8px] text-slate-400 font-medium">{inv.date}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-bold text-slate-900 text-[11px]">₹{inv.amount.toLocaleString()}</span>
                          <span className={`inline-flex items-center gap-0.5 text-[8px] font-bold px-2 py-0.5 rounded-full ${getStatusColor(inv.status)}`}>
                            {getStatusIcon(inv.status)}
                            {inv.status}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>
            </div>
            
            {/* Glowing Accent Border lines */}
            <div className="absolute inset-0 border border-brand-cyan/15 rounded-3xl pointer-events-none scale-[1.01] blur-[1px]"></div>
          </div>

        </div>
      </div>
    </section>
  );
}
