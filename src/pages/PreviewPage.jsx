import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import InvoiceMockup from '../components/InvoiceMockup';
import A4Page from '../components/A4Page';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { downloadAsPDF, downloadAsImage } from '../utils/exportUtils';
import { ShareModal, EmailModal } from '../components/ShareDocumentModals';
import PaymentsModal from '../components/PaymentsModal';
import { 
  ArrowLeft, 
  Settings2, 
  Download, 
  Printer, 
  Save, 
  Copy, 
  ArrowUpRight, 
  ChevronDown,
  Crown,
  Share2,
  Mail,
  Loader2,
  Wallet
} from 'lucide-react';

export default function PreviewPage() {
  const navigate = useNavigate();
  const {
    user,
    templateId,
    company,
    client,
    details,
    items,
    notes,
    terms,
    signature,
    totals,
    styling,
    layout,
    saveDraft,
    loadDraft,
    addDocument,
    updateDetails,
    saveCurrentDocument,
    checkAndLogDownload
  } = useDocument();
  const [saveError, setSaveError] = useState('');

  const [showLimitModal, setShowLimitModal] = useState(false);
  const [limitExceededError, setLimitExceededError] = useState('');
  const [isCustomizationEnabled, setIsCustomizationEnabled] = useState(true);

  React.useEffect(() => {
    const fetchFeatureFlags = async () => {
      try {
        const token = localStorage.getItem('invoicex_token');
        if (!token) return;
        const res = await fetch('/api/feature-flags', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const flags = await res.json();
          const customizationFlag = flags.find(f => f.flag_key === 'template_customization');
          if (customizationFlag) {
            setIsCustomizationEnabled(customizationFlag.is_enabled === 1);
          }
        }
      } catch (err) {
        console.error('Error fetching feature flags:', err);
      }
    };
    fetchFeatureFlags();
  }, []);

  React.useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  // Load draft on mount to restore active document context
  React.useEffect(() => {
    loadDraft();
  }, [loadDraft]);

  // Save this document to the dashboard. Each document gets a permanent id the first time,
  // so later edits (even a changed number) update it instead of creating a copy.
  React.useEffect(() => {
    if (!details.number || !client.name) return;
    if (!details.documentId) {
      const newId = `doc-${crypto.randomUUID()}`;
      updateDetails('documentId', newId);
      try {
        const open = JSON.parse(localStorage.getItem('invoicex_draft') || 'null');
        if (open?.details) {
          open.details.documentId = newId;
          localStorage.setItem('invoicex_draft', JSON.stringify(open));
        }
      } catch { /* the id is still kept in memory */ }
      return;
    }
    {
      addDocument({
        id: details.documentId,
        templateId,
        company,
        client,
        details: {
          ...details,
          status: details.docType === 'invoice' ? 'Issued' : 'Sent'
        },
        items,
        notes,
        terms,
        signature,
        styling,
        layout
      }).then(r => setSaveError(r && !r.ok ? r.error : ''));
    }
  }, [
    updateDetails,
    details.number,
    details.docType,
    client.name,
    totals.grandTotal,
    details.date,
    templateId,
    addDocument,
    company,
    client,
    details,
    items,
    notes,
    terms,
    signature,
    styling,
    layout
  ]);

  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [duplicateSuccess, setDuplicateSuccess] = useState(false);
  // Share / Email dialogs work on the saved document, so it is saved before they open
  const [shareDialog, setShareDialog] = useState(null); // { type: 'share' | 'email' | 'payments', docId }
  const [opening, setOpening] = useState('');

  const openShareDialog = async (type) => {
    setOpening(type);
    const saved = await saveCurrentDocument();
    setOpening('');
    if (!saved.ok) {
      setSaveError(saved.error);
      return;
    }
    setSaveError('');
    setShareDialog({ type, docId: saved.id });
  };

  const handlePrint = () => {
    window.print();
  };

  const handleSave = () => {
    saveDraft();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  // Start a new document with the same content and the next free number
  const handleDuplicate = async () => {
    const type = details.docType === 'quotation' ? 'quotation' : 'invoice';
    let number = '';
    try {
      const res = await fetch(`/api/account/next-number?type=${type}`, {
        headers: { 'Authorization': `Bearer ${localStorage.getItem('invoicex_token')}` }
      });
      if (res.ok) number = (await res.json()).number || '';
    } catch { /* leave the number for the user to fill in */ }
    const today = new Date().toISOString().split('T')[0];
    const copy = {
      templateId, company, client, items, notes, terms, signature, styling, layout,
      details: { ...details, number, date: today, documentId: undefined, convertedFrom: undefined, status: 'Draft' },
    };
    localStorage.setItem('invoicex_draft', JSON.stringify(copy));
    setDuplicateSuccess(true);
    setTimeout(() => navigate(`/builder/${templateId}`), 600);
  };

  // 1. Download PDF using html2canvas & jsPDF!
  const performDownload = async (format, downloadCallback) => {
    // A downloaded document is always saved first, so it shows on the dashboard and its number is used up
    const saved = await saveCurrentDocument();
    if (!saved.ok) {
      setSaveError(saved.error);
      return;
    }
    const check = await checkAndLogDownload(saved.id, format, templateId);
    if (check.success) {
      await downloadCallback();
    } else {
      setLimitExceededError(check.error || 'You have reached the monthly download limit for your plan. Please upgrade your subscription.');
      setShowLimitModal(true);
    }
  };

  const handleDownloadPDF = () => {
    performDownload('pdf', async () => {
      const element = document.getElementById('invoice-mockup-printable');
      const filename = details.number ? `${details.number}.pdf` : 'document.pdf';
      try {
        await downloadAsPDF(element, filename);
      } catch (err) {
        alert(`Could not export PDF: ${err.message || err}`);
      }
    });
    setDropdownOpen(false);
  };

  const handleDownloadImage = (format) => {
    performDownload('image', async () => {
      const element = document.getElementById('invoice-mockup-printable');
      const filename = details.number || 'document';
      try {
        await downloadAsImage(element, filename, format);
      } catch (err) {
        alert(`Could not export Image: ${err.message || err}`);
      }
    });
    setDropdownOpen(false);
  };

  const downloadAsDocxLocal = () => {
    const htmlString = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
      <head><title>Document</title><style>
        body { font-family: Arial, sans-serif; color: #333; }
        .header { border-bottom: 2px solid #007BFF; padding-bottom: 10px; margin-bottom: 20px; }
        .col-grid { width: 100%; }
        .col-half { width: 50%; vertical-align: top; }
        .table-items { width: 100%; border-collapse: collapse; margin-top: 20px; }
        .table-items th { background-color: #007BFF; color: white; padding: 8px; text-align: left; }
        .table-items td { padding: 8px; border-bottom: 1px solid #ddd; }
      </style></head>
      <body>
        <div class="header">
          <h2>${details.docType.toUpperCase()}: ${details.number}</h2>
          <p>Date: ${details.date} | Due Date: ${details.dueDate}</p>
        </div>
        <table class="col-grid">
          <tr>
            <td class="col-half">
              <h3>Billed From:</h3>
              <strong>${company.name}</strong><br/>
              ${company.address.replace(/\n/g, '<br/>')}<br/>
              Phone: ${company.phone}<br/>
              Email: ${company.email}
            </td>
            <td class="col-half">
              <h3>Billed To:</h3>
              <strong>${client.name}</strong><br/>
              ${client.companyName || ''}<br/>
              ${client.address.replace(/\n/g, '<br/>')}<br/>
              Phone: ${client.phone}<br/>
              Email: ${client.email}
            </td>
          </tr>
        </table>
        <table class="table-items">
          <thead>
            <tr><th>Item Description</th><th>Quantity</th><th>Rate</th><th>Total</th></tr>
          </thead>
          <tbody>
            ${items.map(item => `
              <tr>
                <td><strong>${item.name}</strong><br/>${item.description}</td>
                <td>${item.quantity}</td>
                <td>${details.currency} ${item.price}</td>
                <td>${details.currency} ${item.quantity * item.price}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div style="margin-top: 30px; text-align: right;">
          <p>Subtotal: ${details.currency} ${totals.subtotal}</p>
          <p>Tax Amount: ${details.currency} ${totals.taxAmount}</p>
          <p><strong>Grand Total: ${details.currency} ${totals.grandTotal}</strong></p>
        </div>
        <div style="margin-top: 50px;">
          <p><strong>Terms:</strong> ${terms}</p>
          <p><strong>Notes:</strong> ${notes}</p>
        </div>
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff' + htmlString], { type: 'application/msword' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${details.number}.doc`;
    link.click();
  };

  const handleDownloadWord = () => {
    performDownload('docx', () => {
      downloadAsDocxLocal();
    });
    setDropdownOpen(false);
  };

  const downloadAsExcelLocal = () => {
    let csv = '';
    csv += `Document Type,${details.docType.toUpperCase()}\n`;
    csv += `Document Number,${details.number || ''}\n`;
    csv += `Date,${details.date || ''}\n`;
    csv += `Due Date,${details.dueDate || ''}\n\n`;
    
    csv += `Billed From,Billed To\n`;
    csv += `"${company.name || ''}","${client.name || ''}"\n`;
    csv += `"${company.email || ''}","${client.email || ''}"\n`;
    csv += `"${company.phone || ''}","${client.phone || ''}"\n\n`;
    
    csv += `Item Name,Description,HSN/SAC,Price,Quantity,Tax (%),Total Amount\n`;
    
    items.forEach(item => {
      csv += `"${item.name || ''}","${item.description || ''}","${item.hsnCode || ''}",${item.price || 0},${item.quantity || 0},${item.tax || 0},${(item.price || 0) * (item.quantity || 0)}\n`;
    });
    
    csv += `\n`;
    csv += `,,,,,Subtotal,${totals.subtotal}\n`;
    csv += `,,,,,Tax Total,${totals.taxAmount}\n`;
    csv += `,,,,,Grand Total,${totals.grandTotal}\n`;
    
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${details.number || 'document'}.xls`;
    link.click();
  };

  const handleDownloadExcel = () => {
    performDownload('xlsx', () => {
      downloadAsExcelLocal();
    });
    setDropdownOpen(false);
  };


  return (
    <div className="w-full min-h-screen bg-slate-100 flex flex-col print:bg-white print:p-0">
      
      {/* Action Header Bar (hidden when printing) */}
      <div className="w-full bg-white border-b border-slate-200 sticky top-0 z-50 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-col md:flex-row justify-between items-center gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/template-builder/${templateId}`)}
              className="group inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
              <span>Edit details</span>
            </button>
            <span className="h-4 w-[1px] bg-slate-200"></span>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-450 uppercase tracking-wider">Preview:</span>
              <span className="text-xs font-mono font-black text-slate-800 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200 select-all">{details.number}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-end">
            
            {/* Quick Actions Panel: Icon-only Group */}
            <div className="flex items-center gap-1 bg-slate-50 p-1 rounded-2xl border border-slate-200/60">
              {/* Save draft */}
              <button
                onClick={handleSave}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group"
                title="Save Draft"
              >
                <Save className="w-4 h-4" />
                {saveSuccess ? (
                  <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap z-50">
                    Saved!
                  </span>
                ) : (
                  <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                    Save Draft
                  </span>
                )}
              </button>

              {/* Duplicate */}
              <button
                onClick={handleDuplicate}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group"
                title="Duplicate Document"
              >
                <Copy className="w-4 h-4" />
                {duplicateSuccess ? (
                  <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap z-50">
                    Opening copy…
                  </span>
                ) : (
                  <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                    Duplicate
                  </span>
                )}
              </button>

              {/* Share link / WhatsApp */}
              <button
                onClick={() => openShareDialog('share')}
                disabled={!!opening}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group disabled:opacity-60"
                title="Share link or WhatsApp"
              >
                {opening === 'share' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  Share / WhatsApp
                </span>
              </button>

              {/* Email */}
              <button
                onClick={() => openShareDialog('email')}
                disabled={!!opening}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group disabled:opacity-60"
                title="Email to client"
              >
                {opening === 'email' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mail className="w-4 h-4" />}
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  Email
                </span>
              </button>

              {/* Payments (invoices) */}
              {details.docType === 'invoice' && (
                <button
                  onClick={() => openShareDialog('payments')}
                  disabled={!!opening}
                  className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group disabled:opacity-60"
                  title="Record payments and get receipts"
                >
                  {opening === 'payments' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wallet className="w-4 h-4" />}
                  <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                    Payments
                  </span>
                </button>
              )}

              {/* Print */}
              <button
                onClick={handlePrint}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group"
                title="Print Document"
              >
                <Printer className="w-4 h-4" />
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  Print
                </span>
              </button>

            </div>

            {isCustomizationEnabled && (
              <>
                <span className="h-5 w-[1px] bg-slate-200 hidden sm:inline" />

                {/* Customize layout */}
                <button
                  onClick={() => {
                    const docId = details.number ? `draft-${details.number.replace(/\s+/g, '')}` : `draft-${Date.now()}`;
                    navigate(`/customize/${docId}`);
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 border border-blue-200 hover:border-blue-300 bg-blue-50/50 hover:bg-blue-50 text-xs font-bold text-blue-700 rounded-xl transition-all cursor-pointer shadow-sm hover:shadow"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  <span>Customize Design</span>
                </button>
              </>
            )}

            {/* Download dropdown */}
            <div className="relative">
              <button
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-slate-950 hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-all cursor-pointer shadow-md active:scale-98"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download</span>
                <ChevronDown className="w-3 h-3 opacity-80" />
              </button>

              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-50 text-left overflow-hidden">
                  <button
                    onClick={handleDownloadPDF}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>PDF Format</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={() => handleDownloadImage('png')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>PNG Image</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={() => handleDownloadImage('jpg')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>JPG Image</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={handleDownloadWord}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>DOC Word Document</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={handleDownloadExcel}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>Excel Spreadsheet (XLS)</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {saveError && (
        <div className="w-full bg-rose-50 border-b border-rose-200 print:hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <p className="text-xs font-bold text-rose-700">Not saved: {saveError}</p>
            <button
              onClick={() => navigate(`/template-builder/${templateId}`)}
              className="self-start sm:self-auto px-4 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold cursor-pointer"
            >
              Edit details
            </button>
          </div>
        </div>
      )}

      {/* Main mockup canvas section */}
      <div className="flex-1 w-full max-w-[1080px] mx-auto px-3 py-4 sm:p-8 print:p-0 print:m-0 print:max-w-none">
        <A4Page>
          <InvoiceMockup />
        </A4Page>
      </div>

      {shareDialog?.type === 'share' && (
        <ShareModal
          docId={shareDialog.docId}
          details={details}
          client={client}
          company={company}
          totals={totals}
          templateId={templateId}
          checkAndLogDownload={checkAndLogDownload}
          onLimit={(msg) => {
            setShareDialog(null);
            setLimitExceededError(msg || 'You have reached the monthly download limit for your plan. Please upgrade your subscription.');
            setShowLimitModal(true);
          }}
          onClose={() => setShareDialog(null)}
        />
      )}
      {shareDialog?.type === 'payments' && (
        <PaymentsModal
          docId={shareDialog.docId}
          onClose={() => setShareDialog(null)}
          onChanged={({ status, amountPaid, paymentsCount }) => {
            // Keep the invoice on screen in step: Paid amount, Balance due and status
            updateDetails('paidAmount', amountPaid);
            updateDetails('paymentsRecorded', paymentsCount);
            if (status) updateDetails('status', status);
          }}
        />
      )}
      {shareDialog?.type === 'email' && (
        <EmailModal
          docId={shareDialog.docId}
          user={user}
          details={details}
          client={client}
          company={company}
          totals={totals}
          onClose={() => setShareDialog(null)}
        />
      )}

      {/* Limit Exceeded Modal Dialog */}
      {showLimitModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn">
            <div className="flex items-center gap-3 text-rose-600 mb-4">
              <span className="w-10 h-10 bg-rose-50 rounded-full flex items-center justify-center border border-rose-100">
                <Crown className="w-5 h-5 fill-rose-600" />
              </span>
              <h3 className="text-base font-black text-slate-950">Download Limit Exceeded</h3>
            </div>
            <p className="text-xs text-slate-600 font-semibold mb-6">{limitExceededError}</p>
            <div className="flex justify-end gap-2.5">
              <button
                onClick={() => setShowLimitModal(false)}
                className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
              >
                Close
              </button>
              <button
                onClick={() => { setShowLimitModal(false); navigate('/templates'); }}
                className="px-5 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
              >
                Upgrade Plan
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
