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
  phone: '9080690899',
  email: 'swaminathan.g@example.com',
  gstNumber: '34AAPCR1582C1ZE',
  state: '34-Puducherry'
};

const DEFAULT_DETAILS = {
  docType: 'invoice', // 'invoice' or 'quotation'
  number: 'INV- 056',
  date: '2026-05-25',
  dueDate: '2026-06-25',
  currency: '₹',
  taxPercentage: 18,
  discount: 0,
  placeOfSupply: '34-Puducherry'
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
  
  // Customization States
  const [styling, setStyling] = useState(DEFAULT_STYLING);
  const [layout, setLayout] = useState(DEFAULT_LAYOUT);

  // Auth State
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('invoicex_user');
    return saved ? JSON.parse(saved) : null;
  });

  // Recent generated documents and drafts lists
  const [documents, setDocuments] = useState([]);
  const [drafts, setDrafts] = useState([]);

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

  // Synchronize database states on mount or user changes
  useEffect(() => {
    const token = localStorage.getItem('invoicex_token');
    if (token && user) {
      fetchUserData(token);
    } else if (!user) {
      // Clear data if not logged in
      setDocuments([]);
      setDrafts([]);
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
    setDocuments(prevDocs => {
      const newDocs = [doc, ...prevDocs.filter(d => d.id !== doc.id)].slice(0, 25);
      return newDocs;
    });
  }, []);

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
  const [totals, setTotals] = useState({
    subtotal: 0,
    taxAmount: 0,
    discountAmount: 0,
    grandTotal: 0
  });

  useEffect(() => {
    // Recalculate invoice totals whenever items, tax percentage or discount changes
    let sub = 0;
    items.forEach(item => {
      sub += item.quantity * item.price;
    });

    const taxRate = Number(details.taxPercentage) / 100;
    const discRate = Number(details.discount) / 100;

    const discountAmt = sub * discRate;
    const taxableValue = sub - discountAmt;
    const taxAmt = taxableValue * taxRate;
    const grand = taxableValue + taxAmt;

    setTotals({
      subtotal: Math.round(sub),
      taxAmount: Math.round(taxAmt),
      discountAmount: Math.round(discountAmt),
      grandTotal: Math.round(grand)
    });
  }, [items, details.taxPercentage, details.discount]);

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
        saveCompanyProfile
      }}
    >
      {children}
    </DocumentContext.Provider>
  );
}
