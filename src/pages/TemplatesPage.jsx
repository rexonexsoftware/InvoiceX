import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ArrowLeft, FileText, ClipboardCopy, ArrowRight } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function TemplatesPage() {
  const { user } = useDocument();
  const navigate = useNavigate();
  
  React.useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  const [searchQuery, setSearchQuery] = useState('');
  
  // By default, Invoice category is active
  const [activeCategory, setActiveCategory] = useState(() => {
    const hint = localStorage.getItem('invoicex_category_filter');
    if (hint) {
      localStorage.removeItem('invoicex_category_filter'); // clear after reading
      // Capitalize to match 'Invoice' or 'Quotation'
      return hint.charAt(0).toUpperCase() + hint.slice(1);
    }
    return 'Invoice';
  });

  const templatesList = [
    // Invoice Templates
    {
      id: 'modern-blue',
      name: 'Modern Blue',
      type: 'Invoice',
      tag: 'Best Seller',
      bgGradient: 'from-blue-500/20 via-cyan-500/10 to-transparent',
      borderColor: 'border-blue-100 hover:border-blue-300',
      description: 'Elegant gradient layout with prominent values and blue accents.'
    },
    {
      id: 'corporate',
      name: 'Corporate',
      type: 'Invoice',
      tag: 'Professional',
      bgGradient: 'from-slate-100 via-slate-200/50 to-transparent',
      borderColor: 'border-slate-200 hover:border-slate-400',
      description: 'Formal double-border grids designed for corporate billing.'
    },
    {
      id: 'elegant',
      name: 'Elegant',
      type: 'Invoice',
      tag: 'Executive',
      bgGradient: 'from-amber-500/10 via-yellow-500/5 to-transparent',
      borderColor: 'border-amber-100 hover:border-amber-300',
      description: 'Serif fonts and golden headings tailored for consultancy trades.'
    },
    {
      id: 'minimal',
      name: 'Minimal',
      type: 'Invoice',
      tag: 'Creative',
      bgGradient: 'from-slate-50 to-transparent',
      borderColor: 'border-slate-200 hover:border-slate-400',
      description: 'Ultra clean space layout focusing purely on item detail.'
    },
    {
      id: 'gst-invoice',
      name: 'GST Invoice',
      type: 'Invoice',
      tag: 'Compliance',
      bgGradient: 'from-emerald-500/10 via-teal-500/5 to-transparent',
      borderColor: 'border-emerald-100 hover:border-emerald-300',
      description: 'Dedicated tax row breakdown layout fully GST compliant.'
    },
    {
      id: 'premium-invoice',
      name: 'Premium Invoice',
      type: 'Invoice',
      tag: 'Modern',
      bgGradient: 'from-purple-500/15 via-pink-500/5 to-transparent',
      borderColor: 'border-purple-100 hover:border-purple-300',
      description: 'High contrast visual banner accents for creative design bureaus.'
    },
    // Quotation Templates
    {
      id: 'prof-quote',
      name: 'Professional Quote',
      type: 'Quotation',
      tag: 'Pre-sales',
      bgGradient: 'from-indigo-500/15 via-purple-500/5 to-transparent',
      borderColor: 'border-indigo-100 hover:border-indigo-300',
      description: 'Clean pre-sales layout detailing term sheets and estimates.'
    },
    {
      id: 'business-proposal',
      name: 'Business Proposal',
      type: 'Quotation',
      tag: 'Enterprise',
      bgGradient: 'from-cyan-500/15 via-blue-500/5 to-transparent',
      borderColor: 'border-cyan-100 hover:border-cyan-300',
      description: 'Thick visual headers designed to win premium business proposals.'
    },
    {
      id: 'service-quote',
      name: 'Service Quote',
      type: 'Quotation',
      tag: 'Hourly Rate',
      bgGradient: 'from-teal-500/15 via-emerald-500/5 to-transparent',
      borderColor: 'border-teal-100 hover:border-teal-300',
      description: 'Specifically tailored for hourly service grids and agencies.'
    },
    {
      id: 'gst-quotation',
      name: 'GST Quotation',
      type: 'Quotation',
      tag: 'Tax Detail',
      bgGradient: 'from-emerald-550/10 to-transparent',
      borderColor: 'border-emerald-100 hover:border-emerald-300',
      description: 'GST-compliant estimate layout showing tax schedules.'
    }
  ];

  // Filters logic
  const filteredTemplates = templatesList.filter(temp => {
    const matchesSearch = temp.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          temp.description.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = temp.type === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const renderMiniStyle = (id, name, type) => {
    const isQuote = type === 'Quotation';
    const isGst = id.includes('gst');
    
    return (
      <div className="w-full h-full bg-white flex flex-col justify-between p-3.5 rounded-xl border border-slate-200 text-[6px] shadow-sm select-none">
        {/* Header */}
        <div className="flex justify-between items-center pb-2 border-b border-slate-100">
          <div className="flex items-center gap-0.5">
            <span className="w-3.5 h-3.5 rounded bg-brand-blue flex items-center justify-center text-[4px] font-bold text-white">IX</span>
            <span className="font-extrabold text-slate-800">INVOICEX</span>
          </div>
          <span className="text-[5px] font-bold text-slate-400">
            {isQuote ? '#EST-901' : '#INV-001'}
          </span>
        </div>
        
        {/* Document Label */}
        <div className="py-1 text-left font-black text-[6px] text-slate-900">
          {isQuote ? 'ESTIMATE / QUOTE' : 'TAX INVOICE'}
        </div>

        {/* Content rows */}
        <div className="space-y-1.5 py-1.5 text-left">
          <div className="h-1 bg-slate-100 rounded w-2/3"></div>
          <div className="h-1 bg-slate-100 rounded w-1/2"></div>
        </div>

        {/* Tax breakdown for GST templates */}
        {isGst && (
          <div className="grid grid-cols-2 gap-1 py-1 text-[4px] text-slate-400 font-bold">
            <div className="bg-slate-50 p-0.5 border text-center">CGST 9%</div>
            <div className="bg-slate-50 p-0.5 border text-center">SGST 9%</div>
          </div>
        )}

        {/* Total Billed */}
        <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-slate-900 font-bold">
          <span className="text-slate-400 font-semibold">Billed Amount:</span>
          <span className="text-brand-blue">₹45,000</span>
        </div>
      </div>
    );
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans">
      <Navbar />
      
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        
        {/* Section Header */}
        <div className="text-left mb-12">
          <Link 
            to={user ? "/dashboard" : "/"} 
            className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-brand-blue mb-4 transition-colors group"
          >
            <ArrowLeft className="w-3.5 h-3.5 group-hover:-translate-x-0.5 transition-transform" />
            Back to {user ? "Dashboard" : "Home"}
          </Link>
          
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div>
              <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-slate-950">
                Billing Document Catalog
              </h1>
              <p className="text-slate-500 text-xs sm:text-sm mt-2 max-w-xl font-semibold leading-relaxed">
                Choose from our pre-formatted billing layouts to initialize the Invoice & Quotation builder immediately.
              </p>
            </div>

            {/* Premium Search Input */}
            <div className="relative w-full md:w-80 flex-shrink-0">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-450" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search billing templates..."
                className="w-full text-xs pl-10 pr-4 py-3.5 bg-white border border-slate-200 rounded-full focus:outline-none focus:border-brand-blue focus:ring-2 focus:ring-brand-blue/10 shadow-sm transition-all font-semibold"
              />
            </div>
          </div>
        </div>

        {/* Categories Segmented Toggle Switch Bar */}
        <div className="flex flex-col sm:flex-row justify-between items-center border-b border-slate-200 pb-5 mb-10 gap-4 select-none">
          {/* Segmented Toggle Switch */}
          <div className="inline-flex bg-slate-200/60 p-1 rounded-2xl select-none">
            <button
              onClick={() => setActiveCategory('Invoice')}
              className={`flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'Invoice'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Invoice
            </button>
            <button
              onClick={() => setActiveCategory('Quotation')}
              className={`flex items-center gap-1.5 px-6 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeCategory === 'Quotation'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              Quotation
            </button>
          </div>

          <div className="text-xs font-bold text-slate-450 uppercase tracking-wider">
            Showing {filteredTemplates.length} layouts
          </div>
        </div>

        {/* Templates Grid (3 columns per row on large viewports) */}
        {filteredTemplates.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredTemplates.map((template) => (
              <div
                key={template.id}
                className="group relative bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm hover:shadow-xl hover:scale-[1.02] hover:border-slate-300 transition-all duration-300 flex flex-col justify-between overflow-hidden"
              >
                {/* Visual miniature mockup panel with custom gradient accents */}
                <div className="w-full h-48 rounded-2xl bg-slate-100/50 p-4 border border-slate-200/30 relative overflow-hidden flex items-center justify-center group-hover:bg-slate-200/20 transition-colors">
                  <div className={`absolute -inset-10 bg-gradient-to-tr ${template.bgGradient} opacity-100 pointer-events-none z-0`}></div>
                  
                  {/* Miniature element */}
                  <div className="w-full max-w-[155px] h-full shadow-lg rounded-lg overflow-hidden transform group-hover:scale-105 group-hover:rotate-1 transition-transform z-10 relative">
                    {renderMiniStyle(template.id, template.name, template.type)}
                  </div>
                </div>

                {/* Details */}
                <div className="mt-5 text-left flex flex-col justify-between flex-1">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-extrabold text-slate-950 text-base tracking-tight truncate group-hover:text-brand-blue transition-colors">
                        {template.name}
                      </h3>
                      <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-500 flex-shrink-0 uppercase tracking-wide">
                        {template.tag}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 mt-1.5">
                      <span className={`w-1.5 h-1.5 rounded-full ${template.type === 'Invoice' ? 'bg-brand-blue' : 'bg-brand-cyan'}`}></span>
                      <p className="text-[9px] text-slate-500 font-bold uppercase tracking-wider">
                        {template.type}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed font-semibold line-clamp-2">
                      {template.description}
                    </p>
                  </div>

                  <Link
                    to={`/template-builder/${template.id}`}
                    className="w-full mt-5 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue shadow-sm hover:shadow-md transition-all cursor-pointer group/btn"
                  >
                    Use Template
                    <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-center py-20 bg-white rounded-3xl border border-slate-200 max-w-lg mx-auto shadow-sm">
            <p className="text-slate-550 font-semibold text-sm">No billing templates match your search query.</p>
            <button
              onClick={() => setSearchQuery('')}
              className="mt-4 px-5 py-2.5 text-xs font-bold text-slate-900 border border-slate-200 rounded-full hover:bg-slate-50 shadow-sm cursor-pointer transition-colors"
            >
              Reset Filters
            </button>
          </div>
        )}

      </main>

      <Footer />
    </div>
  );
}
