import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ArrowLeft, FileText, ClipboardCopy, ArrowRight, Crown, X, Check, Sparkles, Lock } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

export default function TemplatesPage() {
  const { user, subscription, templates: templatesFromContext, upgradeSubscription } = useDocument();
  const navigate = useNavigate();
  
  React.useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  const [searchQuery, setSearchQuery] = useState('');
  
  // Upgrade Modal states
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [selectedPlanId, setSelectedPlanId] = useState(null);
  const [couponCode, setCouponCode] = useState('');
  const [couponDiscount, setCouponDiscount] = useState(null);
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');
  const [cardNumber, setCardNumber] = useState('');
  const [cardExpiry, setCardExpiry] = useState('');
  const [cardCvc, setCardCvc] = useState('');
  const [isProcessingUpgrade, setIsProcessingUpgrade] = useState(false);
  const [upgradeSuccessMsg, setUpgradeSuccessMsg] = useState('');
  const [pendingTemplateId, setPendingTemplateId] = useState(null);
  const [availablePlans, setAvailablePlans] = useState([]);

  // By default, Invoice category is active
  const [activeCategory, setActiveCategory] = useState(() => {
    const hint = localStorage.getItem('invoicex_category_filter');
    if (hint) {
      localStorage.removeItem('invoicex_category_filter'); // clear after reading
      return hint.charAt(0).toUpperCase() + hint.slice(1);
    }
    return 'Invoice';
  });

  // Load plans list
  React.useEffect(() => {
    fetch('/api/plans')
      .then(res => res.json())
      .then(data => {
        const upgradePlans = data.filter(p => p.key_name !== 'free');
        setAvailablePlans(upgradePlans);
        if (upgradePlans.length > 0) {
          // Default to Pro plan (usually id 3)
          const proPlan = upgradePlans.find(p => p.key_name === 'pro') || upgradePlans[0];
          setSelectedPlanId(proPlan.id);
        }
      })
      .catch(err => console.error('Failed to load plans:', err));
  }, []);

  const baseTemplatesList = [
    // Invoice Templates
    {
      id: 'modern-blue',
      name: 'Modern Blue',
      type: 'Invoice',
      tag: 'Best Seller',
      is_premium: 0,
      bg_gradient: 'from-blue-500/20 via-cyan-500/10 to-transparent',
      border_color: 'border-blue-100 hover:border-blue-300',
      description: 'Elegant gradient layout with prominent values and blue accents.'
    },
    {
      id: 'corporate',
      name: 'Corporate',
      type: 'Invoice',
      tag: 'Professional',
      is_premium: 0,
      bg_gradient: 'from-slate-100 via-slate-200/50 to-transparent',
      border_color: 'border-slate-200 hover:border-slate-400',
      description: 'Formal double-border grids designed for corporate billing.'
    },
    {
      id: 'elegant',
      name: 'Elegant',
      type: 'Invoice',
      tag: 'Executive',
      is_premium: 0,
      bg_gradient: 'from-amber-500/10 via-yellow-500/5 to-transparent',
      border_color: 'border-amber-100 hover:border-amber-300',
      description: 'Serif fonts and golden headings tailored for consultancy trades.'
    },
    {
      id: 'minimal',
      name: 'Minimal',
      type: 'Invoice',
      tag: 'Creative',
      is_premium: 0,
      bg_gradient: 'from-slate-55 to-transparent',
      border_color: 'border-slate-200 hover:border-slate-400',
      description: 'Ultra clean space layout focusing purely on item detail.'
    },
    {
      id: 'gst-invoice',
      name: 'GST Invoice',
      type: 'Invoice',
      tag: 'Compliance',
      is_premium: 0,
      bg_gradient: 'from-emerald-550/10 via-teal-500/5 to-transparent',
      border_color: 'border-emerald-100 hover:border-emerald-300',
      description: 'Dedicated tax row breakdown layout fully GST compliant.'
    },
    {
      id: 'premium-invoice',
      name: 'Premium Invoice',
      type: 'Invoice',
      tag: 'Modern',
      is_premium: 1,
      bg_gradient: 'from-purple-500/15 via-pink-500/5 to-transparent',
      border_color: 'border-purple-100 hover:border-purple-300',
      description: 'High contrast visual banner accents for creative design bureaus.'
    },
    // Quotation Templates
    {
      id: 'prof-quote',
      name: 'Professional Quote',
      type: 'Quotation',
      tag: 'Pre-sales',
      is_premium: 0,
      bg_gradient: 'from-indigo-500/15 via-purple-500/5 to-transparent',
      border_color: 'border-indigo-100 hover:border-indigo-300',
      description: 'Clean pre-sales layout detailing term sheets and estimates.'
    },
    {
      id: 'business-proposal',
      name: 'Business Proposal',
      type: 'Quotation',
      tag: 'Enterprise',
      is_premium: 1,
      bg_gradient: 'from-cyan-500/15 via-blue-500/5 to-transparent',
      border_color: 'border-cyan-100 hover:border-cyan-300',
      description: 'Thick visual headers designed to win premium business proposals.'
    },
    {
      id: 'service-quote',
      name: 'Service Quote',
      type: 'Quotation',
      tag: 'Hourly Rate',
      is_premium: 0,
      bg_gradient: 'from-teal-500/15 via-emerald-500/5 to-transparent',
      border_color: 'border-teal-100 hover:border-teal-300',
      description: 'Specifically tailored for hourly service grids and agencies.'
    },
    {
      id: 'gst-quotation',
      name: 'GST Quotation',
      type: 'Quotation',
      tag: 'Tax Detail',
      is_premium: 0,
      bg_gradient: 'from-emerald-550/10 to-transparent',
      border_color: 'border-emerald-100 hover:border-emerald-300',
      description: 'GST-compliant estimate layout showing tax schedules.'
    }
  ];

  const templatesList = templatesFromContext && templatesFromContext.length > 0 ? templatesFromContext : baseTemplatesList;

  // Filters logic
  const filteredTemplates = templatesList.filter(temp => {
    const matchesSearch = temp.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (temp.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = temp.type === activeCategory;
    return matchesSearch && matchesCategory;
  });

  const handleUseTemplate = (template) => {
    const isPremium = template.is_premium === 1;
    const hasPremiumAccess = subscription?.plan?.premium_templates === 1;

    if (isPremium && !hasPremiumAccess) {
      setPendingTemplateId(template.id);
      setShowUpgradeModal(true);
    } else {
      navigate(`/template-builder/${template.id}`);
    }
  };

  const handleValidateCoupon = async () => {
    if (!couponCode) return;
    setCouponError('');
    setCouponSuccess('');
    try {
      const token = localStorage.getItem('invoicex_token');
      const res = await fetch('/api/subscriptions/validate-coupon', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ code: couponCode })
      });
      const data = await res.json();
      if (res.ok) {
        setCouponDiscount(data.coupon);
        setCouponSuccess(`Coupon applied! ${data.coupon.discount_value}${data.coupon.discount_type === 'percent' ? '%' : ' INR'} Off`);
      } else {
        setCouponError(data.error || 'Invalid coupon code.');
      }
    } catch (err) {
      setCouponError('Network error checking coupon.');
    }
  };

  const handleUpgradeSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPlanId) return;
    if (!cardNumber || !cardExpiry || !cardCvc) {
      alert('Please fill out card details.');
      return;
    }

    setIsProcessingUpgrade(true);
    try {
      const result = await upgradeSubscription(selectedPlanId, couponCode);
      if (result.success) {
        setUpgradeSuccessMsg('Payment Successful! Plan Upgraded.');
        setTimeout(() => {
          setShowUpgradeModal(false);
          setUpgradeSuccessMsg('');
          setCardNumber('');
          setCardExpiry('');
          setCardCvc('');
          setCouponCode('');
          setCouponDiscount(null);
          setCouponSuccess('');
          if (pendingTemplateId) {
            navigate(`/template-builder/${pendingTemplateId}`);
            setPendingTemplateId(null);
          }
        }, 1500);
      } else {
        alert(result.error || 'Payment failed. Please try again.');
      }
    } catch (err) {
      alert('Upgrade error. Please try again.');
    } finally {
      setIsProcessingUpgrade(false);
    }
  };

  const calculateTotalCost = () => {
    const active = availablePlans.find(p => p.id === selectedPlanId);
    if (!active) return 0;
    let cost = Number(active.price);
    if (couponDiscount) {
      if (couponDiscount.discount_type === 'percent') {
        cost = cost * (1 - Number(couponDiscount.discount_value) / 100);
      } else if (couponDiscount.discount_type === 'flat') {
        cost = Math.max(0, cost - Number(couponDiscount.discount_value));
      }
    }
    return cost.toFixed(2);
  };

  const getOriginalCost = () => {
    const active = availablePlans.find(p => p.id === selectedPlanId);
    return active ? Number(active.price).toFixed(2) : '0.00';
  };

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
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans relative">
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
              <p className="text-slate-555 text-xs sm:text-sm mt-2 max-w-xl font-semibold leading-relaxed">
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

        {/* Templates Grid */}
        {filteredTemplates.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
            {filteredTemplates.map((template) => (
              <div
                key={template.id}
                className="group relative bg-white rounded-3xl border border-slate-200/80 p-5 shadow-sm hover:shadow-xl hover:scale-[1.02] hover:border-slate-300 transition-all duration-300 flex flex-col justify-between overflow-hidden text-left"
              >
                {/* Premium Banner Badge (Canva Crown Style) */}
                {(template.is_premium === 1 || template.isPremium === 1) && (
                  <div className="absolute top-3 left-3 bg-gradient-to-r from-amber-500 to-yellow-400 text-white text-[9px] font-black px-2.5 py-1 rounded-full shadow-md flex items-center gap-1 z-20 select-none">
                    <Crown className="w-3 h-3 text-white fill-white animate-pulse" />
                    <span>PREMIUM</span>
                  </div>
                )}

                {/* Visual miniature mockup panel */}
                <div className="w-full h-48 rounded-2xl bg-slate-100/50 p-4 border border-slate-200/30 relative overflow-hidden flex items-center justify-center group-hover:bg-slate-200/20 transition-colors">
                  <div className={`absolute -inset-10 bg-gradient-to-tr ${template.bg_gradient || template.bgGradient} opacity-100 pointer-events-none z-0`}></div>
                  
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
                      <p className="text-[9px] text-slate-550 font-bold uppercase tracking-wider">
                        {template.type}
                      </p>
                    </div>
                    <p className="text-xs text-slate-600 mt-3 leading-relaxed font-semibold line-clamp-2">
                      {template.description}
                    </p>
                  </div>

                  <button
                    onClick={() => handleUseTemplate(template)}
                    className="w-full mt-5 flex items-center justify-center gap-1.5 py-3.5 rounded-xl text-xs font-bold text-white bg-slate-950 hover:bg-brand-blue shadow-sm hover:shadow-md transition-all cursor-pointer group/btn"
                  >
                    Use Template
                    <ArrowRight className="w-3.5 h-3.5 group-hover/btn:translate-x-0.5 transition-transform" />
                  </button>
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

      {/* Canva-style Checkout Upgrade modal */}
      {showUpgradeModal && (
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-[32px] max-w-4xl w-full shadow-2xl border border-slate-200 animate-fadeIn grid grid-cols-1 md:grid-cols-12 overflow-hidden my-8">
            
            {/* Left Side: Benefits & Plan Selection */}
            <div className="md:col-span-7 bg-slate-900 text-white p-8 sm:p-10 flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-[-10%] right-[-10%] w-60 h-60 bg-brand-blue/15 rounded-full blur-3xl pointer-events-none"></div>
              <div className="absolute bottom-[-10%] left-[-10%] w-60 h-60 bg-brand-cyan/15 rounded-full blur-3xl pointer-events-none"></div>

              <div>
                <div className="flex justify-between items-center mb-6">
                  <div className="inline-flex items-center gap-1 bg-white/5 border border-white/10 px-3 py-1 rounded-full text-xs font-bold text-brand-cyan">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Premium Subscription</span>
                  </div>
                  <button 
                    type="button"
                    onClick={() => setShowUpgradeModal(false)}
                    className="md:hidden p-1 bg-white/5 hover:bg-white/10 border border-white/10 rounded-full cursor-pointer"
                  >
                    <X className="w-4 h-4 text-white" />
                  </button>
                </div>

                <h3 className="text-2xl font-black tracking-tight leading-tight">Unlock Canva-style Creator Experience</h3>
                <p className="text-slate-350 text-xs mt-2 font-semibold">Upgrade to access premium templates, configure advanced design controls, and lift monthly download restrictions.</p>
                
                {/* Plan Options Selector cards */}
                <div className="mt-8 space-y-4">
                  {availablePlans.map(plan => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => setSelectedPlanId(plan.id)}
                      className={`w-full text-left p-4 rounded-2xl border transition-all cursor-pointer flex items-center justify-between ${
                        selectedPlanId === plan.id
                          ? 'bg-white/10 border-brand-cyan shadow-lg shadow-brand-cyan/5'
                          : 'bg-white/5 border-white/10 hover:border-white/20'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className={`w-4.5 h-4.5 rounded-full border-2 flex items-center justify-center flex-shrink-0 ${selectedPlanId === plan.id ? 'border-brand-cyan' : 'border-slate-500'}`}>
                          {selectedPlanId === plan.id && <span className="w-2.5 h-2.5 bg-brand-cyan rounded-full"></span>}
                        </span>
                        <div>
                          <p className="font-extrabold text-sm">{plan.name}</p>
                          <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">
                            {plan.download_limit === -1 ? 'Unlimited' : `${plan.download_limit} monthly`} downloads | {plan.premium_templates === 1 ? 'Premium templates unlocked' : 'Standard templates only'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-black tracking-tight">₹{plan.price}</span>
                        <span className="text-[9px] text-slate-400 block mt-0.5 uppercase tracking-wide">/ Month</span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Secure Trust badges */}
              <div className="mt-8 pt-6 border-t border-white/10 flex items-center gap-2.5 text-[10px] text-slate-455 font-semibold">
                <Lock className="w-3.5 h-3.5 text-brand-cyan" />
                <span>SSL Encrypted simulated secure payment processing system.</span>
              </div>
            </div>

            {/* Right Side: Payment checkout form */}
            <form onSubmit={handleUpgradeSubmit} className="md:col-span-5 p-8 sm:p-10 flex flex-col justify-between bg-white text-left relative">
              
              {/* Close Button (Desktop Only) */}
              <button 
                type="button"
                onClick={() => setShowUpgradeModal(false)}
                className="hidden md:flex absolute top-6 right-6 p-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-full cursor-pointer text-slate-500 hover:text-slate-900 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              {upgradeSuccessMsg ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center space-y-4 py-10">
                  <div className="w-16 h-16 bg-emerald-50 text-emerald-600 rounded-full flex items-center justify-center shadow-lg border border-emerald-100">
                    <Check className="w-8 h-8 stroke-[3]" />
                  </div>
                  <h4 className="text-lg font-black text-slate-900">Upgrade Completed!</h4>
                  <p className="text-xs text-slate-500 font-semibold">Your subscription has been updated. Access is now unlocked.</p>
                </div>
              ) : (
                <div className="space-y-5">
                  <h4 className="text-lg font-black text-slate-900 tracking-tight">Billing Checkout</h4>

                  {/* Coupon Validation Input */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">Discount Coupon</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponCode}
                        onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponError(''); setCouponSuccess(''); }}
                        className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue uppercase font-semibold"
                        placeholder="e.g. PROMO20"
                      />
                      <button
                        type="button"
                        onClick={handleValidateCoupon}
                        className="px-4.5 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer transition-all"
                      >
                        Apply
                      </button>
                    </div>
                    {couponSuccess && <p className="text-[10px] font-bold text-emerald-600 mt-1.5 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> {couponSuccess}</p>}
                    {couponError && <p className="text-[10px] font-bold text-rose-600 mt-1.5">{couponError}</p>}
                  </div>

                  {/* Card Number */}
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">Credit/Debit Card</label>
                    <input
                      type="text"
                      required
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value.replace(/\D/g, '').slice(0, 16))}
                      className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                      placeholder="4000 1234 5678 9010"
                    />
                  </div>

                  {/* Expiry & CVC Grid */}
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">Expiry Date</label>
                      <input
                        type="text"
                        required
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(e.target.value.slice(0, 5))}
                        className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold text-center"
                        placeholder="MM/YY"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">CVV Code</label>
                      <input
                        type="password"
                        required
                        value={cardCvc}
                        onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, '').slice(0, 3))}
                        className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold text-center"
                        placeholder="•••"
                      />
                    </div>
                  </div>

                  {/* Pricing Breakdown summary */}
                  <div className="bg-slate-50 border border-slate-200/50 p-4.5 rounded-2xl space-y-2 mt-4 text-xs font-semibold text-slate-600">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-bold text-slate-900">₹{getOriginalCost()}</span>
                    </div>
                    {couponDiscount && (
                      <div className="flex justify-between text-emerald-600">
                        <span>Discount Coupon ({couponDiscount.code}):</span>
                        <span className="font-bold">- ₹{(getOriginalCost() - calculateTotalCost()).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-200 text-slate-900 font-extrabold">
                      <span>Total Charge:</span>
                      <span className="text-slate-950">₹{calculateTotalCost()}</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={isProcessingUpgrade}
                    className="w-full flex items-center justify-center gap-1.5 py-3.5 bg-slate-950 hover:bg-brand-blue disabled:bg-slate-400 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-md mt-6"
                  >
                    {isProcessingUpgrade ? (
                      <span className="flex items-center gap-2">
                        <svg className="animate-spin h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                        </svg>
                        Simulating Checkout...
                      </span>
                    ) : (
                      <>
                        Pay & Upgrade Plan
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
