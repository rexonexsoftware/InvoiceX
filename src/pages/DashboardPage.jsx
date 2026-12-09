import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText,
  Layout,
  FolderSync,
  FolderDown,
  ArrowUpRight,
  Trash2,
  Sparkles,
  Plus,
  Settings,
  TrendingUp,
  PlusCircle,
  Pencil,
  Wallet,
  IndianRupee
} from 'lucide-react';
import VerifyEmailBanner from '../components/VerifyEmailBanner';
import PaymentsModal from '../components/PaymentsModal';
import SetupWizard from '../components/SetupWizard';
import { getViewAs } from '../utils/viewAs';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

function formatShortInr(n) {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000) return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000) return `₹${(n / 1000).toFixed(1)}k`;
  return `₹${Math.round(n)}`;
}

export default function DashboardPage() {
  const navigate = useNavigate();
  const { 
    user, 
    documents, 
    drafts, 
    deleteDraft, 
    deleteDocument,
    setDocuments,
    refreshDocuments,
    setTemplateId,
    company,
    profile,
  } = useDocument();

  // Payments dialog for one invoice
  const [paymentsDoc, setPaymentsDoc] = useState(null);
  // Always show current balances and Overdue status
  React.useEffect(() => { refreshDocuments(); }, [refreshDocuments]);

  // Plan & usage summary for the side card (same data as the Account page)
  const [account, setAccount] = useState(null);
  const [wizardClosed, setWizardClosed] = useState(false);
  React.useEffect(() => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    fetch('/api/account', { headers: { 'Authorization': `Bearer ${token}` } })
      .then(r => (r.ok ? r.json() : null))
      .then(setAccount)
      .catch(() => {});
  }, []);

  React.useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  const [activeTab, setActiveTab] = useState('all'); // 'all', 'drafts', 'documents'

  // Statistics calculations
  // Last 6 months of invoice totals (by invoice date), with the paid part
  const monthly = React.useMemo(() => {
    const now = new Date();
    const months = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push({
        key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
        label: d.toLocaleDateString('en-IN', { month: 'short' }),
        total: 0,
        paid: 0,
      });
    }
    for (const doc of documents) {
      if (doc.type !== 'invoice' || doc.status === 'Cancelled' || !doc.date) continue;
      const m = months.find(x => x.key === String(doc.date).slice(0, 7));
      if (!m) continue;
      const amount = Number(doc.amount) || 0;
      m.total += amount;
      m.paid += Math.min(amount, Number(doc.amount_paid) || 0);
    }
    return months;
  }, [documents]);
  const monthlyMax = Math.max(...monthly.map(m => m.total), 1);

  const totalInvoices = documents.filter(d => d.type === 'invoice').length;
  const totalQuotations = documents.filter(d => d.type === 'quotation').length;
  const totalDrafts = drafts.length;
  // Money still owed on invoices (not cancelled), and how much of it is overdue
  const openInvoices = documents.filter(d => d.type === 'invoice' && Number(d.balance) > 0);
  const amountDue = openInvoices.reduce((sum, d) => sum + Number(d.balance), 0);
  const overdueDocs = openInvoices.filter(d => d.status === 'Overdue');
  const overdueAmount = overdueDocs.reduce((sum, d) => sum + Number(d.balance), 0);
  const downloads30d = account?.usage?.downloads_30d ?? 0;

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
    navigate('/account?tab=business');
  };

  const handleOpenDraft = (draft) => {
    localStorage.setItem('invoicex_draft', JSON.stringify(draft.data));
    setTemplateId(draft.templateId);
    navigate(`/builder/${draft.templateId}`);
  };

  // Badge colour for the document type (invoice / quotation)
  const getStatusBadgeColor = (type) => (type === 'quotation'
    ? 'bg-violet-50 text-violet-700 border border-violet-100'
    : 'bg-blue-50 text-blue-700 border border-blue-100');

  const getStatusColor = (status) => {
    const s = (status || '').toLowerCase();
    if (s === 'paid' || s === 'accepted') {
      return 'bg-emerald-50 text-emerald-700 border border-emerald-100';
    }
    if (s === 'partially paid' || s === 'sent') {
      return 'bg-amber-50 text-amber-700 border border-amber-100';
    }
    if (s === 'overdue' || s === 'rejected' || s === 'expired') {
      return 'bg-rose-50 text-rose-700 border border-rose-100';
    }
    if (s === 'converted') {
      return 'bg-indigo-50 text-indigo-700 border border-indigo-100';
    }
    return 'bg-slate-50 text-slate-700 border border-slate-200';
  };

  const handleConvertQuotation = async (quotationId) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    try {
      const res = await fetch(`/api/documents/convert/${quotationId}`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        localStorage.setItem('invoicex_draft', JSON.stringify(data.invoiceData));
        setTemplateId(data.invoiceData.templateId);
        alert('Quotation successfully converted to Invoice Draft!');
        navigate(`/builder/${data.invoiceData.templateId}`);
      } else {
        const err = await res.json();
        alert(`Conversion failed: ${err.error || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('Error converting quotation:', err);
      alert('Error converting quotation.');
    }
  };

  const handleStatusChange = async (docId, newStatus) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    // Paid / Partially Paid come from recorded payments: open the payments dialog instead
    const target = documents.find(d => d.id === docId);
    if (target?.type === 'invoice' && (newStatus === 'Paid' || newStatus === 'Partially Paid')) {
      setPaymentsDoc(target);
      return;
    }
    try {
      const res = await fetch(`/api/documents/${docId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ status: newStatus })
      });
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setDocuments(prev => prev.map(d => {
          if (d.id !== docId) return d;
          const paid = data.amount_paid !== undefined ? Number(data.amount_paid) : Number(d.amount_paid) || 0;
          const status = data.status || newStatus;
          return { ...d, status, amount_paid: paid, balance: d.type === 'invoice' && status !== 'Cancelled' ? Number(d.amount) - paid : 0 };
        }));
        if (data.status && data.status !== newStatus && data.message) alert(data.message);
      } else {
        const err = await res.json();
        alert(`Failed to update status: ${err.error || 'Unknown error'}`);
      }
    } catch (err) {
      console.error('Error updating status:', err);
    }
  };

  // Opens a saved document. It keeps its id, so saving again updates it instead of making a copy.
  const openDocument = (doc, mode) => {
    const data = doc.data ? { ...doc.data } : {
      templateId: doc.templateId,
      company: company,
      client: { name: doc.clientName, address: '' },
      details: { number: doc.number, date: doc.date, docType: doc.type, currency: '₹', gstEnabled: true },
      items: [{ name: doc.title || 'Item', quantity: 1, price: Number(doc.amount) }],
    };
    data.details = { ...(data.details || {}), documentId: doc.id, status: doc.status || data.details?.status };
    localStorage.setItem('invoicex_draft', JSON.stringify(data));
    setTemplateId(doc.templateId);
    navigate(mode === 'edit' ? `/builder/${doc.templateId}` : '/preview');
  };
  const handleViewDocument = (doc) => openDocument(doc, 'view');

  const handleDeleteDocument = async (doc) => {
    const label = `${doc.type === 'quotation' ? 'quotation' : 'invoice'} ${doc.number}`;
    const advice = doc.type === 'invoice'
      ? '\n\nIf you already sent this invoice to your client, consider changing its status to Cancelled instead, so your records stay complete.'
      : '';
    if (!confirm(`Delete ${label}? This can't be undone.${advice}`)) return;
    const r = await deleteDocument(doc.id);
    if (!r.ok) alert(r.error);
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col relative font-sans">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col gap-8 text-left">
        
        {account && !account.user.email_verified && account.user.role !== 'superadmin' && (
          <VerifyEmailBanner email={account.user.email} />
        )}

        {account && profile && !account.user.onboarded && !wizardClosed && account.user.role !== 'superadmin' && !getViewAs() && (
          <SetupWizard name={account.user.name} onClose={() => setWizardClosed(true)} />
        )}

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

        {/* Quick Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-6">
          <div className="col-span-2 md:col-span-1 bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Amount Due</span>
              <IndianRupee className="w-4 h-4 text-rose-500" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">₹{amountDue.toLocaleString('en-IN', { maximumFractionDigits: 0 })}</div>
            <p className={`text-[9px] mt-1.5 font-bold uppercase tracking-wider ${overdueDocs.length ? 'text-rose-600' : 'text-slate-450'}`}>
              {overdueDocs.length
                ? `₹${overdueAmount.toLocaleString('en-IN', { maximumFractionDigits: 0 })} overdue · ${overdueDocs.length} invoice${overdueDocs.length === 1 ? '' : 's'}`
                : `${openInvoices.length} unpaid invoice${openInvoices.length === 1 ? '' : 's'}`}
            </p>
          </div>

          <div className="bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Total Invoices</span>
              <FileText className="w-4 h-4 text-brand-blue" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{totalInvoices}</div>
            <p className="text-[9px] text-slate-450 mt-1.5 font-bold uppercase tracking-wider">Saved invoices</p>
          </div>

          <div className="bg-white border border-slate-200/85 p-5 sm:p-6 rounded-3xl shadow-sm">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-[10px] font-bold uppercase tracking-wider">Total Quotations</span>
              <Layout className="w-4 h-4 text-brand-cyan" />
            </div>
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{totalQuotations}</div>
            <p className="text-[9px] text-slate-455 mt-1.5 font-bold uppercase tracking-wider">Saved quotations</p>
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
            <div className="text-2xl font-black text-slate-900 tracking-tight mt-2.5">{downloads30d}</div>
            <p className="text-[9px] text-slate-450 mt-1.5 font-bold uppercase tracking-wider">In the last 30 days</p>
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
              <p className="text-[10px] text-slate-450 mt-1 leading-normal font-semibold">Browse the A4 invoice and quotation designs.</p>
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
              <h4 className="font-extrabold text-slate-900 text-sm group-hover:text-slate-700 transition-colors">Business Defaults</h4>
              <p className="text-[10px] text-slate-450 mt-1 leading-normal font-semibold">Company details, logo, notes, terms & numbering.</p>
            </div>
          </button>
        </div>

        {/* Analytics & Layout Switcher row */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Monthly invoice totals, from this customer's own invoices */}
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
            <div className="flex justify-between items-start gap-4 mb-6">
              <div>
                <h3 className="font-black text-slate-950 text-sm uppercase tracking-wider">Invoiced in the last 6 months</h3>
                <p className="text-[11px] text-slate-400 mt-0.5">Totals of your invoices by invoice date (cancelled invoices are left out).</p>
              </div>
              <div className="flex items-center gap-3 text-[10px] font-bold text-slate-500 shrink-0">
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-brand-blue/25" /> Invoiced</span>
                <span className="flex items-center gap-1"><span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" /> Paid</span>
              </div>
            </div>

            {monthly.some(m => m.total > 0) ? (
              <div className="h-56 flex items-end gap-3">
                {monthly.map(m => (
                  <div key={m.key} className="flex-1 h-full flex flex-col justify-end items-center gap-2 min-w-0">
                    <span className="text-[10px] font-bold text-slate-700 truncate max-w-full">{m.total > 0 ? formatShortInr(m.total) : ''}</span>
                    <div className="w-full max-w-[56px] relative rounded-t-lg bg-brand-blue/20 overflow-hidden" style={{ height: `${Math.max(m.total / monthlyMax * 100, m.total > 0 ? 3 : 0)}%` }}
                      title={`${m.label}: ₹${m.total.toLocaleString('en-IN')} invoiced, ₹${m.paid.toLocaleString('en-IN')} paid`}>
                      <div className="absolute bottom-0 left-0 right-0 bg-emerald-500" style={{ height: m.total ? `${(m.paid / m.total) * 100}%` : 0 }} />
                    </div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase">{m.label}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="h-56 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-2xl px-6">
                <TrendingUp className="w-6 h-6 text-slate-300 mb-2" />
                <p className="text-xs font-bold text-slate-500">No invoices in the last 6 months yet</p>
                <p className="text-[11px] text-slate-400 mt-1">Your monthly totals will appear here as you create invoices. Record payments to see what you've collected.</p>
              </div>
            )}
          </div>

          {/* Plan & usage */}
          <div className="lg:col-span-4 bg-slate-900 text-white rounded-3xl p-6 shadow-sm relative overflow-hidden min-h-72 flex flex-col justify-between">
            <div className="absolute top-[-10%] right-[-10%] w-40 h-40 bg-brand-cyan/20 rounded-full blur-2xl pointer-events-none"></div>
            <div className="relative">
              <div className="flex items-center justify-between mb-4">
                <div className="w-9 h-9 rounded-xl bg-white/5 flex items-center justify-center border border-white/10">
                  <Sparkles className="w-5 h-5 text-brand-cyan" />
                </div>
                {account?.plan?.days_left != null && (
                  <span className="text-[10px] font-bold px-2.5 py-1 rounded-full bg-white/10 text-slate-200">
                    {account.plan.days_left} day{account.plan.days_left === 1 ? '' : 's'} left
                  </span>
                )}
              </div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Your plan</p>
              <h3 className="text-lg font-extrabold text-white mt-0.5">{account?.plan?.name || '…'}</h3>
              {account && (
                <div className="mt-4 space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] font-semibold text-slate-300 mb-1.5">
                      <span>Downloads (last 30 days)</span>
                      <span className="text-white font-bold">
                        {account.plan.download_limit === -1
                          ? `${account.usage.downloads_30d} · Unlimited`
                          : `${account.usage.downloads_30d} / ${account.plan.download_limit}`}
                      </span>
                    </div>
                    {account.plan.download_limit !== -1 && (
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div className="h-full rounded-full bg-brand-cyan"
                          style={{ width: `${Math.min(100, (account.usage.downloads_30d / Math.max(1, account.plan.download_limit)) * 100)}%` }} />
                      </div>
                    )}
                  </div>
                  <div className="flex justify-between text-[11px] font-semibold text-slate-300">
                    <span>Templates included</span>
                    <span className="text-white font-bold">{account.templates.included} of {account.templates.total}</span>
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => navigate('/account')}
              className="relative w-full mt-5 py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-950 text-xs font-bold transition-all shadow cursor-pointer text-center"
            >
              Manage plan & account
            </button>
            <button
              onClick={() => navigate('/help')}
              className="relative w-full mt-2 py-2 rounded-xl text-slate-300 hover:text-white text-[11px] font-bold cursor-pointer text-center"
            >
              Help & quick guide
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
                            <p className="font-extrabold text-slate-900 text-sm">₹ {Number(doc.amount).toLocaleString('en-IN')}</p>
                            <span className={`inline-block text-[8px] font-bold px-2 py-0.5 mt-1 rounded-full uppercase tracking-wider ${getStatusColor(doc.status, doc.type)}`}>
                              {doc.status || (doc.type === 'invoice' ? 'Issued' : 'Sent')}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            {doc.type === 'quotation' && (doc.status || 'Sent') === 'Accepted' && (
                              <button
                                onClick={() => handleConvertQuotation(doc.id)}
                                className="px-2 py-1 bg-indigo-650 hover:bg-brand-blue text-white text-[9px] font-extrabold rounded-lg uppercase tracking-wide cursor-pointer transition-colors shadow-sm"
                                title="Convert to Tax Invoice"
                              >
                                Convert
                              </button>
                            )}
                            <button
                              onClick={() => handleViewDocument(doc)}
                              className="p-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-500 cursor-pointer transition-colors"
                              title="Preview File"
                            >
                              <ArrowUpRight className="w-4 h-4" />
                            </button>
                          </div>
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
                          <th className="p-4">Status & Tracking</th>
                          <th className="p-4 text-right">Grand Total</th>
                          <th className="p-4 text-right">Balance Due</th>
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
                            <td className="p-4">
                              <select
                                value={doc.status || (doc.type === 'invoice' ? 'Issued' : 'Sent')}
                                onChange={(e) => handleStatusChange(doc.id, e.target.value)}
                                className={`text-[10px] font-bold px-2 py-1 rounded-lg border cursor-pointer focus:outline-none focus:border-brand-blue ${getStatusColor(doc.status, doc.type)}`}
                              >
                                {doc.type === 'invoice' ? (
                                  <>
                                    <option value="Issued">Issued</option>
                                    <option value="Paid">Paid</option>
                                    <option value="Partially Paid">Partially Paid</option>
                                    <option value="Overdue" disabled>Overdue (automatic)</option>
                                    <option value="Cancelled">Cancelled</option>
                                  </>
                                ) : (
                                  <>
                                    <option value="Sent">Sent</option>
                                    <option value="Accepted">Accepted</option>
                                    <option value="Rejected">Rejected</option>
                                    <option value="Expired">Expired</option>
                                    <option value="Converted" disabled>Converted</option>
                                  </>
                                )}
                              </select>
                            </td>
                            <td className="p-4 text-right font-bold text-slate-900">₹ {Number(doc.amount).toLocaleString('en-IN')}</td>
                            <td className={`p-4 text-right font-bold ${Number(doc.balance) > 0 ? (doc.status === 'Overdue' ? 'text-rose-600' : 'text-slate-900') : 'text-slate-400'}`}>
                              {doc.type !== 'invoice' ? '—' : Number(doc.balance) > 0 ? `₹ ${Number(doc.balance).toLocaleString('en-IN')}` : doc.status === 'Cancelled' ? '—' : 'Paid'}
                            </td>
                            <td className="p-4 text-center flex items-center justify-center gap-1.5">
                              {doc.type === 'invoice' && (
                                <button
                                  onClick={() => setPaymentsDoc(doc)}
                                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 text-emerald-700 hover:text-white text-[10px] font-bold transition-colors cursor-pointer"
                                  title="Record payments and get receipts"
                                >
                                  <Wallet className="w-3 h-3" /> Payments
                                </button>
                              )}
                              {doc.type === 'quotation' && (doc.status || 'Sent') === 'Accepted' && (
                                <button
                                  onClick={() => handleConvertQuotation(doc.id)}
                                  className="px-2 py-0.5 bg-indigo-600 hover:bg-brand-blue text-white text-[9px] font-extrabold rounded uppercase tracking-wider transition-colors cursor-pointer"
                                  title="Convert to Invoice"
                                >
                                  Convert
                                </button>
                              )}
                              <button
                                onClick={() => handleViewDocument(doc)}
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-brand-blue hover:underline cursor-pointer"
                              >
                                View <ArrowUpRight className="w-3 h-3" />
                              </button>
                              <button
                                onClick={() => openDocument(doc, 'edit')}
                                className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-900 cursor-pointer"
                                title="Edit"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => handleDeleteDocument(doc)}
                                className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                                title="Delete"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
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
          </AnimatePresence>
        </div>

      </main>
      <Footer />

      {paymentsDoc && (
        <PaymentsModal
          docId={paymentsDoc.id}
          onClose={() => setPaymentsDoc(null)}
          onChanged={() => refreshDocuments()}
        />
      )}
    </div>
  );
}
