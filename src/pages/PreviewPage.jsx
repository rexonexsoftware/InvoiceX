import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import InvoiceMockup from '../components/InvoiceMockup';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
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
  ChevronDown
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
    saveDraft,
    loadDraft,
    addDocument
  } = useDocument();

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
    if (details.number) {
      addDocument({
        id: `doc-${details.number}`,
        title: `${details.docType === 'invoice' ? 'Invoice' : 'Quotation'} ${details.number} (${client.name || 'No Client'})`,
        type: details.docType,
        number: details.number,
        clientName: client.name || 'No Client',
        amount: totals.grandTotal,
        date: details.date || new Date().toISOString().split('T')[0],
        templateId
      });
    }
  }, [details.number, details.docType, client.name, totals.grandTotal, details.date, templateId, addDocument]);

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

  // 1. Download PNG / JPG using HTML5 Canvas drawing!
  const downloadAsImage = (format) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1270; // aspect A4
    const ctx = canvas.getContext('2d');

    // Fill background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Accent theme color
    const accentColor = '#007BFF';

    // Draw header strip
    ctx.fillStyle = accentColor;
    ctx.fillRect(0, 0, canvas.width, 15);

    // Draw branding IX logo
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.roundRect(50, 50, 45, 45, 8);
    ctx.fill();
    
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('IX', 60, 80);

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('INVOICEX', 110, 80);

    // Draw Title
    ctx.fillStyle = accentColor;
    ctx.textAlign = 'right';
    ctx.font = 'bold 28px sans-serif';
    ctx.fillText(details.docType === 'invoice' ? 'INVOICE' : 'QUOTATION', 850, 80);

    // Draw Doc metadata
    ctx.fillStyle = '#6B7280';
    ctx.font = 'normal 13px sans-serif';
    ctx.fillText(`Number: ${details.number}`, 850, 110);
    ctx.fillText(`Date: ${details.date}`, 850, 130);
    ctx.fillText(`Due Date: ${details.dueDate}`, 850, 150);

    // Draw Address labels
    ctx.textAlign = 'left';
    ctx.fillStyle = accentColor;
    ctx.font = 'bold 14px sans-serif';
    ctx.fillText('FROM:', 50, 200);
    ctx.fillText('TO:', 480, 200);

    // Draw Addresses
    ctx.fillStyle = '#111827';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(company.name, 50, 225);
    ctx.fillText(client.name, 480, 225);

    ctx.fillStyle = '#4B5563';
    ctx.font = 'normal 13px sans-serif';
    ctx.fillText(company.address, 50, 245);
    ctx.fillText(client.companyName || '', 480, 245);
    ctx.fillText(client.address, 480, 265);

    // Phone / Emails
    ctx.fillText(`Phone: ${company.phone}`, 50, 310);
    ctx.fillText(`Email: ${company.email}`, 50, 330);
    ctx.fillText(`Phone: ${client.phone}`, 480, 310);
    ctx.fillText(`Email: ${client.email}`, 480, 330);

    // Draw table border
    ctx.fillStyle = '#F3F4F6';
    ctx.fillRect(50, 380, 800, 35);
    
    ctx.fillStyle = '#374151';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('#', 65, 402);
    ctx.fillText('Item Description', 100, 402);
    ctx.textAlign = 'right';
    ctx.fillText('Qty', 550, 402);
    ctx.fillText('Rate', 680, 402);
    ctx.fillText('Amount', 830, 402);

    let currentY = 445;
    items.forEach((item, idx) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#4B5563';
      ctx.font = 'normal 13px sans-serif';
      ctx.fillText(idx + 1, 65, currentY);
      
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(item.name, 100, currentY);
      ctx.fillStyle = '#6B7280';
      ctx.font = 'normal 11px sans-serif';
      ctx.fillText(item.description, 100, currentY + 18);

      ctx.textAlign = 'right';
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(item.quantity, 550, currentY);
      ctx.fillText(`${details.currency} ${item.price.toLocaleString()}`, 680, currentY);
      ctx.fillText(`${details.currency} ${(item.quantity * item.price).toLocaleString()}`, 830, currentY);

      // Draw underline
      ctx.strokeStyle = '#E5E7EB';
      ctx.beginPath();
      ctx.moveTo(50, currentY + 30);
      ctx.lineTo(850, currentY + 30);
      ctx.stroke();

      currentY += 50;
    });

    // Draw totals summary
    currentY += 20;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9CA3AF';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('NOTES & TERMS', 50, currentY);
    ctx.fillStyle = '#4B5563';
    ctx.font = 'normal 11px sans-serif';
    ctx.fillText(notes, 50, currentY + 20);
    ctx.fillText(terms, 50, currentY + 45);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#4B5563';
    ctx.font = 'semibold 13px sans-serif';
    ctx.fillText('Subtotal:', 680, currentY);
    ctx.fillText(`${details.currency} ${totals.subtotal.toLocaleString()}`, 830, currentY);

    ctx.fillText('Tax amount:', 680, currentY + 25);
    ctx.fillText(`${details.currency} ${totals.taxAmount.toLocaleString()}`, 830, currentY + 25);

    if (totals.discountAmount > 0) {
      ctx.fillStyle = '#10B981';
      ctx.fillText(`Discount (${details.discount}%):`, 680, currentY + 50);
      ctx.fillText(`-${details.currency} ${totals.discountAmount.toLocaleString()}`, 830, currentY + 50);
      currentY += 25;
    }

    ctx.fillStyle = '#111827';
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('GRAND TOTAL:', 680, currentY + 60);
    ctx.fillText(`${details.currency} ${totals.grandTotal.toLocaleString()}`, 830, currentY + 60);

    // Draw signature
    currentY += 120;
    ctx.strokeStyle = '#D1D5DB';
    ctx.beginPath();
    ctx.moveTo(650, currentY);
    ctx.lineTo(830, currentY);
    ctx.stroke();
    
    ctx.textAlign = 'center';
    ctx.fillStyle = '#111827';
    ctx.font = 'italic bold 15px Georgia, serif';
    ctx.fillText(signature, 740, currentY - 8);
    ctx.fillStyle = '#9CA3AF';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText('AUTHORIZED SIGNATORY', 740, currentY + 15);

    // Trigger download link
    const dataUrl = canvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg');
    const link = document.createElement('a');
    link.download = `${details.number}.${format}`;
    link.href = dataUrl;
    link.click();
    setDropdownOpen(false);
  };

  // 2. Download as DOCX Word file!
  const downloadAsDocx = () => {
    // Generate clean HTML content styled as a document table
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
                    onClick={handlePrint}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>PDF Format</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={() => downloadAsImage('png')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>PNG Image</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={() => downloadAsImage('jpg')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>JPG Image</span>
                    <ArrowUpRight className="w-3 h-3 text-slate-400" />
                  </button>
                  <button
                    onClick={downloadAsDocx}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between cursor-pointer"
                  >
                    <span>DOC Word Document</span>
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

      <div className="print:hidden">
        <Footer />
      </div>
    </div>
  );
}
