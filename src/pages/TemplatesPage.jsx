import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ArrowLeft, FileText, ClipboardCopy, ArrowRight, Crown, X, Check, Sparkles, Lock, CreditCard } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { canUseTemplate, requiredPlanLabel, describeExtra } from '../utils/planAccess';
import A4Page from '../components/A4Page';
import { SampleDocument } from '../components/BuiltInTemplatePreview';

export default function TemplatesPage() {
  const { user, subscription, templates: templatesFromContext, fetchSubscriptionActive, startNewDocument } = useDocument();
  // Set by "Change template" in the editor (read once, like the category filter)
  // Set by "New" on the Customers page: the next document is billed to this customer
  const [nextClient, setNextClient] = useState(() => {
    try { return JSON.parse(sessionStorage.getItem('invoicex_next_client') || 'null'); } catch { return null; }
  });
  const cancelNextClient = () => {
    sessionStorage.removeItem('invoicex_next_client');
    setNextClient(null);
  };
  const [keepDocument] = useState(() => {
    const keep = localStorage.getItem('invoicex_keep_document') === '1';
    localStorage.removeItem('invoicex_keep_document');
    return keep;
  });
  const navigate = useNavigate();
  
  React.useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  const [searchQuery, setSearchQuery] = useState('');
  
  // Upgrade Modal states
  // The Account page's "Upgrade" button opens this window directly
  const [showUpgradeModal, setShowUpgradeModal] = useState(() => {
    const open = localStorage.getItem('invoicex_open_upgrade') === '1';
    localStorage.removeItem('invoicex_open_upgrade');
    return open;
  });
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
  const [billingPeriod, setBillingPeriod] = useState('monthly');
  const [autoRenew, setAutoRenew] = useState(false); // Razorpay subscription; no promo codes
  const [trialBusy, setTrialBusy] = useState(false);
  const [trialError, setTrialError] = useState('');
  const [freePlan, setFreePlan] = useState(null); // shown for comparison only, never purchasable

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
        setFreePlan(data.find(p => p.key_name === 'free') || null);
        if (upgradePlans.length > 0) {
          // The plan picked on the Pricing section, otherwise Pro
          const wanted = Number(localStorage.getItem('invoicex_upgrade_plan'));
          localStorage.removeItem('invoicex_upgrade_plan');
          const initial = upgradePlans.find(p => p.id === wanted)
            || upgradePlans.find(p => p.key_name === 'pro') || upgradePlans[0];
          setSelectedPlanId(initial.id);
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
    {
      id: 'cyberpunk-dark',
      name: 'Cyberpunk Tech',
      type: 'Invoice',
      tag: 'Dark Mode',
      is_premium: 1,
      bg_gradient: 'from-slate-900 via-cyan-950/40 to-slate-950',
      border_color: 'border-cyan-500/30 hover:border-cyan-400',
      description: 'Futuristic dark theme with glowing cyan accents and pill item tags.'
    },
    {
      id: 'swiss-modern',
      name: 'Swiss Modernist',
      type: 'Invoice',
      tag: 'Bauhaus',
      is_premium: 0,
      bg_gradient: 'from-orange-500/15 via-amber-500/5 to-transparent',
      border_color: 'border-orange-200 hover:border-orange-400',
      description: 'Bold asymmetric grid, high-contrast typography & vibrant coral accents.'
    },
    {
      id: 'luxury-gold',
      name: 'Royal Emerald & Gold',
      type: 'Invoice',
      tag: 'Luxury Studio',
      is_premium: 1,
      bg_gradient: 'from-emerald-950/20 via-amber-500/10 to-transparent',
      border_color: 'border-emerald-300/40 hover:border-amber-400',
      description: 'Deep emerald banner with champagne gold borders & serif typography.'
    },
    {
      id: 'split-sidebar',
      name: 'Creative Split Sidebar',
      type: 'Invoice',
      tag: 'Dual Column',
      is_premium: 0,
      bg_gradient: 'from-indigo-500/15 via-blue-500/5 to-transparent',
      border_color: 'border-indigo-100 hover:border-indigo-300',
      description: 'Vertical brand sidebar with metadata badges & clean item matrix.'
    },
    {
      id: 'glassmorphism',
      name: 'Frosted Glass Studio',
      type: 'Invoice',
      tag: 'Glass UI',
      is_premium: 1,
      bg_gradient: 'from-pink-500/15 via-purple-500/10 to-indigo-500/5',
      border_color: 'border-pink-200/50 hover:border-purple-300',
      description: 'Translucent frosted glass cards, soft ambient gradients & pill tags.'
    },
    {
      id: 'retro-kraft',
      name: 'Vintage Blueprint',
      type: 'Invoice',
      tag: 'Architectural',
      is_premium: 0,
      bg_gradient: 'from-amber-100/30 via-orange-100/10 to-transparent',
      border_color: 'border-amber-200 hover:border-amber-400',
      description: 'Architectural grid lines, stamp badge accents & warm parchment feel.'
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

  // Combine base built-in templates with API context templates to ensure all layouts render
  const combinedTemplatesMap = new Map();
  baseTemplatesList.forEach(t => combinedTemplatesMap.set(t.id, t));
  if (templatesFromContext && Array.isArray(templatesFromContext)) {
    templatesFromContext.forEach(t => {
      combinedTemplatesMap.set(t.id, { ...(combinedTemplatesMap.get(t.id) || {}), ...t });
    });
  }
  // Uploaded (HTML) designs first - they are the newest and richest layouts - then the built-ins
  const rawTemplatesList = Array.from(combinedTemplatesMap.values())
    .map((t, i) => ({ t, i }))
    .sort((a, b) => (b.t.html ? 1 : 0) - (a.t.html ? 1 : 0) || a.i - b.i)
    .map(({ t }) => t);

  const templatesList = rawTemplatesList;

  // Filters logic
  const filteredTemplates = templatesList.filter(temp => {
    const matchesSearch = temp.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          (temp.description || '').toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = temp.type === activeCategory;
    return matchesSearch && matchesCategory;
  });

  // After an upgrade, open the template the customer had picked
  const openPendingTemplate = async (id) => {
    const tpl = templatesFromContext.find(t => t.id === id);
    if (!keepDocument) await startNewDocument(tpl?.type);
    navigate(`/template-builder/${id}`);
  };

  const handleUseTemplate = async (template) => {
    if (!canUseTemplate(template, subscription, user)) {
      setPendingTemplateId(template.id);
      setShowUpgradeModal(true);
      return;
    }
    // Coming from "Change template" in the editor: keep the document being edited.
    // Otherwise this is a new document, started from the customer's saved defaults.
    if (!keepDocument) await startNewDocument(template.type);
    navigate(`/template-builder/${template.id}`);
  };

  // planId: re-check the code when the customer picks a different plan (codes can be plan-specific)
  const handleValidateCoupon = async (planId = selectedPlanId) => {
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
        body: JSON.stringify({ code: couponCode, planId })
      });
      const data = await res.json();
      if (res.ok) {
        setCouponDiscount(data.coupon);
        const off = Number(data.coupon.discount_value) > 0
          ? `${data.coupon.discount_value}${data.coupon.discount_type === 'percent' ? '%' : ' INR'} off`
          : '';
        const extras = (data.coupon.rewards || []).length ? 'extras included' : '';
        setCouponSuccess(`Code applied: ${[off, extras].filter(Boolean).join(' + ')}`);
      } else {
        setCouponDiscount(null);
        setCouponError(data.error || 'Invalid coupon code.');
      }
    } catch (err) {
      setCouponError('Network error checking coupon.');
    }
  };

  // After a successful payment (one-time or auto-renew): refresh the plan, then continue
  const finishUpgrade = async (message = 'Payment Successful! Plan Upgraded.') => {
    await fetchSubscriptionActive();
    setUpgradeSuccessMsg(message);
    setTimeout(() => {
      setShowUpgradeModal(false);
      setUpgradeSuccessMsg('');
      setCouponCode('');
      setCouponDiscount(null);
      setCouponSuccess('');
      setAutoRenew(false);
      if (pendingTemplateId) {
        openPendingTemplate(pendingTemplateId);
        setPendingTemplateId(null);
      }
    }, 1500);
  };

  const confirmPayment = async (path, body, message) => {
    const token = localStorage.getItem('invoicex_token');
    try {
      const verifyRes = await fetch(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(body)
      });
      const verifyData = await verifyRes.json();
      if (verifyRes.ok) await finishUpgrade(message);
      else alert(verifyData.error || 'Payment validation failed.');
    } catch (err) {
      console.error('Verification error:', err);
      alert('Error verifying payment.');
    } finally {
      setIsProcessingUpgrade(false);
    }
  };

  const handleUpgradeSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPlanId) return;

    setIsProcessingUpgrade(true);
    const recurring = autoRenew;
    try {
      const token = localStorage.getItem('invoicex_token');

      // 1. Create the order (one-time) or the subscription (auto-renew) on the server; it sets the price
      const orderRes = await fetch(recurring ? '/api/subscriptions/razorpay-subscription' : '/api/subscriptions/razorpay-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(recurring
          ? { planId: selectedPlanId, billingPeriod }
          : { planId: selectedPlanId, couponCode, billingPeriod })
      });
      const orderData = await orderRes.json();
      if (orderRes.ok && !orderData.is_mock && !window.Razorpay) {
        alert('Could not load the Razorpay checkout. Please check your internet connection and try again.');
        setIsProcessingUpgrade(false);
        return;
      }
      if (!orderRes.ok) {
        alert(orderData.error || 'Failed to initialize payment.');
        setIsProcessingUpgrade(false);
        return;
      }
      const doneMessage = recurring ? 'Payment Successful! Your plan renews automatically.' : 'Payment Successful! Plan Upgraded.';

      // 2. Mock mode (PAYMENT_MODE=mock on the server): the stored order/subscription is all that's needed
      if (orderData.is_mock) {
        setTimeout(() => confirmPayment(
          recurring ? '/api/subscriptions/verify-subscription' : '/api/subscriptions/upgrade',
          recurring ? { razorpay_subscription_id: orderData.subscription_id } : { razorpay_order_id: orderData.order_id },
          doneMessage
        ), 1500);
        return;
      }

      const periodWord = orderData.billing_period === 'yearly' ? 'year' : 'month';
      const options = {
        key: orderData.key_id,
        name: 'INVOICEX',
        description: orderData.plan_name
          ? `${orderData.plan_name}, ${recurring ? `renews every ${periodWord}` : `1 ${periodWord}`}`
          : 'Upgrade Plan',
        ...(recurring
          ? { subscription_id: orderData.subscription_id }
          : { amount: orderData.amount, currency: orderData.currency, order_id: orderData.order_id }),
        // 3. Confirm on the server once Razorpay reports success
        handler: (response) => confirmPayment(
          recurring ? '/api/subscriptions/verify-subscription' : '/api/subscriptions/upgrade',
          recurring
            ? {
              razorpay_subscription_id: response.razorpay_subscription_id || orderData.subscription_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            }
            : {
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_signature: response.razorpay_signature
            },
          doneMessage
        ),
        prefill: {
          name: user.name,
          email: user.email
        },
        theme: {
          color: '#1E293B'
        },
        modal: {
          ondismiss: function () {
            setIsProcessingUpgrade(false);
          }
        }
      };

      const rzp1 = new window.Razorpay(options);
      rzp1.open();
    } catch (err) {
      console.error('Payment checkout error:', err);
      alert('Network error initializing payment checkout.');
      setIsProcessingUpgrade(false);
    }
  };

  const handleStartTrial = async () => {
    setTrialBusy(true);
    setTrialError('');
    try {
      const res = await fetch('/api/subscriptions/start-trial', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${localStorage.getItem('invoicex_token')}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not start the trial.');
      await finishUpgrade(data.message || 'Your free trial has started.');
    } catch (err) {
      setTrialError(err.message);
    } finally {
      setTrialBusy(false);
    }
  };

  // Price of a plan for the chosen period (yearly_total comes from the server)
  const periodPrice = (plan) => Number(billingPeriod === 'yearly' ? plan.yearly_total : plan.price);
  const yearlySaving = (plan) => Math.max(0, Number(plan.price) * 12 - Number(plan.yearly_total));

  const calculateTotalCost = () => {
    const active = availablePlans.find(p => p.id === selectedPlanId);
    if (!active) return 0;
    let cost = periodPrice(active);
    if (couponDiscount && !autoRenew) {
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
    return active ? periodPrice(active).toFixed(2) : '0.00';
  };

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans relative">
      <Navbar />
      
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        
        {nextClient && !keepDocument && (
          <div className="mb-6 bg-blue-50 border border-blue-100 rounded-2xl px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-left">
            <p className="text-xs font-bold text-blue-900">
              Pick a template for the new document for <span className="font-black">{nextClient.name}</span>. Their details will be filled in.
            </p>
            <button type="button" onClick={cancelNextClient} className="self-start sm:self-auto text-[11px] font-bold text-blue-700 hover:underline cursor-pointer">
              Start without a customer
            </button>
          </div>
        )}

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
          <div className="inline-flex bg-slate-200/60 dark:bg-slate-800 dark:ring-1 dark:ring-slate-700 p-1 rounded-2xl select-none">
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
                {requiredPlanLabel(template) !== 'Free' && (
                  <div className="absolute top-3 left-3 bg-gradient-to-r from-amber-500 to-yellow-400 text-white text-[9px] font-black px-2.5 py-1 rounded-full shadow-md flex items-center gap-1 z-20 select-none">
                    <Crown className="w-3 h-3 text-white fill-white animate-pulse" />
                    <span>{requiredPlanLabel(template).toUpperCase()}{requiredPlanLabel(template) === 'Enterprise' ? '' : '+'}</span>
                  </div>
                )}

                {/* Preview: the real template rendered with sample data, top of the A4 page */}
                <div className={`relative rounded-2xl bg-gradient-to-br ${template.bg_gradient || 'from-slate-100 to-slate-200'} px-5 pt-5 overflow-hidden border border-slate-100`}>
                  <A4Page cropAspect={4 / 3.6} className="rounded-t-lg shadow-lg ring-1 ring-slate-900/5 bg-white transition-shadow group-hover:shadow-xl">
                    <div className="doc-light">
                      <SampleDocument templateId={template.id} docType={template.type} />
                    </div>
                  </A4Page>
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
        <div className="fixed inset-0 bg-slate-950/70 backdrop-blur-md z-50 flex items-center justify-center p-3 sm:p-4"
          onClick={(e) => { if (e.target === e.currentTarget) setShowUpgradeModal(false); }}>
          {/* Never taller than the window: the content scrolls inside, the close button stays in view */}
          <div className="relative bg-white rounded-[28px] sm:rounded-[32px] max-w-4xl w-full max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)] shadow-2xl border border-slate-200 animate-fadeIn overflow-hidden flex">
          <button
            type="button"
            onClick={() => setShowUpgradeModal(false)}
            aria-label="Close"
            className="absolute top-3 right-3 sm:top-4 sm:right-4 z-20 p-2 bg-white/90 hover:bg-white border border-slate-200 rounded-full cursor-pointer text-slate-600 hover:text-slate-950 shadow-sm transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="w-full overflow-y-auto overscroll-contain grid grid-cols-1 md:grid-cols-12">
            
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
                </div>

                <h3 className="text-2xl font-black tracking-tight leading-tight">Unlock Canva-style Creator Experience</h3>
                <p className="text-slate-350 text-xs mt-2 font-semibold">Upgrade to access premium templates, configure advanced design controls, and lift monthly download restrictions.</p>
                {subscription?.plan && (
                  <p className="mt-4 inline-flex items-center gap-2 text-[11px] font-bold bg-white/10 border border-white/10 rounded-full px-3 py-1">
                    You're on: <span className="text-brand-cyan">{subscription.plan.name}</span>
                    {subscription.plan.download_limit !== -1 && (
                      <span className="text-slate-400 font-semibold">· {subscription.usage?.downloads ?? 0}/{subscription.plan.download_limit} downloads used</span>
                    )}
                  </p>
                )}
                
                {subscription?.trial?.available && (
                  <div className="mt-6 rounded-2xl border border-violet-300/30 bg-violet-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-extrabold text-white">Not sure yet? Try Pro free for {subscription.trial.days} days</p>
                      <p className="text-[10px] text-slate-300 font-semibold mt-0.5">No card needed. Nothing is charged; you go back to Free when it ends.</p>
                      {trialError && <p className="text-[10px] text-rose-300 font-bold mt-1">{trialError}</p>}
                    </div>
                    <button type="button" onClick={handleStartTrial} disabled={trialBusy}
                      className="px-4 py-2 rounded-xl bg-violet-500 hover:bg-violet-400 disabled:opacity-60 text-white text-[11px] font-bold cursor-pointer whitespace-nowrap">
                      {trialBusy ? 'Starting…' : 'Start free trial'}
                    </button>
                  </div>
                )}

                {/* Monthly / yearly */}
                <div className="mt-8 inline-flex p-1 rounded-xl bg-white/5 border border-white/10" role="radiogroup" aria-label="Billing period">
                  {[['monthly', 'Monthly'], ['yearly', 'Yearly']].map(([id, label]) => (
                    <button key={id} type="button" role="radio" aria-checked={billingPeriod === id}
                      onClick={() => setBillingPeriod(id)}
                      className={`px-4 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${billingPeriod === id ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'}`}>
                      {label}{id === 'yearly' && <span className={`ml-1.5 text-[9px] ${billingPeriod === id ? 'text-emerald-600' : 'text-emerald-300'}`}>2 months free</span>}
                    </button>
                  ))}
                </div>

                {/* Plan Options Selector cards */}
                <div className="mt-4 space-y-4">
                  {freePlan && (
                    // Information only: Free can't be bought, and switching to it would forfeit a paid plan
                    <div className="w-full px-4 py-3 rounded-2xl border border-dashed border-white/10 bg-white/[0.02] flex items-center justify-between gap-4 select-none" aria-disabled="true">
                      <div>
                        <p className="font-extrabold text-xs text-slate-300 flex items-center gap-2">
                          {freePlan.name}
                          {subscription?.plan?.key_name === 'free' && (
                            <span className="text-[9px] font-bold uppercase tracking-wide bg-emerald-400/15 text-emerald-300 px-1.5 py-0.5 rounded">Current</span>
                          )}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5 font-semibold">
                          {freePlan.download_limit === -1 ? 'Unlimited' : `${freePlan.download_limit} monthly`} downloads | Free templates
                          {subscription?.plan?.key_name !== 'free' && ' · You return to this automatically when a paid plan ends'}
                        </p>
                      </div>
                      <span className="text-sm font-black text-slate-400 tracking-tight shrink-0">₹0</span>
                    </div>
                  )}
                  {availablePlans.map(plan => (
                    <button
                      key={plan.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlanId(plan.id);
                        if (couponDiscount && plan.id !== selectedPlanId) handleValidateCoupon(plan.id);
                      }}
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
                          <p className="font-extrabold text-sm flex items-center gap-2">
                            {plan.name}
                            {subscription?.plan?.id === plan.id && (
                              <span className="text-[9px] font-bold uppercase tracking-wide bg-emerald-400/15 text-emerald-300 px-1.5 py-0.5 rounded">Current · renew</span>
                            )}
                          </p>
                          <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">
                            {plan.download_limit === -1 ? 'Unlimited' : `${plan.download_limit} monthly`} downloads | {plan.storage_limit_mb >= 1024 ? `${plan.storage_limit_mb / 1024} GB` : `${plan.storage_limit_mb} MB`} storage | {plan.premium_templates === 1 ? 'Premium templates' : 'Standard templates'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-black tracking-tight">₹{periodPrice(plan).toLocaleString('en-IN')}</span>
                        <span className="text-[9px] text-slate-400 block mt-0.5 uppercase tracking-wide">/ {billingPeriod === 'yearly' ? 'Year' : 'Month'}</span>
                        {billingPeriod === 'yearly' && yearlySaving(plan) > 0 && (
                          <span className="text-[9px] text-emerald-300 block font-bold">Save ₹{yearlySaving(plan).toLocaleString('en-IN')}</span>
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Secure Trust badges */}
              <div className="mt-8 pt-6 border-t border-white/10 flex items-center gap-2.5 text-[10px] text-slate-455 font-semibold">
                <Lock className="w-3.5 h-3.5 text-brand-cyan" />
                <span>Payments are processed securely by Razorpay. We never see your card or UPI details.</span>
              </div>
            </div>

            {/* Right Side: Payment checkout form */}
            <form onSubmit={handleUpgradeSubmit} className="md:col-span-5 p-8 sm:p-10 flex flex-col justify-between bg-white text-left relative">
              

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

                  {/* Auto-renew (Razorpay subscription) */}
                  <label className="flex items-start gap-2.5 p-3.5 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
                    <input type="checkbox" checked={autoRenew} onChange={(e) => setAutoRenew(e.target.checked)}
                      className="mt-0.5 rounded border-slate-300" />
                    <span>
                      <span className="block text-xs font-bold text-slate-900">Renew automatically every {billingPeriod === 'yearly' ? 'year' : 'month'}</span>
                      <span className="block text-[10px] text-slate-500 font-semibold mt-0.5 leading-relaxed">
                        Razorpay charges the same card or UPI each {billingPeriod === 'yearly' ? 'year' : 'month'}. We email you 3 days before. Turn it off any time on your Account page. Promo codes can't be used with auto-renew.
                      </span>
                    </span>
                  </label>

                  {/* Coupon Validation Input */}
                  <div className={autoRenew ? 'opacity-50 pointer-events-none' : ''} aria-disabled={autoRenew}>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">Discount Coupon</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        disabled={autoRenew}
                        value={couponCode}
                        onChange={(e) => { setCouponCode(e.target.value.toUpperCase()); setCouponError(''); setCouponSuccess(''); }}
                        className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue uppercase font-semibold"
                        placeholder="e.g. PROMO20"
                      />
                      <button
                        type="button"
                        onClick={() => handleValidateCoupon()}
                        className="px-4.5 rounded-xl border border-slate-200 text-xs font-bold hover:bg-slate-50 cursor-pointer transition-all"
                      >
                        Apply
                      </button>
                    </div>
                    {couponSuccess && <p className="text-[10px] font-bold text-emerald-600 mt-1.5 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> {couponSuccess}</p>}
                    {couponError && <p className="text-[10px] font-bold text-rose-600 mt-1.5">{couponError}</p>}
                    {couponDiscount?.rewards?.length > 0 && (
                      <div className="mt-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 mb-1.5">You also get</p>
                        <ul className="space-y-1">
                          {couponDiscount.rewards.map((r, i) => (
                            <li key={i} className="text-[11px] font-semibold text-emerald-800 flex items-center gap-1.5">
                              <Sparkles className="w-3 h-3 shrink-0" /> {describeExtra(r)}
                            </li>
                          ))}
                        </ul>
                        <p className="text-[10px] text-emerald-700/80 font-semibold mt-1.5">Added to your account as soon as the payment succeeds.</p>
                      </div>
                    )}
                  </div>

                  {/* Secure Razorpay Checkout indicator */}
                  <div className="bg-slate-50 border border-slate-200/50 p-4.5 rounded-2xl space-y-2 mt-4 text-xs font-semibold text-slate-600">
                    <p className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mb-1">Payment Method</p>
                    <div className="flex items-center gap-2 text-slate-800 font-bold text-xs">
                      <CreditCard className="w-4 h-4 text-brand-blue" />
                      <span>Razorpay Secure Gateway (Cards, UPI, Netbanking)</span>
                    </div>
                  </div>

                  {/* Pricing Breakdown summary */}
                  <div className="bg-slate-50 border border-slate-200/50 p-4.5 rounded-2xl space-y-2 mt-4 text-xs font-semibold text-slate-600">
                    <div className="flex justify-between">
                      <span>Subtotal:</span>
                      <span className="font-bold text-slate-900">₹{getOriginalCost()}</span>
                    </div>
                    {couponDiscount && !autoRenew && Number(couponDiscount.discount_value) > 0 && (
                      <div className="flex justify-between text-emerald-600">
                        <span>Discount Coupon ({couponDiscount.code}):</span>
                        <span className="font-bold">- ₹{(getOriginalCost() - calculateTotalCost()).toFixed(2)}</span>
                      </div>
                    )}
                    <div className="flex justify-between pt-2 border-t border-slate-200 text-slate-900 font-extrabold">
                      <span>Total Charge:</span>
                      <span className="text-slate-950">₹{calculateTotalCost()}</span>
                    </div>
                    <p className="text-[10px] text-slate-500 font-semibold">
                      {autoRenew
                        ? `Then ₹${getOriginalCost()} every ${billingPeriod === 'yearly' ? 'year' : 'month'} until you turn it off.`
                        : `For 1 ${billingPeriod === 'yearly' ? 'year' : 'month'}. Doesn't renew by itself.`}
                      {' '}Prices include GST. A GST invoice is in your billing history.
                    </p>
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
                        Opening secure checkout...
                      </span>
                    ) : (
                      <>
                        {autoRenew ? 'Pay & Turn On Auto-Renew' : 'Pay & Upgrade Plan'}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    )}
                  </button>
                </div>
              )}
            </form>
          </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
