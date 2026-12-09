import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useDocument } from '../../context/DocumentContext';
import { motion, AnimatePresence } from 'framer-motion';
import Navbar from '../../components/Navbar';
import Footer from '../../components/Footer';
import { PLAN_TIER_OPTIONS, templateMinTier, requiredPlanLabel, describeExtra } from '../../utils/planAccess';
import TemplatePreviewFrame from '../../components/TemplatePreviewFrame';
import { RewardsEditor, UserExtrasPanel } from './AdminExtras';
import { rewardToPayload } from '../../utils/extras';
import BuiltInTemplatePreview from '../../components/BuiltInTemplatePreview';
import AdminRevenue from './AdminRevenue';
import MiniBarChart from './MiniBarChart';

// Fill gaps so every day / month shows (the server returns only those with data)
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function signupDays(rows = []) {
  const out = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date(); d.setDate(d.getDate() - i);
    const key = ymd(d);
    out.push({ label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), short: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }), value: Number(rows.find(r => r.date === key)?.count || 0) });
  }
  return out;
}
function revenueMonths(rows = []) {
  const out = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - i);
    const key = ymd(d).slice(0, 7);
    out.push({ label: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }), short: d.toLocaleDateString('en-IN', { month: 'short' }), value: Number(rows.find(r => r.period === key)?.revenue || 0) });
  }
  return out;
}
import AdminAnnouncements from './AdminAnnouncements';
import AdminHealth from './AdminHealth';
import { startViewAs } from '../../utils/viewAs';
import {
  Users,
  CreditCard,
  Layers,
  Percent,
  Megaphone,
  LifeBuoy,
  Settings,
  Lock,
  DollarSign,
  TrendingUp,
  FileText,
  ClipboardCopy,
  ArrowUpRight,
  Edit2,
  Trash2,
  Plus,
  RefreshCw,
  Search,
  CheckCircle,
  AlertTriangle,
  HelpCircle,
  Building,
  User,
  X,
  Crown,
  Download,
  Terminal,
  Filter,
  Eye
} from 'lucide-react';

const emptyCoupon = () => ({
  code: '', discount_type: 'percent', discount_value: 0, expiry_date: '', is_active: 1, max_uses: '', once_per_user: 1,
  allowed_plan_ids: [], redeem_without_purchase: 0, rewards: [],
});

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { user } = useDocument();

  // Route protection
  useEffect(() => {
    if (!user) {
      navigate('/login');
    } else if (user.role !== 'superadmin') {
      navigate('/dashboard');
    }
  }, [user, navigate]);

  // Tab state
  const [activeTab, setActiveTab] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] || '').get('tab') || 'overview'); // 'overview', 'users', 'plans', 'payments', 'templates', 'coupons', 'notifications', 'tickets', 'settings', 'audit'

  // Global Data states
  const [kpis, setKpis] = useState(null);
  const [analyticsData, setAnalyticsData] = useState(null);
  const [usersList, setUsersList] = useState([]);
  const [plansList, setPlansList] = useState([]);
  const [paymentsList, setPaymentsList] = useState([]);
  const [templatesList, setTemplatesList] = useState([]);
  const [couponsList, setCouponsList] = useState([]);
  const [notificationsList, setNotificationsList] = useState([]);
  const [ticketsList, setTicketsList] = useState([]);
  const [featureFlags, setFeatureFlags] = useState([]);
  const [systemSettings, setSystemSettings] = useState({});
  const [auditLogs, setAuditLogs] = useState([]);
  const [newsletterList, setNewsletterList] = useState([]);
  const [loading, setLoading] = useState(true);

  // Search & Filter States
  const [userSearch, setUserSearch] = useState('');
  const [paymentFilter, setPaymentFilter] = useState('all');

  // Modals / Detail Views states
  const [selectedUser, setSelectedUser] = useState(null);
  const [userActivity, setUserActivity] = useState(null);
  const [userBusinessReport, setUserBusinessReport] = useState(null);
  const [showAddUserModal, setShowAddUserModal] = useState(false);
  const [showEditUserModal, setShowEditUserModal] = useState(false);
  const [editUserData, setEditUserData] = useState(null);
  
  const [showEditPlanModal, setShowEditPlanModal] = useState(false);
  const [editPlanData, setEditPlanData] = useState(null);
  
  const [showAddTemplateModal, setShowAddTemplateModal] = useState(false);
  const [isEditingTemplate, setIsEditingTemplate] = useState(false);
  const [previewTemplate, setPreviewTemplate] = useState(null); // { name, type, html, css, loading, builtIn, image }
  const [newTemplateData, setNewTemplateData] = useState({ id: '', name: '', type: 'Invoice', tag: '', description: '', is_premium: 0, min_plan_tier: 0, bg_gradient: '', border_color: '', layout_type: 'gst-invoice', bg_image: '', header_banner: '', footer_banner: '', preview_image: '', html: '', css: '', version: '1.0.0' });
  
  const [showAddCouponModal, setShowAddCouponModal] = useState(false);
  const [newCouponData, setNewCouponData] = useState(emptyCoupon());
  const [editingCouponId, setEditingCouponId] = useState(null);
  const [couponError, setCouponError] = useState('');
  
  const [showAddNotifModal, setShowAddNotifModal] = useState(false);
  const [newNotifData, setNewNotifData] = useState({ title: '', message: '', type: 'info', is_active: 1, target_plan: 'all' });
  
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [ticketReplyText, setTicketReplyText] = useState('');

  // Form states
  const [newUserData, setNewUserData] = useState({ name: '', email: '', password: '', role: 'user', status: 'active', planKey: 'free' });

  const getHeaders = () => {
    const token = localStorage.getItem('invoicex_token');
    return {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    };
  };

  const fetchAllData = async () => {
    setLoading(true);
    try {
      const headers = getHeaders();
      
      // Load Dashboard Analytics
      const analRes = await fetch('/api/admin/analytics', { headers });
      if (analRes.ok) {
        const data = await analRes.json();
        setKpis(data.kpis);
        setAnalyticsData(data);
      }

      // Load Users List
      const usersRes = await fetch('/api/admin/users', { headers });
      if (usersRes.ok) setUsersList(await usersRes.json());

      // Load Plans
      const plansRes = await fetch('/api/admin/plans', { headers });
      if (plansRes.ok) setPlansList(await plansRes.json());

      // Load Payments
      const paymentsRes = await fetch('/api/admin/payments', { headers });
      if (paymentsRes.ok) setPaymentsList(await paymentsRes.json());

      // Load Templates
      const templatesRes = await fetch('/api/templates');
      if (templatesRes.ok) setTemplatesList(await templatesRes.json());

      // Load Coupons
      const couponsRes = await fetch('/api/admin/coupons', { headers });
      if (couponsRes.ok) setCouponsList(await couponsRes.json());

      // Load Notifications
      const notifsRes = await fetch('/api/admin/notifications', { headers });
      if (notifsRes.ok) setNotificationsList(await notifsRes.json());

      // Load Support Tickets
      const ticketsRes = await fetch('/api/admin/support-tickets', { headers });
      if (ticketsRes.ok) setTicketsList(await ticketsRes.json());

      // Load Feature Flags
      const flagsRes = await fetch('/api/admin/feature-flags', { headers });
      if (flagsRes.ok) setFeatureFlags(await flagsRes.json());

      // Load System Settings
      const settingsRes = await fetch('/api/admin/settings', { headers });
      if (settingsRes.ok) setSystemSettings(await settingsRes.json());

      // Load Audit Logs
      const auditRes = await fetch('/api/admin/audit-logs', { headers });
      if (auditRes.ok) setAuditLogs(await auditRes.json());

      // Load Newsletter subscribers
      const newsRes = await fetch('/api/admin/newsletter-subscribers', { headers });
      if (newsRes.ok) setNewsletterList(await newsRes.json());

    } catch (err) {
      console.error('Failed to load admin dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && user.role === 'superadmin') {
      fetchAllData();
    }
  }, [user]);

  // Administrative Actions
  const handleAddUserSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(newUserData)
      });
      if (res.ok) {
        setShowAddUserModal(false);
        setNewUserData({ name: '', email: '', password: '', role: 'user', status: 'active', planKey: 'free' });
        fetchAllData();
      } else {
        const data = await res.json();
        alert(`Error: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleEditUserSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/admin/users/${editUserData.id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(editUserData)
      });
      if (res.ok) {
        setShowEditUserModal(false);
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteUser = async (id) => {
    if (!confirm('Are you sure you want to delete this user?')) return;
    try {
      const res = await fetch(`/api/admin/users/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Support: a customer lost their phone and backup codes
  const handleReset2fa = async (u) => {
    if (!confirm(`Turn off two-factor login for ${u.email}? Only do this after checking it is really them. They are signed out everywhere and get an email.`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}/reset-2fa`, { method: 'POST', headers: getHeaders() });
      const data = await res.json().catch(() => ({}));
      alert(data.message || data.error || 'Done.');
      if (res.ok) fetchAllData();
    } catch (err) {
      console.error(err);
    }
  };

  // Support: open the customer's account exactly as they see it (read-only, 30 minutes, audited)
  const handleViewAs = async (u) => {
    if (!confirm(`Open ${u.email}'s account as they see it? It is read-only, ends in 30 minutes, and is recorded in the audit log.`)) return;
    try {
      const res = await fetch(`/api/admin/users/${u.id}/view-as`, { method: 'POST', headers: getHeaders() });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return alert(data.error || 'Could not open the view.');
      startViewAs(data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleViewUserActivity = async (targetUser) => {
    setSelectedUser(targetUser);
    setUserActivity(null);
    setUserBusinessReport(null);
    try {
      const actRes = await fetch(`/api/admin/users/${targetUser.id}/activity`, { headers: getHeaders() });
      if (actRes.ok) setUserActivity(await actRes.json());
      
      const repRes = await fetch(`/api/admin/users/${targetUser.id}/business-report`, { headers: getHeaders() });
      if (repRes.ok) setUserBusinessReport(await repRes.json());
    } catch (err) {
      console.error(err);
    }
  };

  const handleEditPlanSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch(`/api/admin/plans/${editPlanData.id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(editPlanData)
      });
      if (res.ok) {
        setShowEditPlanModal(false);
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleRefundPayment = async (id) => {
    if (!confirm('Are you sure you want to refund this payment?')) return;
    try {
      const res = await fetch(`/api/admin/payments/${id}/refund`, {
        method: 'POST',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddTemplateSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/templates/upload', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          ...newTemplateData,
          metadata: {
            placeholders: ['company_name', 'customer_name', 'invoice_number', 'invoice_date', 'due_date', 'subtotal', 'tax', 'discount', 'grand_total', 'items']
          }
        })
      });
      if (res.ok) {
        setShowAddTemplateModal(false);
        setNewTemplateData({ id: '', name: '', type: 'Invoice', tag: '', description: '', is_premium: 0, min_plan_tier: 0, bg_gradient: '', border_color: '', layout_type: 'gst-invoice', bg_image: '', header_banner: '', footer_banner: '', preview_image: '', html: '', css: '', version: '1.0.0' });
        fetchAllData();
      } else {
        const data = await res.json();
        alert(`Error: ${data.error}`);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteTemplate = async (id) => {
    if (!confirm('Are you sure you want to delete this template?')) return;
    try {
      const res = await fetch(`/api/admin/templates/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handlePreviewTemplateClick = async (template) => {
    setPreviewTemplate({ name: template.name, type: template.type, loading: true });
    try {
      const res = await fetch(`/api/templates/${template.id}/version/latest`);
      if (res.ok) {
        const data = await res.json();
        setPreviewTemplate({ name: template.name, type: template.type, html: data.html, css: data.css, version: data.version, loading: false });
      } else {
        // Built-in layouts are coded in the app and have no uploaded HTML
        setPreviewTemplate({ id: template.id, name: template.name, type: template.type, builtIn: true, loading: false });
      }
    } catch (err) {
      console.error('Failed to load template preview:', err);
      setPreviewTemplate({ name: template.name, type: template.type, error: true, loading: false });
    }
  };

  const handleEditTemplateClick = async (template) => {
    setIsEditingTemplate(true);
    let htmlContent = '';
    let cssContent = '';
    let versionTag = '1.0.0';
    
    try {
      const res = await fetch(`/api/templates/${template.id}/version/latest`);
      if (res.ok) {
        const data = await res.json();
        htmlContent = data.html || '';
        cssContent = data.css || '';
        versionTag = data.version || '1.0.0';
      }
    } catch (err) {
      console.warn('Failed to load version details:', err);
    }
    
    setNewTemplateData({
      id: template.id,
      name: template.name,
      type: template.type,
      tag: template.tag || '',
      description: template.description || '',
      is_premium: template.is_premium === 1 ? 1 : 0,
      min_plan_tier: templateMinTier(template),
      bg_gradient: template.bg_gradient || '',
      border_color: template.border_color || '',
      layout_type: template.layout_type || 'gst-invoice',
      bg_image: template.bg_image || '',
      header_banner: template.header_banner || '',
      footer_banner: template.footer_banner || '',
      preview_image: template.preview_image || '',
      html: htmlContent,
      css: cssContent,
      version: versionTag
    });
    
    setShowAddTemplateModal(true);
  };

  const openCouponModal = (coupon = null) => {
    setCouponError('');
    setEditingCouponId(coupon ? coupon.id : null);
    setNewCouponData(coupon ? {
      code: coupon.code,
      discount_type: coupon.discount_type,
      discount_value: Number(coupon.discount_value) || 0,
      expiry_date: coupon.expiry_date ? (() => {
        const d = new Date(coupon.expiry_date);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      })() : '',
      is_active: coupon.is_active,
      max_uses: coupon.max_uses ?? '',
      once_per_user: coupon.once_per_user,
      allowed_plan_ids: coupon.allowed_plan_ids || [],
      redeem_without_purchase: coupon.redeem_without_purchase ? 1 : 0,
      rewards: (coupon.rewards || []).map(r => ({
        type: r.type, amount: r.amount ?? '', template_id: r.template_id || '', duration_days: r.duration_days ?? '',
      })),
    } : emptyCoupon());
    setShowAddCouponModal(true);
  };

  const handleAddCouponSubmit = async (e) => {
    e.preventDefault();
    setCouponError('');
    const gift = newCouponData.redeem_without_purchase === 1;
    const payload = {
      ...newCouponData,
      discount_value: gift ? 0 : Number(newCouponData.discount_value) || 0,
      allowed_plan_ids: gift ? [] : newCouponData.allowed_plan_ids,
      rewards: newCouponData.rewards.map(rewardToPayload),
    };
    try {
      const res = await fetch(editingCouponId ? `/api/admin/coupons/${editingCouponId}` : '/api/admin/coupons', {
        method: editingCouponId ? 'PUT' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setShowAddCouponModal(false);
        setEditingCouponId(null);
        setNewCouponData(emptyCoupon());
        fetchAllData();
      } else {
        const data = await res.json().catch(() => ({}));
        setCouponError(data.error || 'Could not save this code.');
      }
    } catch (err) {
      console.error(err);
      setCouponError('Network error. Try again.');
    }
  };

  const handleDeleteCoupon = async (id) => {
    if (!confirm('Are you sure you want to delete this coupon?')) return;
    try {
      const res = await fetch(`/api/admin/coupons/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleAddNotifSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(newNotifData)
      });
      if (res.ok) {
        setShowAddNotifModal(false);
        setNewNotifData({ title: '', message: '', type: 'info', is_active: 1, target_plan: 'all' });
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteNotif = async (id) => {
    if (!confirm('Are you sure you want to delete this notification?')) return;
    try {
      const res = await fetch(`/api/admin/notifications/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleTicketReplySubmit = async (e) => {
    e.preventDefault();
    if (!ticketReplyText) return;
    try {
      const res = await fetch(`/api/admin/support-tickets/${selectedTicket.id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ reply: ticketReplyText, status: 'resolved' })
      });
      if (res.ok) {
        setTicketReplyText('');
        setSelectedTicket(null);
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleFeatureFlag = async (key, isEnabled) => {
    try {
      const res = await fetch(`/api/admin/feature-flags/${key}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ is_enabled: !isEnabled })
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(systemSettings)
      });
      if (res.ok) {
        alert('System configuration updated successfully.');
        fetchAllData();
      } else {
        const data = await res.json().catch(() => ({}));
        alert(data.error || 'Could not save the settings.');
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleDeleteSubscriber = async (id) => {
    if (!confirm('Are you sure you want to delete this subscriber?')) return;
    try {
      const res = await fetch(`/api/admin/newsletter-subscribers/${id}`, {
        method: 'DELETE',
        headers: getHeaders()
      });
      if (res.ok) {
        fetchAllData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const getStatusBadge = (status) => {
    const s = String(status).toLowerCase();
    if (s === 'active' || s === 'successful' || s === 'resolved') {
      return 'bg-emerald-50 text-emerald-700 border border-emerald-100';
    }
    if (s === 'inactive' || s === 'failed' || s === 'refunded' || s === 'closed') {
      return 'bg-rose-50 text-rose-700 border border-rose-100';
    }
    return 'bg-amber-50 text-amber-700 border border-amber-100';
  };

  const filteredUsers = usersList.filter(u => 
    u.name.toLowerCase().includes(userSearch.toLowerCase()) ||
    u.email.toLowerCase().includes(userSearch.toLowerCase())
  );

  const filteredPayments = paymentsList.filter(p => 
    paymentFilter === 'all' || p.status.toLowerCase() === paymentFilter.toLowerCase()
  );

  return (
    <div className="w-full min-h-screen bg-slate-50 flex flex-col font-sans text-left">
      <Navbar />

      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col lg:flex-row gap-8 items-start">
        
        {/* Sidebar Nav (Canva Admin Style) */}
        <div className="w-full lg:w-64 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm space-y-2.5 flex-shrink-0">
          <div className="pb-4 border-b border-slate-100 mb-4 text-center sm:text-left">
            <h2 className="text-xs font-black text-slate-900 tracking-wider uppercase">Super Administration</h2>
            <p className="text-[10px] text-slate-400 mt-1 font-semibold">InvoiceX Control Center</p>
          </div>

          {[
            { id: 'overview', name: 'Overview Dashboard', icon: <Layers className="w-4 h-4" /> },
            { id: 'users', name: 'User Directory', icon: <Users className="w-4 h-4" /> },
            { id: 'plans', name: 'Subscription Plans', icon: <Crown className="w-4 h-4" /> },
            { id: 'revenue', name: 'Revenue & Renewals', icon: <TrendingUp className="w-4 h-4" /> },
            { id: 'payments', name: 'Payments & Ledger', icon: <CreditCard className="w-4 h-4" /> },
            { id: 'templates', name: 'Template Manager', icon: <FileText className="w-4 h-4" /> },
            { id: 'coupons', name: 'Discount Coupons', icon: <Percent className="w-4 h-4" /> },
            { id: 'notifications', name: 'Promo & Banners', icon: <Megaphone className="w-4 h-4" /> },
            { id: 'announcements', name: 'Email Announcements', icon: <Megaphone className="w-4 h-4" /> },
            { id: 'tickets', name: 'Support Tickets', icon: <LifeBuoy className="w-4 h-4" /> },
            { id: 'settings', name: 'Feature Flags & System', icon: <Settings className="w-4 h-4" /> },
            { id: 'audit', name: 'System Audit Logs', icon: <Terminal className="w-4 h-4" /> },
            { id: 'errors', name: 'Errors & Backups', icon: <AlertTriangle className="w-4 h-4" /> },
            { id: 'newsletter', name: 'Newsletter List', icon: <Users className="w-4 h-4" /> },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setSelectedUser(null); }}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === tab.id
                  ? 'bg-slate-950 text-white shadow-md'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {tab.icon}
              {tab.name}
            </button>
          ))}
        </div>

        {/* Content Area */}
        <div className="flex-1 w-full min-w-0">
          
          {loading ? (
            <div className="w-full bg-white border border-slate-200 rounded-[32px] p-20 flex flex-col items-center justify-center space-y-4">
              <svg className="animate-spin h-8 w-8 text-brand-blue" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              <p className="text-xs text-slate-500 font-semibold">Loading administrative catalog data...</p>
            </div>
          ) : (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                className="space-y-8"
              >
                
                {/* 1. OVERVIEW DASHBOARD */}
                {activeTab === 'overview' && kpis && (
                  <div className="space-y-8">
                    {/* Header */}
                    <div className="flex justify-between items-center bg-white border border-slate-200 rounded-3xl p-6 shadow-sm relative overflow-hidden">
                      <div className="absolute top-0 right-0 w-32 h-32 bg-brand-cyan/5 rounded-full blur-2xl"></div>
                      <div>
                        <h1 className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight">Super Admin Dashboard</h1>
                        <p className="text-xs text-slate-500 mt-1 font-semibold">System metrics and billing stats dashboard summary.</p>
                      </div>
                      <button 
                        onClick={fetchAllData}
                        className="p-3 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl cursor-pointer transition-colors"
                      >
                        <RefreshCw className="w-4 h-4 text-slate-600 animate-spin-slow" />
                      </button>
                    </div>

                    {/* KPI statistics cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-6">
                      {[
                        { title: 'Total Registered Users', value: kpis.totalUsers, desc: 'Across all companies', icon: <Users className="w-5 h-5 text-brand-blue" />, bg: 'bg-blue-50/50' },
                        { title: 'Active (30 Days)', value: kpis.activeUsers30d, desc: 'Engaged user accounts', icon: <TrendingUp className="w-5 h-5 text-indigo-600" />, bg: 'bg-indigo-50/50' },
                        { title: 'Paying Subscriptions', value: kpis.subscriptionsCount, desc: 'Pro / Enterprise plan tiers', icon: <Crown className="w-5 h-5 text-amber-500" />, bg: 'bg-amber-50/50' },
                        { title: 'SaaS Gross Revenue', value: `₹${Number(kpis.revenue).toLocaleString()}`, desc: 'Total payments successful', icon: <DollarSign className="w-5 h-5 text-emerald-600" />, bg: 'bg-emerald-50/50' },
                        { title: 'Documents Generated', value: kpis.documents, desc: 'Invoices and Quotations', icon: <FileText className="w-5 h-5 text-purple-600" />, bg: 'bg-purple-50/50' },
                        { title: 'Successful Downloads', value: kpis.downloads, desc: 'PDF, Image, Word & Excel', icon: <Download className="w-5 h-5 text-sky-600" />, bg: 'bg-sky-50/50' },
                      ].map(card => (
                        <div key={card.title} className="bg-white border border-slate-200 p-6 rounded-3xl shadow-sm flex flex-col justify-between">
                          <div className="flex justify-between items-center text-slate-400">
                            <span className="text-[10px] font-bold uppercase tracking-wider">{card.title}</span>
                            <span className={`p-2 rounded-xl ${card.bg}`}>{card.icon}</span>
                          </div>
                          <div className="mt-4">
                            <h3 className="text-2xl font-black text-slate-900 tracking-tight">{card.value}</h3>
                            <p className="text-[9px] text-slate-400 mt-1 font-bold uppercase tracking-wider">{card.desc}</p>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Analytics Trend charts */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                      {/* User growth line graph */}
                      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                        <div className="flex justify-between items-center mb-6">
                          <div>
                            <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest">New Sign-ups</h3>
                            <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">New accounts per day, last 30 days.</p>
                          </div>
                        </div>
                        
                        <MiniBarChart height={176} color="#2563eb" data={signupDays(analyticsData?.userGrowth)} emptyText="No sign-ups in the last 30 days." />
                      </div>

                      {/* Revenue growth trend line graph */}
                      <div className="bg-white border border-slate-200 rounded-3xl p-6 shadow-sm">
                        <div className="flex justify-between items-center mb-6">
                          <div>
                            <h3 className="text-xs font-black text-slate-950 uppercase tracking-widest">Revenue by Month</h3>
                            <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">Successful plan payments per month, last 12 months.</p>
                          </div>
                        </div>

                        <MiniBarChart height={176} color="#059669" format={(v) => `₹${Number(v).toLocaleString('en-IN')}`} data={revenueMonths(analyticsData?.revenueTrend)} emptyText="No plan payments in the last 12 months." />
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. USER MANAGEMENT */}
                {activeTab === 'users' && (
                  <div className="space-y-6">
                    {/* Header toolbar */}
                    <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 bg-white border border-slate-200 rounded-3xl p-5 shadow-sm">
                      <div className="relative w-full sm:w-80">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-450" />
                        <input
                          type="text"
                          value={userSearch}
                          onChange={(e) => setUserSearch(e.target.value)}
                          placeholder="Search users by name or email..."
                          className="w-full text-xs pl-10 pr-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue transition-colors font-semibold"
                        />
                      </div>
                      <button
                        onClick={() => setShowAddUserModal(true)}
                        className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold cursor-pointer transition-colors shadow-sm w-full sm:w-auto justify-center"
                      >
                        <Plus className="w-4 h-4" />
                        Add New User
                      </button>
                    </div>

                    {selectedUser ? (
                      /* USER ACCOUNT DETAILS & BUSINESS REPORTS */
                      <div className="bg-white border border-slate-200 rounded-[32px] p-6 sm:p-8 shadow-sm space-y-8 animate-fadeIn">
                        <div className="flex justify-between items-start border-b border-slate-100 pb-5">
                          <div className="flex gap-4 items-center">
                            <div className="w-14 h-14 rounded-2xl bg-slate-950 text-white flex items-center justify-center font-black text-xl">
                              {selectedUser.name[0].toUpperCase()}
                            </div>
                            <div>
                              <h3 className="text-lg font-black text-slate-950">{selectedUser.name}</h3>
                              <p className="text-xs text-slate-450 font-semibold">{selectedUser.email}</p>
                              <div className="flex items-center gap-2 mt-2">
                                <span className={`text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${getStatusBadge(selectedUser.status)}`}>
                                  {selectedUser.status}
                                </span>
                                <span className="text-[8px] font-black bg-indigo-50 text-indigo-700 border border-indigo-100 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                  {selectedUser.plan_name || 'Free Plan'}
                                </span>
                              </div>
                            </div>
                          </div>
                          <button
                            onClick={() => setSelectedUser(null)}
                            className="px-4 py-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-xs font-bold text-slate-655 cursor-pointer"
                          >
                            Back to List
                          </button>
                        </div>

                        <UserExtrasPanel key={selectedUser.id} userId={selectedUser.id} templates={templatesList} />

                        {/* Reports Section */}
                        {userBusinessReport ? (
                          <div className="space-y-8">
                            <h4 className="text-xs font-black text-slate-950 uppercase tracking-widest">Company Business Report</h4>
                            
                            {/* Business Report mini KPIs */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                              <div className="bg-slate-50 border border-slate-200/50 p-5 rounded-2xl">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total Invoices</span>
                                <p className="text-xl font-black text-slate-900 mt-2">{userBusinessReport.metrics.invoice_count || 0}</p>
                              </div>
                              <div className="bg-slate-50 border border-slate-200/50 p-5 rounded-2xl">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Total Quotations</span>
                                <p className="text-xl font-black text-slate-900 mt-2">{userBusinessReport.metrics.quotation_count || 0}</p>
                              </div>
                              <div className="bg-slate-50 border border-slate-200/50 p-5 rounded-2xl">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Invoiced Revenue</span>
                                <p className="text-xl font-black text-slate-900 mt-2">₹{Number(userBusinessReport.metrics.total_invoice_value || 0).toLocaleString()}</p>
                              </div>
                              <div className="bg-slate-50 border border-slate-200/50 p-5 rounded-2xl">
                                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Outstanding Amount</span>
                                <p className="text-xl font-black text-slate-900 mt-2 text-rose-600">₹{Number(userBusinessReport.metrics.outstanding_invoice_value || 0).toLocaleString()}</p>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                              {/* Monthly Invoiced values */}
                              <div className="border border-slate-200 p-5 rounded-3xl space-y-4">
                                <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Monthly Invoice Trends</h5>
                                {userBusinessReport.monthly && userBusinessReport.monthly.length > 0 ? (
                                  <div className="space-y-3">
                                    {userBusinessReport.monthly.map(m => (
                                      <div key={m.month} className="flex justify-between items-center text-xs font-semibold">
                                        <span className="text-slate-500">{m.month}</span>
                                        <span className="text-slate-900 font-bold">₹{Number(m.revenue).toLocaleString()} ({m.count} bills)</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-400 font-semibold italic py-4">No monthly records.</p>
                                )}
                              </div>

                              {/* Customer lists */}
                              <div className="border border-slate-200 p-5 rounded-3xl space-y-4">
                                <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Top Clients Summary</h5>
                                {userBusinessReport.customers && userBusinessReport.customers.length > 0 ? (
                                  <div className="space-y-3">
                                    {userBusinessReport.customers.map(c => (
                                      <div key={c.clientName} className="flex justify-between items-center text-xs font-semibold">
                                        <span className="text-slate-700 truncate max-w-[150px]">{c.clientName}</span>
                                        <span className="text-slate-900 font-bold">₹{Number(c.total_amount).toLocaleString()} ({c.docs_count} files)</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <p className="text-xs text-slate-400 font-semibold italic py-4">No customer summaries.</p>
                                )}
                              </div>
                            </div>

                            {/* User login & downloads activity summary */}
                            {userActivity && (
                              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 pt-4 border-t border-slate-100">
                                <div>
                                  <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Login History</h5>
                                  <div className="bg-slate-50 rounded-2xl p-4 space-y-3 max-h-48 overflow-y-auto border border-slate-200/50">
                                    {userActivity.logins && userActivity.logins.length > 0 ? (
                                      userActivity.logins.map(log => (
                                        <div key={log.id} className="text-[10px] font-semibold text-slate-600 flex justify-between">
                                          <span>IP: {log.ip_address}</span>
                                          <span>{new Date(log.logged_in_at).toLocaleString()}</span>
                                        </div>
                                      ))
                                    ) : (
                                      <p className="text-[10px] text-slate-400 italic">No login records found.</p>
                                    )}
                                  </div>
                                </div>

                                <div>
                                  <h5 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-3">Download History Logs</h5>
                                  <div className="bg-slate-50 rounded-2xl p-4 space-y-3 max-h-48 overflow-y-auto border border-slate-200/50">
                                    {userActivity.downloads && userActivity.downloads.length > 0 ? (
                                      userActivity.downloads.map(dl => (
                                        <div key={dl.id} className="text-[10px] font-semibold text-slate-650 flex justify-between">
                                          <span className="truncate max-w-[150px] font-bold text-slate-900">{dl.document_id}</span>
                                          <span className="uppercase text-[9px] bg-slate-200 px-1.5 py-0.5 rounded text-slate-600 font-bold">{dl.format}</span>
                                          <span>{new Date(dl.downloaded_at).toLocaleDateString()}</span>
                                        </div>
                                      ))
                                    ) : (
                                      <p className="text-[10px] text-slate-400 italic">No download logs recorded.</p>
                                    )}
                                  </div>
                                </div>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="text-center py-10 font-semibold text-slate-400 text-xs">Compiling reports...</div>
                        )}
                      </div>
                    ) : (
                      /* USER LIST TABLE */
                      <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm">
                        <div className="overflow-x-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead>
                              <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                                <th className="p-4">User</th>
                                <th className="p-4">Role</th>
                                <th className="p-4">Subscription Plan</th>
                                <th className="p-4">Downloads (30 days)</th>
                                <th className="p-4">Status</th>
                                <th className="p-4">Created Date</th>
                                <th className="p-4 text-center">Actions</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                              {filteredUsers.map(u => (
                                <tr key={u.id} className="hover:bg-slate-50/50">
                                  <td className="p-4">
                                    <div className="font-extrabold text-slate-900">{u.name}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5">{u.email}</div>
                                  </td>
                                  <td className="p-4 uppercase text-[10px]">{u.role}</td>
                                  <td className="p-4">
                                    <div className="text-slate-900 font-bold">{u.plan_name || 'Free Plan'}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5">
                                      {u.plan_ends_at
                                        ? (new Date(u.plan_ends_at) < new Date() ? 'Expired ' : 'Until ') + new Date(u.plan_ends_at).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
                                        : 'No end date'}
                                    </div>
                                  </td>
                                  <td className="p-4">
                                    {(() => {
                                      const limit = Number(u.download_limit);
                                      const used = Number(u.downloads_30d) || 0;
                                      if (u.role === 'superadmin' || limit === -1) return <span className="font-bold text-slate-900">{used} <span className="text-[10px] text-slate-400 font-semibold">/ unlimited</span></span>;
                                      const pct = limit > 0 ? Math.min(100, (used / limit) * 100) : 0;
                                      return (
                                        <div className="min-w-[90px]">
                                          <span className={`font-bold ${pct >= 80 ? 'text-amber-600' : 'text-slate-900'}`}>{used}</span>
                                          <span className="text-[10px] text-slate-400 font-semibold"> / {limit || 0}</span>
                                          <div className="h-1 mt-1 rounded-full bg-slate-100 overflow-hidden">
                                            <div className={`h-full ${pct >= 80 ? 'bg-amber-500' : 'bg-sky-500'}`} style={{ width: `${pct}%` }} />
                                          </div>
                                        </div>
                                      );
                                    })()}
                                  </td>
                                  <td className="p-4">
                                    <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${getStatusBadge(u.status)}`}>
                                      {u.status}
                                    </span>
                                  </td>
                                  <td className="p-4 text-slate-450">{new Date(u.created_at).toLocaleDateString()}</td>
                                  <td className="p-4 text-center flex items-center justify-center gap-2">
                                    <button
                                      onClick={() => handleViewUserActivity(u)}
                                      className="px-2.5 py-1.5 bg-slate-950 text-white rounded-lg text-[10px] font-bold hover:bg-brand-blue transition-colors cursor-pointer"
                                    >
                                      Report
                                    </button>
                                    <button
                                      onClick={() => { setEditUserData(u); setShowEditUserModal(true); }}
                                      className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500 cursor-pointer"
                                      title="Edit Details"
                                    >
                                      <Edit2 className="w-3.5 h-3.5" />
                                    </button>
                                    {u.role !== 'superadmin' && (
                                      <button
                                        onClick={() => handleViewAs(u)}
                                        className="px-2 py-1.5 border border-slate-200 rounded-lg hover:bg-violet-50 hover:text-violet-700 text-slate-500 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                        title="See this account exactly as the customer sees it (read-only)"
                                      >
                                        View as
                                      </button>
                                    )}
                                    {!!u.totp_enabled && (
                                      <button
                                        onClick={() => handleReset2fa(u)}
                                        className="px-2 py-1.5 border border-slate-200 rounded-lg hover:bg-amber-50 hover:text-amber-700 text-slate-500 text-[10px] font-bold cursor-pointer whitespace-nowrap"
                                        title="Two-factor login is on. Turn it off if the customer lost their phone."
                                      >
                                        2FA off
                                      </button>
                                    )}
                                    <button
                                      onClick={() => handleDeleteUser(u.id)}
                                      className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 hover:text-rose-600 text-slate-400 cursor-pointer"
                                      title="Delete Account"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 3. SUBSCRIPTION PLANS */}
                {activeTab === 'plans' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {plansList.map(plan => (
                      <div key={plan.id} className="bg-white border border-slate-200 rounded-[32px] p-6 shadow-sm flex flex-col justify-between text-left relative overflow-hidden">
                        {plan.key_name === 'enterprise' && (
                          <div className="absolute top-4 right-4 bg-gradient-to-r from-amber-500 to-yellow-400 text-white text-[9px] font-black px-2.5 py-1 rounded-full shadow-md z-10">
                            ENTERPRISE
                          </div>
                        )}
                        <div>
                          <div className="flex justify-between items-end border-b border-slate-100 pb-4 mb-4">
                            <div>
                              <h3 className="font-extrabold text-slate-900 text-base">{plan.name}</h3>
                              <span className="text-[9px] text-slate-450 font-bold uppercase tracking-wider">{plan.key_name}</span>
                            </div>
                            <div className="text-right">
                              <span className="text-2xl font-black text-slate-950">₹{plan.price}</span>
                              <span className="text-[10px] text-slate-400 block font-semibold mt-0.5">/ Month</span>
                              {Number(plan.price) > 0 && (
                                <span className="text-[10px] text-slate-500 block font-bold">₹{plan.yearly_price ?? Number(plan.price) * 10} / Year</span>
                              )}
                            </div>
                          </div>

                          <ul className="space-y-3.5 text-xs text-slate-655 font-semibold py-2">
                            <li className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-900"></span>
                              <span>Downloads: {plan.download_limit === -1 ? 'Unlimited' : `${plan.download_limit} / Month`}</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-900"></span>
                              <span>Storage Limit: {plan.storage_limit_mb} MB</span>
                            </li>
                            <li className="flex items-center gap-2">
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-900"></span>
                              <span>Plan Level: {plan.tier ?? 0} ({['Free', 'Basic', 'Pro', 'Enterprise'][plan.tier ?? 0] || 'Custom'} templates & below)</span>
                            </li>
                          </ul>
                        </div>

                        <button
                          onClick={() => { setEditPlanData(plan); setShowEditPlanModal(true); }}
                          className="w-full mt-6 flex items-center justify-center gap-1.5 py-3 rounded-xl border border-slate-200 hover:border-slate-350 hover:bg-slate-50 text-xs font-bold transition-all cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          Modify Features
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {/* 4. PAYMENTS & TRANSACTIONS */}
                {activeTab === 'revenue' && <AdminRevenue />}
                {activeTab === 'announcements' && <AdminAnnouncements />}
                {activeTab === 'errors' && <AdminHealth />}
                {activeTab === 'payments' && (
                  <div className="space-y-6">
                    {/* Header bar filters */}
                    <div className="flex justify-between items-center bg-white border border-slate-200 p-5 rounded-3xl shadow-sm">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Transaction History Ledger</span>
                      
                      <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-slate-400" />
                        <select
                          value={paymentFilter}
                          onChange={(e) => setPaymentFilter(e.target.value)}
                          className="text-xs px-3 py-1.5 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-white font-semibold cursor-pointer"
                        >
                          <option value="all">All Payments</option>
                          <option value="successful">Successful</option>
                          <option value="failed">Failed</option>
                          <option value="refunded">Refunded</option>
                        </select>
                      </div>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                              <th className="p-4">Transaction ID</th>
                              <th className="p-4">User</th>
                              <th className="p-4">Subscribed Plan</th>
                              <th className="p-4">Amount</th>
                              <th className="p-4">Gateway</th>
                              <th className="p-4">Status</th>
                              <th className="p-4">Date</th>
                              <th className="p-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                            {filteredPayments.map(p => (
                              <tr key={p.id} className="hover:bg-slate-50/50">
                                <td className="p-4 font-mono font-bold text-slate-900">
                                  <span className="select-all">{p.transaction_id}</span>
                                  {p.invoice_number && (
                                    <a href={`#/billing-invoice/${p.id}`} className="block font-sans text-[10px] text-brand-blue hover:underline mt-0.5">Invoice {p.invoice_number}</a>
                                  )}
                                </td>
                                <td className="p-4">
                                  <div className="font-extrabold text-slate-900">{p.user_name}</div>
                                  <div className="text-[10px] text-slate-400 mt-0.5">{p.user_email}</div>
                                </td>
                                <td className="p-4">{p.plan_name}</td>
                                <td className="p-4 text-slate-900 font-black">₹ {p.amount}</td>
                                <td className="p-4">{p.gateway}</td>
                                <td className="p-4">
                                  <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${getStatusBadge(p.status)}`}>
                                    {p.status}
                                  </span>
                                </td>
                                <td className="p-4 text-slate-450">{new Date(p.created_at).toLocaleString()}</td>
                                <td className="p-4 text-center">
                                  {p.status === 'successful' && (
                                    <button
                                      onClick={() => handleRefundPayment(p.id)}
                                      className="px-2.5 py-1 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-100 rounded-lg text-[9px] font-extrabold uppercase tracking-wide cursor-pointer transition-colors"
                                    >
                                      Refund
                                    </button>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. TEMPLATE MANAGER */}
                {activeTab === 'templates' && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center bg-white border border-slate-200 p-5 rounded-3xl shadow-sm">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Active Design Layout Templates ({templatesList.length})</span>
                      <button
                        onClick={() => {
                          setIsEditingTemplate(false);
                          setNewTemplateData({ id: '', name: '', type: 'Invoice', tag: '', description: '', is_premium: 0, min_plan_tier: 0, bg_gradient: '', border_color: '', layout_type: 'gst-invoice', bg_image: '', header_banner: '', footer_banner: '', preview_image: '', html: '', css: '', version: '1.0.0' });
                          setShowAddTemplateModal(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                      >
                        <Plus className="w-4 h-4" />
                        Create Template Layout
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                              <th className="p-4">Template ID</th>
                              <th className="p-4">Template Name</th>
                              <th className="p-4">Doc Type</th>
                              <th className="p-4">Badge/Tag</th>
                              <th className="p-4">Subscription access</th>
                              <th className="p-4 text-center">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                            {templatesList.map(temp => (
                              <tr key={temp.id} className="hover:bg-slate-50/50">
                                <td className="p-4 font-mono font-bold text-slate-900 select-all">{temp.id}</td>
                                <td className="p-4 font-extrabold text-slate-950">{temp.name}</td>
                                <td className="p-4 capitalize">{temp.type}</td>
                                <td className="p-4">
                                  {temp.tag ? (
                                    <span className="text-[9px] bg-slate-100 px-2 py-0.5 rounded-full text-slate-500 uppercase font-bold tracking-wide">{temp.tag}</span>
                                  ) : (
                                    <span className="text-slate-400 italic font-normal text-[10px]">None</span>
                                  )}
                                </td>
                                <td className="p-4">
                                  {templateMinTier(temp) > 0 ? (
                                    <span className="inline-flex items-center gap-0.5 text-amber-600 text-[10px] font-black"><Crown className="w-3.5 h-3.5 fill-amber-500 stroke-none" /> {requiredPlanLabel(temp).toUpperCase()}{templateMinTier(temp) < 3 ? '+' : ''}</span>
                                  ) : (
                                    <span className="text-slate-500 font-extrabold text-[10px]">FREE</span>
                                  )}
                                </td>
                                <td className="p-4 text-center flex items-center justify-center gap-1.5">
                                  <button
                                    onClick={() => handlePreviewTemplateClick(temp)}
                                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500 hover:text-slate-900 cursor-pointer"
                                    title="Preview Template"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleEditTemplateClick(temp)}
                                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-slate-50 text-slate-500 hover:text-slate-900 cursor-pointer"
                                    title="Edit Template"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteTemplate(temp.id)}
                                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-405 hover:text-rose-650 cursor-pointer"
                                    title="Delete Template"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* 6. DISCOUNT COUPONS */}
                {activeTab === 'coupons' && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center bg-white border border-slate-200 p-5 rounded-3xl shadow-sm">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Promo &amp; Gift Codes</span>
                      <button
                        onClick={() => openCouponModal()}
                        className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                      >
                        <Plus className="w-4 h-4" />
                        Create Code
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                              <th className="p-4">Coupon Code</th>
                              <th className="p-4">Discount</th>
                              <th className="p-4">Rewards</th>
                              <th className="p-4">Plans</th>
                              <th className="p-4">Used</th>
                              <th className="p-4">Expiry Date</th>
                              <th className="p-4">Status</th>
                              <th className="p-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                            {couponsList.map(c => (
                              <tr key={c.id} className="hover:bg-slate-50/50">
                                <td className="p-4">
                                  <span className="font-mono font-bold text-slate-900 select-all uppercase">{c.code}</span>
                                  {c.redeem_without_purchase === 1 && (
                                    <span className="ml-2 inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider bg-violet-50 text-violet-700">Gift</span>
                                  )}
                                </td>
                                <td className="p-4 font-bold text-slate-900">
                                  {Number(c.discount_value) > 0
                                    ? (c.discount_type === 'percent' ? `${Number(c.discount_value)}% off` : `₹${Number(c.discount_value)} off`)
                                    : <span className="text-slate-400 font-semibold">None</span>}
                                </td>
                                <td className="p-4">
                                  {c.rewards && c.rewards.length > 0 ? (
                                    <ul className="space-y-0.5">
                                      {c.rewards.map(r => <li key={r.id} className="text-[11px] text-slate-700">{describeExtra(r)}</li>)}
                                    </ul>
                                  ) : <span className="text-slate-400">None</span>}
                                </td>
                                <td className="p-4 text-[11px]">
                                  {c.redeem_without_purchase === 1
                                    ? <span className="text-slate-400">No purchase needed</span>
                                    : c.allowed_plan_ids && c.allowed_plan_ids.length > 0
                                      ? c.allowed_plan_ids.map(id => (plansList.find(p => p.id === id)?.name || `#${id}`).replace(/\s*plan$/i, '')).join(', ')
                                      : 'Any paid plan'}
                                </td>
                                <td className="p-4 text-[11px]">{c.used_count || 0}{c.max_uses ? ` / ${c.max_uses}` : ''}</td>
                                <td className="p-4 text-slate-450">{c.expiry_date ? new Date(c.expiry_date).toLocaleDateString() : 'Lifetime'}</td>
                                <td className="p-4">
                                  <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${getStatusBadge(c.is_active === 1 ? 'active' : 'inactive')}`}>
                                    {c.is_active === 1 ? 'Active' : 'Expired/Inactive'}
                                  </span>
                                </td>
                                <td className="p-4 text-center whitespace-nowrap">
                                  <button
                                    onClick={() => openCouponModal(c)}
                                    className="p-1.5 mr-1.5 border border-slate-200 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-900 cursor-pointer"
                                    title="Edit Code"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => handleDeleteCoupon(c.id)}
                                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    title="Delete Coupon"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* 7. PROMO & BANNERS */}
                {activeTab === 'notifications' && (
                  <div className="space-y-6">
                    <div className="flex justify-between items-center bg-white border border-slate-200 p-5 rounded-3xl shadow-sm">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Global Announcements & Promo Banners</span>
                      <button
                        onClick={() => setShowAddNotifModal(true)}
                        className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold cursor-pointer transition-colors shadow-sm"
                      >
                        <Plus className="w-4 h-4" />
                        Create Banner notification
                      </button>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                              <th className="p-4">Title</th>
                              <th className="p-4">Message content</th>
                              <th className="p-4">Display style</th>
                              <th className="p-4">Target Audience</th>
                              <th className="p-4">Status</th>
                              <th className="p-4 text-center">Action</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold">
                            {notificationsList.map(n => (
                              <tr key={n.id} className="hover:bg-slate-50/50">
                                <td className="p-4 font-extrabold text-slate-900">{n.title}</td>
                                <td className="p-4 text-slate-500 font-semibold truncate max-w-sm" title={n.message}>{n.message}</td>
                                <td className="p-4 capitalize">
                                  <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border uppercase tracking-wider ${
                                    n.type === 'banner' ? 'bg-indigo-50 text-indigo-700 border-indigo-150' : 'bg-slate-50 text-slate-750'
                                  }`}>{n.type}</span>
                                </td>
                                <td className="p-4 uppercase text-[10px] font-bold">{n.target_plan}</td>
                                <td className="p-4">
                                  <span className={`inline-block text-[9px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${getStatusBadge(n.is_active === 1 ? 'active' : 'inactive')}`}>
                                    {n.is_active === 1 ? 'Active' : 'Disabled'}
                                  </span>
                                </td>
                                <td className="p-4 text-center">
                                  <button
                                    onClick={() => handleDeleteNotif(n.id)}
                                    className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                                    title="Remove Announcement"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>
                )}

                {/* 8. SUPPORT TICKETS */}
                {activeTab === 'tickets' && (
                  <div className="space-y-6">
                    <div className="bg-white border border-slate-200 p-5 rounded-3xl shadow-sm text-left">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Support Inboxes</span>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                      {/* Ticket rows list */}
                      <div className="lg:col-span-6 bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm">
                        <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
                          {ticketsList.map(t => (
                            <button
                              key={t.id}
                              type="button"
                              onClick={() => { setSelectedTicket(t); setTicketReplyText(t.reply || ''); }}
                              className={`w-full text-left p-5 transition-colors block border-l-4 ${
                                selectedTicket?.id === t.id
                                  ? 'bg-slate-50 border-slate-950'
                                  : t.status === 'open' ? 'border-brand-blue hover:bg-slate-50/50' : 'border-transparent hover:bg-slate-50/30'
                              }`}
                            >
                              <div className="flex justify-between items-start">
                                <h4 className="font-extrabold text-slate-900 text-sm truncate max-w-[200px]">{t.subject}</h4>
                                <span className={`text-[8px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider ${getStatusBadge(t.status)}`}>
                                  {t.status}
                                </span>
                              </div>
                              <p className="text-[10px] text-slate-450 mt-1 font-semibold">User: {t.user_name} ({t.user_email})</p>
                              <p className="text-xs text-slate-500 mt-2 font-semibold line-clamp-2">{t.message}</p>
                              <span className="text-[9px] text-slate-400 block mt-2 font-semibold">{new Date(t.created_at).toLocaleString()}</span>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Reply form */}
                      <div className="lg:col-span-6">
                        {selectedTicket ? (
                          <div className="bg-white border border-slate-200 rounded-[32px] p-6 sm:p-8 shadow-sm space-y-6">
                            <div>
                              <div className="flex justify-between">
                                <h4 className="font-black text-slate-950 text-sm">Ticket Details</h4>
                                <span className="text-[10px] text-slate-400 font-mono font-bold uppercase">ID: #{selectedTicket.id}</span>
                              </div>
                              <p className="text-xs text-slate-500 mt-1 font-semibold">From: {selectedTicket.user_name} | {selectedTicket.user_email}</p>
                            </div>

                            <div className="bg-slate-50 border border-slate-200/50 p-4.5 rounded-2xl">
                              <h5 className="text-[10px] font-bold text-slate-450 uppercase tracking-wider">Subject</h5>
                              <p className="font-extrabold text-slate-900 text-xs mt-1">{selectedTicket.subject}</p>
                              <h5 className="text-[10px] font-bold text-slate-455 uppercase tracking-wider mt-4">Message Details</h5>
                              <p className="text-xs text-slate-655 mt-1 font-semibold leading-relaxed whitespace-pre-wrap">{selectedTicket.message}</p>
                            </div>

                            <form onSubmit={handleTicketReplySubmit} className="space-y-4">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wider mb-1.5">Reply Message</label>
                                <textarea
                                  rows="4"
                                  required
                                  value={ticketReplyText}
                                  onChange={(e) => setTicketReplyText(e.target.value)}
                                  className="w-full text-xs px-3.5 py-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50 font-semibold"
                                  placeholder="Type ticket resolution reply here..."
                                ></textarea>
                              </div>

                              <div className="flex justify-end pt-1">
                                <button
                                  type="submit"
                                  className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl text-white bg-slate-950 hover:bg-brand-blue text-xs font-bold cursor-pointer transition-colors shadow-sm"
                                >
                                  Submit Resolution
                                </button>
                              </div>
                            </form>
                          </div>
                        ) : (
                          <div className="bg-white border border-slate-200 rounded-[32px] p-12 text-center text-slate-400 font-semibold italic text-xs shadow-sm">
                            Select a support ticket from the list to reply and update resolution details.
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 9. FEATURE FLAGS & SYSTEM SETTINGS */}
                {activeTab === 'settings' && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-start">
                    {/* Feature flags toggle cards */}
                    <div className="bg-white border border-slate-200 rounded-[32px] p-6 sm:p-8 shadow-sm space-y-6">
                      <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                        <h4 className="text-xs font-black text-slate-950 uppercase tracking-widest">Feature Flags</h4>
                        <span className="text-[10px] bg-slate-100 px-2.5 py-0.5 rounded text-slate-500 font-bold uppercase tracking-wide">Live</span>
                      </div>

                      <div className="space-y-4">
                        {featureFlags.map(flag => (
                          <div key={flag.flag_key} className="flex justify-between items-center py-2">
                            <div>
                              <h5 className="font-extrabold text-slate-900 text-xs">{flag.flag_name}</h5>
                              <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">{flag.description}</p>
                            </div>
                            
                            {/* Toggle Switch */}
                            <button
                              onClick={() => handleToggleFeatureFlag(flag.flag_key, flag.is_enabled === 1)}
                              className={`w-11 h-6 rounded-full transition-colors flex items-center p-0.5 cursor-pointer ${
                                flag.is_enabled === 1 ? 'bg-slate-950 justify-end' : 'bg-slate-200 justify-start'
                              }`}
                            >
                              <span className="w-5 h-5 bg-white rounded-full shadow-md"></span>
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* System Configuration settings */}
                    <div className="bg-white border border-slate-200 rounded-[32px] p-6 sm:p-8 shadow-sm space-y-6">
                      <div className="pb-3 border-b border-slate-100">
                        <h4 className="text-xs font-black text-slate-950 uppercase tracking-widest">Global System Options</h4>
                      </div>

                      <form onSubmit={handleSaveSettings} className="space-y-4 text-xs font-bold text-slate-700">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Email Sender Label</label>
                          <input
                            type="text"
                            value={systemSettings.email_sender_name || ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, email_sender_name: e.target.value })}
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Email Support Mailbox</label>
                          <input
                            type="email"
                            value={systemSettings.email_support_address || ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, email_support_address: e.target.value })}
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>

                        <div className="pt-4 mt-2 border-t border-slate-100">
                          <h5 className="text-[11px] font-black text-slate-950 uppercase tracking-widest">Business details for legal pages</h5>
                          <p className="text-[11px] font-semibold text-slate-500 mt-1">
                            Shown on the Terms, Privacy, Refund and Contact pages and in the footer. Razorpay checks these pages before turning on live payments, so fill in the address and phone.
                          </p>
                          {(!systemSettings.legal_address || !systemSettings.legal_phone) && (
                            <p className="mt-2 text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">Address and phone are still empty.</p>
                          )}
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Registered Business Name</label>
                          <input
                            type="text"
                            value={systemSettings.legal_business_name ?? ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, legal_business_name: e.target.value })}
                            placeholder="e.g. RexoneX Private Limited"
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Business Address</label>
                          <textarea
                            rows={3}
                            value={systemSettings.legal_address || ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, legal_address: e.target.value })}
                            placeholder="Full postal address"
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Support Phone</label>
                          <input
                            type="text"
                            value={systemSettings.legal_phone ?? ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, legal_phone: e.target.value })}
                            placeholder="+91 …"
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">City for Legal Disputes</label>
                          <input
                            type="text"
                            value={systemSettings.legal_city ?? ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, legal_city: e.target.value })}
                            placeholder="e.g. Bengaluru"
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                          <p className="text-[10px] text-slate-400 font-semibold mt-1">Used in the Terms: disputes go to courts in this city.</p>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Refund Window (days)</label>
                          <input
                            type="number" min="0" max="90"
                            value={systemSettings.refund_window_days ?? ''}
                            onChange={(e) => setSystemSettings({ ...systemSettings, refund_window_days: e.target.value })}
                            placeholder="7"
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                          />
                          <p className="text-[10px] text-slate-400 font-semibold mt-1">0 means payments are not refundable (except mistakes and where the law requires).</p>
                        </div>

                        <div className="pt-4 border-t border-slate-100">
                          <p className="text-xs font-extrabold text-slate-900">GST invoices for plan payments</p>
                          <p className="text-[10px] text-slate-400 font-semibold mt-0.5">Printed on the invoice customers get for every plan payment. Prices include GST. Without a GSTIN, a bill of supply without GST is issued.</p>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Our GSTIN</label>
                            <input value={systemSettings.billing_gstin ?? ''} maxLength={15}
                              onChange={(e) => setSystemSettings({ ...systemSettings, billing_gstin: e.target.value.toUpperCase() })}
                              placeholder="e.g. 29ABCDE1234F1Z5" className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold uppercase" />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Our state</label>
                            <input value={systemSettings.billing_state ?? ''}
                              onChange={(e) => setSystemSettings({ ...systemSettings, billing_state: e.target.value })}
                              placeholder="e.g. 29-Karnataka" className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold" />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">SAC code</label>
                            <input value={systemSettings.billing_sac ?? ''}
                              onChange={(e) => setSystemSettings({ ...systemSettings, billing_sac: e.target.value })}
                              placeholder="997331" className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold" />
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">GST rate</label>
                            <select value={systemSettings.billing_gst_rate ?? '18'}
                              onChange={(e) => setSystemSettings({ ...systemSettings, billing_gst_rate: e.target.value })}
                              className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer">
                              {['0', '5', '12', '18', '28'].map(r => <option key={r} value={r}>{r}%</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Invoice number prefix</label>
                            <input value={systemSettings.billing_invoice_prefix ?? ''} maxLength={4}
                              onChange={(e) => setSystemSettings({ ...systemSettings, billing_invoice_prefix: e.target.value.toUpperCase() })}
                              placeholder="IX" className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold uppercase" />
                            <p className="text-[10px] text-slate-400 font-semibold mt-1">e.g. IX/26-27/00001</p>
                          </div>
                          <div>
                            <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Free Pro trial (days)</label>
                            <input type="number" min="0" max="60" value={systemSettings.trial_days ?? ''}
                              onChange={(e) => setSystemSettings({ ...systemSettings, trial_days: e.target.value })}
                              placeholder="14" className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold" />
                            <p className="text-[10px] text-slate-400 font-semibold mt-1">0 turns the trial off.</p>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Global Maintenance Mode</label>
                          <select
                            value={systemSettings.maintenance_mode || 'false'}
                            onChange={(e) => setSystemSettings({ ...systemSettings, maintenance_mode: e.target.value })}
                            className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                          >
                            <option value="false">Off / Active</option>
                            <option value="true">On / Under Maintenance</option>
                          </select>
                        </div>

                        <div className="flex justify-end pt-2">
                          <button
                            type="submit"
                            className="inline-flex items-center gap-1.5 px-6 py-3 rounded-xl text-white bg-slate-950 hover:bg-brand-blue text-xs font-bold cursor-pointer transition-colors shadow-sm"
                          >
                            Save Configuration
                          </button>
                        </div>
                      </form>
                    </div>
                  </div>
                )}

                {/* 10. SYSTEM AUDIT LOGS */}
                {activeTab === 'audit' && (
                  <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm space-y-6">
                    <div className="p-5 border-b border-slate-100 text-left">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Administrative Audit Trail</span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                            <th className="p-4">Timestamp</th>
                            <th className="p-4">Operator User</th>
                            <th className="p-4">Action</th>
                            <th className="p-4">Details Summary</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold font-mono text-[10px]">
                          {auditLogs.map(log => (
                            <tr key={log.id} className="hover:bg-slate-50/50">
                              <td className="p-4 text-slate-450">{new Date(log.created_at).toLocaleString()}</td>
                              <td className="p-4">
                                <span className="font-extrabold text-slate-900 font-sans">{log.user_name}</span> ({log.user_email})
                              </td>
                              <td className="p-4">
                                <span className="px-2 py-0.5 rounded bg-slate-100 border text-slate-800 font-bold">{log.action}</span>
                              </td>
                              <td className="p-4 text-slate-500 select-all max-w-sm truncate" title={log.details}>{log.details}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {activeTab === 'newsletter' && (
                  <div className="bg-white border border-slate-200 rounded-[32px] overflow-hidden shadow-sm space-y-6">
                    <div className="p-5 border-b border-slate-100 text-left">
                      <span className="text-xs font-black text-slate-950 uppercase tracking-widest">Newsletter Subscribers Directory ({newsletterList.length})</span>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold">
                            <th className="p-4">Subscriber ID</th>
                            <th className="p-4">Email Address</th>
                            <th className="p-4">Subscription Date</th>
                            <th className="p-4 text-center">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-slate-700 font-semibold font-mono text-[10px]">
                          {newsletterList.map(sub => (
                            <tr key={sub.id} className="hover:bg-slate-50/50">
                              <td className="p-4 text-slate-900 font-bold">{sub.id}</td>
                              <td className="p-4 font-sans text-xs text-slate-900 select-all font-bold">{sub.email}</td>
                              <td className="p-4 text-slate-450 font-sans">{new Date(sub.subscribed_at).toLocaleString()}</td>
                              <td className="p-4 text-center font-sans">
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSubscriber(sub.id)}
                                  className="p-1.5 border border-slate-200 rounded-lg hover:bg-rose-50 text-slate-400 hover:text-rose-600 cursor-pointer"
                                  title="Unsubscribe / Remove"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

              </motion.div>
            </AnimatePresence>
          )}

        </div>

      </div>

      {/* ==========================================
          MODALS / OVERLAY POPUPS
         ========================================== */}

      {/* 1. Add User modal */}
      {showAddUserModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-black text-slate-950">Add User Account</h3>
              <button onClick={() => setShowAddUserModal(false)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            
            <form onSubmit={handleAddUserSubmit} className="space-y-4 font-bold text-xs text-slate-700">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newUserData.name}
                  onChange={(e) => setNewUserData({ ...newUserData, name: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                  placeholder="John Doe"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={newUserData.email}
                  onChange={(e) => setNewUserData({ ...newUserData, email: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                  placeholder="john@company.com"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Password</label>
                <input
                  type="password"
                  required
                  value={newUserData.password}
                  onChange={(e) => setNewUserData({ ...newUserData, password: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                  placeholder="••••••••"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">System Role</label>
                  <select
                    value={newUserData.role}
                    onChange={(e) => setNewUserData({ ...newUserData, role: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="user">User</option>
                    <option value="superadmin">Super Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Account Status</label>
                  <select
                    value={newUserData.status}
                    onChange={(e) => setNewUserData({ ...newUserData, status: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddUserModal(false)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  Save Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Edit User modal */}
      {showEditUserModal && editUserData && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-black text-slate-950">Modify User Account</h3>
              <button onClick={() => setShowEditUserModal(false)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditUserSubmit} className="space-y-4 font-bold text-xs text-slate-700">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={editUserData.name}
                  onChange={(e) => setEditUserData({ ...editUserData, name: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  value={editUserData.email}
                  onChange={(e) => setEditUserData({ ...editUserData, email: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">System Role</label>
                  <select
                    value={editUserData.role}
                    onChange={(e) => setEditUserData({ ...editUserData, role: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="user">User</option>
                    <option value="superadmin">Super Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Account Status</label>
                  <select
                    value={editUserData.status}
                    onChange={(e) => setEditUserData({ ...editUserData, status: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Active Subscription Plan</label>
                <select
                  value={editUserData.plan_key || 'free'}
                  onChange={(e) => setEditUserData({ ...editUserData, planKey: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                >
                  <option value="free">Free Plan</option>
                  <option value="basic">Basic Plan</option>
                  <option value="pro">Pro Plan</option>
                  <option value="enterprise">Enterprise Plan</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowEditUserModal(false)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 3. Modify Plan features modal */}
      {showEditPlanModal && editPlanData && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-black text-slate-950">Modify Plan Details</h3>
              <button onClick={() => setShowEditPlanModal(false)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleEditPlanSubmit} className="space-y-4 font-bold text-xs text-slate-700">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Plan Display Name</label>
                <input
                  type="text"
                  required
                  value={editPlanData.name}
                  onChange={(e) => setEditPlanData({ ...editPlanData, name: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Pricing (INR / Month)</label>
                <input
                  type="number"
                  required
                  value={editPlanData.price}
                  onChange={(e) => setEditPlanData({ ...editPlanData, price: Number(e.target.value) })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Pricing (INR / Year)</label>
                <input
                  type="number"
                  min="0"
                  value={editPlanData.yearly_price ?? ''}
                  onChange={(e) => setEditPlanData({ ...editPlanData, yearly_price: e.target.value === '' ? null : Number(e.target.value) })}
                  placeholder={`Empty = 10 x monthly (₹${(Number(editPlanData.price) || 0) * 10})`}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                />
                <p className="text-[10px] text-slate-400 font-semibold mt-1">Prices include GST. Changing a price affects new purchases; existing auto-renewals keep their price.</p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Downloads Quota</label>
                  <input
                    type="number"
                    required
                    value={editPlanData.download_limit}
                    onChange={(e) => setEditPlanData({ ...editPlanData, download_limit: Number(e.target.value) })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold text-center"
                    placeholder="-1 for unlimited"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Storage Quota (MB)</label>
                  <input
                    type="number"
                    required
                    value={editPlanData.storage_limit_mb}
                    onChange={(e) => setEditPlanData({ ...editPlanData, storage_limit_mb: Number(e.target.value) })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold text-center"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 py-2">
                <div>
                  <h5 className="font-extrabold text-slate-900 text-xs">Plan Level</h5>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">Unlocks templates that require this level or lower</p>
                </div>
                <select
                  value={editPlanData.tier ?? 0}
                  onChange={(e) => setEditPlanData({ ...editPlanData, tier: Number(e.target.value) })}
                  className="text-xs px-3 py-2 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                >
                  <option value={0}>0 - Free templates</option>
                  <option value={1}>1 - Basic templates</option>
                  <option value={2}>2 - Pro templates</option>
                  <option value={3}>3 - Enterprise templates</option>
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowEditPlanModal(false)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  Modify Features
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 4. Add Template modal */}
      {showAddTemplateModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-6xl w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[92vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-black text-slate-950">{isEditingTemplate ? 'Edit Template Details' : 'Add Dynamic Template'}</h3>
              <button onClick={() => setShowAddTemplateModal(false)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-8 items-start">
            <form onSubmit={handleAddTemplateSubmit} className="space-y-4 font-bold text-xs text-slate-700">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Template ID</label>
                  <input
                    type="text"
                    required
                    disabled={isEditingTemplate}
                    value={newTemplateData.id}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, id: e.target.value.toLowerCase().replace(/\s+/g, '-') })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold disabled:opacity-60 disabled:bg-slate-100"
                    placeholder="e.g. corporate-gold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Display Name</label>
                  <input
                    type="text"
                    required
                    value={newTemplateData.name}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, name: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                    placeholder="e.g. Corporate Gold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Document Category</label>
                  <select
                    value={newTemplateData.type}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, type: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="Invoice">Invoice</option>
                    <option value="Quotation">Quotation</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Visual Tag</label>
                  <input
                    type="text"
                    value={newTemplateData.tag}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, tag: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                    placeholder="e.g. Popular, Compliance"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Description</label>
                <textarea
                  rows="2"
                  value={newTemplateData.description}
                  onChange={(e) => setNewTemplateData({ ...newTemplateData, description: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                  placeholder="Short explanation of styles..."
                ></textarea>
              </div>

              {/* High-priority Marketplace Cover Image Uploader */}
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Marketplace Cover/Preview Image</label>
                <div className="relative w-full border border-dashed border-slate-300 rounded-2xl flex items-center justify-between bg-slate-50 px-4 py-3.5 cursor-pointer hover:bg-slate-100 transition-colors">
                  <div className="flex items-center gap-3">
                    {newTemplateData.preview_image ? (
                      <img src={newTemplateData.preview_image} className="w-12 h-16 object-cover rounded-lg border border-slate-200 shadow-sm" alt="Preview" />
                    ) : (
                      <div className="w-12 h-16 bg-slate-200 rounded-lg flex items-center justify-center text-[9px] text-slate-400 font-extrabold uppercase">Mock</div>
                    )}
                    <div className="text-left">
                      <span className="text-xs font-bold text-slate-800 block">
                        {newTemplateData.preview_image ? '✓ Custom Catalog Cover Loaded' : 'Upload Catalog Cover Image'}
                      </span>
                      <span className="text-[9px] text-slate-400 font-bold block mt-0.5">Recommended aspect ratio: 3:4 (e.g. 300x400)</span>
                    </div>
                  </div>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        const r = new FileReader();
                        r.onloadend = () => setNewTemplateData(prev => ({ ...prev, preview_image: r.result }));
                        r.readAsDataURL(file);
                      }
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                  {newTemplateData.preview_image && (
                    <button 
                      type="button" 
                      onClick={(e) => { e.stopPropagation(); e.preventDefault(); setNewTemplateData(prev => ({ ...prev, preview_image: '' })); }} 
                      className="text-xs text-rose-500 font-bold hover:text-rose-700 cursor-pointer z-10 px-3 py-1.5 bg-rose-50 rounded-xl border border-rose-100 shadow-sm transition-colors"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Tailwind Gradient Classes</label>
                  <input
                    type="text"
                    value={newTemplateData.bg_gradient}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, bg_gradient: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                    placeholder="from-amber-500/10 to-transparent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Border Hover Classes</label>
                  <input
                    type="text"
                    value={newTemplateData.border_color}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, border_color: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                    placeholder="border-amber-100 hover:border-amber-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Base Layout Preset</label>
                <select
                  value={newTemplateData.layout_type}
                  onChange={(e) => setNewTemplateData({ ...newTemplateData, layout_type: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                >
                  <option value="modern-blue">Modern Blue Layout</option>
                  <option value="corporate">Corporate double-border Layout</option>
                  <option value="elegant">Elegant serif-font Layout</option>
                  <option value="minimal">Minimalist Layout</option>
                  <option value="gst-invoice">GST Invoice Layout</option>
                  <option value="premium-invoice">Premium Layout</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Version</label>
                  <input
                    type="text"
                    required
                    value={newTemplateData.version || '1.0.0'}
                    onChange={(e) => setNewTemplateData({ ...newTemplateData, version: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                    placeholder="1.0.0"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Upload template.html</label>
                  <div className="relative w-full border border-dashed border-slate-300 rounded-xl flex items-center justify-center bg-slate-50 px-3 py-2.5 cursor-pointer hover:bg-slate-100">
                    <span className="text-[10px] text-slate-500 font-bold truncate">
                      {newTemplateData.html ? '✓ Loaded HTML' : 'Choose html file'}
                    </span>
                    <input
                      type="file"
                      accept=".html,.txt"
                      required={!isEditingTemplate && !newTemplateData.html}
                      onChange={(e) => {
                        const file = e.target.files[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (event) => setNewTemplateData(prev => ({ ...prev, html: event.target.result }));
                          reader.readAsText(file);
                        }
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Upload styles.css</label>
                <div className="relative w-full border border-dashed border-slate-300 rounded-xl flex items-center justify-center bg-slate-50 px-3 py-2.5 cursor-pointer hover:bg-slate-100">
                  <span className="text-[10px] text-slate-500 font-bold truncate">
                    {newTemplateData.css ? '✓ Loaded CSS' : 'Choose css file'}
                  </span>
                  <input
                    type="file"
                    accept=".css,.txt"
                    required={!isEditingTemplate && !newTemplateData.css}
                    onChange={(e) => {
                      const file = e.target.files[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = (event) => setNewTemplateData(prev => ({ ...prev, css: event.target.result }));
                        reader.readAsText(file);
                      }
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer"
                  />
                </div>
              </div>

              <div className="space-y-3 p-3 bg-slate-50 rounded-2xl border border-slate-200/50">
                <span className="text-[10px] font-black text-slate-555 uppercase tracking-wider block">Custom Uploaded Banners & Backgrounds</span>
                <div className="grid grid-cols-3 gap-2">
                  <div className="flex flex-col items-center">
                    <label className="block text-[8px] font-bold text-slate-450 uppercase mb-1">Header Banner</label>
                    <div className="relative w-full h-12 border border-dashed border-slate-300 rounded-lg flex items-center justify-center bg-white overflow-hidden">
                      {newTemplateData.header_banner ? (
                        <img src={newTemplateData.header_banner} className="w-full h-full object-cover" alt="Header" />
                      ) : (
                        <span className="text-[9px] text-slate-400 font-bold">None</span>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (file) {
                            const r = new FileReader();
                            r.onloadend = () => setNewTemplateData(prev => ({ ...prev, header_banner: r.result }));
                            r.readAsDataURL(file);
                          }
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </div>
                    {newTemplateData.header_banner && (
                      <button type="button" onClick={() => setNewTemplateData(prev => ({ ...prev, header_banner: '' }))} className="text-[8px] text-rose-500 font-bold mt-1">Clear</button>
                    )}
                  </div>

                  <div className="flex flex-col items-center">
                    <label className="block text-[8px] font-bold text-slate-450 uppercase mb-1">Footer Banner</label>
                    <div className="relative w-full h-12 border border-dashed border-slate-300 rounded-lg flex items-center justify-center bg-white overflow-hidden">
                      {newTemplateData.footer_banner ? (
                        <img src={newTemplateData.footer_banner} className="w-full h-full object-cover" alt="Footer" />
                      ) : (
                        <span className="text-[9px] text-slate-400 font-bold">None</span>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (file) {
                            const r = new FileReader();
                            r.onloadend = () => setNewTemplateData(prev => ({ ...prev, footer_banner: r.result }));
                            r.readAsDataURL(file);
                          }
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </div>
                    {newTemplateData.footer_banner && (
                      <button type="button" onClick={() => setNewTemplateData(prev => ({ ...prev, footer_banner: '' }))} className="text-[8px] text-rose-500 font-bold mt-1">Clear</button>
                    )}
                  </div>

                  <div className="flex flex-col items-center">
                    <label className="block text-[8px] font-bold text-slate-450 uppercase mb-1">BG Image</label>
                    <div className="relative w-full h-12 border border-dashed border-slate-300 rounded-lg flex items-center justify-center bg-white overflow-hidden">
                      {newTemplateData.bg_image ? (
                        <img src={newTemplateData.bg_image} className="w-full h-full object-cover" alt="BG" />
                      ) : (
                        <span className="text-[9px] text-slate-400 font-bold">None</span>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => {
                          const file = e.target.files[0];
                          if (file) {
                            const r = new FileReader();
                            r.onloadend = () => setNewTemplateData(prev => ({ ...prev, bg_image: r.result }));
                            r.readAsDataURL(file);
                          }
                        }}
                        className="absolute inset-0 opacity-0 cursor-pointer"
                      />
                    </div>
                    {newTemplateData.bg_image && (
                      <button type="button" onClick={() => setNewTemplateData(prev => ({ ...prev, bg_image: '' }))} className="text-[8px] text-rose-500 font-bold mt-1">Clear</button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-4 py-2">
                <div>
                  <h5 className="font-extrabold text-slate-900 text-xs">Who can use this template</h5>
                  <p className="text-[10px] text-slate-400 mt-0.5 font-semibold">Minimum subscription plan required</p>
                </div>
                <select
                  value={newTemplateData.min_plan_tier ?? 0}
                  onChange={(e) => {
                    const tier = Number(e.target.value);
                    setNewTemplateData({ ...newTemplateData, min_plan_tier: tier, is_premium: tier > 0 ? 1 : 0 });
                  }}
                  className="text-xs px-3 py-2 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                >
                  {PLAN_TIER_OPTIONS.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              </div>

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddTemplateModal(false)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  Save Template
                </button>
              </div>
            </form>

            <div className="lg:sticky lg:top-0">
              <TemplatePreviewFrame
                html={newTemplateData.html}
                css={newTemplateData.css}
                docType={newTemplateData.type}
                title={newTemplateData.name || 'New template'}
              />
            </div>
            </div>
          </div>
        </div>
      )}

      {/* Template preview modal (from the templates list) */}
      {previewTemplate && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setPreviewTemplate(null)}>
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-3xl w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-base font-black text-slate-950">
                {previewTemplate.name}
                {previewTemplate.version && <span className="ml-2 text-[10px] font-bold text-slate-400">v{previewTemplate.version}</span>}
              </h3>
              <button onClick={() => setPreviewTemplate(null)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {previewTemplate.loading ? (
              <p className="text-xs text-slate-500 font-semibold py-16 text-center">Loading preview…</p>
            ) : previewTemplate.error ? (
              <p className="text-xs text-rose-600 font-semibold py-16 text-center">Could not load this template. Please try again.</p>
            ) : previewTemplate.builtIn ? (
              <BuiltInTemplatePreview templateId={previewTemplate.id} docType={previewTemplate.type} title={previewTemplate.name} />
            ) : (
              <TemplatePreviewFrame html={previewTemplate.html} css={previewTemplate.css} docType={previewTemplate.type} title={previewTemplate.name} />
            )}
          </div>
        </div>
      )}

      {/* 5. Add Coupon modal */}
      {showAddCouponModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-xl w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-black text-slate-950">{editingCouponId ? 'Edit Code' : 'Create Promo or Gift Code'}</h3>
              <button onClick={() => setShowAddCouponModal(false)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddCouponSubmit} className="space-y-4 font-bold text-xs text-slate-700">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Coupon Code</label>
                <input
                  type="text"
                  required
                  value={newCouponData.code}
                  onChange={(e) => setNewCouponData({ ...newCouponData, code: e.target.value.toUpperCase().replace(/\s+/g, '') })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue uppercase font-semibold"
                  placeholder="e.g. SAVINGS50"
                />
              </div>

              <label className="flex items-start gap-2.5 p-3 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-50">
                <input
                  type="checkbox"
                  checked={newCouponData.redeem_without_purchase === 1}
                  onChange={(e) => setNewCouponData({
                    ...newCouponData,
                    redeem_without_purchase: e.target.checked ? 1 : 0,
                    rewards: e.target.checked ? newCouponData.rewards.filter(r => r.type !== 'plan_days') : newCouponData.rewards,
                  })}
                  className="w-4 h-4 mt-0.5 accent-slate-950"
                />
                <span>
                  <span className="block text-[11px] font-bold text-slate-800">Gift code (no purchase needed)</span>
                  <span className="block text-[10px] font-semibold text-slate-500 mt-0.5">
                    Customers redeem it on their Account page and get the rewards right away. Gift codes have no discount and can't add plan days.
                  </span>
                </span>
              </label>

              {newCouponData.redeem_without_purchase !== 1 && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Discount Type</label>
                  <select
                    value={newCouponData.discount_type}
                    onChange={(e) => setNewCouponData({ ...newCouponData, discount_type: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="percent">Percentage (%)</option>
                    <option value="flat">Flat Amount (INR)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Discount Value</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={newCouponData.discount_value}
                    onChange={(e) => setNewCouponData({ ...newCouponData, discount_value: Number(e.target.value) })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold text-center"
                  />
                </div>
              </div>

              )}

              {newCouponData.redeem_without_purchase !== 1 && plansList.some(p => p.key_name !== 'free') && (
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">Works with plans</label>
                  <div className="flex flex-wrap gap-2">
                    {plansList.filter(p => p.key_name !== 'free').map(p => {
                      const on = newCouponData.allowed_plan_ids.includes(p.id);
                      return (
                        <label key={p.id} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border cursor-pointer text-[11px] font-bold ${on ? 'border-slate-950 bg-slate-950 text-white' : 'border-slate-200 text-slate-600 hover:bg-slate-50'}`}>
                          <input
                            type="checkbox"
                            className="sr-only"
                            checked={on}
                            onChange={() => setNewCouponData({
                              ...newCouponData,
                              allowed_plan_ids: on
                                ? newCouponData.allowed_plan_ids.filter(id => id !== p.id)
                                : [...newCouponData.allowed_plan_ids, p.id],
                            })}
                          />
                          {p.name.replace(/\s*plan$/i, '')}
                        </label>
                      );
                    })}
                  </div>
                  <p className="text-[10px] font-semibold text-slate-400 mt-1">
                    {newCouponData.allowed_plan_ids.length === 0 ? 'None selected: works with any paid plan.' : 'Only works when buying the selected plans.'}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
                  Rewards {newCouponData.redeem_without_purchase === 1 ? '(required)' : '(given on top of the plan)'}
                </label>
                <RewardsEditor
                  rewards={newCouponData.rewards}
                  onChange={(rewards) => setNewCouponData({ ...newCouponData, rewards })}
                  templates={templatesList}
                  allowPlanDays={newCouponData.redeem_without_purchase !== 1}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Expiry Date</label>
                <input
                  type="date"
                  value={newCouponData.expiry_date}
                  onChange={(e) => setNewCouponData({ ...newCouponData, expiry_date: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-4 items-end">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Max Total Uses</label>
                  <input
                    type="number"
                    min="1"
                    value={newCouponData.max_uses}
                    onChange={(e) => setNewCouponData({ ...newCouponData, max_uses: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold text-center"
                    placeholder="Unlimited"
                  />
                </div>
                <label className="flex items-center gap-2 py-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCouponData.once_per_user === 1}
                    onChange={(e) => setNewCouponData({ ...newCouponData, once_per_user: e.target.checked ? 1 : 0 })}
                    className="w-4 h-4 accent-slate-950"
                  />
                  <span className="text-[11px] font-bold text-slate-600">Once per user</span>
                </label>
              </div>

              {editingCouponId && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCouponData.is_active === 1}
                    onChange={(e) => setNewCouponData({ ...newCouponData, is_active: e.target.checked ? 1 : 0 })}
                    className="w-4 h-4 accent-slate-950"
                  />
                  <span className="text-[11px] font-bold text-slate-600">Active (customers can use this code)</span>
                </label>
              )}

              {couponError && (
                <p className="text-[11px] font-bold px-3 py-2 rounded-xl bg-rose-50 text-rose-600">{couponError}</p>
              )}

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddCouponModal(false)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  {editingCouponId ? 'Save Changes' : 'Create Code'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Add Banner modal */}
      {showAddNotifModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-8 max-w-md w-full shadow-2xl text-left border border-slate-200 animate-fadeIn max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-6">
              <h3 className="text-base font-black text-slate-950">Add Promo / Announcement</h3>
              <button onClick={() => setShowAddNotifModal(false)} className="p-1 rounded-full hover:bg-slate-50 text-slate-400 hover:text-slate-950 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddNotifSubmit} className="space-y-4 font-bold text-xs text-slate-700">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={newNotifData.title}
                  onChange={(e) => setNewNotifData({ ...newNotifData, title: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                  placeholder="e.g. System Upgrade notice"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Notification Message</label>
                <textarea
                  rows="3"
                  required
                  value={newNotifData.message}
                  onChange={(e) => setNewNotifData({ ...newNotifData, message: e.target.value })}
                  className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold"
                  placeholder="Type banner context text..."
                ></textarea>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Display Type</label>
                  <select
                    value={newNotifData.type}
                    onChange={(e) => setNewNotifData({ ...newNotifData, type: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="info">Info Bulletin</option>
                    <option value="banner">Header Promo Banner</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Target Audience Plan</label>
                  <select
                    value={newNotifData.target_plan}
                    onChange={(e) => setNewNotifData({ ...newNotifData, target_plan: e.target.value })}
                    className="w-full text-xs px-3.5 py-2.5 border border-slate-200 bg-slate-50 rounded-xl focus:outline-none focus:border-brand-blue font-semibold cursor-pointer"
                  >
                    <option value="all">All Plans</option>
                    <option value="free">Free Tier Only</option>
                    <option value="basic">Basic Tier Only</option>
                    <option value="pro">Pro Tier Only</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddNotifModal(false)}
                  className="px-5 py-2 border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 rounded-full cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-6 py-2 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-full cursor-pointer transition-colors shadow-sm"
                >
                  Submit Banner
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
