import React from 'react';
import { useDocument } from '../context/DocumentContext';

// Helper function to convert numeric value to Indian Rupees words
const convertNumberToWords = (amount) => {
  const words = {
    0: '', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine',
    10: 'Ten', 11: 'Eleven', 12: 'Twelve', 13: 'Thirteen', 14: 'Fourteen', 15: 'Fifteen', 16: 'Sixteen',
    17: 'Seventeen', 18: 'Eighteen', 19: 'Nineteen', 20: 'Twenty', 30: 'Thirty', 40: 'Forty', 50: 'Fifty',
    60: 'Sixty', 70: 'Seventy', 80: 'Eighty', 90: 'Ninety'
  };

  const firstWords = ["", "Thousand", "Lakh", "Crore"];

  const formatTens = (num) => {
    if (num < 20) return words[num];
    const digit = num % 10;
    return words[Math.floor(num / 10) * 10] + (digit ? ' ' + words[digit] : '');
  };

  const formatHundreds = (num) => {
    const hundred = Math.floor(num / 100);
    const remainder = num % 100;
    return (hundred ? words[hundred] + ' Hundred' : '') + (remainder ? (hundred ? ' and ' : '') + formatTens(remainder) : '');
  };

  if (amount === 0) return 'Zero Rupees only';
  
  let integerPart = Math.floor(amount);
  let decimalPart = Math.round((amount - integerPart) * 100);

  let wordStr = '';
  
  if (integerPart > 0) {
    let parts = [];
    parts.push(integerPart % 1000);
    integerPart = Math.floor(integerPart / 1000);
    
    while (integerPart > 0) {
      parts.push(integerPart % 100);
      integerPart = Math.floor(integerPart / 100);
    }
    
    let partsWords = [];
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] > 0) {
        let partWord = i === 0 ? formatHundreds(parts[i]) : formatTens(parts[i]);
        let suffix = firstWords[i] ? ' ' + firstWords[i] : '';
        partsWords.unshift(partWord + suffix);
      }
    }
    
    wordStr = partsWords.join(' ') + ' Rupees';
  } else {
    wordStr = 'Zero Rupees';
  }

  if (decimalPart > 0) {
    wordStr += ' and ' + formatTens(decimalPart) + ' Paise';
  }
  
  return wordStr + ' only';
};

export default function InvoiceMockup({ isCustomizeMode = false, activeDragElement = null, handleDragStart = null }) {
  const {
    templateId,
    company,
    client,
    details,
    items,
    notes,
    terms,
    signature,
    styling,
    layout,
    totals
  } = useDocument();

  // Helper to format currency values
  const formatCurrency = (val) => {
    return `${details.currency} ${Number(val).toLocaleString()}`;
  };

  // CSS Font mappings
  const getFontClass = () => {
    switch (styling.fontFamily) {
      case 'font-serif': return 'font-serif';
      case 'font-mono': return 'font-mono';
      default: return 'font-sans';
    }
  };

  // Get active color accents based on template or customization
  const getThemeColor = () => {
    // If customized themeColor exists, use it, otherwise fallback to template defaults
    if (styling.themeColor) return styling.themeColor;
    
    switch (templateId) {
      case 'modern-blue': return '#007BFF';
      case 'corporate': return '#1E3A8A';
      case 'elegant': return '#D97706';
      case 'gst-invoice': return '#10B981';
      case 'premium-invoice': return '#8B5CF6';
      default: return '#111827';
    }
  };

  const themeColor = getThemeColor();

  // Styling properties for dragging in customize mode
  const getDragStyle = (elementName) => {
    const coords = layout[elementName] || { x: 0, y: 0 };
    const isDragging = activeDragElement === elementName;
    
    return {
      transform: `translate(${coords.x}px, ${coords.y}px)`,
      cursor: isCustomizeMode ? 'move' : 'default',
      position: 'relative',
      zIndex: isDragging ? 50 : 10,
      transition: isDragging ? 'none' : 'transform 0.15s ease'
    };
  };

  const watermarkOffsetX = Number(styling.watermarkX) || 0;
  const watermarkOffsetY = Number(styling.watermarkY) || 0;

  return (
    <div
      id="invoice-mockup-printable"
      className={`w-full bg-white shadow-2xl rounded-2xl border border-slate-200/80 p-8 sm:p-12 relative select-none min-h-[560px] ${getFontClass()} ${styling.fontSize}`}
      style={{ backgroundColor: styling.bgColor }}
    >
      
      {/* 1. Watermark Layer — centered diagonally behind content */}
      {styling.watermarkText && (
        <div
          className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden"
          aria-hidden="true"
        >
          <div
            className="text-center uppercase whitespace-nowrap select-none"
            style={{
              fontSize: `${styling.watermarkSize}px`,
              opacity: styling.watermarkOpacity,
              transform: `translate(${watermarkOffsetX}px, ${watermarkOffsetY}px) rotate(${styling.watermarkAngle}deg)`,
              transformOrigin: 'center center',
              color: themeColor,
              fontWeight: 800,
              letterSpacing: '0.1em',
            }}
          >
            {styling.watermarkText}
          </div>
        </div>
      )}

      <div className="relative z-10 flex flex-col">

        {/* Top Header Block */}
        <div
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'header')}
          className={`pb-6 mb-6 border-b-2 flex flex-col sm:flex-row justify-between items-start gap-4 ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
          }`}
          style={{
            ...getDragStyle('header'),
            borderColor: themeColor,
          }}
        >
          
          {/* Logo container */}
          <div
            style={getDragStyle('logo')}
            onMouseDown={(e) => {
              if (isCustomizeMode) {
                e.stopPropagation(); // prevent dragging header together
                handleDragStart(e, 'logo');
              }
            }}
            className={`flex flex-col items-start ${
              isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-cyan/50 p-1' : ''
            }`}
          >
            {company.logo ? (
              <img
                src={company.logo}
                alt="Logo"
                className="max-h-16 object-contain rounded"
                style={{ height: '50px' }}
              />
            ) : (
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-white text-base shadow-sm" style={{ backgroundColor: themeColor }}>
                  IX
                </div>
                <span className="font-extrabold text-sm tracking-tight text-slate-800">
                  {company.name ? company.name.substring(0, 8).toUpperCase() : 'INVOICEX'}
                </span>
              </div>
            )}
          </div>

          {/* Document label details */}
          <div className="text-right flex flex-col items-end">
            <h2 className="text-2xl font-extrabold uppercase tracking-tight" style={{ color: themeColor }}>
              {details.docType === 'invoice' ? 'TAX INVOICE' : 'ESTIMATE / QUOTE'}
            </h2>
            <div className="grid grid-cols-2 gap-x-3 text-xs mt-2 text-slate-600">
              <span className="font-semibold text-slate-500">Document No:</span>
              <span className="font-bold text-slate-900">{details.number}</span>
              
              <span className="font-semibold text-slate-500">Date:</span>
              <span className="font-bold text-slate-900">{details.date}</span>

              <span className="font-semibold text-slate-500">Due Date:</span>
              <span className="font-bold text-slate-900">{details.dueDate}</span>

              {details.placeOfSupply && (
                <>
                  <span className="font-semibold text-slate-500">Place Of Supply:</span>
                  <span className="font-bold text-slate-900">{details.placeOfSupply}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Address Columns (Company vs Client) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-8 mb-8 text-xs text-left">
          
          {/* Company Details */}
          <div
            style={getDragStyle('company')}
            onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'company')}
            className={`space-y-1.5 ${
              isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
            }`}
          >
            <h3 className="font-bold text-sm tracking-tight uppercase" style={{ color: themeColor }}>
              Billed From:
            </h3>
            <p className="font-extrabold text-slate-900 text-base">{company.name}</p>
            <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{company.address}</p>
            <div className="pt-1.5 space-y-0.5 text-slate-500 font-semibold">
              <p>Phone: <span className="text-slate-800">{company.phone}</span></p>
              <p>Email: <span className="text-slate-800">{company.email}</span></p>
              {company.website && <p>Web: <span className="text-slate-800">{company.website}</span></p>}
              {company.gstNumber && <p>GSTIN: <span className="text-slate-800 uppercase">{company.gstNumber}</span></p>}
              {company.state && <p>State: <span className="text-slate-800">{company.state}</span></p>}
            </div>
          </div>

          {/* Client Details */}
          <div
            style={getDragStyle('client')}
            onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'client')}
            className={`space-y-1.5 ${
              isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
            }`}
          >
            <h3 className="font-bold text-sm tracking-tight uppercase" style={{ color: themeColor }}>
              Billed To:
            </h3>
            <p className="font-extrabold text-slate-900 text-base">{client.name}</p>
            {client.companyName && <p className="font-bold text-slate-700">{client.companyName}</p>}
            <p className="text-slate-600 leading-relaxed whitespace-pre-wrap">{client.address}</p>
            <div className="pt-1.5 space-y-0.5 text-slate-500 font-semibold">
              <p>Phone: <span className="text-slate-800">{client.phone}</span></p>
              <p>Email: <span className="text-slate-800">{client.email}</span></p>
              {client.gstNumber && <p>GSTIN: <span className="text-slate-800 uppercase">{client.gstNumber}</span></p>}
              {client.state && <p>State: <span className="text-slate-800">{client.state}</span></p>}
            </div>
          </div>
        </div>

        {/* Dynamic Items Table */}
        <div
          style={getDragStyle('table')}
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'table')}
          className={`mb-8 flex-1 ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
          }`}
        >
          <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="text-white font-bold" style={{ backgroundColor: themeColor }}>
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-4">Item & Description</th>
                  {templateId.includes('gst') && <th className="py-3 px-4">HSN/ SAC</th>}
                  <th className="py-3 px-4 text-right">Qty</th>
                  <th className="py-3 px-4 text-right">Rate</th>
                  {templateId.includes('gst') && <th className="py-3 px-4 text-right">Tax</th>}
                  <th className="py-3 px-4 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-800">
                {items.length > 0 ? (
                  items.map((item, idx) => (
                    <tr key={item.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className={`px-4 font-semibold text-slate-400 ${styling.tablePadding}`}>{idx + 1}</td>
                      <td className={`px-4 ${styling.tablePadding}`}>
                        <p className="font-bold text-slate-900 text-sm">{item.name}</p>
                        {item.description && <p className="text-slate-500 mt-0.5 text-[11px] leading-relaxed">{item.description}</p>}
                      </td>
                      {templateId.includes('gst') && (
                        <td className={`px-4 text-slate-600 font-semibold ${styling.tablePadding}`}>
                          {item.hsnCode || '—'}
                        </td>
                      )}
                      <td className={`px-4 text-right font-bold text-slate-900 ${styling.tablePadding}`}>{item.quantity}</td>
                      <td className={`px-4 text-right text-slate-600 ${styling.tablePadding}`}>{formatCurrency(item.price)}</td>
                      {templateId.includes('gst') && (
                        <td className={`px-4 text-right text-slate-500 font-semibold ${styling.tablePadding}`}>
                          {item.tax}%
                        </td>
                      )}
                      <td className={`px-4 text-right font-bold text-slate-950 ${styling.tablePadding}`}>
                        {formatCurrency(item.quantity * item.price)}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={templateId.includes('gst') ? 7 : 5} className="py-8 text-center text-slate-400 font-semibold italic">
                      No line items added yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals Summary and Bank Block */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-start text-xs text-left mb-6">
          {/* Notes and Bank Details */}
          <div className="sm:col-span-7 space-y-4">
            {company.bankDetails && (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[10px] mb-1.5" style={{ color: themeColor }}>
                  Bank Settlement Details:
                </h4>
                <p className="text-slate-600 font-medium whitespace-pre-wrap leading-relaxed">{company.bankDetails}</p>
              </div>
            )}
            
            {notes && (
              <div>
                <h4 className="font-bold text-slate-500 uppercase text-[9px] mb-1">Notes:</h4>
                <p className="text-slate-500 leading-relaxed">{notes}</p>
              </div>
            )}
          </div>

          {/* Totals Summary list */}
          <div className="sm:col-span-5 bg-slate-50 p-5 rounded-2xl border border-slate-200 flex flex-col gap-2.5">
            <div className="flex justify-between items-center text-slate-600 font-semibold">
              <span>Subtotal:</span>
              <span className="font-bold text-slate-800">{formatCurrency(totals.subtotal)}</span>
            </div>

            {totals.discountAmount > 0 && (
              <div className="flex justify-between items-center text-slate-600 font-semibold">
                <span>Discount ({details.discount}%):</span>
                <span className="font-bold text-emerald-600">-{formatCurrency(totals.discountAmount)}</span>
              </div>
            )}

            <div className="flex justify-between items-center text-slate-600 font-semibold">
              <span>Tax Amount ({details.taxPercentage}%):</span>
              <span className="font-bold text-slate-800">{formatCurrency(totals.taxAmount)}</span>
            </div>

            <hr className="border-slate-200 my-1" />

            <div className="flex justify-between items-center text-sm font-extrabold text-slate-950">
              <span className="uppercase tracking-wider">Grand Total:</span>
              <span className="text-base text-brand-blue" style={{ color: themeColor }}>
                {formatCurrency(totals.grandTotal)}
              </span>
            </div>
          </div>
        </div>

        {/* Amount in Words Block */}
        <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 mb-6 text-left">
          <span className="block font-bold text-slate-500 uppercase text-[9px] mb-1">
            {details.docType === 'invoice' ? 'Invoice Amount in Words:' : 'Estimate Amount in Words:'}
          </span>
          <span className="text-slate-900 font-bold text-xs">
            {convertNumberToWords(totals.grandTotal)}
          </span>
        </div>

        {/* Footer block: Signature and terms */}
        <div
          style={getDragStyle('footer')}
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'footer')}
          className={`pt-6 border-t border-slate-100 flex flex-col sm:flex-row justify-between items-end gap-6 text-left ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
          }`}
        >
          {/* Terms info */}
          <div className="max-w-md">
            <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">Terms & Conditions</h4>
            <p className="text-[10px] text-slate-500 leading-relaxed whitespace-pre-wrap">{terms}</p>
          </div>

          {/* Signature info */}
          <div className="text-center min-w-[160px] flex flex-col items-center">
            {signature && (
              <>
                {details.docType === 'invoice' && company.name && (
                  <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    For {company.name}:
                  </p>
                )}
                {details.docType === 'quotation' && (
                  <p className="text-[9px] font-bold text-slate-500 uppercase tracking-wider mb-2">
                    Prepared By:
                  </p>
                )}
                <div className="italic font-serif text-lg text-slate-700 border-b border-slate-300 pb-1 px-4 mb-1">
                  {signature}
                </div>
                <p className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">
                  {details.docType === 'invoice' ? 'Authorized Signatory' : 'Sales & Marketing Executive'}
                </p>
              </>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
