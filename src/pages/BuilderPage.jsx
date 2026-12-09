import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import InvoiceMockup from '../components/InvoiceMockup';
import DocTypeLock from '../components/DocTypeLock';
import A4Page from '../components/A4Page';
import { canUseTemplate, requiredPlanLabel } from '../utils/planAccess';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import SavedCustomerPicker from '../components/SavedCustomerPicker';
import ProductNameInput from '../components/ProductNameInput';
import { useSavedList } from '../utils/savedLists';
import { GSTIN_STATE_MAP } from '../utils/gstStates';
import { UPI_ID_RE } from '../utils/upi';
import { 
  Building, 
  User, 
  Settings, 
  ListPlus, 
  FileCheck, 
  ArrowLeft, 
  ArrowRight, 
  Trash2, 
  Save, 
  Plus, 
  FileText, 
  Upload, 
  HelpCircle,
  Eye,
  Check,
  ChevronDown
} from 'lucide-react';

export default function BuilderPage() {
  const { templateId } = useParams();
  const navigate = useNavigate();
  const {
    user,
    setTemplateId,
    company,
    updateCompany,
    client,
    updateClient,
    details,
    updateDetails,
    items,
    setItems,
    notes,
    setNotes,
    terms,
    setTerms,
    signature,
    setSignature,
    totals,
    saveDraft,
    loadDraft,
    styling,
    updateStyling,
    subscription,
    templates,
    saveCompanyProfile
  } = useDocument();
  const [defaultsSaved, setDefaultsSaved] = useState(null); // null | 'ok' | 'error'
  const savedProducts = useSavedList('products');

  // Fills a line item from a saved product or service
  const handlePickProduct = (itemId, product) => {
    setItems(items.map(item => {
      if (item.id !== itemId) return item;
      const qty = Number(item.quantity) || 1;
      const disc = Number(item.discount) || 0;
      return {
        ...item,
        name: product.name,
        description: product.description || '',
        hsnCode: product.hsnCode || '',
        price: product.price,
        tax: product.taxRate !== null && product.taxRate !== undefined ? product.taxRate : item.tax,
        quantity: qty,
        amount: qty * product.price - disc,
      };
    }));
  };

  const handleSaveCompanyDefaults = async () => {
    const ok = await saveCompanyProfile();
    setDefaultsSaved(ok ? 'ok' : 'error');
    setTimeout(() => setDefaultsSaved(null), 3000);
  };

  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  useEffect(() => {
    if (templates && templates.length > 0 && templateId) {
      const activeTemplate = templates.find(t => t.id === templateId);
      // Wait for the subscription to load before deciding
      if (activeTemplate && subscription && !canUseTemplate(activeTemplate, subscription, user)) {
        alert(`This template needs the ${requiredPlanLabel(activeTemplate)} plan or higher. Please upgrade your subscription to use it.`);
        navigate('/templates');
      }
    }
  }, [templates, templateId, subscription, user, navigate]);

  const [step, setStep] = useState(1);
  const [activePane, setActivePane] = useState('form'); // 'form' or 'preview' for mobile view
  const [saveSuccess, setSaveSuccess] = useState(false);

  // Sync route templateId with context
  useEffect(() => {
    if (templateId) {
      setTemplateId(templateId);
    }
  }, [templateId, setTemplateId]);

  // Attempt to load existing draft on initial mount
  useEffect(() => {
    loadDraft(templateId);
  }, [loadDraft, templateId]);

  const handleLogoUpload = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateCompany('logo', reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleAddItem = () => {
    const newItem = {
      id: Date.now(),
      name: '',
      description: '',
      hsnCode: '',
      quantity: 1,
      price: 0,
      discount: 0,
      tax: details.taxPercentage,
      amount: 0
    };
    setItems([...items, newItem]);
  };

  const handleRemoveItem = (itemId) => {
    setItems(items.filter(item => item.id !== itemId));
  };

  const handleItemChange = (itemId, field, value) => {
    setItems(items.map(item => {
      if (item.id === itemId) {
        const updatedItem = { ...item, [field]: value };
        if (field === 'quantity' || field === 'price' || field === 'discount') {
          const qty = Number(updatedItem.quantity) || 0;
          const rate = Number(updatedItem.price) || 0;
          const disc = Number(updatedItem.discount) || 0;
          updatedItem.amount = qty * rate - disc;
        }
        return updatedItem;
      }
      return item;
    }));
  };

  const handleDocDateChange = (newDate) => {
    updateDetails('date', newDate);
    
    if (details.docType === 'invoice') {
      const dateObj = new Date(newDate);
      const terms = details.paymentTerms || 'net-30';
      let days = 0;
      if (terms === 'net-15') days = 15;
      else if (terms === 'net-30') days = 30;
      else if (terms === 'net-45') days = 45;
      else if (terms === 'net-60') days = 60;
      
      dateObj.setDate(dateObj.getDate() + days);
      updateDetails('dueDate', dateObj.toISOString().split('T')[0]);
    }
  };

  const handlePaymentTermsChange = (terms) => {
    updateDetails('paymentTerms', terms);
    
    const dateStr = details.date || new Date().toISOString().split('T')[0];
    const dateObj = new Date(dateStr);
    let days = 0;
    if (terms === 'due-on-receipt') days = 0;
    else if (terms === 'net-15') days = 15;
    else if (terms === 'net-30') days = 30;
    else if (terms === 'net-45') days = 45;
    else if (terms === 'net-60') days = 60;
    
    dateObj.setDate(dateObj.getDate() + days);
    updateDetails('dueDate', dateObj.toISOString().split('T')[0]);
  };

  const handleSaveDraft = () => {
    saveDraft();
    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2000);
  };

  const handleGenerate = () => {
    saveDraft();
    navigate('/preview');
  };

  const stepsList = [
    { num: 1, label: 'Company Info', icon: <Building className="w-4 h-4" /> },
    { num: 2, label: 'Client Details', icon: <User className="w-4 h-4" /> },
    { num: 3, label: 'Items & Details', icon: <ListPlus className="w-4 h-4" /> },
    { num: 4, label: 'Notes & Generate', icon: <FileCheck className="w-4 h-4" /> }
  ];

  return (
    <div className="w-full min-h-screen bg-slate-50/50 flex flex-col">
      <Navbar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col">
        {/* Top toolbar */}
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-6 border-b border-slate-200 mb-8 text-left">
          <div>
            <Link to="/templates" className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-blue mb-1.5 transition-colors">
              <ArrowLeft className="w-3.5 h-3.5" />
              Templates Catalog
            </Link>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Document Builder <span className="text-slate-400 font-bold text-lg">({templateId})</span>
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveDraft}
              className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-sm transition-all cursor-pointer"
            >
              <Save className="w-4 h-4 text-slate-500" />
              {saveSuccess ? 'Draft Saved!' : 'Save Draft'}
            </button>
            <button
              onClick={handleGenerate}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl text-white bg-slate-950 hover:bg-brand-blue text-xs font-bold shadow-md cursor-pointer transition-colors"
            >
              <Eye className="w-4 h-4" />
              Generate Preview
            </button>
          </div>
        </div>

        {/* Stepper Progress bar */}
        <div className="w-full max-w-3xl mx-auto mb-10 select-none">
          <div className="flex items-center justify-between relative">
            <div className="absolute top-1/2 left-0 right-0 h-[2px] bg-slate-200 -translate-y-1/2 z-0"></div>
            {stepsList.map((s, idx) => {
              const isActive = step === s.num;
              const isCompleted = step > s.num;
              return (
                <button
                  key={s.num}
                  onClick={() => setStep(s.num)}
                  className="relative z-10 flex flex-col items-center gap-2 focus:outline-none cursor-pointer"
                >
                  <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold border transition-all duration-300 ${
                    isActive 
                      ? 'bg-slate-950 text-white border-slate-950 scale-110 shadow-md shadow-slate-950/20'
                      : isCompleted
                        ? 'bg-brand-blue text-white border-brand-blue'
                        : 'bg-white text-slate-400 border-slate-200'
                  }`}>
                    {isCompleted ? <Check className="w-4 h-4 stroke-[3]" /> : s.icon}
                  </div>
                  <span className={`text-[10px] font-bold tracking-tight transition-colors ${
                    isActive ? 'text-slate-950' : 'text-slate-400'
                  }`}>{s.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Mobile Pane Switcher (only visible under lg) */}
        <div className="flex lg:hidden bg-slate-200/60 p-1 rounded-2xl mb-6 select-none max-w-xs mx-auto w-full border border-slate-200">
          <button
            onClick={() => setActivePane('form')}
            className={`flex-1 text-center py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activePane === 'form'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Edit Details
          </button>
          <button
            onClick={() => setActivePane('preview')}
            className={`flex-1 text-center py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activePane === 'preview'
                ? 'bg-white text-slate-950 shadow-sm'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Preview A4
          </button>
        </div>

        {/* Main Columns (Left Form Wizard vs Right Sticky Preview) */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          
          {/* Left Form: Form Inputs wizard */}
          <div className={`bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm text-left ${activePane === 'form' ? 'block' : 'hidden lg:block'}`}>
            {/* GST or non-GST: one switch, visible on every step */}
            <div className="mb-6 p-4 rounded-2xl border border-slate-200 bg-slate-50/60">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-extrabold text-slate-900">
                    {details.docType === 'quotation' ? 'Quotation' : details.gstEnabled ? 'GST invoice (Tax Invoice)' : 'Invoice without GST'}
                  </p>
                  <p className="text-[11px] font-semibold text-slate-500 mt-0.5">
                    {details.gstEnabled
                      ? 'GST per item; CGST + SGST or IGST is worked out from the two states.'
                      : 'No GST lines. Use this if you are not GST-registered or the sale is outside GST.'}
                  </p>
                </div>
                <div role="radiogroup" aria-label="GST" className="flex bg-white border border-slate-200 rounded-xl p-1 shrink-0">
                  {[[true, 'With GST'], [false, 'Without GST']].map(([on, label]) => (
                    <button key={label} type="button" role="radio" aria-checked={!!details.gstEnabled === on}
                      onClick={() => {
                        if (!!details.gstEnabled === on) return;
                        updateDetails('gstEnabled', on);
                        if (!on) updateDetails('taxPercentage', 0); // no surprise tax on a non-GST invoice
                      }}
                      className={`px-3.5 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${!!details.gstEnabled === on ? 'bg-slate-950 text-white' : 'text-slate-500 hover:text-slate-900'}`}>
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {step === 1 && (
              <div className="space-y-5 animate-fadeIn">
                <div className="flex items-end justify-between gap-3 mb-4 pb-2 border-b">
                  <h3 className="text-base font-extrabold text-slate-950 uppercase tracking-wider">
                    1. Company Information
                  </h3>
                  <button type="button" onClick={handleSaveCompanyDefaults}
                    title="Use these company details on every new document"
                    className="text-[10px] font-bold text-slate-500 hover:text-slate-950 underline underline-offset-2 cursor-pointer whitespace-nowrap">
                    {defaultsSaved === 'ok' ? 'Saved as default ✓' : defaultsSaved === 'error' ? 'Could not save' : 'Save as my default'}
                  </button>
                </div>
                
                {/* Logo Upload widget */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-2">Company Logo</label>
                  <div className="flex items-center gap-4">
                    {company.logo ? (
                      <div className="relative group w-16 h-16 rounded-xl border border-slate-200 overflow-hidden bg-slate-50 flex items-center justify-center">
                        <img src={company.logo} alt="Logo" className="w-full h-full object-contain" />
                        <button
                          onClick={() => updateCompany('logo', '')}
                          className="absolute inset-0 bg-black/60 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-[10px] font-bold"
                        >
                          Remove
                        </button>
                      </div>
                    ) : (
                      <label className="w-16 h-16 rounded-xl border-2 border-dashed border-slate-300 hover:border-brand-blue flex flex-col items-center justify-center text-slate-400 hover:text-brand-blue transition-colors cursor-pointer">
                        <Upload className="w-5 h-5" />
                        <span className="text-[8px] font-bold mt-1 uppercase">Upload</span>
                        <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                      </label>
                    )}
                    <div className="text-[11px] text-slate-500 leading-relaxed max-w-xs">
                      Recommend transparent PNG files. Automatically scaled to fit documents, watermark configurations available.
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Company Name</label>
                    <input
                      type="text"
                      value={company.name}
                      onChange={(e) => updateCompany('name', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="Acme Solutions"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">GSTIN Number</label>
                    <input
                      type="text"
                      value={company.gstNumber}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateCompany('gstNumber', val);
                        if (val && val.length >= 2) {
                          const stateCode = val.slice(0, 2);
                          const stateName = GSTIN_STATE_MAP[stateCode];
                          if (stateName) {
                            updateCompany('state', stateName);
                          }
                        }
                      }}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 uppercase"
                      placeholder="e.g. 27AAAAA1111A1Z1"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Company State</label>
                    <input
                      type="text"
                      value={company.state || ''}
                      onChange={(e) => updateCompany('state', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="e.g. 34-Puducherry"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Address</label>
                  <textarea
                    rows="2"
                    value={company.address}
                    onChange={(e) => updateCompany('address', e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="Company Address"
                  ></textarea>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Phone Number</label>
                    <input
                      type="text"
                      value={company.phone}
                      onChange={(e) => updateCompany('phone', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="+91 98765..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Billing Email</label>
                    <input
                      type="email"
                      value={company.email}
                      onChange={(e) => updateCompany('email', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="billing@acme.io"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Website</label>
                    <input
                      type="text"
                      value={company.website}
                      onChange={(e) => updateCompany('website', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="www.acme.io"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Bank Settlement details</label>
                  <textarea
                    rows="2"
                    value={company.bankDetails}
                    onChange={(e) => updateCompany('bankDetails', e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="Bank Name, Account number, IFSC, Branch"
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">UPI ID</label>
                  <input
                    type="text"
                    value={company.upiId || ''}
                    onChange={(e) => updateCompany('upiId', e.target.value.trim())}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="e.g. yourbusiness@okhdfcbank"
                  />
                  {company.upiId && !UPI_ID_RE.test(company.upiId) ? (
                    <p className="text-[11px] text-red-600 mt-1">That UPI ID does not look right. It should look like name@bank.</p>
                  ) : details.docType === 'quotation' ? (
                    <p className="text-[11px] text-slate-500 mt-1">Invoices show a UPI QR code for the balance. Quotations do not.</p>
                  ) : company.upiId ? (
                    <label className="flex items-center gap-2 mt-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!details.hideUpiQr}
                        onChange={(e) => updateDetails('hideUpiQr', !e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      Show a UPI QR code on this invoice so the client can scan and pay
                      {details.currency && !['₹', 'INR'].includes(String(details.currency).trim().toUpperCase()) && (
                        <span className="text-amber-600">(only for ₹ invoices)</span>
                      )}
                    </label>
                  ) : (
                    <p className="text-[11px] text-slate-500 mt-1">Add your UPI ID to print a scan-to-pay QR code on invoices.</p>
                  )}
                </div>

                {/* Watermark Section setup */}
                <div className="pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide mb-3 flex items-center gap-1">
                    <Settings className="w-3.5 h-3.5" />
                    Watermark Configurations
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Watermark Text</label>
                      <input
                        type="text"
                        value={styling.watermarkText}
                        onChange={(e) => updateStyling('watermarkText', e.target.value)}
                        className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                        placeholder="e.g. ORIGINAL COPY"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase mb-1">Opacity ({styling.watermarkOpacity})</label>
                      <input
                        type="range"
                        min="0"
                        max="0.3"
                        step="0.01"
                        value={styling.watermarkOpacity}
                        onChange={(e) => updateStyling('watermarkOpacity', e.target.value)}
                        className="w-full accent-brand-blue"
                      />
                    </div>
                  </div>
                </div>

              </div>
            )}

            {step === 2 && (
              <div className="space-y-5 animate-fadeIn">
                <h3 className="text-base font-extrabold text-slate-950 uppercase tracking-wider mb-4 pb-2 border-b">
                  2. Client Information
                </h3>

                <SavedCustomerPicker />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Client Contact Name</label>
                    <input
                      type="text"
                      value={client.name}
                      onChange={(e) => updateClient('name', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="Jane Smith"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Client Company Name</label>
                    <input
                      type="text"
                      value={client.companyName}
                      onChange={(e) => updateClient('companyName', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="Sharma Stores"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Billing Address</label>
                  <textarea
                    rows="2"
                    value={client.address}
                    onChange={(e) => updateClient('address', e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="Client Billing Address"
                  ></textarea>
                </div>

                {details.docType === 'invoice' && (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Shipping Address</label>
                    <textarea
                      rows="2"
                      value={client.shippingAddress || ''}
                      onChange={(e) => updateClient('shippingAddress', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="Client Shipping Destination (if different)"
                    ></textarea>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Client Phone</label>
                    <input
                      type="text"
                      value={client.phone}
                      onChange={(e) => updateClient('phone', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="+1 (555)..."
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Client Email</label>
                    <input
                      type="email"
                      value={client.email}
                      onChange={(e) => updateClient('email', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="billing@client.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Client GSTIN</label>
                    <input
                      type="text"
                      value={client.gstNumber}
                      onChange={(e) => {
                        const val = e.target.value;
                        updateClient('gstNumber', val);
                        if (val && val.length >= 2) {
                          const stateCode = val.slice(0, 2);
                          const stateName = GSTIN_STATE_MAP[stateCode];
                          if (stateName) {
                            updateClient('state', stateName);
                          }
                        }
                      }}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 uppercase"
                      placeholder="Client GSTIN ID"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Client State</label>
                    <input
                      type="text"
                      value={client.state || ''}
                      onChange={(e) => updateClient('state', e.target.value)}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                      placeholder="e.g. 34-Puducherry"
                    />
                  </div>
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-6 animate-fadeIn">
                <h3 className="text-base font-extrabold text-slate-950 uppercase tracking-wider mb-4 pb-2 border-b">
                  3. Document Details & Line Items
                </h3>

                {/* Doc details section */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-100">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Doc Type</label>
                    <DocTypeLock docType={details.docType} />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Doc Number</label>
                    <input
                      type="text"
                      value={details.number}
                      onChange={(e) => updateDetails('number', e.target.value)}
                      className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Currency</label>
                    <select
                      value={details.currency}
                      onChange={(e) => updateDetails('currency', e.target.value)}
                      className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:border-brand-blue"
                    >
                      <option value="₹">₹ (INR)</option>
                      <option value="$">$ (USD)</option>
                      <option value="€">€ (EUR)</option>
                      <option value="£">£ (GBP)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Doc Date</label>
                    <input
                      type="date"
                      value={details.date}
                      onChange={(e) => handleDocDateChange(e.target.value)}
                      className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                    />
                  </div>

                  {details.docType === 'quotation' ? (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Validity Date</label>
                      <input
                        type="date"
                        value={details.validityDate || ''}
                        onChange={(e) => updateDetails('validityDate', e.target.value)}
                        className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                      />
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Payment Terms</label>
                        <select
                          value={details.paymentTerms || 'net-30'}
                          onChange={(e) => handlePaymentTermsChange(e.target.value)}
                          className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none focus:border-brand-blue"
                        >
                          <option value="due-on-receipt">Due on Receipt</option>
                          <option value="net-15">Net 15</option>
                          <option value="net-30">Net 30</option>
                          <option value="net-45">Net 45</option>
                          <option value="net-60">Net 60</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Due Date</label>
                        <input
                          type="date"
                          value={details.dueDate}
                          onChange={(e) => updateDetails('dueDate', e.target.value)}
                          className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                        />
                      </div>
                    </>
                  )}

                  {details.gstEnabled && details.docType === 'invoice' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Place of Supply</label>
                      <input
                        type="text"
                        value={details.placeOfSupply || ''}
                        onChange={(e) => updateDetails('placeOfSupply', e.target.value)}
                        className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                        placeholder="e.g. 34-Puducherry"
                      />
                    </div>
                  )}

                  {!details.gstEnabled && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Other tax (%) <span className="normal-case font-semibold text-slate-400">optional</span></label>
                      <input
                        type="number"
                        value={details.taxPercentage}
                        onChange={(e) => updateDetails('taxPercentage', e.target.value)}
                        className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Discount (%)</label>
                    <input
                      type="number"
                      value={details.discount}
                      onChange={(e) => updateDetails('discount', e.target.value)}
                      className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Shipping / Freight</label>
                    <input
                      type="number"
                      value={details.shippingCharge || ''}
                      onChange={(e) => updateDetails('shippingCharge', e.target.value)}
                      className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                      placeholder="Freight / Delivery charges"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Other Charges</label>
                    <input
                      type="number"
                      value={details.otherCharge || ''}
                      onChange={(e) => updateDetails('otherCharge', e.target.value)}
                      className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                      placeholder="Misc charges"
                    />
                  </div>

                  {details.gstEnabled && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1">CESS Rate (%)</label>
                      <input
                        type="number"
                        value={details.cessRate || ''}
                        onChange={(e) => updateDetails('cessRate', e.target.value)}
                        className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none"
                        placeholder="CESS tax percentage"
                      />
                    </div>
                  )}

                  {details.docType === 'invoice' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 uppercase mb-1">Paid Amount</label>
                      <input
                        type="number"
                        value={details.paidAmount || ''}
                        onChange={(e) => updateDetails('paidAmount', e.target.value)}
                        disabled={Number(details.paymentsRecorded) > 0}
                        className="w-full text-xs px-3 py-2.5 border border-slate-200 rounded-xl bg-slate-50/50 focus:outline-none disabled:text-slate-500 disabled:cursor-not-allowed"
                        placeholder="Amount already paid"
                      />
                      {Number(details.paymentsRecorded) > 0 && (
                        <p className="text-[10px] font-semibold text-slate-500 mt-1">From {details.paymentsRecorded} recorded payment{Number(details.paymentsRecorded) === 1 ? '' : 's'}. Use Payments on the dashboard to change it.</p>
                      )}
                    </div>
                  )}
                </div>

                {/* Items rows grid */}
                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <h4 className="text-xs font-extrabold text-slate-800 uppercase tracking-wide">
                      Line Items Detail
                    </h4>
                    <button
                      onClick={handleAddItem}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-brand-blue/10 hover:bg-brand-blue text-brand-blue hover:text-white text-xs font-bold transition-all cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Item Row
                    </button>
                  </div>

                  <div className="space-y-3.5">
                    {items.map((item, idx) => (
                      <div
                        key={item.id}
                        className="bg-slate-50 p-4 rounded-xl border border-slate-200 relative space-y-3"
                      >
                        <button
                          onClick={() => handleRemoveItem(item.id)}
                          className="absolute right-3.5 top-3.5 text-slate-400 hover:text-rose-500 p-1"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                        
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Item Name</label>
                            <ProductNameInput
                              item={item}
                              products={savedProducts.items}
                              currency={details.currency}
                              gstEnabled={!!details.gstEnabled}
                              onChange={(value) => handleItemChange(item.id, 'name', value)}
                              onPick={(product) => handlePickProduct(item.id, product)}
                              onSaved={savedProducts.reload}
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Quantity</label>
                            <input
                              type="number"
                              value={item.quantity}
                              onChange={(e) => handleItemChange(item.id, 'quantity', e.target.value)}
                              className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none text-right"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Description</label>
                            <input
                              type="text"
                              value={item.description}
                              onChange={(e) => handleItemChange(item.id, 'description', e.target.value)}
                              className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none"
                              placeholder="e.g. Consult and draft designs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Rate</label>
                            <input
                              type="number"
                              value={item.price}
                              onChange={(e) => handleItemChange(item.id, 'price', e.target.value)}
                              className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none text-right"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">HSN / SAC Code</label>
                            <input
                              type="text"
                              value={item.hsnCode || ''}
                              onChange={(e) => handleItemChange(item.id, 'hsnCode', e.target.value)}
                              className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none"
                              placeholder="e.g. 998361"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Discount Value</label>
                            <input
                              type="number"
                              value={item.discount || 0}
                              onChange={(e) => handleItemChange(item.id, 'discount', e.target.value)}
                              className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none text-right"
                              placeholder="Discount (Rs)"
                            />
                          </div>
                          {details.gstEnabled && (
                            <div>
                              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">GST Rate (%)</label>
                              <input
                                type="number"
                                value={item.tax || 0}
                                onChange={(e) => handleItemChange(item.id, 'tax', e.target.value)}
                                className="w-full text-xs px-3 py-1.5 border border-slate-200 bg-white rounded-lg focus:outline-none text-right"
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Calculations checklist */}
                  <div className="bg-slate-50/70 p-4 rounded-xl border border-slate-200/50 flex flex-col gap-2.5 text-xs">
                    <div className="flex justify-between text-slate-600 font-medium">
                      <span>Subtotal:</span>
                      <span className="font-bold text-slate-900">{details.currency} {Number(totals.subtotal || 0).toLocaleString()}</span>
                    </div>
                    {Number(totals.discountAmount || 0) > 0 && (
                      <div className="flex justify-between text-emerald-600 font-semibold">
                        <span>Total Discount:</span>
                        <span>-{details.currency} {Number(totals.discountAmount || 0).toLocaleString()}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-slate-600 font-medium border-t border-slate-100 pt-1.5">
                      <span>Taxable Value:</span>
                      <span className="font-bold text-slate-900">{details.currency} {Number(totals.taxableAmount || 0).toLocaleString()}</span>
                    </div>
                    {details.gstEnabled ? (
                      <>
                        {Number(totals.cgstAmount || 0) > 0 && (
                          <div className="flex justify-between text-slate-600 font-medium">
                            <span>CGST:</span>
                            <span className="font-bold text-slate-900">{details.currency} {Number(totals.cgstAmount || 0).toLocaleString()}</span>
                          </div>
                        )}
                        {Number(totals.sgstAmount || 0) > 0 && (
                          <div className="flex justify-between text-slate-600 font-medium">
                            <span>SGST:</span>
                            <span className="font-bold text-slate-900">{details.currency} {Number(totals.sgstAmount || 0).toLocaleString()}</span>
                          </div>
                        )}
                        {Number(totals.igstAmount || 0) > 0 && (
                          <div className="flex justify-between text-slate-600 font-medium">
                            <span>IGST:</span>
                            <span className="font-bold text-slate-900">{details.currency} {Number(totals.igstAmount || 0).toLocaleString()}</span>
                          </div>
                        )}
                        {Number(totals.cessAmount || 0) > 0 && (
                          <div className="flex justify-between text-slate-600 font-medium">
                            <span>CESS ({details.cessRate}%):</span>
                            <span className="font-bold text-slate-900">{details.currency} {Number(totals.cessAmount || 0).toLocaleString()}</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="flex justify-between text-slate-600 font-medium">
                        <span>Tax ({details.taxPercentage}%):</span>
                        <span className="font-bold text-slate-900">{details.currency} {Number(totals.taxAmount || 0).toLocaleString()}</span>
                      </div>
                    )}
                    {Number(totals.shippingCharge || 0) > 0 && (
                      <div className="flex justify-between text-slate-600 font-medium">
                        <span>Shipping / Freight:</span>
                        <span className="font-bold text-slate-900">{details.currency} {Number(totals.shippingCharge || 0).toLocaleString()}</span>
                      </div>
                    )}
                    {Number(totals.otherCharge || 0) > 0 && (
                      <div className="flex justify-between text-slate-600 font-medium">
                        <span>Other Charges:</span>
                        <span className="font-bold text-slate-900">{details.currency} {Number(totals.otherCharge || 0).toLocaleString()}</span>
                      </div>
                    )}
                    {Number(totals.roundingAdjustment || 0) !== 0 && (
                      <div className="flex justify-between text-slate-500 font-medium text-[10.5px]">
                        <span>Rounding Adjustment:</span>
                        <span>{details.currency} {Number(totals.roundingAdjustment || 0).toLocaleString()}</span>
                      </div>
                    )}
                    <hr className="border-slate-200 my-1" />
                    <div className="flex justify-between text-sm font-extrabold text-slate-950">
                      <span>Grand Total:</span>
                      <span className="text-brand-blue">{details.currency} {Number(totals.grandTotal || 0).toLocaleString()}</span>
                    </div>
                    {details.docType === 'invoice' && (
                      <>
                        <div className="flex justify-between text-slate-600 font-medium">
                          <span>Paid Amount:</span>
                          <span className="font-bold text-slate-900">{details.currency} {Number(totals.paidAmount || 0).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between text-sm font-extrabold text-slate-950 border-t border-slate-100 pt-1.5">
                          <span>Balance Due:</span>
                          <span className="text-red-600">{details.currency} {Number(totals.balanceDue || 0).toLocaleString()}</span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

              </div>
            )}

            {step === 4 && (
              <div className="space-y-5 animate-fadeIn">
                <h3 className="text-base font-extrabold text-slate-950 uppercase tracking-wider mb-4 pb-2 border-b">
                  4. Notes & Signatures
                </h3>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Notes / Message</label>
                  <textarea
                    rows="3"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="Personalized message to the client..."
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Terms & Conditions</label>
                  <textarea
                    rows="3"
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="Payment schedule, validity, terms..."
                  ></textarea>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wide mb-1">Authorized Signatory Name</label>
                  <input
                    type="text"
                    value={signature}
                    onChange={(e) => setSignature(e.target.value)}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                    placeholder="Signature Text"
                  />
                  <p className="text-[10px] text-slate-400 mt-1 leading-relaxed">
                    Leaves an italic styled signatory endorsement block at the footer.
                  </p>
                </div>

                <div className="pt-6 border-t border-slate-100 flex flex-col sm:flex-row gap-3">
                  <button
                    onClick={handleGenerate}
                    className="w-full flex items-center justify-center gap-1.5 py-3.5 rounded-full text-sm font-bold text-white bg-slate-950 hover:bg-brand-blue transition-all cursor-pointer shadow-lg shadow-slate-950/10 hover:shadow-brand-blue/20"
                  >
                    Generate Document Preview
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Next / Prev wizard toolbar */}
            <div className="flex justify-between items-center pt-6 mt-8 border-t border-slate-100">
              <button
                disabled={step === 1}
                onClick={() => setStep(prev => Math.max(1, prev - 1))}
                className={`inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                  step === 1
                    ? 'border-slate-200 text-slate-300 pointer-events-none'
                    : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <ArrowLeft className="w-4 h-4" />
                Previous Step
              </button>
              
              {step < 4 ? (
                <button
                  onClick={() => setStep(prev => Math.min(4, prev + 1))}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-slate-950 text-white hover:bg-brand-blue text-xs font-bold transition-all cursor-pointer shadow-sm"
                >
                  Next Step
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <span className="text-[10px] font-bold text-slate-400 uppercase select-none">All Form Steps Filled</span>
              )}
            </div>
          </div>

          {/* Right Pane: Sticky Visual Mockup Preview */}
          <div className={`lg:sticky lg:top-24 overflow-x-auto ${activePane === 'preview' ? 'block' : 'hidden lg:block'}`}>
            <div className="w-full max-w-[500px] min-w-[420px] mx-auto bg-slate-200/50 p-4 rounded-3xl border border-slate-300 shadow-inner">
              <div className="flex justify-between items-center text-xs font-bold text-slate-600 mb-2.5 px-2">
                <span>Sticky Mockup Preview</span>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] font-semibold text-slate-400 normal-case flex items-center gap-0.5">
                    <ChevronDown className="w-3 h-3" />
                    Scroll for full doc
                  </span>
                  <span className="text-[9px] uppercase bg-brand-cyan/20 text-brand-blue px-2 py-0.5 rounded font-extrabold select-none">Aspect A4</span>
                </div>
              </div>
              <div className="max-h-[580px] overflow-y-auto overflow-x-hidden rounded-2xl border border-slate-300 bg-white/60 [scrollbar-width:thin]">
                {/* Laid out at real A4 width and scaled down, so it matches the Preview page and the PDF */}
                <A4Page interactive>
                  <InvoiceMockup />
                </A4Page>
              </div>
            </div>
          </div>

        </div>
      </main>

      <Footer />
    </div>
  );
}
