import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';

const DocumentContext = createContext();

export const useDocument = () => useContext(DocumentContext);

const DEFAULT_COMPANY = {
  logo: '',
  name: 'REXONEX PRIVATE LIMITED',
  address: '1st Floor 286 ECR Road Puducherry',
  phone: '9342646491',
  email: 'rexonexpvtltd@gmail.com',
  website: 'www.rexonex.com',
  gstNumber: '34AAPCR1582C1ZE',
  state: '34-Puducherry',
  bankDetails: 'UTKARSH SMALL FINANCE BANK\nAccount No. : 1649020000000876\nIFSC code : UTKS0001649'
};

const DEFAULT_CLIENT = {
  name: 'SWAMINATHAN. G',
  companyName: '',
  address: 'No. 1, PODHIGAI STREET, VAANOLI NAGAR, PUDUCHERRY 605010.',
  shippingAddress: 'No. 1, PODHIGAI STREET, VAANOLI NAGAR, PUDUCHERRY 605010.',
  phone: '9080690899',
  email: 'swaminathan.g@example.com',
  gstNumber: '34AAPCR1582C1ZE',
  state: '34-Puducherry'
};

const DEFAULT_DETAILS = {
  docType: 'invoice', // 'invoice' or 'quotation'
  number: 'INV- 056',
  date: new Date().toISOString().split('T')[0],
  dueDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  validityDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
  currency: '₹',
  taxPercentage: 18,
  discount: 0,
  placeOfSupply: '34-Puducherry',
  paymentTerms: 'net-30',
  gstEnabled: true,
  status: 'Draft',
  shippingCharge: 0,
  otherCharge: 0,
  cessRate: 0,
  paidAmount: 0
};

const DEFAULT_ITEMS = [
  {
    id: 1,
    name: 'Digital Marketing',
    description: '',
    hsnCode: '998361',
    quantity: 1,
    price: 20000,
    tax: 0,
    amount: 20000
  }
];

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
  watermarkText: 'REXONEX PRIVATE LIMITED',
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
  const [items, setItems] = useState(DEFAULT_ITEMS);
  const [notes, setNotes] = useState('Thanks for doing business with us!');
  const [terms, setTerms] = useState('1. GST @ 18% is applicable.\n2. Only 3 minimum corrections are applicable. Any additional revisions beyond the agreed scope may be charged separately.\n3. Final files will be delivered upon completion and payment clearance.\n4. Quotation validity: 15 days from the date of issue.');
  const [signature, setSignature] = useState('B.M.Vaniyar');
  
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

  // Sync docType in details automatically when templateId changes
  useEffect(() => {
    if (!templateId) return;
    const isQuotationTemplate = [
      'prof-quote',
      'business-proposal',
      'service-quote',
      'gst-quotation'
    ].includes(templateId);

    setDetails(prev => {
      const targetType = isQuotationTemplate ? 'quotation' : 'invoice';
      if (prev.docType !== targetType) {
        return {
          ...prev,
          docType: targetType
        };
      }
      return prev;
    });
  }, [templateId]);

  // Fetch user data from backend MySQL database
  const fetchUserData = useCallback(async (token) => {
    if (!token) return;
    try {
      // 1. Fetch default company profile
      const profileRes = await fetch('/api/profile', {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (profileRes.ok) {
        const profileData = await profileRes.json();
        if (profileData && (profileData.name || profileData.gstNumber || profileData.email)) {
          setCompany({
            logo: profileData.logo || '',
            name: profileData.name || '',
            address: profileData.address || '',
            phone: profileData.phone || '',
            email: profileData.email || '',
            website: profileData.website || '',
            gstNumber: profileData.gstNumber || '',
            state: profileData.state || '',
            bankDetails: profileData.bankDetails || ''
          });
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

  // Save Company Profile to MySQL
  const saveCompanyProfile = useCallback(async () => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return false;
    try {
      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(company)
      });
      return res.ok;
    } catch (err) {
      console.error('Error saving company profile to MySQL:', err);
    }
    return false;
  }, [company]);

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
        throw new Error('Google Sign In failed');
      }
      const data = await res.json();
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

  const logout = useCallback(async () => {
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
    localStorage.removeItem('invoicex_user');
    localStorage.removeItem('invoicex_token');
    localStorage.removeItem('invoicex_drafts');
    localStorage.removeItem('invoicex_documents');
    localStorage.removeItem('invoicex_draft');
  }, []);

  const addDocument = useCallback(async (doc) => {
    const token = localStorage.getItem('invoicex_token');
    if (token) {
      try {
        await fetch('/api/documents', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(doc)
        });
      } catch (err) {
        console.error('Error saving document to database:', err);
      }
    }
    
    const docMetadata = {
      id: doc.id,
      title: `${doc.details.docType.charAt(0).toUpperCase() + doc.details.docType.slice(1)} ${doc.details.number} (${doc.client.name})`,
      type: doc.details.docType,
      number: doc.details.number,
      clientName: doc.client.name,
      amount: totals.grandTotal,
      date: doc.details.date || new Date().toISOString().split('T')[0],
      due_date: doc.details.dueDate || null,
      validity_date: doc.details.validityDate || null,
      status: doc.details.status || (doc.details.docType === 'invoice' ? 'Issued' : 'Sent'),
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
      const newDocs = [docMetadata, ...prevDocs.filter(d => d.id !== doc.id)].slice(0, 25);
      return newDocs;
    });
  }, [totals]);

  const addDraft = useCallback(async (draft) => {
    const token = localStorage.getItem('invoicex_token');
    if (token) {
      try {
        await fetch('/api/drafts', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          body: JSON.stringify(draft)
        });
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
      id: details.number ? `draft-${details.number}` : `draft-${Date.now()}`,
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

  const upgradeSubscription = useCallback(async (planId, couponCode) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return { success: false, error: 'Authorization required.' };
    try {
      const res = await fetch('/api/subscriptions/upgrade', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ planId, couponCode })
      });
      const data = await res.json();
      if (res.ok) {
        await fetchSubscriptionActive(); // Refresh status
        return { success: true, message: data.message };
      } else {
        return { success: false, error: data.error || 'Failed to upgrade plan.' };
      }
    } catch (err) {
      console.error('Upgrade subscription context error:', err);
      return { success: false, error: 'Connection failed.' };
    }
  }, [fetchSubscriptionActive]);

  const checkAndLogDownload = useCallback(async (documentId, format) => {
    const token = localStorage.getItem('invoicex_token');
    if (!token) return { success: false, error: 'Authentication required.' };
    try {
      const res = await fetch('/api/downloads/check-and-log', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ documentId, format })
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
        drafts,
        setDrafts,
        login,
        loginGoogle,
        register,
        logout,
        addDocument,
        addDraft,
        deleteDraft,
        saveCompanyProfile,
        subscription,
        setSubscription,
        templates,
        setTemplates,
        tickets,
        setTickets,
        notifications,
        setNotifications,
        fetchSubscriptionActive,
        upgradeSubscription,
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
