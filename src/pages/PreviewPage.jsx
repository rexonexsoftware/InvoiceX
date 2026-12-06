import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import InvoiceMockup from '../components/InvoiceMockup';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { downloadAsPDF, downloadAsImage } from '../utils/exportUtils';
import { 
  ArrowLeft, 
  Settings2, 
  Download, 
  Printer, 
  Share2, 
  Mail, 
  Save, 
  Copy, 
  ArrowUpRight, 
  Check,
  ChevronDown,
  Crown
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
    checkAndLogDownload
  } = useDocument();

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

  // Log this document in dashboard history
  React.useEffect(() => {
    if (details.number && client.name) {
      addDocument({
        id: details.number ? `doc-${details.number.replace(/\s+/g, '')}` : `doc-${Date.now()}`,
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
      });
    }
  }, [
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
  const [modalType, setModalType] = useState(null); // 'share', 'email'
  const [emailAddress, setEmailAddress] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const handlePrint = () => {
    window.print();
  };

  const handleSave = () => {
    saveDraft();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleDuplicate = () => {
    // Generate new document number by appending a suffix
    setDuplicateSuccess(true);
    setTimeout(() => setDuplicateSuccess(false), 2000);
  };

  const handleShareCopy = () => {
    navigator.clipboard.writeText(window.location.href);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  // 1. Download PDF using html2canvas & jsPDF!
  const performDownload = async (format, downloadCallback) => {
    const docId = details.number ? `doc-${details.number.replace(/\s+/g, '')}` : `doc-${Date.now()}`;
    const check = await checkAndLogDownload(docId, format, templateId);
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

  const handleEmailSend = (e) => {
    e.preventDefault();
    if (!emailAddress) return;
    setModalType(null);
    setEmailAddress('');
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
                    Copied!
                  </span>
                ) : (
                  <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                    Duplicate
                  </span>
                )}
              </button>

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

              {/* Share */}
              <button
                onClick={() => setModalType('share')}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group"
                title="Share Document Link"
              >
                <Share2 className="w-4 h-4" />
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  Share Link
                </span>
              </button>

              {/* Email */}
              <button
                onClick={() => setModalType('email')}
                className="p-2 hover:bg-white rounded-xl text-slate-500 hover:text-slate-850 transition-all cursor-pointer relative group"
                title="Email Client"
              >
                <Mail className="w-4 h-4" />
                <span className="absolute -bottom-8 left-1/2 -translate-x-1/2 bg-slate-900/90 text-white text-[9px] font-bold px-2 py-0.5 rounded shadow-lg whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50">
                  Email Client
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

      {/* Main mockup canvas section */}
      <div className="flex-1 w-full max-w-[850px] mx-auto p-4 sm:p-8 overflow-x-auto print:p-0 print:m-0 print:max-w-none">
        <div className="min-w-[768px] md:min-w-0 md:w-full">
          <InvoiceMockup />
        </div>
      </div>

      {/* Share dialog modal */}
      {modalType === 'share' && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn">
            <h3 className="text-lg font-extrabold text-slate-950 mb-2">Share Document</h3>
            <p className="text-xs text-slate-500 mb-5">Copy the unique sharing URL to send directly to your clients.</p>
            <div className="flex gap-2 mb-6">
              <input
                type="text"
                readOnly
                value={window.location.href}
                className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none"
              />
              <button
                onClick={handleShareCopy}
                className="px-5 rounded-xl bg-slate-950 text-white text-xs font-bold hover:bg-brand-blue flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedLink ? 'Copied!' : 'Copy'}
              </button>
            </div>
            <div className="flex justify-end">
              <button
                onClick={() => setModalType(null)}
                className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Email dialog modal */}
      {modalType === 'email' && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn">
            <h3 className="text-lg font-extrabold text-slate-950 mb-2">Email Document</h3>
            <p className="text-xs text-slate-500 mb-5">Send the generated PDF estimate/invoice directly to client's mail.</p>
            <form onSubmit={handleEmailSend} className="space-y-4">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">To Email Address</label>
                <input
                  type="email"
                  required
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                  placeholder="billing@client.com"
                />
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalType(null)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 text-white hover:bg-brand-blue text-xs font-bold rounded-full cursor-pointer shadow-sm"
                >
                  Send Document
                </button>
              </div>
            </form>
          </div>
        </div>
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
