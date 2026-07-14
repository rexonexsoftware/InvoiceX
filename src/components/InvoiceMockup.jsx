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
      case 'prof-quote': return '#4F46E5';
      case 'business-proposal': return '#0891B2';
      case 'service-quote': return '#0D9488';
      case 'gst-quotation': return '#059669';
      default: return '#111827';
    }
  };

  const themeColor = getThemeColor();

  // Fetch templates data from Context to match uploaded custom layouts/images
  const { templates = [] } = useDocument();
  const matchedTemplate = templates.find(t => t.id === templateId);

  // Template layout checks (support dynamic layout presets uploaded from admin)
  const isQuote = details.docType === 'quotation';
  const isGst = !!details.gstEnabled;

  const currentLayoutType = matchedTemplate?.layout_type || templateId;

  const isMinimal = currentLayoutType === 'minimal' || currentLayoutType === 'service-quote';
  const isCorporate = currentLayoutType === 'corporate' || currentLayoutType === 'business-proposal';
  const isElegant = currentLayoutType === 'elegant';
  const isPremium = currentLayoutType === 'premium-invoice' || currentLayoutType === 'premium';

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

  const getWrapperClass = () => {
    let base = "w-full bg-white shadow-2xl p-8 sm:p-12 relative select-none min-h-[560px]";
    if (isCorporate) {
      return `${base} border-4 border-double border-slate-300 rounded-none`;
    }
    if (isElegant) {
      return `${base} border-2 border-amber-200 rounded-3xl font-serif`;
    }
    if (isMinimal) {
      return `${base} border-t-8 border-t-slate-800 border-x border-b border-slate-200 rounded-none shadow-sm`;
    }
    if (isPremium) {
      return "w-full bg-white shadow-2xl rounded-3xl border border-purple-100/80 relative overflow-hidden select-none min-h-[560px] pb-8 sm:pb-12";
    }
    return `${base} border border-slate-200/80 rounded-2xl`;
  };

  const renderHeader = () => {
    if (isPremium) {
      return (
        <div
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'header')}
          className={`px-8 sm:px-12 py-10 text-white flex flex-col sm:flex-row justify-between items-center gap-6 relative ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-white/50' : ''
          }`}
          style={{
            ...getDragStyle('header'),
            background: styling.themeColor ? `linear-gradient(135deg, ${styling.themeColor}, ${styling.themeColor}dd)` : 'linear-gradient(135deg, #8B5CF6, #EC4899)',
          }}
        >
          {/* Logo container */}
          <div
            style={getDragStyle('logo')}
            onMouseDown={(e) => {
              if (isCustomizeMode) {
                e.stopPropagation();
                handleDragStart(e, 'logo');
              }
            }}
            className={`flex items-center gap-3 ${
              isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-white/40 p-1' : ''
            }`}
          >
            {company.logo ? (
              <img
                src={company.logo}
                alt="Logo"
                className="max-h-16 object-contain rounded brightness-0 invert"
                style={{ height: '50px' }}
              />
            ) : (
              <div className="w-12 h-12 rounded-xl flex items-center justify-center font-black text-slate-900 bg-white text-lg shadow-md">
                IX
              </div>
            )}
            <div>
              <span className="font-black text-lg tracking-tight uppercase block">
                {company.name || 'INVOICEX'}
              </span>
              <span className="text-[10px] text-purple-100 font-bold tracking-wider uppercase">
                Premium Billing
              </span>
            </div>
          </div>

          {/* Doc metadata */}
          <div className="text-center sm:text-right flex flex-col sm:items-end">
            <h2 className="text-3xl font-black uppercase tracking-wider text-white">
              {isQuote ? 'QUOTATION' : 'INVOICE'}
            </h2>
            <div className="flex flex-wrap justify-center sm:justify-end gap-x-4 gap-y-1 text-xs mt-3 text-purple-100 font-medium">
              <div>No: <span className="font-bold text-white bg-white/15 px-2 py-0.5 rounded">{details.number}</span></div>
              <div>Date: <span className="font-bold text-white">{details.date}</span></div>
              <div>Due: <span className="font-bold text-white">{details.dueDate}</span></div>
            </div>
          </div>
        </div>
      );
    }

    if (isElegant) {
      return (
        <div
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'header')}
          className={`pb-8 mb-8 border-b-2 border-amber-200 flex flex-col items-center justify-center text-center gap-4 ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
          }`}
          style={getDragStyle('header')}
        >
          {/* Logo container */}
          <div
            style={getDragStyle('logo')}
            onMouseDown={(e) => {
              if (isCustomizeMode) {
                e.stopPropagation();
                handleDragStart(e, 'logo');
              }
            }}
            className={`flex flex-col items-center ${
              isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-cyan/50 p-1' : ''
            }`}
          >
            {company.logo ? (
              <img
                src={company.logo}
                alt="Logo"
                className="max-h-16 object-contain rounded"
                style={{ height: '55px' }}
              />
            ) : (
              <div className="w-14 h-14 rounded-full flex items-center justify-center font-serif font-bold text-white text-xl shadow-md" style={{ backgroundColor: themeColor }}>
                IX
              </div>
            )}
          </div>

          <div className="mt-1">
            <h2 className="text-3xl font-serif font-black uppercase tracking-widest" style={{ color: themeColor }}>
              {isQuote ? 'Estimate & Quotation' : 'Tax Invoice'}
            </h2>
            <div className="flex flex-wrap justify-center items-center gap-3 text-xs mt-3 text-slate-500 font-semibold font-serif">
              <span>Doc No: <strong className="text-slate-900">{details.number}</strong></span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              <span>Date: <strong className="text-slate-900">{details.date}</strong></span>
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
              <span>Due Date: <strong className="text-slate-900">{details.dueDate}</strong></span>
              {details.placeOfSupply && (
                <>
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                  <span>Supply Place: <strong className="text-slate-900">{details.placeOfSupply}</strong></span>
                </>
              )}
            </div>
          </div>
        </div>
      );
    }

    if (isMinimal) {
      return (
        <div
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'header')}
          className={`pb-4 mb-6 border-b border-slate-100 flex flex-col sm:flex-row justify-between items-end gap-2 ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
          }`}
          style={getDragStyle('header')}
        >
          {/* Logo container */}
          <div
            style={getDragStyle('logo')}
            onMouseDown={(e) => {
              if (isCustomizeMode) {
                e.stopPropagation();
                handleDragStart(e, 'logo');
              }
            }}
            className={`flex items-center ${
              isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-cyan/50 p-1' : ''
            }`}
          >
            {company.logo ? (
              <img
                src={company.logo}
                alt="Logo"
                className="max-h-12 object-contain rounded grayscale"
                style={{ height: '35px' }}
              />
            ) : (
              <span className="font-black text-lg tracking-wider text-slate-950 uppercase">
                {company.name ? company.name.substring(0, 12) : 'IX_CORP'}
              </span>
            )}
          </div>

          <div className="text-right">
            <h2 className="text-lg font-black uppercase tracking-tight text-slate-900">
              {isQuote ? 'QUOTATION' : 'INVOICE'}
            </h2>
            <p className="text-[10px] font-mono text-slate-400 font-bold">
              #{details.number} | {details.date}
            </p>
          </div>
        </div>
      );
    }

    return (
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
              e.stopPropagation();
              handleDragStart(e, 'logo');
            }
          }}
          className={`flex items-center gap-2.5 ${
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
            <div className="w-10 h-10 rounded-lg flex items-center justify-center font-bold text-white text-base shadow-sm" style={{ backgroundColor: themeColor }}>
              IX
            </div>
          )}
          {!company.logo && (
            <span className="font-extrabold text-sm tracking-tight text-slate-800">
              {company.name ? company.name.substring(0, 8).toUpperCase() : 'INVOICEX'}
            </span>
          )}
        </div>

        {/* Document label details */}
        <div className="text-right flex flex-col items-end">
          <h2 className="text-2xl font-extrabold uppercase tracking-tight" style={{ color: themeColor }}>
            {isQuote ? 'ESTIMATE / QUOTE' : 'TAX INVOICE'}
          </h2>
          <div className="grid grid-cols-2 gap-x-3 text-xs mt-2 text-slate-655 font-semibold">
            <span className="text-slate-500 text-left sm:text-right">Document No:</span>
            <span className="font-bold text-slate-900 text-right">{details.number}</span>
            
            <span className="text-slate-500 text-left sm:text-right">Date:</span>
            <span className="font-bold text-slate-900 text-right">{details.date}</span>

            {isQuote ? (
              <>
                <span className="text-slate-500 text-left sm:text-right">Validity Date:</span>
                <span className="font-bold text-slate-900 text-right">{details.validityDate || '—'}</span>
              </>
            ) : (
              <>
                <span className="text-slate-500 text-left sm:text-right">Due Date:</span>
                <span className="font-bold text-slate-900 text-right">{details.dueDate || '—'}</span>
              </>
            )}

            {details.gstEnabled && details.placeOfSupply && (
              <>
                <span className="text-slate-500 text-left sm:text-right">Place Of Supply:</span>
                <span className="font-bold text-slate-900 text-right">{details.placeOfSupply}</span>
              </>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderAddresses = () => {
    let containerClass = "grid grid-cols-1 sm:grid-cols-2 gap-8 mb-8 text-xs text-left";
    if (isPremium) {
      containerClass += " px-8 sm:px-12 mt-8";
    }
    
    return (
      <div className={containerClass}>
        {/* Company Details */}
        <div
          style={getDragStyle('company')}
          onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'company')}
          className={`space-y-1.5 ${
            isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
          } ${isElegant ? 'bg-amber-50/20 border border-amber-100/40 p-5 rounded-2xl font-serif' : ''} ${
            isCorporate ? 'sm:border-r border-dashed border-slate-300 pr-8' : ''
          } ${isPremium ? 'bg-slate-50/80 border border-slate-100 p-5 rounded-2xl' : ''}`}
        >
          <h3 className="font-bold text-sm tracking-tight uppercase" style={{ color: isElegant ? '#B45309' : themeColor }}>
            {isQuote ? 'Sender Details:' : 'Billed From:'}
          </h3>
          <p className="font-extrabold text-slate-900 text-base">{company.name}</p>
          <p className="text-slate-655 leading-relaxed whitespace-pre-wrap">{company.address}</p>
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
          } ${isElegant ? 'bg-amber-50/20 border border-amber-100/40 p-5 rounded-2xl font-serif' : ''} ${
            isPremium ? 'bg-slate-50/80 border border-slate-100 p-5 rounded-2xl' : ''
          }`}
        >
          <h3 className="font-bold text-sm tracking-tight uppercase" style={{ color: isElegant ? '#B45309' : themeColor }}>
            {isQuote ? 'Quotation For:' : 'Billed To:'}
          </h3>
          <p className="font-extrabold text-slate-900 text-base">{client.name}</p>
          {client.companyName && <p className="font-bold text-slate-700">{client.companyName}</p>}
          <p className="text-slate-655 leading-relaxed whitespace-pre-wrap">{client.address}</p>
          <div className="pt-1.5 space-y-0.5 text-slate-500 font-semibold">
            <p>Phone: <span className="text-slate-800">{client.phone}</span></p>
            <p>Email: <span className="text-slate-800">{client.email}</span></p>
            {client.gstNumber && <p>GSTIN: <span className="text-slate-800 uppercase">{client.gstNumber}</span></p>}
            {client.state && <p>State: <span className="text-slate-800">{client.state}</span></p>}
          </div>

          {(client.shippingAddress && client.shippingAddress.trim() !== '') && (
            <div className="mt-3.5 pt-3 border-t border-dashed border-slate-200">
              <h4 className="font-bold text-[9px] uppercase tracking-wider text-slate-400 mb-0.5">Shipping Destination:</h4>
              <p className="text-slate-600 leading-normal font-semibold whitespace-pre-wrap">{client.shippingAddress}</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderTable = () => {
    const tableHeadersClass = () => {
      if (isElegant) return "bg-amber-500/10 text-slate-900 border-b border-amber-200";
      if (isMinimal) return "bg-transparent text-slate-900 border-b-2 border-slate-800";
      return "text-white";
    };

    const headerStyle = () => {
      if (isElegant || isMinimal) return {};
      return { backgroundColor: themeColor };
    };

    const cellClass = (isHeader = false) => {
      let base = isHeader ? "py-3 px-4 font-bold" : `px-4 ${styling.tablePadding || 'py-3'}`;
      if (isCorporate) {
        return `${base} border border-slate-300`;
      }
      if (isElegant) {
        return `${base} border-b border-amber-100/50 font-serif`;
      }
      if (isMinimal) {
        return `${base} border-b border-slate-100`;
      }
      return `${base} border-b border-slate-100`;
    };

    let wrapperClass = "mb-8 flex-1";
    if (isPremium) {
      wrapperClass += " px-8 sm:px-12";
    }

    return (
      <div
        style={getDragStyle('table')}
        onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'table')}
        className={`${wrapperClass} ${
          isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
        }`}
      >
        <div className={`overflow-hidden ${
          isCorporate ? 'border-2 border-slate-800 rounded-none' : 
          isElegant ? 'border-t-2 border-b-2 border-amber-200 rounded-none' :
          isMinimal ? 'border-b border-slate-200 rounded-none' :
          'border border-slate-200 rounded-xl shadow-sm'
        }`}>
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className={`${tableHeadersClass()}`} style={headerStyle()}>
                <th className={cellClass(true)}>#</th>
                <th className={cellClass(true)}>Item & Description</th>
                {details.gstEnabled && <th className={cellClass(true)}>HSN/ SAC</th>}
                <th className={`${cellClass(true)} text-right`}>Qty</th>
                <th className={`${cellClass(true)} text-right`}>Rate</th>
                {details.gstEnabled && <th className={`${cellClass(true)} text-right`}>Tax</th>}
                <th className={`${cellClass(true)} text-right`}>Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-slate-850">
              {items.length > 0 ? (
                items.map((item, idx) => (
                  <tr key={item.id} className={`${isElegant ? 'hover:bg-amber-50/10' : 'hover:bg-slate-50/40'} transition-colors`}>
                    <td className={`${cellClass()} font-semibold text-slate-400`}>{idx + 1}</td>
                    <td className={cellClass()}>
                      <p className="font-bold text-slate-900 text-sm">{item.name}</p>
                      {item.description && <p className="text-slate-500 mt-0.5 text-[11px] leading-relaxed">{item.description}</p>}
                    </td>
                    {details.gstEnabled && (
                      <td className={`${cellClass()} text-slate-600 font-semibold`}>
                        {item.hsnCode || '—'}
                      </td>
                    )}
                    <td className={`${cellClass()} text-right font-bold text-slate-900`}>{item.quantity}</td>
                    <td className={`${cellClass()} text-right text-slate-600`}>{formatCurrency(item.price)}</td>
                    {details.gstEnabled && (
                      <td className={`${cellClass()} text-right text-slate-500 font-semibold`}>
                        {item.tax}%
                      </td>
                    )}
                    <td className={`${cellClass()} text-right font-bold text-slate-950`}>
                      {formatCurrency(item.quantity * item.price)}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={details.gstEnabled ? 7 : 5} className="py-8 text-center text-slate-400 font-semibold italic">
                    No line items added yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const renderTotalsAndDetails = () => {
    let containerClass = "grid grid-cols-1 sm:grid-cols-12 gap-6 items-start text-xs text-left mb-6";
    let wordsClass = "border border-slate-200 rounded-xl p-3.5 bg-slate-50/50 mb-6 text-left";
    
    if (isPremium) {
      containerClass += " px-8 sm:px-12";
      wordsClass = "mx-8 sm:mx-12 border border-slate-100 rounded-xl p-3.5 bg-slate-50 mb-6 text-left";
    } else if (isElegant) {
      wordsClass = "border border-amber-100 rounded-xl p-3.5 bg-amber-50/10 mb-6 text-left font-serif";
    } else if (isMinimal) {
      wordsClass = "border-y border-slate-100 py-3 mb-6 text-left";
    }

    return (
      <>
        <div className={containerClass}>
          {/* Notes and Bank Details */}
          <div className="sm:col-span-7 space-y-4">
            {company.bankDetails && (
              <div className={`${
                isElegant ? 'bg-amber-50/10 border border-amber-100/60 p-4 rounded-xl font-serif' : 
                isCorporate ? 'bg-slate-50 border-2 border-slate-300 p-4' :
                isMinimal ? 'p-3 bg-slate-50/40 border-l-2 border-slate-800' :
                'bg-slate-50 p-4 rounded-xl border border-slate-200'
              }`}>
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[10px] mb-1.5" style={{ color: isElegant ? '#B45309' : themeColor }}>
                  Bank Settlement Details:
                </h4>
                <p className="text-slate-655 font-medium whitespace-pre-wrap leading-relaxed">{company.bankDetails}</p>
              </div>
            )}
            
            {notes && (
              <div className={isElegant ? 'font-serif' : ''}>
                <h4 className="font-bold text-slate-500 uppercase text-[9.5px] mb-1">Notes:</h4>
                <p className="text-slate-500 leading-relaxed font-semibold">{notes}</p>
              </div>
            )}
          </div>

          {/* Totals Summary list */}
          <div className={`sm:col-span-5 flex flex-col gap-2.5 ${
            isElegant ? 'bg-amber-50/10 border border-amber-100/50 p-5 rounded-2xl font-serif' :
            isCorporate ? 'border-2 border-slate-800 p-5 rounded-none' :
            isMinimal ? 'p-3 bg-transparent border-t border-slate-100' :
            'bg-slate-50 p-5 rounded-2xl border border-slate-200 shadow-sm'
          }`}>
            <div className="flex justify-between items-center text-slate-600 font-semibold">
              <span>Subtotal:</span>
              <span className="font-bold text-slate-800">{formatCurrency(totals.subtotal)}</span>
            </div>

            {totals.discountAmount > 0 && (
              <div className="flex justify-between items-center text-slate-600 font-semibold">
                <span>Total Discount:</span>
                <span className="font-bold text-emerald-600">-{formatCurrency(totals.discountAmount)}</span>
              </div>
            )}

            {details.gstEnabled ? (
              <>
                {totals.cgstAmount > 0 && (
                  <div className="flex justify-between items-center text-slate-600 font-semibold">
                    <span>CGST:</span>
                    <span className="font-bold text-slate-800">{formatCurrency(totals.cgstAmount)}</span>
                  </div>
                )}
                {totals.sgstAmount > 0 && (
                  <div className="flex justify-between items-center text-slate-600 font-semibold">
                    <span>SGST:</span>
                    <span className="font-bold text-slate-800">{formatCurrency(totals.sgstAmount)}</span>
                  </div>
                )}
                {totals.igstAmount > 0 && (
                  <div className="flex justify-between items-center text-slate-600 font-semibold">
                    <span>IGST:</span>
                    <span className="font-bold text-slate-800">{formatCurrency(totals.igstAmount)}</span>
                  </div>
                )}
              </>
            ) : (
              <div className="flex justify-between items-center text-slate-600 font-semibold">
                <span>Tax Amount ({details.taxPercentage}%):</span>
                <span className="font-bold text-slate-800">{formatCurrency(totals.taxAmount)}</span>
              </div>
            )}

            {totals.roundingAdjustment !== 0 && (
              <div className="flex justify-between items-center text-slate-500 font-semibold text-[10.5px]">
                <span>Rounding Adjustment:</span>
                <span className="font-bold text-slate-700">{formatCurrency(totals.roundingAdjustment)}</span>
              </div>
            )}

            <hr className={isElegant ? 'border-amber-100 my-1' : 'border-slate-200 my-1'} />

            <div className={`flex justify-between items-center text-sm font-extrabold text-slate-950 ${
              isCorporate ? 'border-b-4 border-double border-slate-800 pb-1' : ''
            }`}>
              <span className="uppercase tracking-wider">Grand Total:</span>
              <span className="text-base text-brand-blue" style={{ color: isElegant ? '#B45309' : themeColor }}>
                {formatCurrency(totals.grandTotal)}
              </span>
            </div>
          </div>
        </div>

        {/* Amount in Words Block */}
        <div className={wordsClass}>
          <span className="block font-bold text-slate-550 uppercase text-[9px] mb-1">
            {details.docType === 'invoice' ? 'Invoice Amount in Words:' : 'Estimate Amount in Words:'}
          </span>
          <span className="text-slate-900 font-extrabold text-xs">
            {convertNumberToWords(totals.grandTotal)}
          </span>
        </div>
      </>
    );
  };

  const renderFooter = () => {
    let footerClass = `pt-6 border-t flex flex-col sm:flex-row justify-between items-end gap-6 text-left ${
      isCustomizeMode ? 'hover:outline-2 hover:outline-dashed hover:outline-brand-blue/50 p-2' : ''
    }`;
    
    if (isPremium) {
      footerClass += " px-8 sm:px-12";
    }

    const dividerClass = () => {
      if (isElegant) return "border-amber-200";
      if (isCorporate) return "border-dashed border-slate-300";
      return "border-slate-100";
    };

    return (
      <div
        style={getDragStyle('footer')}
        onMouseDown={(e) => isCustomizeMode && handleDragStart(e, 'footer')}
        className={`${footerClass} ${dividerClass()}`}
      >
        {/* Terms info */}
        <div className="max-w-md">
          <h4 className={`text-[9.5px] font-bold uppercase tracking-widest mb-1.5 ${
            isElegant ? 'text-amber-700/80 font-serif' : 'text-slate-500'
          }`}>
            Terms & Conditions
          </h4>
          <p className={`text-[10px] text-slate-500 leading-relaxed whitespace-pre-wrap ${
            isElegant ? 'font-serif' : 'font-semibold'
          }`}>
            {terms}
          </p>
        </div>

        {/* Signature info */}
        <div className={`text-center min-w-[160px] flex flex-col items-center ${
          isElegant ? 'font-serif' : ''
        }`}>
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
    );
  };

  return (
    <div
      id="invoice-mockup-printable"
      className={`${getWrapperClass()} ${getFontClass()} ${styling.fontSize}`}
      style={{ 
        backgroundColor: styling.bgColor,
        backgroundImage: matchedTemplate?.bg_image ? `url(${matchedTemplate.bg_image})` : undefined,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat'
      }}
    >
      
      {/* Dynamic Header Banner Uploaded from Super Admin */}
      {matchedTemplate?.header_banner && (
        <div className="w-full mb-4 pointer-events-none">
          <img src={matchedTemplate.header_banner} className="w-full h-auto max-h-[140px] object-contain rounded-xl" alt="Header Banner" />
        </div>
      )}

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
        {/* Render modular sections depending on template configuration */}
        {renderHeader()}
        
        {/* Wrap content parts inside a padded block for premium layout */}
        <div className={isPremium ? "pt-6" : ""}>
          {renderAddresses()}
          {renderTable()}
          {renderTotalsAndDetails()}
          {renderFooter()}
        </div>
      </div>

      {/* Dynamic Footer Banner Uploaded from Super Admin */}
      {matchedTemplate?.footer_banner && (
        <div className="w-full mt-6 pointer-events-none">
          <img src={matchedTemplate.footer_banner} className="w-full h-auto max-h-[120px] object-contain rounded-xl" alt="Footer Banner" />
        </div>
      )}
    </div>
  );
}
