import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, ArrowLeft, FileText, ClipboardCopy, ArrowRight, Crown, X, Check, Sparkles, Lock, CreditCard } from 'lucide-react';
import { useDocument } from '../context/DocumentContext';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';

function MiniHtmlPreview({ html, css }) {
  const iframeRef = React.useRef(null);

  React.useEffect(() => {
    if (!iframeRef.current) return;
    const doc = iframeRef.current.contentDocument || iframeRef.current.contentWindow.document;
    
    const mockData = {
      company: { name: 'REXONEX PRIVATE LTD', email: 'billing@rexonex.in', phone: '+91 9988776655', address: '123 Enterprise St, Chennai, TN' },
      client: { name: 'Srinivasan G', email: 'srinivasan@client.com', address: '45 Palm View Colony, Chennai, TN' },
      invoice_number: 'INV-2026-001',
      invoice_date: '2026-07-16',
      due_date: '2026-08-16',
      subtotal: '₹20,000.00',
      tax: '₹3,600.00',
      discount: '₹3,600.00',
      grand_total: '₹20,000.00',
      notes: 'Twenty Thousand Rupees only',
      terms: 'Payment is due within 30 days.',
      signature: 'S.N. Iyangar',
      items: [
        { index_1: 1, name: 'Digital Marketing', description: 'SEO optimization and social media management', quantity: '1', price: '₹20,000.00', amount: '₹20,000.00' }
      ]
    };

    const compile = (templateStr, data) => {
      let result = templateStr || '';
      
      // Basic fields
      result = result.replace(/\{\{\s*company\.name\s*\}\}/g, data.company.name);
      result = result.replace(/\{\{\s*company\.email\s*\}\}/g, data.company.email);
      result = result.replace(/\{\{\s*company\.phone\s*\}\}/g, data.company.phone);
      result = result.replace(/\{\{\s*company\.address\s*\}\}/g, data.company.address);
      result = result.replace(/\{\{\s*client\.name\s*\}\}/g, data.client.name);
      result = result.replace(/\{\{\s*client\.email\s*\}\}/g, data.client.email);
      result = result.replace(/\{\{\s*client\.address\s*\}\}/g, data.client.address);
      result = result.replace(/\{\{\s*invoice_number\s*\}\}/g, data.invoice_number);
      result = result.replace(/\{\{\s*invoice_date\s*\}\}/g, data.invoice_date);
      result = result.replace(/\{\{\s*due_date\s*\}\}/g, data.due_date);
      result = result.replace(/\{\{\s*subtotal\s*\}\}/g, data.subtotal);
      result = result.replace(/\{\{\s*tax\s*\}\}/g, data.tax);
      result = result.replace(/\{\{\s*discount\s*\}\}/g, data.discount);
      result = result.replace(/\{\{\s*grand_total\s*\}\}/g, data.grand_total);
      result = result.replace(/\{\{\s*notes\s*\}\}/g, data.notes);
      result = result.replace(/\{\{\s*terms\s*\}\}/g, data.terms);
      result = result.replace(/\{\{\s*signature\s*\}\}/g, data.signature);

      // Simple loop compiler
      const loopRegex = /\{%\s*for\s+item\s+in\s+items\s*%\}([\s\S]*?)\{%\s*endfor\s*%\}/g;
      result = result.replace(loopRegex, (match, loopBody) => {
        return data.items.map(item => {
          let body = loopBody;
          body = body.replace(/\{\{\s*item\.index_1\s*\}\}/g, item.index_1);
          body = body.replace(/\{\{\s*item\.name\s*\}\}/g, item.name);
          body = body.replace(/\{\{\s*item\.description\s*\}\}/g, item.description);
          body = body.replace(/\{\{\s*item\.quantity\s*\}\}/g, item.quantity);
          body = body.replace(/\{\{\s*item\.price\s*\}\}/g, item.price);
          body = body.replace(/\{\{\s*item\.amount\s*\}\}/g, item.amount);
          return body;
        }).join('');
      });

      // Clear conditionals
      result = result.replace(/\{%\s*if[\s\S]*?%\}/g, '');
      result = result.replace(/\{%\s*endif\s*%\}/g, '');

      return result;
    };

    const compiledHtml = compile(html, mockData);

    doc.open();
    doc.write(`
      <html>
        <head>
          <style>
            ${css || ''}
            body {
              margin: 0;
              padding: 10px !important;
              box-sizing: border-box;
              overflow: hidden;
              transform: scale(0.24);
              transform-origin: top left;
              width: 416% !important;
              height: 416% !important;
              background-color: #ffffff;
            }
          </style>
        </head>
        <body>
          ${compiledHtml}
        </body>
      </html>
    `);
    doc.close();
  }, [html, css]);

  return (
    <iframe
      ref={iframeRef}
      title="Mini Template Live Preview"
      className="w-full h-full border-none select-none pointer-events-none"
      scrolling="no"
    />
  );
}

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
  const rawTemplatesList = Array.from(combinedTemplatesMap.values());

  const templatesList = rawTemplatesList;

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

    setIsProcessingUpgrade(true);
    try {
      const token = localStorage.getItem('invoicex_token');
      
      // 1. Create order on backend
      const orderRes = await fetch('/api/subscriptions/razorpay-order', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ planId: selectedPlanId, couponCode })
      });
      const orderData = await orderRes.json();
      if (!orderRes.ok) {
        alert(orderData.error || 'Failed to initialize payment.');
        setIsProcessingUpgrade(false);
        return;
      }

      // 2. Open Razorpay checkout options or run mock simulation
      if (orderData.is_mock || orderData.order_id.startsWith('order_mock_')) {
        setTimeout(async () => {
          try {
            const verifyRes = await fetch('/api/subscriptions/upgrade', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                planId: selectedPlanId,
                couponCode,
                // Mock details to verify signature
                razorpay_payment_id: `pay_mock_${Date.now()}`,
                razorpay_order_id: orderData.order_id,
                razorpay_signature: 'mock_signature'
              })
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok) {
              await upgradeSubscription(selectedPlanId, couponCode);
              setUpgradeSuccessMsg('Payment Successful! Plan Upgraded.');
              setTimeout(() => {
                setShowUpgradeModal(false);
                setUpgradeSuccessMsg('');
                setCouponCode('');
                setCouponDiscount(null);
                setCouponSuccess('');
                if (pendingTemplateId) {
                  navigate(`/template-builder/${pendingTemplateId}`);
                  setPendingTemplateId(null);
                }
              }, 1500);
            } else {
              alert(verifyData.error || 'Payment validation failed.');
            }
          } catch (err) {
            console.error('Verification error:', err);
            alert('Error verifying payment.');
          } finally {
            setIsProcessingUpgrade(false);
          }
        }, 1500);
        return;
      }

      const options = {
        key: orderData.key_id,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'INVOICEX',
        description: `Upgrade Plan`,
        order_id: orderData.order_id,
        handler: async function (response) {
          // 3. Confirm and upgrade on payment success
          try {
            const verifyRes = await fetch('/api/subscriptions/upgrade', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
              },
              body: JSON.stringify({
                planId: selectedPlanId,
                couponCode,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_signature: response.razorpay_signature
              })
            });
            const verifyData = await verifyRes.json();
            if (verifyRes.ok) {
              await upgradeSubscription(selectedPlanId, couponCode); // Sync state locally
              setUpgradeSuccessMsg('Payment Successful! Plan Upgraded.');
              setTimeout(() => {
                setShowUpgradeModal(false);
                setUpgradeSuccessMsg('');
                setCouponCode('');
                setCouponDiscount(null);
                setCouponSuccess('');
                if (pendingTemplateId) {
                  navigate(`/template-builder/${pendingTemplateId}`);
                  setPendingTemplateId(null);
                }
              }, 1500);
            } else {
              alert(verifyData.error || 'Payment validation failed.');
            }
          } catch (err) {
            console.error('Verification error:', err);
            alert('Error verifying payment.');
          } finally {
            setIsProcessingUpgrade(false);
          }
        },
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
    
    // Style configurations based on template ID
    let headerClass = "flex justify-between items-center pb-2 border-b border-slate-100";
    let brandBg = "bg-brand-blue";
    let accentText = "text-brand-blue";
    let wrapperExtraClass = "";
    let logoText = "IX";
    
    if (id === 'retro-kraft') {
      wrapperExtraClass = "bg-[#FAF7F2] text-amber-950 border-2 border-dashed border-amber-800/30 font-mono";
      headerClass = "flex justify-between items-center pb-2 border-b border-amber-800/30";
      brandBg = "bg-amber-900 text-amber-100 font-mono";
      accentText = "text-amber-900 font-bold font-mono";
      logoText = "📐";
    } else if (id === 'cyberpunk-dark') {
      wrapperExtraClass = "bg-slate-950 text-slate-100 border-cyan-500/40 shadow-cyan-500/10";
      headerClass = "flex justify-between items-center p-2 bg-slate-900 border-b border-cyan-500/30 rounded-t-lg -mx-3.5 -mt-3.5 pb-2";
      brandBg = "bg-cyan-500 text-slate-950 font-mono";
      accentText = "text-cyan-400 font-mono";
      logoText = "⚡";
    } else if (id === 'swiss-modern') {
      wrapperExtraClass = "border-l-8 border-l-orange-500 bg-white shadow-md";
      headerClass = "flex justify-between items-center pb-2 border-b-2 border-slate-900";
      brandBg = "bg-slate-950 text-white font-black";
      accentText = "text-orange-600 font-black";
      logoText = "SW";
    } else if (id === 'luxury-gold') {
      wrapperExtraClass = "font-serif border border-amber-300 bg-emerald-950/5";
      headerClass = "flex justify-between items-center p-2.5 bg-emerald-950 text-amber-300 rounded-t-lg -mx-3.5 -mt-3.5 pb-2.5";
      brandBg = "bg-amber-400 text-emerald-950 font-bold";
      accentText = "text-amber-600 font-bold";
      logoText = "👑";
    } else if (id === 'split-sidebar') {
      wrapperExtraClass = "border-l-4 border-l-indigo-600 bg-indigo-50/20";
      headerClass = "flex justify-between items-center pb-2 border-b border-indigo-100";
      brandBg = "bg-indigo-600 text-white";
      accentText = "text-indigo-600 font-bold";
      logoText = "SP";
    } else if (id === 'glassmorphism') {
      wrapperExtraClass = "bg-gradient-to-br from-pink-500/10 via-purple-500/10 to-indigo-500/10 backdrop-blur-md border border-white/60";
      headerClass = "flex justify-between items-center p-2 bg-white/70 backdrop-blur border border-white/80 rounded-t-lg -mx-3.5 -mt-3.5 pb-2";
      brandBg = "bg-gradient-to-r from-pink-500 to-purple-600 text-white";
      accentText = "text-purple-600 font-bold";
      logoText = "✨";
    } else if (id === 'modern-blue' || id === 'prof-quote') {
      headerClass = "flex justify-between items-center p-2 bg-blue-600 text-white rounded-t-lg -mx-3.5 -mt-3.5 pb-2";
      brandBg = "bg-white text-blue-600";
      accentText = "text-blue-600";
      logoText = "MB";
    } else if (id === 'elegant') {
      wrapperExtraClass = "font-serif border-t-4 border-amber-500";
      accentText = "text-amber-600";
      brandBg = "bg-amber-100 text-amber-700";
      logoText = "EL";
    } else if (id === 'premium-invoice' || id === 'business-proposal' || id === 'premium' || id === 'premium-invoice') {
      headerClass = "flex justify-between items-center p-2.5 bg-slate-950 text-white rounded-t-lg -mx-3.5 -mt-3.5 pb-2.5";
      brandBg = "bg-amber-500 text-slate-950";
      accentText = "text-amber-500";
      logoText = "★";
    } else if (isGst) {
      headerClass = "flex justify-between items-center pb-2 border-b border-emerald-100";
      brandBg = "bg-emerald-600";
      accentText = "text-emerald-600";
      logoText = "TX";
    } else if (id === 'minimal' || id === 'service-quote') {
      wrapperExtraClass = "border-none shadow-none bg-slate-50/50";
      headerClass = "flex justify-between items-center pb-1.5";
      brandBg = "bg-slate-700";
      accentText = "text-slate-700";
    }

    return (
      <div className={`w-full h-full bg-white flex flex-col justify-between p-3.5 rounded-xl border border-slate-200 text-[6px] shadow-sm select-none ${wrapperExtraClass}`}>
        {/* Header */}
        <div className={headerClass}>
          <div className="flex items-center gap-0.5">
            <span className={`w-3.5 h-3.5 rounded flex items-center justify-center text-[4px] font-bold ${brandBg}`}>
              {logoText}
            </span>
            <span className="font-extrabold text-[5px]">INVOICEX</span>
          </div>
          <span className="text-[4px] font-bold opacity-60">
            {isQuote ? '#EST-901' : '#INV-001'}
          </span>
        </div>
        
        {/* Document Label */}
        <div className={`py-1 text-left font-black text-[5px] ${accentText}`}>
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
            <div className="bg-emerald-50/50 p-0.5 border border-emerald-100 text-center text-emerald-700">CGST 9%</div>
            <div className="bg-emerald-50/50 p-0.5 border border-emerald-100 text-center text-emerald-700">SGST 9%</div>
          </div>
        )}

        {/* Total Billed */}
        <div className="flex justify-between items-center pt-2 border-t border-slate-100 text-slate-900 font-bold">
          <span className="text-slate-450 text-[4px] font-semibold">Billed:</span>
          <span className={accentText}>₹45,000</span>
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

                {/* Preview */}
                <div className={`aspect-[4/3] rounded-2xl bg-gradient-to-br ${template.bg_gradient || 'from-slate-50 to-slate-100'} p-6 flex items-center justify-center border-b border-slate-100 group-hover:scale-[1.01] transition-transform`}>
                  <div className="w-40 h-52 shadow-md rounded-xl overflow-hidden transition-all group-hover:shadow-lg bg-white flex items-center justify-center relative">
                    {template.html && template.css ? (
                      <MiniHtmlPreview html={template.html} css={template.css} />
                    ) : template.preview_image && !template.preview_image.includes('/public/template_') ? (
                      <img src={template.preview_image} className="w-full h-full object-cover" alt={template.name} />
                    ) : (
                      renderMiniStyle(template.id, template.name, template.type)
                    )}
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
