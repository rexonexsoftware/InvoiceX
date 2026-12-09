import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { getViewAs, endViewAs } from '../utils/viewAs';

// Exported so previews can render a document with overridden data (see BuiltInTemplatePreview)
export const DocumentContext = createContext();

export const useDocument = () => useContext(DocumentContext);

// Empty starting values. Each customer's own details come from their saved profile
// (Account → Business & defaults); real data must never be hard-coded here.
const DEFAULT_COMPANY = {
  logo: '',
  name: '',
  address: '',
  phone: '',
  email: '',
  website: '',
  gstNumber: '',
  state: '',
  bankDetails: '',
  upiId: ''
};

const DEFAULT_CLIENT = {
  name: '',
  companyName: '',
  address: '',
  shippingAddress: '',
  phone: '',
  email: '',
  gstNumber: '',
  state: ''
};

const DEFAULT_DETAILS = {
  docType: 'invoice', // 'invoice' or 'quotation'
  number: 'INV-0001',
  date: new Date().toISOString().split('T')[0],
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  validityDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  currency: '₹',
  taxPercentage: 18,
  discount: 0,
  placeOfSupply: '',
  paymentTerms: 'net-30',
  gstEnabled: true,
  status: 'Draft',
  shippingCharge: 0,
  otherCharge: 0,
  cessRate: 0,
  paidAmount: 0
};

const blankItem = () => ({
  id: Date.now(),
  name: '',
  description: '',
  hsnCode: '',
  quantity: 1,
  price: 0,
  tax: 0,
  amount: 0
});

const DEFAULT_ITEMS = [{ ...blankItem(), id: 1 }];

// Same as the server's DOC_DEFAULTS (server.js); used until the profile has loaded
const FALLBACK_DOC_DEFAULTS = {
  notes: 'Thank you for your business!',
  terms: '',
  taxPercentage: 18,
  gstEnabled: true,
  paymentTerms: 'net-30',
  currency: '₹',
  dueDays: 30,
  validityDays: 15,
};

const isoDaysFromNow = (days) => new Date(Date.now() + Number(days || 0) * 86400000).toISOString().split('T')[0];
const formatDocNumber = (prefix, n) => `${prefix || ''}${String(n || 1).padStart(4, '0')}`;

// The "From" block of a new document, taken from the saved profile
const companyFromProfile = (p) => ({
  logo: p?.logo || '',
  name: p?.name || '',
  address: p?.address || '',
  phone: p?.phone || '',
  email: p?.email || '',
  website: p?.website || '',
  gstNumber: p?.gstNumber || '',
  state: p?.state || '',
  bankDetails: p?.bankDetails || '',
  upiId: p?.upiId || ''
});


const DEFAULT_STYLING = {
  fontFamily: 'font-sans', // 'font-sans', 'font-serif', 'font-mono'
  fontSize: 'text-sm', // 'text-xs', 'text-sm', 'text-base'
  fontWeight: 'font-normal', // 'font-normal', 'font-bold'
  fontStyle: 'not-italic', // 'not-italic', 'italic'
  textAlign: 'text-left', // 'text-left', 'text-center', 'text-right'
  themeColor: '#10B981', // Green for GST Invoice template
  bgColor: '#FFFFFF',
  tableBorder: 'border',
  tablePadding: 'py-2.5 px-4', // row spacing padding
  watermarkText: '',
  watermarkSize: '52', // font size in px
  watermarkOpacity: '0.08',
  watermarkX: '0', // offset px from center
  watermarkY: '0', // offset px from center
  watermarkAngle: '-35' // angle degree
};

const DEFAULT_LAYOUT = {
  logo: { x: 0, y: 0 },
  header: { x: 0, y: 0 },
  company: { x: 0, y: 0 },
  client: { x: 0, y: 0 },
  table: { x: 0, y: 0 },
  footer: { x: 0, y: 0 }
};

export function DocumentProvider({ children }) {
  const [templateId, setTemplateId] = useState('gst-invoice');
  const [company, setCompany] = useState(DEFAULT_COMPANY);
  const [client, setClient] = useState(DEFAULT_CLIENT);
  const [details, setDetails] = useState(DEFAULT_DETAILS);
  const [storageFull, setStorageFull] = useState(null); // message when the plan's storage refused a save
  const [items, setItems] = useState(DEFAULT_ITEMS);
  const [notes, setNotes] = useState(FALLBACK_DOC_DEFAULTS.notes);
  const [terms, setTerms] = useState(FALLBACK_DOC_DEFAULTS.terms);
  const [signature, setSignature] = useState('');
  // The customer's saved company details, document defaults and numbering (GET /api/profile)
  const [profile, setProfile] = useState(null);
  
  // Auto calculate totals state
  const [totals, setTotals] = useState({
    subtotal: 0,
    taxAmount: 0,
    discountAmount: 0,
    grandTotal: 0,
    cgstAmount: 0,
    sgstAmount: 0,
    igstAmount: 0,
    roundingAdjustment: 0
  });
  
  // Customization States
  const [styling, setStyling] = useState(DEFAULT_STYLING);
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);

  // Auth State
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('invoicex_user');
    return saved ? JSON.parse(saved) : null;
  });

  // Dark/Light Mode Theme State
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('invoicex_theme');
    return saved ? saved : 'light';
  });

  useEffect(() => {
    const root = window.document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('invoicex_theme', theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  // Recent generated documents and drafts lists
  const [documents, setDocuments] = useState([]);
  const [drafts, setDrafts] = useState([]);

  // Subscription and dynamic assets states
  const [subscription, setSubscription] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [tickets, setTickets] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Sync docType in details automatically when templateId changes.
  // Uses each template's own type from the catalog (so admin-uploaded quotation templates work too);
  // falls back to the built-in quotation ids while the catalog is still loading.
  useEffect(() => {
    if (!templateId) return;
    const catalogEntry = templates.find(t => t.id === templateId);
    const isQuotationTemplate = catalogEntry
      ? String(catalogEntry.type).toLowerCase() === 'quotation'
      : ['prof-quote', 'business-proposal', 'service-quote', 'gst-quotation'].includes(templateId);

    setDetails(prev => {
      const targetType = isQuotationTemplate ? 'quotation' : 'invoice';
      if (prev.docType !== targetType) {
        // Keep the numbering prefix in step with the document type (INV-… <-> QT-…)
        const number = String(prev.number || '');
        const swapped = targetType === 'quotation'
          ? number.replace(/^INV/i, 'QT')
          : number.replace(/^QT/i, 'INV');
        return {
          ...prev,
          docType: targetType,
          number: swapped
        };
      }
      return prev;
    });
  }, [templateId, templates]);

  // Fetch user data from backend MySQL database
  const fetchUserData = useCallback(async (token) => {
    if (!token) return;
    try {
      // 1. Saved company profile and document defaults
      const profileRes = await fetch('/api/profile', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        setProfile(profileData);
        // Fill the working document with the customer's details, unless they have a document open
        if (!localStorage.getItem('invoicex_draft')) {
          const d = { ...FALLBACK_DOC_DEFAULTS, ...(profileData.defaults || {}) };
          setCompany(companyFromProfile(profileData));
          setNotes(d.notes);
          setTerms(d.terms);
          setSignature(profileData.signature || '');
        }
      }

      // 2. Fetch generated documents history
      const docsRes = await fetch('/api/documents', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (docsRes.ok) {
        const docsData = await docsRes.json();
        setDocuments(docsData);
      }

      // 3. Fetch saved drafts
      const draftsRes = await fetch('/api/drafts', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (draftsRes.ok) {
        const draftsData = await draftsRes.json();
        setDrafts(draftsData);
      }

      // 4. Fetch subscription active status
      const subRes = await fetch('/api/subscriptions/active', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (subRes.ok) {
        const subData = await subRes.json();
        setSubscription(subData);
      }

      // 5. Fetch dynamic templates list
      const tempRes = await fetch('/api/templates');
      if (tempRes.ok) {
        const tempCatalog = await tempRes.json();
        setTemplates(tempCatalog);
      }

      // 6. Fetch support tickets list
      const ticketsRes = await fetch('/api/support-tickets', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (ticketsRes.ok) {
        const ticketsData = await ticketsRes.json();
        setTickets(ticketsData);
      }

      // 7. Fetch active announcements/banners
      const notificationsRes = await fetch('/api/notifications/active', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (notificationsRes.ok) {
        const notificationsData = await notificationsRes.json();
        setNotifications(notificationsData);
      }
    } catch (err) {
      console.error('Error fetching user data from database:', err);
    }
  }, []);

  // Save part or all of the profile (company details, logo, signature, defaults, numbering)
  const saveProfile = useCallback(async (payload) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return { ok: false, error: 'Please log in again.' };
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify(payload)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error || 'Could not save.' };
      if (data.profile) setProfile(data.profile);
      return { ok: true, profile: data.profile };
    } catch (err) {
      console.error('Error saving profile:', err);
      return { ok: false, error: 'Network error. Please try again.' };
    }
  }, []);

  // Saves the company block of the open document as the default company details
  const saveCompanyProfile = useCallback(async () => {
    const result = await saveProfile(company);
    return result.ok;
  }, [company, saveProfile]);

  // Starts a fresh document from the customer's saved defaults: their company details,
  // an empty client, one blank item and the next invoice/quotation number.
  const startNewDocument = useCallback(async (docType = 'invoice') => {
    const isQuote = String(docType).toLowerCase() === 'quotation';
    const p = profile || {};
    const d = { ...FALLBACK_DOC_DEFAULTS, ...(p.defaults || {}) };

    let number = isQuote
      ? formatDocNumber(p.quotationPrefix ?? 'QT-', p.nextQuotationNumber)
      : formatDocNumber(p.invoicePrefix ?? 'INV-', p.nextInvoiceNumber);
    const token = localStorage.getItem('invoicex_token');
    if (token) {
      try {
        const res = await fetch(`/api/account/next-number?type=${isQuote ? 'quotation' : 'invoice'}`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) number = (await res.json()).number || number;
      } catch { /* keep the locally computed number */ }
    }

    localStorage.removeItem('invoicex_draft');
    setCompany(companyFromProfile(p));
    // "New invoice" from the Customers page starts already billed to that customer
    let nextClient = null;
    try { nextClient = JSON.parse(sessionStorage.getItem('invoicex_next_client') || 'null'); } catch { /* ignore */ }
    sessionStorage.removeItem('invoicex_next_client');
    setClient(nextClient ? { ...DEFAULT_CLIENT, ...nextClient } : DEFAULT_CLIENT);
    setItems([blankItem()]);
    setDetails({
      ...DEFAULT_DETAILS,
      docType: isQuote ? 'quotation' : 'invoice',
      number,
      date: isoDaysFromNow(0),
      dueDate: isoDaysFromNow(d.dueDays),
      validityDate: isoDaysFromNow(d.validityDays),
      currency: d.currency,
      taxPercentage: d.taxPercentage,
      gstEnabled: d.gstEnabled,
      paymentTerms: d.paymentTerms,
      status: 'Draft',
      documentId: `doc-${crypto.randomUUID()}`,
    });
    setNotes(d.notes);
    setTerms(d.terms);
    setSignature(p.signature || '');
    setLayout(DEFAULT_LAYOUT);
  }, [profile]);

  // Fetch templates catalog on mount
  useEffect(() => {
    const loadTemplates = async () => {
      try {
        const res = await fetch('/api/templates');
        if (res.ok) {
          const data = await res.json();
          setTemplates(data);
        }
      } catch (err) {
        console.error('Failed to load templates catalog:', err);
      }
    };
    loadTemplates();
  }, []);

  // Synchronize database states on mount or user changes
  useEffect(() => {
    const token = localStorage.getItem('invoicex_token');
    if (token && user) {
      fetchUserData(token);
    } else if (!user) {
      // Clear data if not logged in
      setDocuments([]);
      setDrafts([]);
      setSubscription(null);
      setTickets([]);
      setNotifications([]);
    }
  }, [user, fetchUserData]);

  const login = useCallback(async (email, password) => {
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      if (!res.ok) {
        let errMsg = 'Login failed';
        try {
          const data = await res.json();
          errMsg = data.error || errMsg;
        } catch (_) {
          errMsg = `Server error (Status: ${res.status})`;
        }
        throw new Error(errMsg);
      }
      let data;
      try {
        data = await res.json();
      } catch (_) {
        throw new Error('Connection failed: Invalid server response.');
      }
      // Two-factor login is on: the login page asks for the code next
      if (data.twoFactorRequired) return { twoFactorRequired: true, ticket: data.ticket };
      setUser(data.user);
      localStorage.setItem('invoicex_user', JSON.stringify(data.user));
      localStorage.setItem('invoicex_token', data.token);
      await fetchUserData(data.token);
      return true;
    } catch (err) {
      console.error('Login error:', err);
      throw err;
    }
  }, [fetchUserData]);

  const register = useCallback(async (name, email, password) => {
    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password })
      });
      if (!res.ok) {
        let errMsg = 'Registration failed';
        try {
          const data = await res.json();
          errMsg = data.error || errMsg;
        } catch (_) {
          errMsg = `Server error (Status: ${res.status})`;
        }
        throw new Error(errMsg);
      }
      let data;
      try {
        data = await res.json();
      } catch (_) {
        throw new Error('Connection failed: Invalid server response.');
      }
      setUser(data.user);
      localStorage.setItem('invoicex_user', JSON.stringify(data.user));
      localStorage.setItem('invoicex_token', data.token);
      await fetchUserData(data.token);
      return true;
    } catch (err) {
      console.error('Registration error:', err);
      throw err;
    }
  }, [fetchUserData]);

  const loginGoogle = useCallback(async (credential) => {
    try {
      const res = await fetch('/api/login-google', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential })
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Google Sign In failed');
      }
      const data = await res.json();
      if (data.twoFactorRequired) return { twoFactorRequired: true, ticket: data.ticket };
      setUser(data.user);
      localStorage.setItem('invoicex_user', JSON.stringify(data.user));
      localStorage.setItem('invoicex_token', data.token);
      await fetchUserData(data.token);
      return true;
    } catch (err) {
      console.error('Google Auth error:', err);
      throw err;
    }
  }, [fetchUserData]);

  // Second step of sign-in: the code from the authenticator app (or a backup code)
  const loginSecondStep = useCallback(async (ticket, code) => {
    const res = await fetch('/api/login/2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, code })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Sign-in failed.');
      err.code = data.code;
      throw err;
    }
    setUser(data.user);
    localStorage.setItem('invoicex_user', JSON.stringify(data.user));
    localStorage.setItem('invoicex_token', data.token);
    await fetchUserData(data.token);
    return true;
  }, [fetchUserData]);

  const logout = useCallback(async () => {
    if (getViewAs()) { endViewAs(); return; } // leaving a support view returns to the admin session
    const token = localStorage.getItem('invoicex_token');
    if (token) {
      try {
        await fetch('/api/logout', {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      } catch (err) {
        console.error('Logout error:', err);
      }
    }
    setUser(null);
    setDocuments([]);
    setDrafts([]);
    setSubscription(null);
    setTickets([]);
    setNotifications([]);
    setCompany(DEFAULT_COMPANY);
    setClient(DEFAULT_CLIENT);
    setItems(DEFAULT_ITEMS);
    setDetails(DEFAULT_DETAILS);
    setNotes(FALLBACK_DOC_DEFAULTS.notes);
    setTerms(FALLBACK_DOC_DEFAULTS.terms);
    setSignature('');
    setProfile(null);
    localStorage.removeItem('invoicex_user');
    localStorage.removeItem('invoicex_token');
    localStorage.removeItem('invoicex_drafts');
    localStorage.removeItem('invoicex_documents');
    localStorage.removeItem('invoicex_draft');
  }, []);

  // When the server says the login is no longer valid (expired, secret changed, account
  // deleted), sign out once and go to the login page instead of showing raw errors.
  const logoutRef = React.useRef(logout);
  useEffect(() => { logoutRef.current = logout; }, [logout]);
  useEffect(() => {
    const originalFetch = window.fetch;
    let handling = false;
    window.fetch = async (...args) => {
      const res = await originalFetch(...args);
      const url = String(args[0]?.url || args[0] || '');
      if (res.status === 401 && url.includes('/api/') && !url.includes('/api/logout') && !handling) {
        const body = await res.clone().json().catch(() => null);
        if (body?.code === 'SESSION_EXPIRED') {
          if (getViewAs()) { endViewAs(); return new Promise(() => {}); }
          handling = true;
          localStorage.removeItem('invoicex_token'); // so logout doesn't call the server again
          await logoutRef.current();
          sessionStorage.setItem('invoicex_login_notice', 'Your session has expired. Please log in again.');
          window.location.hash = '#/login';
          handling = false;
          return new Promise(() => {}); // stop the caller from showing an error for this request
        }
      }
      return res;
    };
    return () => { window.fetch = originalFetch; };
  }, []);


  // Saves (or updates) a document. Returns { ok, error?, code?, status? }.
  const addDocument = useCallback(async (doc) => {
    const token = localStorage.getItem('invoicex_token');
    let savedStatus = null;
    if (token) {
      try {
        const res = await fetch('/api/documents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(doc)
        });
        const data = await res.json().catch(() => ({}));
        if (res.status === 413) setStorageFull(data.error || 'Your storage is full.');
        if (!res.ok) return { ok: false, error: data.error || 'Could not save this document.', code: data.code };
        setStorageFull(null);
        savedStatus = data.status || null;
        // Remember which saved customer this document belongs to (the server adds new clients to the list)
        if (data.customerId !== undefined) {
          setClient(prev => (prev.name === doc.client?.name && prev.customerId !== data.customerId
            ? { ...prev, customerId: data.customerId }
            : prev));
        }
      } catch (err) {
        console.error('Error saving document to database:', err);
        return { ok: false, error: 'Could not reach the server. Your document was not saved.' };
      }
    }
    
    const docMetadata = {
      id: doc.id,
      title: `${doc.details.docType.charAt(0).toUpperCase() + doc.details.docType.slice(1)} ${doc.details.number} (${doc.client?.name || 'No client'})`,
      type: doc.details.docType,
      number: doc.details.number,
      clientName: doc.client?.name || '',
      amount: totals.grandTotal,
      date: doc.details.date || new Date().toISOString().split('T')[0],
      due_date: doc.details.dueDate || null,
      validity_date: doc.details.validityDate || null,
      status: savedStatus || doc.details.status || (doc.details.docType === 'invoice' ? 'Issued' : 'Sent'),
      payment_terms: doc.details.paymentTerms || null,
      converted_from: doc.details.convertedFrom || null,
      gst_enabled: doc.details.gstEnabled ? 1 : 0,
      place_of_supply: doc.details.placeOfSupply || null,
      cgst_amount: totals.cgstAmount || 0,
      sgst_amount: totals.sgstAmount || 0,
      igst_amount: totals.igstAmount || 0,
      data: doc,
      templateId: doc.templateId
    };

    setDocuments(prevDocs => {
      const old = prevDocs.find(d => d.id === doc.id);
      const rest = prevDocs.filter(d => d.id !== doc.id);
      // An edited document keeps its place in the list
      if (old) return prevDocs.map(d => (d.id === doc.id ? { ...docMetadata, created_at: old.created_at } : d));
      return [docMetadata, ...rest];
    });
    return { ok: true, status: savedStatus };
  }, [totals]);

  // Reloads the saved documents (balances, payment status and Overdue are worked out by the server)
  const refreshDocuments = useCallback(async () => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    try {
      const res = await fetch('/api/documents', { headers: { 'Authorization': `Bearer ${token}` } });
      if (res.ok) setDocuments(await res.json());
    } catch { /* keep the current list */ }
  }, []);

  const deleteDocument = useCallback(async (docId) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return { ok: false, error: 'Please log in again.' };
    try {
      const res = await fetch(`/api/documents/${encodeURIComponent(docId)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) return { ok: false, error: data.error || 'Could not delete this document.' };
      setDocuments(prev => prev.filter(d => d.id !== docId));
      // Don't let the open document bring it back
      try {
        const open = JSON.parse(localStorage.getItem('invoicex_draft') || 'null');
        if (open?.details?.documentId === docId) localStorage.removeItem('invoicex_draft');
      } catch { /* ignore */ }
      return { ok: true };
    } catch {
      return { ok: false, error: 'Could not reach the server.' };
    }
  }, []);

  // Saves the open document to the dashboard (used before every download, so anything
  // downloaded is always recorded and the numbering moves on). Returns { ok, id, error? }.
  const saveCurrentDocument = useCallback(async () => {
    if (!details.number) return { ok: false, error: 'Please give the document a number first.' };
    let docId = details.documentId;
    if (!docId) {
      docId = `doc-${crypto.randomUUID()}`;
      setDetails(prev => ({ ...prev, documentId: docId }));
      try {
        const open = JSON.parse(localStorage.getItem('invoicex_draft') || 'null');
        if (open?.details) {
          open.details.documentId = docId;
          localStorage.setItem('invoicex_draft', JSON.stringify(open));
        }
      } catch { /* the id is still kept in memory */ }
    }
    const r = await addDocument({
      id: docId,
      templateId,
      company,
      client,
      details: { ...details, documentId: docId, status: details.docType === 'quotation' ? 'Sent' : 'Issued' },
      items,
      notes,
      terms,
      signature,
      styling,
      layout
    });
    return { ...r, id: docId };
  }, [details, templateId, company, client, items, notes, terms, signature, styling, layout, addDocument]);

  const addDraft = useCallback(async (draft) => {
    const token = localStorage.getItem('invoicex_token');
    if (token) {
      try {
        const res = await fetch('/api/drafts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(draft)
        });
        if (res.status === 413) {
          // Plan storage is full: the draft stays on this device only. Say so (shown under the top menu).
          const data = await res.json().catch(() => ({}));
          setStorageFull(data.error || 'Your storage is full.');
          return { ok: false, error: data.error };
        }
        if (res.ok) setStorageFull(null);
      } catch (err) {
        console.error('Error saving draft to database:', err);
      }
    }
    setDrafts(prevDrafts => {
      const newDrafts = [draft, ...prevDrafts.filter(d => d.id !== draft.id)].slice(0, 25);
      return newDrafts;
    });
  }, []);

  const deleteDraft = useCallback(async (draftId) => {
    const token = localStorage.getItem('invoicex_token');
    if (token) {
      try {
        await fetch(`/api/drafts/${draftId}`, {
          method: 'DELETE',
          headers: { 'Authorization': `Bearer ${token}` }
        });
      } catch (err) {
        console.error('Error deleting draft from database:', err);
      }
    }
    setDrafts(prevDrafts => {
      const newDrafts = prevDrafts.filter(d => d.id !== draftId);
      return newDrafts;
    });
  }, []);

  // Auto calculate totals
  useEffect(() => {
    const gstEnabled = !!details.gstEnabled;
    let sub = 0;
    let itemDiscTotal = 0;
    let taxTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;

    const shippingCharge = Number(details.shippingCharge) || 0;
    const otherCharge = Number(details.otherCharge) || 0;
    const cessRate = Number(details.cessRate) || 0;
    const paidAmount = Number(details.paidAmount) || 0;

    const sellerState = (company.state || '').trim().toLowerCase();
    const placeOfSupply = (details.placeOfSupply || client.state || '').trim().toLowerCase();

    const getCode = (stateStr) => {
      const match = stateStr.match(/^(\d+)/);
      return match ? match[1] : stateStr;
    };

    const sellerCode = getCode(sellerState);
    const supplyCode = getCode(placeOfSupply);
    const isSameState = sellerCode && supplyCode && sellerCode === supplyCode;

    items.forEach(item => {
      const qty = Number(item.quantity) || 0;
      const rate = Number(item.price) || 0;
      const discountVal = Number(item.discount) || 0;
      const itemSubtotal = qty * rate;
      const taxable = Math.max(0, itemSubtotal - discountVal);
      
      sub += itemSubtotal;
      itemDiscTotal += discountVal;

      if (gstEnabled) {
        const itemTaxRate = Number(item.tax) || Number(details.taxPercentage) || 0;
        const itemTax = taxable * (itemTaxRate / 100);
        taxTotal += itemTax;

        if (isSameState) {
          cgstTotal += itemTax / 2;
          sgstTotal += itemTax / 2;
        } else {
          igstTotal += itemTax;
        }
      }
    });

    const docDiscountRate = Number(details.discount) || 0;
    const docDiscountAmt = sub * (docDiscountRate / 100);
    const finalDiscount = itemDiscTotal + docDiscountAmt;

    const totalTaxable = Math.max(0, sub - finalDiscount);

    let finalCgst = cgstTotal;
    let finalSgst = sgstTotal;
    let finalIgst = igstTotal;

    if (docDiscountAmt > 0 && sub > 0) {
      const ratio = totalTaxable / (sub - itemDiscTotal);
      finalCgst *= ratio;
      finalSgst *= ratio;
      finalIgst *= ratio;
    }

    const finalTax = finalCgst + finalSgst + finalIgst;
    const cessAmount = totalTaxable * (cessRate / 100);

    const rawGrandTotal = totalTaxable + finalTax + cessAmount + shippingCharge + otherCharge;
    const grand = Math.round(rawGrandTotal);
    const roundingAdjustment = Math.round((grand - rawGrandTotal) * 100) / 100;
    const balanceDue = grand - paidAmount;

    setTotals({
      subtotal: Math.round(sub * 100) / 100,
      discountAmount: Math.round(finalDiscount * 100) / 100,
      taxableAmount: Math.round(totalTaxable * 100) / 100,
      taxAmount: Math.round(finalTax * 100) / 100,
      cgstAmount: Math.round(finalCgst * 100) / 100,
      sgstAmount: Math.round(finalSgst * 100) / 100,
      igstAmount: Math.round(finalIgst * 100) / 100,
      cessAmount: Math.round(cessAmount * 100) / 100,
      shippingCharge,
      otherCharge,
      cessRate,
      grandTotal: grand,
      roundingAdjustment: roundingAdjustment,
      paidAmount,
      balanceDue
    });
  }, [items, details.taxPercentage, details.discount, details.gstEnabled, details.placeOfSupply, details.shippingCharge, details.otherCharge, details.cessRate, details.paidAmount, client.state, company.state]);

  const updateCompany = useCallback((field, value) => {
    setCompany(prev => ({ ...prev, [field]: value }));
  }, []);

  const updateClient = useCallback((field, value) => {
    setClient(prev => ({ ...prev, [field]: value }));
  }, []);

  const updateDetails = useCallback((field, value) => {
    setDetails(prev => ({ ...prev, [field]: value }));
  }, []);

  const updateStyling = useCallback((field, value) => {
    setStyling(prev => ({ ...prev, [field]: value }));
  }, []);

  const updateLayout = useCallback((component, coords) => {
    setLayout(prev => ({ ...prev, [component]: coords }));
  }, []);

  const resetLayout = useCallback(() => {
    setLayout(DEFAULT_LAYOUT);
    setStyling(DEFAULT_STYLING);
  }, []);

  const saveDraft = useCallback(() => {
    const draft = {
      templateId,
      company,
      client,
      details,
      items,
      notes,
      terms,
      signature,
      styling,
      layout
    };
    localStorage.setItem('invoicex_draft', JSON.stringify(draft));
    
    // Also save to drafts list for dashboard
    const listDraft = {
      id: details.documentId ? `draft-${details.documentId}` : (details.number ? `draft-${details.number}` : `draft-${Date.now()}`),
      title: `${details.docType === 'invoice' ? 'Invoice' : 'Quotation'} ${details.number || 'Draft'} (${client.name || 'No Client'})`,
      type: details.docType,
      date: new Date().toISOString().split('T')[0],
      templateId,
      data: draft
    };
    addDraft(listDraft);
    
    return true;
  }, [templateId, company, client, details, items, notes, terms, signature, styling, layout, addDraft]);

  const loadDraft = useCallback((forcedTemplateId) => {
    const saved = localStorage.getItem('invoicex_draft');
    if (saved) {
      try {
        const draft = JSON.parse(saved);
        if (forcedTemplateId) {
          setTemplateId(forcedTemplateId);
        } else if (draft.templateId) {
          setTemplateId(draft.templateId);
        }
        if (draft.company) setCompany(draft.company);
        if (draft.client) setClient(draft.client);
        if (draft.details) setDetails(draft.details);
        if (draft.items) setItems(draft.items);
        if (draft.notes) setNotes(draft.notes);
        if (draft.terms) setTerms(draft.terms);
        if (draft.signature) setSignature(draft.signature);
        if (draft.styling) {
          const mergedStyling = { ...DEFAULT_STYLING, ...draft.styling };
          // Migrate legacy absolute watermark coords to center-based offsets
          if (mergedStyling.watermarkX === '150' && mergedStyling.watermarkY === '300') {
            mergedStyling.watermarkX = '0';
            mergedStyling.watermarkY = '0';
          }
          setStyling(mergedStyling);
        }
        if (draft.layout) setLayout(draft.layout);
        return true;
      } catch (e) {
        console.error('Error loading draft', e);
      }
    }
    return false;
  }, []);
  const fetchSubscriptionActive = useCallback(async () => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    try {
      const res = await fetch('/api/subscriptions/active', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSubscription(data);
      }
    } catch (err) {
      console.error('Error fetching active subscription:', err);
    }
  }, []);

  const checkAndLogDownload = useCallback(async (documentId, format, templateId) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return { success: false, error: 'Authentication required.' };
    try {
      const res = await fetch('/api/downloads/check-and-log', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ documentId, format, templateId })
      });
      const data = await res.json();
      if (res.ok) {
        await fetchSubscriptionActive(); // Refresh usage statistics
        return { success: true, count: data.count, limit: data.limit };
      } else {
        return { success: false, error: data.error || 'Limit reached or validation error.' };
      }
    } catch (err) {
      console.error('Check download logs context error:', err);
      return { success: false, error: 'Network error checking download limits.' };
    }
  }, [fetchSubscriptionActive]);

  const fetchSupportTickets = useCallback(async () => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    try {
      const res = await fetch('/api/support-tickets', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setTickets(data);
      }
    } catch (err) {
      console.error('Error loading tickets:', err);
    }
  }, []);

  const createSupportTicket = useCallback(async (subject, message) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return { success: false, error: 'Auth required.' };
    try {
      const res = await fetch('/api/support-tickets', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ subject, message })
      });
      const data = await res.json();
      if (res.ok) {
        await fetchSupportTickets(); // reload user tickets
        return { success: true };
      }
      return { success: false, error: data.error };
    } catch (err) {
      console.error('Create ticket error:', err);
      return { success: false, error: 'Connection error.' };
    }
  }, [fetchSupportTickets]);

  const fetchActiveAnnouncements = useCallback(async () => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return;
    try {
      const res = await fetch('/api/notifications/active', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setNotifications(data);
      }
    } catch (err) {
      console.error('Error loading active announcements:', err);
    }
  }, []);

  return (
    <DocumentContext.Provider
      value={{
        templateId,
        setTemplateId,
        company,
        setCompany,
        updateCompany,
        client,
        setClient,
        updateClient,
        details,
        setDetails,
        updateDetails,
        items,
        setItems,
        notes,
        setNotes,
        terms,
        setTerms,
        signature,
        setSignature,
        styling,
        setStyling,
        updateStyling,
        layout,
        setLayout,
        updateLayout,
        resetLayout,
        totals,
        saveDraft,
        loadDraft,
        user,
        setUser,
        documents,
        setDocuments,
        refreshDocuments,
        loginSecondStep,
        storageFull,
        setStorageFull,
        drafts,
        setDrafts,
        login,
        loginGoogle,
        register,
        logout,
        addDocument,
        deleteDocument,
        saveCurrentDocument,
        addDraft,
        deleteDraft,
        saveCompanyProfile,
        saveProfile,
        profile,
        setProfile,
        startNewDocument,
        subscription,
        setSubscription,
        templates,
        setTemplates,
        tickets,
        setTickets,
        notifications,
        setNotifications,
        fetchSubscriptionActive,
        checkAndLogDownload,
        fetchSupportTickets,
        createSupportTicket,
        fetchActiveAnnouncements,
        theme,
        toggleTheme
      }}
    >
      {children}
    </DocumentContext.Provider>
  );
}
