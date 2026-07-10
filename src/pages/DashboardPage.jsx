import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  FileText, 
  Layout, 
  History, 
  FolderSync, 
  FolderDown, 
  UserCheck, 
  ArrowUpRight, 
  Trash2, 
  Sparkles, 
  Plus, 
  Settings, 
  FileCheck,
  Building,
  DollarSign,
  TrendingUp,
  User,
  PlusCircle
} from 'lucide-react';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function DashboardPage() {
  const navigate = useNavigate();
  const { 
    user, 
    documents, 
    drafts, 
    deleteDraft, 
    setTemplateId,
    company,
    updateCompany,
    saveCompanyProfile
  } = useDocument();

  React.useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  const [activeTab, setActiveTab] = useState('all'); // 'all', 'drafts', 'documents', 'profile'
  const [profileSuccess, setProfileSuccess] = useState(false);

  // Statistics calculations
  const totalInvoices = documents.filter(d => d.type === 'invoice').length;
  const totalQuotations = documents.filter(d => d.type === 'quotation').length;
  const totalDrafts = drafts.length;
  const totalDownloads = documents.length; // representing ready to download generated documents

  const handleCreateInvoiceAction = () => {
    localStorage.setItem('invoicex_category_filter', 'Invoice');
    navigate('/templates');
  };

  const handleCreateQuotationAction = () => {
    localStorage.setItem('invoicex_category_filter', 'Quotation');
    navigate('/templates');
  };

  const handleViewTemplates = () => {
    localStorage.removeItem('invoicex_category_filter');
    navigate('/templates');
  };

  const handleProfileSettings = () => {
    setActiveTab('profile');
  };

  const handleOpenDraft = (draft) => {
    localStorage.setItem('invoicex_draft', JSON.stringify(draft.data));
    setTemplateId(draft.templateId);
    navigate(`/builder/${draft.templateId}`);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const success = await saveCompanyProfile();
    if (success) {
      setProfileSuccess(true);
      setTimeout(() => setProfileSuccess(false), 2500);
    }
  };

  const getStatusBadgeColor = (type) => {
    if (type === 'invoice') return 'bg-blue-50 text-brand-blue border border-blue-100';
    return 'bg-brand-mint/10 text-emerald-600 border border-brand-mint/20';
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col relative font-sans">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8 text-left">
        
        {/* Welcome Header */}
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-sm flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 relative overflow-hidden">
          <div className="absolute top-0 right-0 w-40 h-40 bg-brand-cyan/5 rounded-full blur-2xl pointer-events-none"></div>
          <div className="relative z-10">
            <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              Welcome back, <span className="bg-gradient-to-r from-brand-blue to-brand-cyan bg-clip-text text-transparent">{user?.name || 'User'}</span>
              <Sparkles className="w-5 h-5 text-brand-cyan" />
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1 font-semibold">Create professional invoices and quotations effortlessly.</p>
          </div>
          <button
            onClick={handleViewTemplates}
            className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold shadow-md cursor-pointer transition-colors"
          >
            <Plus className="w-4 h-4" />
            Create New Document
          </button>
        </div>

        {/* Quick Stats Grid (4 items) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <div className="bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Total Invoices</span>
              <FileText className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{totalInvoices}</div>
            <p className="text-[9px] text-slate-450 mt-1.5 font-bold uppercase tracking-wider">Generated files</p>
          </div>

          <div className="bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Total Quotations</span>
              <Layout className="w-4 h-4 text-brand-cyan" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{totalQuotations}</div>
            <p className="text-[9px] text-slate-455 mt-1.5 font-bold uppercase tracking-wider">Active estimates</p>
          </div>

          <div className="bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Draft Documents</span>
              <FolderSync className="w-4 h-4 text-purple-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{totalDrafts}</div>
            <p className="text-[9px] text-slate-450 mt-1.5 font-bold uppercase tracking-wider">Saved drafts</p>
          </div>

          <div className="bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Downloads</span>
              <FolderDown className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{totalDownloads}</div>
            <p className="text-[9px] text-slate-450 mt-1.5 font-bold uppercase tracking-wider">Ready layouts</p>
          </div>
        </div>

        {/* Quick Actions Grid (4 items) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          <button 
            onClick={handleCreateInvoiceAction}
            className="group bg-white border border-slate-200/80 p-5 rounded-3xl shadow-sm text-left hover:border-brand-blue hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center text-brand-blue mb-4">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm group-hover:text-brand-blue transition-colors">Create Invoice</h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-normal font-semibold">Start generating a compliant tax invoice sheet.</p>
            </div>
          </button>

          <button 
            onClick={handleCreateQuotationAction}
            className="group bg-white border border-slate-200/80 p-5 rounded-3xl shadow-sm text-left hover:border-brand-cyan hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="w-9 h-9 rounded-xl bg-brand-cyan/10 flex items-center justify-center text-brand-cyan mb-4">
              <PlusCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm group-hover:text-brand-cyan transition-colors">Create Quotation</h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-normal font-semibold">Draft terms and scope of work details.</p>
            </div>
          </button>

          <button 
            onClick={handleViewTemplates}
            className="group bg-white border border-slate-200/80 p-5 rounded-3xl shadow-sm text-left hover:border-brand-mint hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="w-9 h-9 rounded-xl bg-brand-mint/10 flex items-center justify-center text-emerald-600 mb-4">
              <Layout className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm group-hover:text-brand-mint transition-colors">View Templates</h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-normal font-semibold">Browse the 10 visual A4 document catalog.</p>
            </div>
          </button>

          <button 
            onClick={handleProfileSettings}
            className="group bg-white border border-slate-200/80 p-5 rounded-3xl shadow-sm text-left hover:border-slate-400 hover:shadow-md transition-all cursor-pointer flex flex-col justify-between"
          >
            <div className="w-9 h-9 rounded-xl bg-rose-50 flex items-center justify-center text-rose-550 mb-4">
              <Settings className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-extrabold text-slate-900 text-sm group-hover:text-slate-700 transition-colors">Profile Settings</h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-normal font-semibold">Set up default company logo & details.</p>
            </div>
          </button>
        </div>

        {/* Analytics & Layout Switcher row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Visual Trends Chart (Stripe-like) */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
            <div className="flex justify-between items-center mb-6">
              <div>
                <h3 className="font-black text-slate-950 text-sm uppercase tracking-wider">Revenue & Invoicing Trends</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Real-time statistics of Paid billing records.</p>
              </div>
              <span className="text-xs font-bold text-slate-500 bg-slate-100 px-3 py-1 rounded-full flex items-center gap-1"><TrendingUp className="w-4 h-4 text-emerald-500" /> Active data</span>
            </div>

            {/* Custom visual SVG Chart */}
            <div className="relative h-56 w-full flex items-end">
              <svg className="absolute inset-0 w-full h-full" viewBox="0 0 500 200" preserveAspectRatio="none">
                {/* Area Gradient fill */}
                <defs>
                  <linearGradient id="chartGlow" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#007BFF" stopOpacity="0.12" />
                    <stop offset="100%" stopColor="#00C6FF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M 0,200 L 0,150 Q 80,60 160,110 T 320,50 T 480,90 T 500,80 L 500,200 Z" fill="url(#chartGlow)" />
                {/* Trend line */}
                <path d="M 0,150 Q 80,60 160,110 T 320,50 T 480,90 T 500,80" fill="none" stroke="#007BFF" strokeWidth="3" strokeLinecap="round" />
              </svg>
              {/* Overlay labels */}
              <div className="absolute left-4 bottom-4 text-[9px] font-bold text-slate-400 flex flex-col gap-4 font-mono select-none">
                <p>₹200k</p>
                <p>₹100k</p>
                <p>₹0k</p>
              </div>
              <div className="absolute right-4 bottom-4 text-[9px] font-bold text-slate-400 uppercase font-mono select-none">
                Jan - Jun 2026
              </div>
            </div>
          </div>

          {/* Quick info pane */}
          <div className="lg:col-span-4 bg-slate-900 text-white rounded-3xl p-6 shadow-sm relative overflow-hidden h-72 flex flex-col justify-between">
            <div className="absolute top-[-10%] right-[-10%] w-40 h-40 bg-brand-cyan/20 rounded-full blur-2xl pointer-events-none"></div>
            <div>
              <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center mb-4 border border-white/10">
                <Sparkles className="w-5 h-5 text-brand-cyan" />
              </div>
              <h3 className="text-base font-extrabold text-white">Unlock Professional features</h3>
              <p className="text-[11px] text-slate-300 mt-2 leading-relaxed font-semibold">
                Setup your company profile defaults and bank settle sheets to automatically populate custom templates upon initialization.
              </p>
            </div>
            <button
              onClick={handleProfileSettings}
              className="w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold transition-all shadow cursor-pointer text-center"
            >
              Configure Profile Defaults
            </button>
          </div>
        </div>

        {/* Dashboard Tabs Toolbar */}
        <div className="border-b border-slate-200 pb-3 flex items-center gap-6 text-sm font-semibold select-none mt-6">
          <button 
            onClick={() => setActiveTab('all')} 
            className={`cursor-pointer pb-2 border-b-2 transition-colors ${activeTab === 'all' ? 'border-slate-950 text-slate-950 font-bold' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
          >
            Recent Activity
          </button>
          <button 
            onClick={() => setActiveTab('drafts')} 
            className={`cursor-pointer pb-2 border-b-2 transition-colors ${activeTab === 'drafts' ? 'border-slate-950 text-slate-950 font-bold' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
          >
            Saved Drafts ({drafts.length})
          </button>
          <button 
            onClick={() => setActiveTab('documents')} 
            className={`cursor-pointer pb-2 border-b-2 transition-colors ${activeTab === 'documents' ? 'border-slate-950 text-slate-950 font-bold' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
          >
            Generated Documents ({documents.length})
          </button>
          <button 
            onClick={() => setActiveTab('profile')} 
            className={`cursor-pointer pb-2 border-b-2 transition-colors ${activeTab === 'profile' ? 'border-slate-950 text-slate-950 font-bold' : 'border-transparent text-slate-400 hover:text-slate-600'}`}
          >
            Company Profile
          </button>
        </div>

        {/* Tab Contents Panel */}
        <div className="w-full">
          <AnimatePresence mode="wait">
            
            {/* 1. All/Recent Activity View */}
            {activeTab === 'all' && (
              <motion.div
                key="all"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <div className="flex justify-between items-center mb-2">
                  <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">Recently Generated Documents</h2>
                  <span className="text-[9px] bg-slate-100 px-2 py-0.5 rounded text-slate-500 font-bold uppercase tracking-wide">Latest Updates</span>
                </div>

                {documents.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {documents.slice(0, 4).map((doc) => (
                      <div 
                        key={doc.id}
                        className="bg-white border border-slate-200 p-5 rounded-3xl flex items-center justify-between shadow-sm hover:shadow-md transition-shadow"
                      >
                        <div className="flex items-center gap-3 text-left">
                          <div className="w-9 h-9 rounded-xl bg-slate-50 flex items-center justify-center font-black text-slate-500 text-xs">
                            IX
                          </div>
                          <div>
                            <h4 className="font-extrabold text-slate-900 text-sm leading-tight">{doc.number}</h4>
                            <p className="text-[11px] text-slate-450 mt-0.5 font-semibold leading-normal">{doc.clientName} | {doc.date}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-4">
                          <div className="text-right">
                            <p className="font-extrabold text-slate-900 text-sm">₹ {doc.amount.toLocaleString()}</p>
                            <span className={`inline-block text-[8px] font-bold px-2 py-0.5 mt-1 rounded-full uppercase tracking-wider ${getStatusBadgeColor(doc.type)}`}>
                              {doc.type}
                            </span>
                          </div>
                          <button
                            onClick={() => {
                              localStorage.setItem('invoicex_draft', JSON.stringify({
                                templateId: doc.templateId,
                                company: company,
                                client: { name: doc.clientName, address: '' },
                                details: { number: doc.number, date: doc.date, docType: doc.type, currency: '₹' },
                                items: [{ name: 'Digital Marketing', quantity: 1, price: doc.amount }],
                                totals: { grandTotal: doc.amount, subtotal: doc.amount }
                              }));
                              setTemplateId(doc.templateId);
                              navigate('/preview');
                            }}
                            className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer transition-colors"
                            title="Preview File"
                          >
                            <ArrowUpRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-3xl py-12 px-6 text-center">
                    <p className="text-slate-400 font-semibold italic text-sm">No activity recorded yet. Select a template and create a bill.</p>
                  </div>
                )}
              </motion.div>
            )}

            {/* 2. Saved Drafts list */}
            {activeTab === 'drafts' && (
              <motion.div
                key="drafts"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <div className="flex justify-between items-center mb-2">
                  <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">Your Saved Drafts</h2>
                  <span className="text-[9px] bg-slate-100 px-2 py-0.5 rounded text-slate-500 font-bold uppercase tracking-wide">{drafts.length} total drafts</span>
                </div>

                {drafts.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {drafts.map((d) => (
                      <div 
                        key={d.id}
                        className="bg-white border border-slate-200 p-5 rounded-3xl flex items-center justify-between shadow-sm hover:shadow-md transition-shadow"
                      >
                        <div className="text-left">
                          <h4 className="font-extrabold text-slate-900 text-sm leading-tight">{d.title}</h4>
                          <p className="text-[11px] text-slate-400 mt-1 font-semibold">Edited: {d.date} | Template: {d.templateId}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleOpenDraft(d)}
                            className="px-3.5 py-1.5 bg-slate-950 hover:bg-brand-blue text-white text-[10px] font-bold rounded-lg transition-colors cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteDraft(d.id)}
                            className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                            title="Delete Draft"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-3xl py-12 px-6 text-center">
                    <p className="text-slate-400 font-semibold italic text-sm">No drafts saved. Create document data and click Save Draft.</p>
                  </div>
                )}
              </motion.div>
            )}

            {/* 3. Generated Documents list */}
            {activeTab === 'documents' && (
              <motion.div
                key="documents"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="space-y-4"
              >
                <div className="flex justify-between items-center mb-2">
                  <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">Export History</h2>
                  <span className="text-[9px] bg-slate-100 px-2 py-0.5 rounded text-slate-500 font-bold uppercase tracking-wide">{documents.length} files</span>
                </div>

                {documents.length > 0 ? (
                  <div className="overflow-x-auto border border-slate-200 rounded-3xl bg-white shadow-sm">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                          <th className="p-4">Type</th>
                          <th className="p-4">Doc No.</th>
                          <th className="p-4">Client Name</th>
                          <th className="p-4">Date</th>
                          <th className="p-4 text-right">Grand Total</th>
                          <th className="p-4 text-center">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-slate-700">
                        {documents.map((doc) => (
                          <tr key={doc.id} className="hover:bg-slate-50/50">
                            <td className="p-4 capitalize">
                              <span className={`inline-block text-[8px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide ${getStatusBadgeColor(doc.type)}`}>
                                {doc.type}
                              </span>
                            </td>
                            <td className="p-4 font-bold text-slate-900">{doc.number}</td>
                            <td className="p-4 font-semibold text-slate-800">{doc.clientName}</td>
                            <td className="p-4 text-slate-450 font-semibold">{doc.date}</td>
                            <td className="p-4 text-right font-bold text-slate-900">₹ {doc.amount.toLocaleString()}</td>
                            <td className="p-4 text-center">
                              <button
                                onClick={() => {
                                  localStorage.setItem('invoicex_draft', JSON.stringify({
                                    templateId: doc.templateId,
                                    company: company,
                                    client: { name: doc.clientName, address: '' },
                                    details: { number: doc.number, date: doc.date, docType: doc.type, currency: '₹' },
                                    items: [{ name: 'Digital Marketing', quantity: 1, price: doc.amount }],
                                    totals: { grandTotal: doc.amount, subtotal: doc.amount }
                                  }));
                                  setTemplateId(doc.templateId);
                                  navigate('/preview');
                                }}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-blue hover:underline cursor-pointer"
                              >
                                View <ArrowUpRight className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bg-white border border-slate-200 rounded-3xl py-12 px-6 text-center">
                    <p className="text-slate-400 font-semibold italic text-sm">No generated documents yet.</p>
                  </div>
                )}
              </motion.div>
            )}

            {/* 4. Company Profile Management */}
            {activeTab === 'profile' && (
              <motion.div
                key="profile"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6"
              >
                <div className="pb-3 border-b border-slate-100 flex justify-between items-center text-left">
                  <div>
                    <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest">Default Company Information</h3>
                    <p className="text-[11px] text-slate-400 mt-0.5 font-semibold">These settings automatically fill in the header block when generating documents.</p>
                  </div>
                  <Building className="w-5 h-5 text-slate-400 animate-pulse" />
                </div>

                {profileSuccess && (
                  <div className="p-3 bg-emerald-50 border border-emerald-100 rounded-xl text-[11px] font-bold text-emerald-600 text-left">
                    Profile successfully updated!
                  </div>
                )}

                <form onSubmit={handleSaveProfile} className="space-y-4 text-left">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Company Name</label>
                      <input
                        type="text"
                        value={company.name}
                        onChange={(e) => updateCompany('name', e.target.value)}
                        className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">GSTIN Number</label>
                      <input
                        type="text"
                        value={company.gstNumber}
                        onChange={(e) => updateCompany('gstNumber', e.target.value)}
                        className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors uppercase font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Company State</label>
                      <input
                        type="text"
                        value={company.state}
                        onChange={(e) => updateCompany('state', e.target.value)}
                        className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Address</label>
                    <textarea
                      rows="2"
                      value={company.address}
                      onChange={(e) => updateCompany('address', e.target.value)}
                      className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                    ></textarea>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Phone Number</label>
                      <input
                        type="text"
                        value={company.phone}
                        onChange={(e) => updateCompany('phone', e.target.value)}
                        className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Billing Email</label>
                      <input
                        type="email"
                        value={company.email}
                        onChange={(e) => updateCompany('email', e.target.value)}
                        className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Website</label>
                      <input
                        type="text"
                        value={company.website}
                        onChange={(e) => updateCompany('website', e.target.value)}
                        className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">Bank Settlement Details</label>
                    <textarea
                      rows="2"
                      value={company.bankDetails}
                      onChange={(e) => updateCompany('bankDetails', e.target.value)}
                      className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 focus:bg-white transition-colors font-semibold"
                    ></textarea>
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl text-white bg-slate-950 hover:bg-brand-blue text-xs font-bold cursor-pointer transition-colors shadow-sm"
                    >
                      Save Company Profile
                    </button>
                  </div>
                </form>
              </motion.div>
            )}

          </AnimatePresence>
        </div>

      </main>
      <Footer />
    </div>
  );
}
