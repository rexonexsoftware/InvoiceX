import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useDocument } from '../context/DocumentContext';
import { downloadAsPDF, downloadAsImage, downloadAsDocx } from '../utils/exportUtils';
import CanvasElementWrapper from '../components/CanvasElementWrapper';
import Navbar from '../components/Navbar';
import Footer from '../components/Footer';
import { renderTemplate } from '../utils/templateParser';
import {
  ArrowLeft,
  RotateCcw,
  Check,
  Type,
  Palette,
  Grid,
  Sliders,
  Maximize2,
  Minimize2,
  Trash2,
  Copy,
  Lock,
  Unlock,
  Save,
  Download,
  QrCode,
  LayoutTemplate,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Layers,
  Image as ImageIcon,
  Minus,
  Maximize,
  Undo2,
  Redo2,
  Plus
} from 'lucide-react';

const fontOptions = [
  { name: 'Inter', value: 'font-sans' },
  { name: 'Poppins', value: 'font-poppins' },
  { name: 'Roboto', value: 'font-roboto' },
  { name: 'Open Sans', value: 'font-opensans' }
];

const PRESET_COLORS = [
  '#007BFF', // Classic Blue
  '#10B981', // Emerald Mint
  '#F59E0B', // Sunset Amber
  '#7C3AED', // Royal Purple
  '#EF4444', // Crimson Red
  '#EC4899', // Hot Pink
  '#06B6D4', // Cool Cyan
  '#1F2937', // Sleek Slate
  '#6B7280', // Medium Grey
  '#8B5CF6', // Lavender
];

export default function CustomizePage() {
  const navigate = useNavigate();
  const { documentId } = useParams();
  const {
    user,
    templateId,
    setTemplateId,
    company,
    setCompany,
    client,
    setClient,
    details,
    setDetails,
    items,
    setItems,
    notes,
    setNotes,
    terms,
    setTerms,
    signature,
    setSignature,
    totals,
    styling,
    setStyling,
    saveDraft,
    loadDraft,
    subscription,
    templates
  } = useDocument();

  useEffect(() => {
    if (!user) {
      navigate('/login');
    }
  }, [user, navigate]);

  useEffect(() => {
    const checkCustomizationFlag = async () => {
      try {
        const token = localStorage.getItem('invoicex_token');
        if (!token) return;
        const res = await fetch('/api/feature-flags', {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        if (res.ok) {
          const flags = await res.json();
          const customizationFlag = flags.find(f => f.flag_key === 'template_customization');
          if (customizationFlag && customizationFlag.is_enabled !== 1) {
            alert('Customization is currently disabled by administrator.');
            navigate('/dashboard');
          }
        }
      } catch (err) {
        console.error('Error fetching feature flags:', err);
      }
    };
    checkCustomizationFlag();
  }, [navigate]);

  useEffect(() => {
    if (templates && templates.length > 0 && templateId) {
      const activeTemplate = templates.find(t => t.id === templateId);
      if (activeTemplate && activeTemplate.is_premium === 1) {
        const hasPremiumAccess = subscription?.plan?.premium_templates === 1;
        if (!hasPremiumAccess) {
          alert('This is a Premium template. Please upgrade your subscription to access it.');
          navigate('/templates');
        }
      }
    }
  }, [templates, templateId, subscription, navigate]);

  // A4 dimensions at 1x scale: 800px width x 1130px height
  const [pageSize, setPageSize] = useState('A4'); // 'A4', 'Letter'
  const [orientation, setOrientation] = useState('Portrait'); // 'Portrait', 'Landscape'
  const [pageBgColor, setPageBgColor] = useState('#ffffff');
  const [zoom, setZoom] = useState(() => {
    return window.innerWidth < 768 ? 0.42 : 0.68;
  });
  
  // Mobile active sidebar tab under lg screens
  const [mobileTab, setMobileTab] = useState('canvas'); // 'sidebar', 'canvas', 'properties'

  // Element states
  const [elements, setElements] = useState([]);
  const [selectedElementId, setSelectedElementId] = useState(null);
  const [customTemplate, setCustomTemplate] = useState(null);
  const [templateAccentColor, setTemplateAccentColor] = useState('#10b981');
  const [templateTextColor, setTemplateTextColor] = useState('#e2e8f0');
  
  // Undo/Redo states
  const [history, setHistory] = useState([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  
  // Accordions status
  const [leftSidebarTab, setLeftSidebarTab] = useState('elements'); // 'elements', 'additions', 'page'
  const [rightSidebarTab, setRightSidebarTab] = useState('general'); // 'general', 'typography', 'spacing', 'colors', 'borders'
  
  // Drag move/resize/rotate tracking
  const [dragState, setDragState] = useState(null); // { type: 'move'|'resize'|'rotate', elementId, ... }
  const canvasRef = useRef(null);
  const [showHelp, setShowHelp] = useState(true);

  // Reusable Color Input with preset chips
  const renderColorInput = (label, currentValue, onChange) => {
    return (
      <div className="space-y-1.5 mt-2">
        <label className="block text-[9px] text-slate-500 uppercase font-bold">{label}</label>
        <div className="flex gap-2 items-center">
          <input
            type="color"
            value={currentValue || '#000000'}
            onChange={(e) => onChange(e.target.value)}
            className="w-8 h-8 border border-slate-200 rounded-xl cursor-pointer p-0"
          />
          <input
            type="text"
            value={currentValue || ''}
            onChange={(e) => onChange(e.target.value)}
            className="flex-1 text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-500 font-mono font-semibold"
          />
        </div>
        <div className="flex flex-wrap gap-1 mt-1.5">
          {PRESET_COLORS.map(c => (
            <button
              key={c}
              type="button"
              onClick={() => onChange(c)}
              className="w-4.5 h-4.5 rounded-full border border-slate-300 hover:scale-110 active:scale-95 transition-all cursor-pointer"
              style={{ backgroundColor: c }}
              title={c}
            />
          ))}
        </div>
      </div>
    );
  };

  // Drag and drop sidebar additions
  const handleDragStartSidebar = (e, type) => {
    e.dataTransfer.setData('text/plain', type);
  };

  const handleDropOnCanvas = (e) => {
    e.preventDefault();
    const type = e.dataTransfer.getData('text/plain');
    if (!type) return;

    const rect = canvasRef.current.getBoundingClientRect();
    // Calculate client relative offset, divide by zoom scale
    const dropX = Math.round((e.clientX - rect.left) / zoom);
    const dropY = Math.round((e.clientY - rect.top) / zoom);

    // Default dimensions
    const elementWidths = { text: 250, divider: 600, image: 160, qrcode: 100, watermark: 500, shape: 120 };
    const elementHeights = { text: 50, divider: 8, image: 120, qrcode: 100, watermark: 150, shape: 120 };

    const w = elementWidths[type] || 200;
    const h = elementHeights[type] || 80;

    // Adjust drop x, y to center the element on the cursor
    const x = Math.max(0, Math.min(canvasWidth - w, dropX - w / 2));
    const y = Math.max(0, Math.min(canvasHeight - h, dropY - h / 2));

    let newEl = {
      id: `element-${Date.now()}`,
      type: type,
      name: `Custom ${type.charAt(0).toUpperCase() + type.slice(1)}`,
      x,
      y,
      width: w,
      height: h,
      rotation: type === 'watermark' ? -30 : 0,
      locked: false,
      zIndex: 15,
      styling: {
        fontFamily: 'font-sans',
        fontSize: type === 'watermark' ? 64 : 14,
        fontWeight: type === 'text' ? 'font-bold' : 'font-normal',
        fontStyle: 'not-italic',
        textAlign: 'text-left',
        textColor: type === 'watermark' ? '#007BFF' : '#111827',
        opacity: type === 'shape' ? 0.8 : 1
      }
    };

    if (type === 'divider') {
      newEl.styling = {
        borderColor: '#9CA3AF',
        borderStyle: 'solid'
      };
    } else if (type === 'qrcode') {
      newEl.content = 'https://invoicex.app';
      newEl.styling = {
        bgColor: '#ffffff',
        borderColor: '#111827'
      };
    } else if (type === 'watermark') {
      newEl.styling = {
        watermarkText: company.name || 'ORIGINAL',
        watermarkOpacity: 0.08,
        watermarkSize: 64,
        textColor: '#007BFF'
      };
    } else if (type === 'shape') {
      newEl.styling = {
        bgColor: '#3b82f6',
        borderRadius: 8,
        borderColor: '#1d4ed8',
        borderStyle: 'solid',
        opacity: 0.8
      };
    } else if (type === 'image') {
      newEl.content = '';
      newEl.styling = {
        borderRadius: 8,
        opacity: 1
      };
    } else if (type === 'text') {
      newEl.content = 'Custom Text Box';
    }

    const newElements = [...elements, newEl];
    setElements(newElements);
    setSelectedElementId(newEl.id);
    pushHistory(newElements);
  };

  // Line items updates
  const handleUpdateItem = (itemId, field, val) => {
    setItems(prev => prev.map(item => {
      if (item.id === itemId) {
        const updated = { ...item, [field]: val };
        if (field === 'quantity' || field === 'price') {
          updated.amount = Math.round(Number(updated.quantity || 0) * Number(updated.price || 0));
        }
        return updated;
      }
      return item;
    }));
  };

  const handleAddItem = () => {
    const newItem = {
      id: Date.now(),
      name: 'New Line Item',
      quantity: 1,
      price: 0,
      amount: 0
    };
    setItems(prev => [...prev, newItem]);
  };

  const handleDeleteItem = (itemId) => {
    if (items.length <= 1) {
      alert('Must have at least one line item.');
      return;
    }
    setItems(prev => prev.filter(item => item.id !== itemId));
  };

  // Snapping guides display states
  const [snapLines, setSnapLines] = useState([]); // Array of { orientation: 'h'|'v', pos }
  
  // Notification banner
  const [saveSuccess, setSaveSuccess] = useState(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState(false);
  
  // Inline editing and visual tips
  const [editingTextId, setEditingTextId] = useState(null);
  const [showTips, setShowTips] = useState(true);

  // Return canvas dimensions based on size & orientation
  const getCanvasDimensions = () => {
    const isPortrait = orientation === 'Portrait';
    if (pageSize === 'Letter') {
      return {
        width: isPortrait ? 816 : 1056,
        height: isPortrait ? 1056 : 816
      };
    }
    return {
      width: isPortrait ? 800 : 1130,
      height: isPortrait ? 1130 : 800
    };
  };

  const { width: canvasWidth, height: canvasHeight } = getCanvasDimensions();

  // Helper to push history states for Undo/Redo
  const pushHistory = useCallback((newElements) => {
    const nextHistory = history.slice(0, historyIndex + 1);
    setHistory([...nextHistory, newElements]);
    setHistoryIndex(nextHistory.length);
  }, [history, historyIndex]);

  const handleUndo = () => {
    if (historyIndex > 0) {
      setHistoryIndex(prev => prev - 1);
      setElements(history[historyIndex - 1]);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      setHistoryIndex(prev => prev + 1);
      setElements(history[historyIndex + 1]);
    }
  };

  // Helper to format currency values
  const formatCurrency = (val) => {
    return `${details.currency} ${Number(val).toLocaleString()}`;
  };

  // Pre-populate elements list from active document state
  const initializeDefaultElements = useCallback(() => {
    const defaults = [
      {
        id: 'element-logo',
        type: 'logo',
        name: 'Company Logo',
        x: 50,
        y: 45,
        width: 130,
        height: 60,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: { borderRadius: 8, opacity: 1 }
      },
      {
        id: 'element-label',
        type: 'invoice_label',
        name: 'Document Label',
        x: 480,
        y: 45,
        width: 270,
        height: 40,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 22,
          fontWeight: 'font-extrabold',
          fontStyle: 'not-italic',
          textAlign: 'text-right',
          textColor: '#007BFF',
          letterSpacing: 0,
          lineHeight: 1.2
        }
      },
      {
        id: 'element-info',
        type: 'invoice_info',
        name: 'Document Details Info',
        x: 480,
        y: 100,
        width: 270,
        height: 100,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 12,
          textColor: '#4B5563',
          lineHeight: 1.5
        }
      },
      {
        id: 'element-company',
        type: 'company_details',
        name: 'Billed From Details',
        x: 50,
        y: 230,
        width: 320,
        height: 155,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 12,
          textColor: '#374151',
          themeColor: '#007BFF'
        }
      },
      {
        id: 'element-client',
        type: 'client_details',
        name: 'Billed To Details',
        x: 430,
        y: 230,
        width: 320,
        height: 155,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 12,
          textColor: '#374151',
          themeColor: '#007BFF'
        }
      },
      {
        id: 'element-table',
        type: 'items_table',
        name: 'Items Grid Table',
        x: 50,
        y: 410,
        width: 700,
        height: 200,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 11,
          headerBgColor: '#007BFF',
          headerTextColor: '#FFFFFF',
          borderColor: '#E5E7EB',
          borderStyle: 'solid',
          borderRadius: 8,
          rowSpacing: 10,
          cellSpacing: 4,
          alternateRowColor: '#F9FAFB'
        }
      },
      {
        id: 'element-bank',
        type: 'bank_details',
        name: 'Bank Accounts Details',
        x: 50,
        y: 630,
        width: 350,
        height: 100,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 11,
          textColor: '#4B5563',
          themeColor: '#007BFF'
        }
      },
      {
        id: 'element-totals',
        type: 'totals_summary',
        name: 'Totals calculations summary',
        x: 450,
        y: 630,
        width: 300,
        height: 140,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 12,
          textColor: '#111827',
          themeColor: '#007BFF'
        }
      },
      {
        id: 'element-notes',
        type: 'notes',
        name: 'Invoice Notes block',
        x: 50,
        y: 755,
        width: 350,
        height: 60,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 11,
          textColor: '#6B7280'
        }
      },
      {
        id: 'element-terms',
        type: 'terms',
        name: 'Terms & Conditions block',
        x: 50,
        y: 840,
        width: 400,
        height: 100,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 9,
          textColor: '#9CA3AF'
        }
      },
      {
        id: 'element-signature',
        type: 'signature',
        name: 'Authorized Signatory block',
        x: 500,
        y: 840,
        width: 250,
        height: 100,
        rotation: 0,
        locked: false,
        zIndex: 10,
        styling: {
          fontFamily: 'font-sans',
          fontSize: 11,
          textColor: '#111827'
        }
      }
    ];

    setElements(defaults);
    setHistory([defaults]);
    setHistoryIndex(0);
  }, []);

  // Fetch custom template files if current templateId is dynamic
  useEffect(() => {
    const builtInTemplates = [
      'modern-blue', 'corporate', 'elegant', 'minimal', 'gst-invoice', 'premium-invoice',
      'cyberpunk-dark', 'swiss-modern', 'luxury-gold', 'split-sidebar', 'glassmorphism', 'retro-kraft',
      'prof-quote', 'business-proposal', 'service-quote', 'gst-quotation'
    ];
    if (templateId && !builtInTemplates.includes(templateId)) {
      fetch(`/api/templates/${templateId}/version/1.0.0`)
        .then(res => {
          if (res.ok) return res.json();
          throw new Error('Failed to load custom template files');
        })
        .then(data => {
          setCustomTemplate(data);
        })
        .catch(err => {
          console.error(err);
        });
    } else {
      setCustomTemplate(null);
    }
  }, [templateId, templates]);

  // Set default override colors based on custom template design structure
  useEffect(() => {
    if (customTemplate) {
      setLeftSidebarTab('content');
      if (customTemplate.html.includes('glow-invoice-wrapper') || customTemplate.css.includes('glow-invoice-wrapper')) {
        setTemplateAccentColor('#10b981');
        setTemplateTextColor('#e2e8f0');
        setPageBgColor('#0b0f19');
      } else {
        setTemplateAccentColor('#4f46e5');
        setTemplateTextColor('#1e293b');
        setPageBgColor('#ffffff');
      }
    }
  }, [customTemplate]);

  // Sync / load document data on mount
  useEffect(() => {
    loadDraft();
  }, [loadDraft]);

  // Once details are loaded, check if custom canvasElements exist in draft
  useEffect(() => {
    const saved = localStorage.getItem('invoicex_draft');
    if (saved) {
      try {
        const draft = JSON.parse(saved);
        if (draft.canvasElements && draft.canvasElements.length > 0) {
          // Auto-migrate company Y coordinate to align side-by-side with client details
          const companyEl = draft.canvasElements.find(el => el.id === 'element-company');
          const clientEl = draft.canvasElements.find(el => el.id === 'element-client');
          if (companyEl && companyEl.y === 135 && clientEl && clientEl.y === 230) {
            companyEl.y = 230;
          }
          setElements(draft.canvasElements);
          setHistory([draft.canvasElements]);
          setHistoryIndex(0);
          if (draft.pageSize) setPageSize(draft.pageSize);
          if (draft.orientation) setOrientation(draft.orientation);
          if (draft.pageBgColor) setPageBgColor(draft.pageBgColor);
          return;
        }
      } catch (e) {
        console.error(e);
      }
    }
    // Fallback to defaults
    initializeDefaultElements();
  }, [initializeDefaultElements]);

  // Find active selected element object
  const selectedElement = elements.find(el => el.id === selectedElementId);

  // Update selected element property
  const updateSelectedProperty = (property, value, stylingNested = false) => {
    if (!selectedElementId) return;
    
    const updated = elements.map(el => {
      if (el.id === selectedElementId) {
        if (stylingNested) {
          return {
            ...el,
            styling: {
              ...el.styling,
              [property]: value
            }
          };
        } else {
          return {
            ...el,
            [property]: value
          };
        }
      }
      return el;
    });

    setElements(updated);
    pushHistory(updated);
  };

  // Duplicate selected element
  const handleDuplicateElement = (elementId) => {
    const target = elements.find(el => el.id === elementId);
    if (!target) return;

    const copy = {
      ...target,
      id: `element-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      x: target.x + 25,
      y: target.y + 25,
      name: `${target.name} (Copy)`,
      locked: false
    };

    const newElements = [...elements, copy];
    setElements(newElements);
    setSelectedElementId(copy.id);
    pushHistory(newElements);
  };

  // Delete selected element
  const handleDeleteElement = (elementId) => {
    const newElements = elements.filter(el => el.id !== elementId);
    setElements(newElements);
    if (selectedElementId === elementId) {
      setSelectedElementId(null);
    }
    pushHistory(newElements);
  };

  // Keyboard listener for moving and deleting selected elements
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!selectedElementId) return;

      // Ignore if user is currently typing in an input or editable field
      const activeTagName = document.activeElement?.tagName;
      if (activeTagName === 'INPUT' || activeTagName === 'TEXTAREA' || document.activeElement?.isContentEditable) {
        return;
      }

      const target = elements.find(el => el.id === selectedElementId);
      if (!target || target.locked) return;

      const stepSize = e.shiftKey ? 10 : 1;

      if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateSelectedProperty('y', target.y - stepSize);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateSelectedProperty('y', target.y + stepSize);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateSelectedProperty('x', target.x - stepSize);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateSelectedProperty('x', target.x + stepSize);
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteElement(selectedElementId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedElementId, elements, updateSelectedProperty]);

  // Toggle lock state
  const handleToggleLock = (elementId) => {
    const updated = elements.map(el => {
      if (el.id === elementId) {
        return { ...el, locked: !el.locked };
      }
      return el;
    });
    setElements(updated);
    pushHistory(updated);
  };

  // Change element order (zIndex)
  const handleOrderChange = (elementId, direction) => {
    const updated = elements.map(el => {
      if (el.id === elementId) {
        const currentZ = el.zIndex || 10;
        return {
          ...el,
          zIndex: direction === 'up' ? currentZ + 1 : Math.max(1, currentZ - 1)
        };
      }
      return el;
    });
    setElements(updated);
    pushHistory(updated);
  };

  // Drag and Drop (Add new element via drop or click)
  const handleAddElement = (type) => {
    let newEl = {
      id: `element-${Date.now()}`,
      type: type,
      name: `Custom ${type.charAt(0).toUpperCase() + type.slice(1)}`,
      x: Math.round(canvasWidth / 2 - 100),
      y: Math.round(canvasHeight / 2 - 40),
      width: 200,
      height: 80,
      rotation: 0,
      locked: false,
      zIndex: 15,
      styling: {
        fontFamily: 'font-sans',
        fontSize: 14,
        fontWeight: 'font-normal',
        fontStyle: 'not-italic',
        textAlign: 'text-left',
        textColor: '#111827',
        opacity: 1
      }
    };

    // Style adjustments for specific types
    if (type === 'divider') {
      newEl.width = 600;
      newEl.height = 8;
      newEl.styling = {
        borderColor: '#9CA3AF',
        borderStyle: 'solid'
      };
    } else if (type === 'qrcode') {
      newEl.width = 100;
      newEl.height = 100;
      newEl.styling = {
        bgColor: '#ffffff',
        borderColor: '#111827'
      };
    } else if (type === 'watermark') {
      newEl.width = 500;
      newEl.height = 150;
      newEl.x = Math.round(canvasWidth / 2 - 250);
      newEl.y = 400;
      newEl.rotation = -30;
      newEl.styling = {
        watermarkText: company.name || 'ORIGINAL',
        watermarkOpacity: 0.08,
        watermarkSize: 64,
        textColor: '#007BFF'
      };
    } else if (type === 'shape') {
      newEl.width = 120;
      newEl.height = 120;
      newEl.styling = {
        bgColor: '#3b82f6',
        borderRadius: 8,
        borderColor: '#1d4ed8',
        borderStyle: 'solid',
        opacity: 0.8
      };
    } else if (type === 'image') {
      newEl.width = 160;
      newEl.height = 120;
      newEl.content = ''; // Uploaded custom image URL
      newEl.styling = {
        borderRadius: 8,
        opacity: 1
      };
    } else if (type === 'text') {
      newEl.width = 250;
      newEl.height = 50;
      newEl.content = 'Custom Text Box';
      newEl.styling = {
        fontFamily: 'font-sans',
        fontSize: 16,
        fontWeight: 'font-bold',
        textColor: '#111827',
        textAlign: 'text-left'
      };
    }

    const newElements = [...elements, newEl];
    setElements(newElements);
    setSelectedElementId(newEl.id);
    pushHistory(newElements);
  };

  const colorThemes = [
    {
      name: 'Ocean Blue',
      primary: '#007BFF',
      alternate: '#f8fafc',
      bg: '#ffffff'
    },
    {
      name: 'Emerald Mint',
      primary: '#10B981',
      alternate: '#ecfdf5',
      bg: '#ffffff'
    },
    {
      name: 'Sunset Amber',
      primary: '#f59e0b',
      alternate: '#fef3c7',
      bg: '#ffffff'
    },
    {
      name: 'Sleek Dark',
      primary: '#1f2937',
      alternate: '#f3f4f6',
      bg: '#ffffff'
    },
    {
      name: 'Royal Purple',
      primary: '#7c3aed',
      alternate: '#f5f3ff',
      bg: '#ffffff'
    }
  ];

  const applyPresetTheme = (theme) => {
    const updated = elements.map(el => {
      if (el.styling) {
        const newStyling = { ...el.styling };
        if ('themeColor' in newStyling) {
          newStyling.themeColor = theme.primary;
        }
        if (el.id === 'element-label') {
          newStyling.textColor = theme.primary;
        }
        if ('headerBgColor' in newStyling) {
          newStyling.headerBgColor = theme.primary;
        }
        if ('alternateRowColor' in newStyling) {
          newStyling.alternateRowColor = theme.alternate;
        }
        return { ...el, styling: newStyling };
      }
      return el;
    });
    setElements(updated);
    pushHistory(updated);
  };

  // Snap alignment helpers
  const getSnapLines = (elementId, x, y, width, height) => {
    const lines = [];
    const threshold = 6;
    const targets = elements.filter(el => el.id !== elementId);

    // Margins
    const canvasMarginLeft = 50;
    const canvasMarginRight = canvasWidth - 50;
    const canvasCenterV = canvasWidth / 2;

    const left = x;
    const right = x + width;
    const centerX = x + width / 2;

    const top = y;
    const bottom = y + height;
    const centerY = y + height / 2;

    let snappedX = x;
    let snappedY = y;

    // Check vertical snaps (align X axis)
    // Snap to Canvas Center
    if (Math.abs(centerX - canvasCenterV) < threshold) {
      snappedX = canvasCenterV - width / 2;
      lines.push({ orientation: 'v', pos: canvasCenterV });
    }
    // Snap to Canvas margins
    if (Math.abs(left - canvasMarginLeft) < threshold) {
      snappedX = canvasMarginLeft;
      lines.push({ orientation: 'v', pos: canvasMarginLeft });
    }
    if (Math.abs(right - canvasMarginRight) < threshold) {
      snappedX = canvasMarginRight - width;
      lines.push({ orientation: 'v', pos: canvasMarginRight });
    }

    // Align with other elements
    targets.forEach(t => {
      const tL = t.x;
      const tR = t.x + t.width;
      const tCX = t.x + t.width / 2;

      const tT = t.y;
      const tB = t.y + t.height;
      const tCY = t.y + t.height / 2;

      // Align Left edges
      if (Math.abs(left - tL) < threshold) {
        snappedX = tL;
        lines.push({ orientation: 'v', pos: tL });
      }
      // Align Right edges
      if (Math.abs(right - tR) < threshold) {
        snappedX = tR - width;
        lines.push({ orientation: 'v', pos: tR });
      }
      // Align Centers
      if (Math.abs(centerX - tCX) < threshold) {
        snappedX = tCX - width / 2;
        lines.push({ orientation: 'v', pos: tCX });
      }

      // Horizontal aligns (Y axis)
      if (Math.abs(top - tT) < threshold) {
        snappedY = tT;
        lines.push({ orientation: 'h', pos: tT });
      }
      if (Math.abs(bottom - tB) < threshold) {
        snappedY = tB - height;
        lines.push({ orientation: 'h', pos: tB });
      }
      if (Math.abs(centerY - tCY) < threshold) {
        snappedY = tCY - height / 2;
        lines.push({ orientation: 'h', pos: tCY });
      }
    });

    return { snappedX, snappedY, lines };
  };

  // Pointer Interaction Logic (Move, Scale, Rotate)
  const handleDragStart = (e, elementId) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const target = elements.find(el => el.id === elementId);
    if (!target || target.locked) return;

    const startElemX = target.x;
    const startElemY = target.y;

    const handlePointerMove = (moveEvt) => {
      const deltaX = (moveEvt.clientX - startX) / zoom;
      const deltaY = (moveEvt.clientY - startY) / zoom;

      let newX = Math.round(startElemX + deltaX);
      let newY = Math.round(startElemY + deltaY);

      // Snapping
      const snap = getSnapLines(elementId, newX, newY, target.width, target.height);
      newX = snap.snappedX;
      newY = snap.snappedY;
      setSnapLines(snap.lines);

      setElements(prev =>
        prev.map(el => (el.id === elementId ? { ...el, x: newX, y: newY } : el))
      );
    };

    const handlePointerUp = () => {
      setSnapLines([]);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      // Save current elements to history
      setElements(prev => {
        pushHistory(prev);
        return prev;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleResizeStart = (e, elementId, handle) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const target = elements.find(el => el.id === elementId);
    if (!target || target.locked) return;

    const startXCoord = target.x;
    const startYCoord = target.y;
    const startWidth = target.width;
    const startHeight = target.height;

    const handlePointerMove = (moveEvt) => {
      const deltaX = (moveEvt.clientX - startX) / zoom;
      const deltaY = (moveEvt.clientY - startY) / zoom;

      let newWidth = startWidth;
      let newHeight = startHeight;
      let newXCoord = startXCoord;
      let newYCoord = startYCoord;

      if (handle.includes('e')) {
        newWidth = Math.max(30, startWidth + deltaX);
      }
      if (handle.includes('w')) {
        const potentialWidth = startWidth - deltaX;
        if (potentialWidth > 30) {
          newWidth = potentialWidth;
          newXCoord = startXCoord + deltaX;
        }
      }
      if (handle.includes('s')) {
        newHeight = Math.max(20, startHeight + deltaY);
      }
      if (handle.includes('n')) {
        const potentialHeight = startHeight - deltaY;
        if (potentialHeight > 20) {
          newHeight = potentialHeight;
          newYCoord = startYCoord + deltaY;
        }
      }

      setElements(prev =>
        prev.map(el =>
          el.id === elementId
            ? {
                ...el,
                x: Math.round(newXCoord),
                y: Math.round(newYCoord),
                width: Math.round(newWidth),
                height: Math.round(newHeight)
              }
            : el
        )
      );
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      setElements(prev => {
        pushHistory(prev);
        return prev;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  const handleRotateStart = (e, elementId) => {
    e.preventDefault();
    const target = elements.find(el => el.id === elementId);
    if (!target || target.locked) return;

    const rect = document.getElementById(elementId).getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;

    const handlePointerMove = (moveEvt) => {
      const angleRad = Math.atan2(moveEvt.clientY - centerY, moveEvt.clientX - centerX);
      let angleDeg = angleRad * (180 / Math.PI) - 90; // offset rotate handle lever pointing bottom
      
      // Limit to 360 values
      angleDeg = Math.round(angleDeg % 360);
      
      setElements(prev =>
        prev.map(el => (el.id === elementId ? { ...el, rotation: angleDeg } : el))
      );
    };

    const handlePointerUp = () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      setElements(prev => {
        pushHistory(prev);
        return prev;
      });
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  // Image upload within Element Wrapper
  const handleUploadImageContent = (e) => {
    const file = e.target.files[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        updateSelectedProperty('content', reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  // Custom styling text / font families mappings helper
  const getElementFontClass = (el) => {
    const font = el.styling?.fontFamily;
    if (font === 'font-poppins') return 'font-poppins';
    if (font === 'font-roboto') return 'font-roboto';
    if (font === 'font-opensans') return 'font-opensans';
    return 'font-sans';
  };

  // Zoom controls
  const handleZoomIn = () => setZoom(prev => Math.min(1.5, prev + 0.08));
  const handleZoomOut = () => setZoom(prev => Math.max(0.4, prev - 0.08));
  const handleFitScreen = () => setZoom(0.68);

  // Save Draft (saves details, metadata, and canvasElements coordinates)
  const handleSaveEditorDraft = () => {
    // Sync active elements properties back into DocumentContext if needed (to keep logic aligned)
    // Also save elements coordinates arrays in local storage draft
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
      canvasElements: elements,
      pageSize,
      orientation,
      pageBgColor
    };
    
    localStorage.setItem('invoicex_draft', JSON.stringify(draft));
    
    // Save to list
    const listDraft = {
      id: details.number ? `draft-${details.number}` : `draft-${Date.now()}`,
      title: `${details.docType === 'invoice' ? 'Invoice' : 'Quotation'} ${details.number || 'Draft'} (${client.name || 'No Client'})`,
      type: details.docType,
      date: new Date().toISOString().split('T')[0],
      templateId,
      data: draft
    };

    // Look up and save in lists
    const saved = localStorage.getItem('invoicex_drafts');
    let draftsList = saved ? JSON.parse(saved) : [];
    draftsList = [listDraft, ...draftsList.filter(d => d.id !== listDraft.id)].slice(0, 20);
    localStorage.setItem('invoicex_drafts', JSON.stringify(draftsList));

    setSaveSuccess(true);
    setTimeout(() => setSaveSuccess(false), 2500);
  };

  // Handle Export Options
  const handleExport = (format) => {
    setExportDropdownOpen(false);
    const canvasElement = document.getElementById('invoice-canvas-area');
    if (!canvasElement) return;

    // Reset selection outline temporarily for high-fidelity screenshots
    const previousSelected = selectedElementId;
    setSelectedElementId(null);

    setTimeout(() => {
      const name = details.number || 'billing-document';
      if (format === 'pdf') {
        downloadAsPDF(canvasElement, `${name}.pdf`, pageSize, orientation);
      } else if (format === 'png') {
        downloadAsImage(canvasElement, name, 'png');
      } else if (format === 'jpg') {
        downloadAsImage(canvasElement, name, 'jpg');
      } else if (format === 'docx') {
        downloadAsDocx({
          company,
          client,
          details,
          items,
          totals,
          notes,
          terms,
          signature
        }, `${name}.doc`);
      }
      setSelectedElementId(previousSelected);
    }, 100);
  };

  return (
    <div className="w-full min-h-screen bg-slate-100 flex flex-col font-sans select-none">
      <Navbar />

      {/* Editor Main Top Actions Toolbar */}
      <div className="w-full bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-[1550px] mx-auto px-4 py-3 flex flex-col md:flex-row justify-between items-center gap-4">
          
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate('/preview')}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-brand-blue"
            >
              <ArrowLeft className="w-4 h-4" />
              Preview Page
            </button>
            <span className="h-4 w-[1px] bg-slate-200" />
            <h1 className="text-sm font-black text-slate-900 flex items-center gap-1.5 uppercase tracking-wide">
              Canva Customizer <span className="text-slate-400 font-bold">({pageSize})</span>
              <Sparkles className="w-4 h-4 text-brand-blue animate-pulse" />
            </h1>
          </div>

          {/* Canvas View Operations: Zoom / Undo / Redo */}
          <div className="flex items-center gap-2">
            <button
              disabled={historyIndex <= 0}
              onClick={handleUndo}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600 disabled:text-slate-300 disabled:pointer-events-none"
              title="Undo Change"
            >
              <Undo2 className="w-4 h-4" />
            </button>
            <button
              disabled={historyIndex >= history.length - 1}
              onClick={handleRedo}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600 disabled:text-slate-300 disabled:pointer-events-none"
              title="Redo Change"
            >
              <Redo2 className="w-4 h-4" />
            </button>
            
            <span className="h-5 w-[1px] bg-slate-200 mx-1" />

            <button
              onClick={handleZoomOut}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600"
              title="Zoom Out"
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono font-bold text-slate-700 w-12 text-center select-none">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={handleZoomIn}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-slate-600"
              title="Zoom In"
            >
              <Plus className="w-4 h-4" />
            </button>
            <button
              onClick={handleFitScreen}
              className="p-2 border border-slate-200 rounded-xl hover:bg-slate-50 text-xs font-bold text-slate-600 px-3"
              title="Fit Screen"
            >
              Fit
            </button>
          </div>

          {/* Save / Export Options */}
          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={handleSaveEditorDraft}
              className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer shadow-sm"
            >
              <Save className="w-4 h-4 text-slate-400" />
              {saveSuccess ? 'Saved Draft!' : 'Save Draft'}
            </button>

            <button
              onClick={() => navigate('/preview')}
              className="inline-flex items-center gap-1.5 px-4.5 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer shadow-sm"
            >
              Preview
            </button>

            <div className="relative">
              <button
                onClick={() => setExportDropdownOpen(!exportDropdownOpen)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-slate-950 hover:bg-brand-blue text-white text-xs font-bold rounded-xl cursor-pointer shadow-md transition-colors"
              >
                <Download className="w-4 h-4" />
                Export / Download
                <ChevronDown className="w-3.5 h-3.5" />
              </button>

              {exportDropdownOpen && (
                <div className="absolute right-0 mt-2 w-48 bg-white border border-slate-200 rounded-xl shadow-xl z-50 text-left overflow-hidden">
                  <button
                    onClick={() => handleExport('pdf')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between"
                  >
                    <span>PDF Document</span>
                  </button>
                  <button
                    onClick={() => handleExport('png')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between"
                  >
                    <span>PNG Image</span>
                  </button>
                  <button
                    onClick={() => handleExport('jpg')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between"
                  >
                    <span>JPG Image</span>
                  </button>
                  <button
                    onClick={() => handleExport('docx')}
                    className="w-full text-left px-4.5 py-2.5 hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-between"
                  >
                    <span>Word Document</span>
                  </button>
                </div>
              )}
            </div>
          </div>

        </div>
      </div>

      {/* Mobile Tab Switcher (only visible under lg) */}
      <div className="flex lg:hidden bg-slate-200/60 p-1 rounded-2xl my-4 select-none max-w-sm mx-auto w-full border border-slate-200">
        <button
          onClick={() => setMobileTab('sidebar')}
          className={`flex-1 text-center py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            mobileTab === 'sidebar'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Elements
        </button>
        <button
          onClick={() => setMobileTab('canvas')}
          className={`flex-1 text-center py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            mobileTab === 'canvas'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Canvas
        </button>
        <button
          onClick={() => setMobileTab('properties')}
          className={`flex-1 text-center py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
            mobileTab === 'properties'
              ? 'bg-white text-slate-950 shadow-sm'
              : 'text-slate-500 hover:text-slate-800'
          }`}
        >
          Properties
        </button>
      </div>

      {/* Editor Body Grid: Left Sidebar (elements catalogs) | Center Canvas | Right Sidebar (properties) */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 items-stretch h-[calc(100vh-140px)] overflow-hidden">
        
        {/* Left Sidebar Pane: Element selection accordions */}
        <div className={`lg:col-span-3 bg-white border-r border-slate-200 flex flex-col h-full overflow-hidden text-left ${mobileTab === 'sidebar' ? 'flex' : 'hidden lg:flex'}`}>
          {/* Tabs header toggle buttons */}
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setLeftSidebarTab('elements')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 ${
                leftSidebarTab === 'elements' ? 'border-slate-950 text-slate-950 font-black' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Document Sections
            </button>
            <button
              onClick={() => setLeftSidebarTab('additions')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 ${
                leftSidebarTab === 'additions' ? 'border-slate-950 text-slate-950 font-black' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Additional Drag
            </button>
            <button
              onClick={() => setLeftSidebarTab('page')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 ${
                leftSidebarTab === 'page' ? 'border-slate-950 text-slate-950 font-black' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Page Settings
            </button>
            {customTemplate && (
              <button
                onClick={() => setLeftSidebarTab('content')}
                className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 ${
                  leftSidebarTab === 'content' ? 'border-slate-950 text-slate-950 font-black' : 'border-transparent text-slate-400 hover:text-slate-600'
                }`}
              >
                Edit Content
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {leftSidebarTab === 'elements' && (
              <div className="space-y-4">
                <p className="text-[10px] text-slate-450 uppercase font-black tracking-wider leading-relaxed">
                  Click any element card below to add or select its instance on the design workspace.
                </p>
                <div className="grid grid-cols-1 gap-2.5 select-none">
                  {elements.map(el => (
                    <button
                      key={el.id}
                      onClick={() => {
                        setSelectedElementId(el.id);
                        setRightSidebarTab('styling');
                        setMobileTab('properties');
                      }}
                      className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between cursor-pointer transition-all ${
                        selectedElementId === el.id
                          ? 'border-blue-500 bg-blue-50/40 text-blue-700 shadow-sm'
                          : 'border-slate-200 bg-slate-50/50 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div>
                        <p className="text-xs font-extrabold">{el.name}</p>
                        <p className="text-[9px] text-slate-400 font-semibold uppercase mt-0.5">Type: {el.type}</p>
                      </div>
                      {el.locked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      ) : (
                        <div className="w-2.5 h-2.5 rounded-full bg-slate-300" style={{ backgroundColor: el.styling?.themeColor || '#CBD5E1' }} />
                      )}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {leftSidebarTab === 'content' && (
              <div className="space-y-4">
                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 flex flex-col gap-2">
                  <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-wide flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-brand-blue" />
                    Dynamic Editing Mode
                  </h4>
                  <p className="text-[10px] text-slate-500 leading-normal font-semibold">
                    Edit the document values below. Your custom layout designs will dynamically update on the canvas immediately!
                  </p>
                </div>
                
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Company Name</label>
                    <input
                      type="text"
                      value={company.name}
                      onChange={(e) => setCompany({ ...company, name: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Company Email</label>
                    <input
                      type="text"
                      value={company.email}
                      onChange={(e) => setCompany({ ...company, email: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Company Address</label>
                    <textarea
                      rows="2"
                      value={company.address}
                      onChange={(e) => setCompany({ ...company, address: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    ></textarea>
                  </div>
                  
                  <div className="border-t border-slate-100 my-4 pt-4"></div>
                  
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Client Name</label>
                    <input
                      type="text"
                      value={client.name}
                      onChange={(e) => setClient({ ...client, name: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Client Email</label>
                    <input
                      type="text"
                      value={client.email}
                      onChange={(e) => setClient({ ...client, email: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Client Address</label>
                    <textarea
                      rows="2"
                      value={client.address}
                      onChange={(e) => setClient({ ...client, address: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    ></textarea>
                  </div>

                  <div className="border-t border-slate-100 my-4 pt-4"></div>

                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Invoice Number</label>
                    <input
                      type="text"
                      value={details.invoiceNumber || ''}
                      onChange={(e) => setDetails({ ...details, invoiceNumber: e.target.value })}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Notes</label>
                    <textarea
                      rows="2"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    ></textarea>
                  </div>
                  <div>
                    <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Terms</label>
                    <textarea
                      rows="2"
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                      className="w-full text-xs px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl font-semibold"
                    ></textarea>
                  </div>
                </div>
              </div>
            )}

            {leftSidebarTab === 'additions' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-[10px] font-black text-slate-450 uppercase tracking-widest mb-3">Add Custom Elements</h3>
                  <div className="grid grid-cols-2 gap-3.5">
                    <button
                      draggable
                      onDragStart={(e) => handleDragStartSidebar(e, 'text')}
                      onClick={() => handleAddElement('text')}
                      className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition-all hover:shadow-sm active:scale-95 select-none"
                    >
                      <Type className="w-6 h-6 text-blue-500" />
                      <span className="text-[10px] font-bold text-slate-700">Text Box</span>
                    </button>
                    <button
                      draggable
                      onDragStart={(e) => handleDragStartSidebar(e, 'divider')}
                      onClick={() => handleAddElement('divider')}
                      className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition-all hover:shadow-sm active:scale-95 select-none"
                    >
                      <LayoutTemplate className="w-6 h-6 text-blue-500" />
                      <span className="text-[10px] font-bold text-slate-700">Horizontal Line</span>
                    </button>
                    <button
                      draggable
                      onDragStart={(e) => handleDragStartSidebar(e, 'image')}
                      onClick={() => handleAddElement('image')}
                      className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition-all hover:shadow-sm active:scale-95 select-none"
                    >
                      <ImageIcon className="w-6 h-6 text-blue-500" />
                      <span className="text-[10px] font-bold text-slate-700">Custom Image</span>
                    </button>
                    <button
                      draggable
                      onDragStart={(e) => handleDragStartSidebar(e, 'qrcode')}
                      onClick={() => handleAddElement('qrcode')}
                      className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition-all hover:shadow-sm active:scale-95 select-none"
                    >
                      <QrCode className="w-6 h-6 text-blue-500" />
                      <span className="text-[10px] font-bold text-slate-700">UPI / QR Code</span>
                    </button>
                    <button
                      draggable
                      onDragStart={(e) => handleDragStartSidebar(e, 'watermark')}
                      onClick={() => handleAddElement('watermark')}
                      className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition-all hover:shadow-sm active:scale-95 select-none"
                    >
                      <Sliders className="w-6 h-6 text-blue-500" />
                      <span className="text-[10px] font-bold text-slate-700">Watermark Text</span>
                    </button>
                    <button
                      draggable
                      onDragStart={(e) => handleDragStartSidebar(e, 'shape')}
                      onClick={() => handleAddElement('shape')}
                      className="p-4 bg-slate-50 border border-slate-200 hover:border-blue-500 rounded-2xl flex flex-col items-center gap-2 cursor-pointer transition-all hover:shadow-sm active:scale-95 select-none"
                    >
                      <Grid className="w-6 h-6 text-blue-500" />
                      <span className="text-[10px] font-bold text-slate-700">Custom Shape</span>
                    </button>
                  </div>
                </div>

                <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200">
                  <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-wide mb-1 flex items-center gap-1"><Sparkles className="w-3.5 h-3.5 text-brand-blue" /> Premium Tip</h4>
                  <p className="text-[10px] text-slate-500 leading-normal font-semibold">You can drag and drop elements directly onto the canvas to place them, or click them to place at the center of the viewport.</p>
                </div>
              </div>
            )}

            {leftSidebarTab === 'page' && (
              <div className="space-y-5">
                {customTemplate && (
                  <div className="space-y-4 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                    <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-wider mb-2 flex items-center gap-1">
                      <Palette className="w-3.5 h-3.5 text-brand-blue" />
                      Template Theme Colors
                    </h4>
                    
                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Primary/Accent Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={templateAccentColor}
                          onChange={(e) => setTemplateAccentColor(e.target.value)}
                          className="w-7 h-7 rounded-lg border cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={templateAccentColor}
                          onChange={(e) => setTemplateAccentColor(e.target.value)}
                          className="flex-1 text-[10px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold uppercase"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[9px] font-bold text-slate-500 uppercase mb-1">Main Text Color</label>
                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          value={templateTextColor}
                          onChange={(e) => setTemplateTextColor(e.target.value)}
                          className="w-7 h-7 rounded-lg border cursor-pointer p-0"
                        />
                        <input
                          type="text"
                          value={templateTextColor}
                          onChange={(e) => setTemplateTextColor(e.target.value)}
                          className="flex-1 text-[10px] px-2.5 py-1.5 bg-white border border-slate-200 rounded-lg font-bold uppercase"
                        />
                      </div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Page Size Layout</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['A4', 'Letter'].map(size => (
                      <button
                        key={size}
                        onClick={() => setPageSize(size)}
                        className={`py-2 text-xs font-bold rounded-xl border cursor-pointer transition-all ${
                          pageSize === size ? 'bg-slate-950 text-white border-slate-950' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {size}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Page Orientation</label>
                  <div className="grid grid-cols-2 gap-2">
                    {['Portrait', 'Landscape'].map(o => (
                      <button
                        key={o}
                        onClick={() => setOrientation(o)}
                        className={`py-2 text-xs font-bold rounded-xl border cursor-pointer transition-all ${
                          orientation === o ? 'bg-slate-950 text-white border-slate-950' : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {o}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Global Font Style</label>
                  <select
                    value={elements[0]?.styling?.fontFamily || 'font-sans'}
                    onChange={(e) => {
                      const selectedFont = e.target.value;
                      const updated = elements.map(el => {
                        if (el.styling) {
                          return {
                            ...el,
                            styling: {
                              ...el.styling,
                              fontFamily: selectedFont
                            }
                          };
                        }
                        return el;
                      });
                      setElements(updated);
                      pushHistory(updated);
                    }}
                    className="w-full text-xs px-2.5 py-2.5 border border-slate-200 rounded-xl focus:outline-none bg-slate-50 hover:bg-slate-100 font-semibold cursor-pointer"
                  >
                    <option value="font-sans">Inter (Sans-Serif)</option>
                    <option value="font-poppins">Poppins (Modern)</option>
                    <option value="font-roboto">Roboto (Clean)</option>
                    <option value="font-opensans">Open Sans (Friendly)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-2">Preset Color Themes</label>
                  <div className="grid grid-cols-1 gap-2 select-none mb-4">
                    {colorThemes.map(theme => (
                      <button
                        key={theme.name}
                        onClick={() => applyPresetTheme(theme)}
                        className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 flex items-center justify-between transition-all cursor-pointer text-left"
                      >
                        <span className="text-xs font-bold text-slate-700">{theme.name}</span>
                        <div className="flex gap-1">
                          <div className="w-4 h-4 rounded-full border border-slate-300" style={{ backgroundColor: theme.primary }} />
                          <div className="w-4 h-4 rounded-full border border-slate-300" style={{ backgroundColor: theme.alternate }} />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Canvas Background</label>
                  <div className="flex gap-2">
                    <input
                      type="color"
                      value={pageBgColor}
                      onChange={(e) => setPageBgColor(e.target.value)}
                      className="w-10 h-10 border border-slate-200 rounded-xl cursor-pointer p-0"
                    />
                    <input
                      type="text"
                      value={pageBgColor}
                      onChange={(e) => setPageBgColor(e.target.value)}
                      className="flex-1 text-xs px-3 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue font-mono font-semibold"
                    />
                  </div>
                </div>

                <div className="pt-4 border-t border-slate-100">
                  <button
                    onClick={() => {
                      if (window.confirm('Reset all element coordinates, placements, and styles back to defaults?')) {
                        initializeDefaultElements();
                      }
                    }}
                    className="w-full inline-flex justify-center items-center gap-1.5 py-3 border border-slate-200 hover:bg-rose-50 text-rose-600 rounded-xl text-xs font-bold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Layout Placements
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Center Workspace Canvas Pane */}
        <div className={`lg:col-span-6 bg-slate-200/60 p-6 flex items-center justify-center relative overflow-auto border-r border-slate-200 h-full ${mobileTab === 'canvas' ? 'flex' : 'hidden lg:flex'}`}>
          
          {showHelp && (
            <div className="absolute bottom-4 left-4 z-30 max-w-xs bg-white/90 backdrop-blur-md p-4 rounded-2xl border border-slate-200 shadow-lg text-left">
              <div className="flex justify-between items-center mb-2">
                <h4 className="text-[10px] font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-blue-500" /> Editor Quick Guide
                </h4>
                <button
                  onClick={() => setShowHelp(false)}
                  className="text-[9px] font-bold text-slate-400 hover:text-slate-600 px-1.5 py-0.5 rounded-lg border border-slate-200 bg-white cursor-pointer"
                >
                  Hide
                </button>
              </div>
              <div className="space-y-1.5 text-[9px] font-semibold text-slate-500">
                <div className="flex justify-between gap-4">
                  <span>Move Element:</span>
                  <span className="text-slate-800 font-bold">Drag with Pointer</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Nudge Element (1px):</span>
                  <span className="text-slate-800 font-bold">Arrow Keys</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Nudge (10px):</span>
                  <span className="text-slate-800 font-bold">Shift + Arrow Keys</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Delete Selected:</span>
                  <span className="text-slate-800 font-bold">Del / Backspace</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Edit Content:</span>
                  <span className="text-slate-800 font-bold">Double Click Box</span>
                </div>
                <div className="flex justify-between gap-4">
                  <span>Drag-to-Place:</span>
                  <span className="text-slate-800 font-bold">Drag from additions tab</span>
                </div>
              </div>
            </div>
          )}

          {!showHelp && (
            <button
              onClick={() => setShowHelp(true)}
              className="absolute bottom-4 left-4 z-30 inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl shadow-md text-[9px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Sparkles className="w-3 h-3 text-blue-500" />
              Show Shortcuts
            </button>
          )}
          {/* Zoom/Scale Wrapper */}
          <div
            className="origin-top transition-transform shadow-2xl relative flex-shrink-0"
            style={{
              width: `${canvasWidth}px`,
              height: `${canvasHeight}px`,
              transform: `scale(${zoom})`,
              transformOrigin: 'center center'
            }}
          >
            {/* Visual Snap Alignment Line Overlays */}
            {snapLines.map((line, idx) => (
              <div
                key={idx}
                className="absolute pointer-events-none z-50 border-red-500 border-dashed"
                style={
                  line.orientation === 'v'
                    ? { left: `${line.pos}px`, top: 0, bottom: 0, width: '1px', borderLeftWidth: '1.5px' }
                    : { top: `${line.pos}px`, left: 0, right: 0, height: '1px', borderTopWidth: '1.5px' }
                }
              />
            ))}

            {/* A4/Letter Printable Canvas Page */}
            <div
              id="invoice-canvas-area"
              ref={canvasRef}
              className="w-full h-full relative overflow-hidden select-none border border-slate-300"
              style={{
                backgroundColor: pageBgColor,
                boxSizing: 'border-box'
              }}
              onPointerDown={() => setSelectedElementId(null)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={handleDropOnCanvas}
            >
              
              {customTemplate ? (
                <div className="w-full h-full bg-white text-left select-text relative overflow-y-auto p-8" style={{ cursor: 'text', backgroundColor: pageBgColor }}>
                  <style dangerouslySetInnerHTML={{ __html: `
                    ${customTemplate.css}
                    .luxe-invoice-wrapper, .glow-invoice-wrapper {
                       background: ${pageBgColor} !important;
                       background-color: ${pageBgColor} !important;
                       color: ${templateTextColor} !important;
                    }
                    .luxe-brand-section h1, .luxe-company-name, .glow-company-name, .glow-invoice-title {
                       color: ${templateTextColor} !important;
                    }
                    .luxe-company-meta, .luxe-text-muted, .glow-card-text, .glow-item-desc, .glow-memo-text {
                       color: ${templateTextColor}cc !important;
                    }
                    .luxe-logo-placeholder, .glow-logo-mark, .glow-accent-bar {
                       background: ${templateAccentColor} !important;
                       background-color: ${templateAccentColor} !important;
                       box-shadow: 0 4px 10px ${templateAccentColor}2b !important;
                    }
                    .luxe-badge, .luxe-invoice-number, .luxe-cell-bold, .luxe-grand-total-row, .glow-status-pill, .glow-emerald-text, .glow-signature-line, .glow-grand-total {
                       color: ${templateAccentColor} !important;
                       border-color: ${templateAccentColor} !important;
                    }
                    
                    /* Dynamic highlight outlines for selected elements */
                    ${selectedElementId === 'element-company' ? `
                      .luxe-brand-section, .glow-company-name, .glow-logo-mark {
                        outline: 2.5px dashed #3b82f6 !important;
                        outline-offset: 6px !important;
                        box-shadow: 0 0 12px rgba(59, 130, 246, 0.45) !important;
                      }
                    ` : ''}
                    ${selectedElementId === 'element-client' ? `
                      .luxe-client-details, .glow-billing-section {
                        outline: 2.5px dashed #3b82f6 !important;
                        outline-offset: 6px !important;
                        box-shadow: 0 0 12px rgba(59, 130, 246, 0.45) !important;
                      }
                    ` : ''}
                    ${selectedElementId === 'element-items' || selectedElementId === 'element-items_table' ? `
                      .luxe-items-table, .glow-items-table, table {
                        outline: 2.5px dashed #3b82f6 !important;
                        outline-offset: 6px !important;
                        box-shadow: 0 0 12px rgba(59, 130, 246, 0.45) !important;
                      }
                    ` : ''}
                    ${selectedElementId === 'element-notes' ? `
                      .luxe-notes-block, .glow-memo-section {
                        outline: 2.5px dashed #3b82f6 !important;
                        outline-offset: 6px !important;
                        box-shadow: 0 0 12px rgba(59, 130, 246, 0.45) !important;
                      }
                    ` : ''}
                    ${selectedElementId === 'element-terms' ? `
                      .luxe-terms-block, .glow-terms-section {
                        outline: 2.5px dashed #3b82f6 !important;
                        outline-offset: 6px !important;
                        box-shadow: 0 0 12px rgba(59, 130, 246, 0.45) !important;
                      }
                    ` : ''}
                    ${selectedElementId === 'element-signature' ? `
                      .luxe-signature-section, .glow-signature-section {
                        outline: 2.5px dashed #3b82f6 !important;
                        outline-offset: 6px !important;
                        box-shadow: 0 0 12px rgba(59, 130, 246, 0.45) !important;
                      }
                    ` : ''}
                  ` }} />
                  <div dangerouslySetInnerHTML={{ __html: renderTemplate(customTemplate.html, {
                    company,
                    client,
                    invoice_number: details.invoiceNumber || 'INV-001',
                    invoice_date: details.invoiceDate || new Date().toLocaleDateString(),
                    due_date: details.dueDate || new Date().toLocaleDateString(),
                    subtotal: Number(totals.subtotal).toLocaleString('en-IN', { style: 'currency', currency: 'INR' }),
                    tax: Number(totals.tax).toLocaleString('en-IN', { style: 'currency', currency: 'INR' }),
                    discount: Number(totals.discount).toLocaleString('en-IN', { style: 'currency', currency: 'INR' }),
                    grand_total: Number(totals.grandTotal).toLocaleString('en-IN', { style: 'currency', currency: 'INR' }),
                    notes: notes,
                    terms: terms,
                    signature: signature,
                    items: items.map((item, idx) => ({
                      index_1: idx + 1,
                      name: item.name,
                      description: item.description,
                      quantity: item.quantity,
                      price: Number(item.price).toLocaleString('en-IN', { style: 'currency', currency: 'INR' }),
                      amount: Number(item.quantity * item.price).toLocaleString('en-IN', { style: 'currency', currency: 'INR' })
                    }))
                  }) }} />
                </div>
              ) : (
                elements.map(el => {
                const isSelected = selectedElementId === el.id;
                
                return (
                  <CanvasElementWrapper
                    key={el.id}
                    element={el}
                    isSelected={isSelected}
                    onSelect={setSelectedElementId}
                    onDragStart={handleDragStart}
                    onResizeStart={handleResizeStart}
                    onRotateStart={handleRotateStart}
                    onDuplicate={handleDuplicateElement}
                    onDelete={handleDeleteElement}
                    onToggleLock={handleToggleLock}
                    onOrderChange={handleOrderChange}
                    zoom={zoom}
                  >
                    {/* Render inside wrapper based on element type */}
                    <div 
                      id={el.id} 
                      className={`w-full h-full relative ${getElementFontClass(el)}`}
                      style={{ opacity: el.styling?.opacity !== undefined ? el.styling.opacity : 1 }}
                    >
                      {/* Logo element content */}
                      {/* Logo element content */}
                      {el.type === 'logo' && (
                        <div className="w-full h-full flex items-center justify-center p-1" style={{ backgroundColor: 'rgba(255, 255, 255, 0.2)' }}>
                          {company.logo ? (
                            <img
                              src={company.logo}
                              alt="Company logo"
                              className="w-full h-full object-contain"
                              style={{ borderRadius: `${el.styling?.borderRadius || 0}px` }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-black text-lg uppercase" style={{ backgroundColor: '#dbeafe', color: '#1d4ed8' }}>
                              LOGO
                            </div>
                          )}
                        </div>
                      )}

                      {/* Header title labels */}
                      {el.type === 'invoice_label' && (
                        <div
                          className="w-full h-full flex items-center"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!el.locked) setEditingTextId(el.id);
                          }}
                          style={{
                            justifyContent: el.styling?.textAlign === 'text-right' ? 'flex-end' : el.styling?.textAlign === 'text-center' ? 'center' : 'flex-start'
                          }}
                        >
                          {editingTextId === el.id ? (
                            <textarea
                              autoFocus
                              value={el.content !== undefined ? el.content : (details.docType === 'invoice' ? 'TAX INVOICE' : 'ESTIMATE / QUOTE')}
                              onChange={(e) => updateSelectedProperty('content', e.target.value)}
                              onBlur={() => setEditingTextId(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  setEditingTextId(null);
                                }
                              }}
                              className="w-full h-full border border-blue-500 bg-white/95 p-1 resize-none outline-none focus:ring-1 focus:ring-blue-500 font-sans"
                              style={{
                                fontSize: `${el.styling?.fontSize || 22}px`,
                                fontWeight: el.styling?.fontWeight === 'font-normal' ? 'normal' : 'bold',
                                color: el.styling?.textColor || '#007BFF',
                                fontFamily: el.styling?.fontFamily === 'font-poppins' ? 'Poppins, sans-serif' : el.styling?.fontFamily === 'font-roboto' ? 'Roboto, sans-serif' : 'Inter, sans-serif',
                                textAlign: el.styling?.textAlign === 'text-right' ? 'right' : el.styling?.textAlign === 'text-center' ? 'center' : 'left'
                              }}
                            />
                          ) : (
                            <h2
                              style={{
                                fontSize: `${el.styling?.fontSize || 22}px`,
                                fontWeight: el.styling?.fontWeight === 'font-normal' ? 'normal' : 'bold',
                                fontStyle: el.styling?.fontStyle === 'italic' ? 'italic' : 'normal',
                                color: el.styling?.textColor || '#007BFF',
                                letterSpacing: `${el.styling?.letterSpacing || 0}px`
                              }}
                            >
                              {el.content !== undefined ? el.content : (details.docType === 'invoice' ? 'TAX INVOICE' : 'ESTIMATE / QUOTE')}
                            </h2>
                          )}
                        </div>
                      )}

                      {/* Details meta block */}
                      {el.type === 'invoice_info' && (
                        <div className="w-full h-full text-left p-1 text-xs">
                          <div className="grid grid-cols-2 gap-y-1" style={{ color: el.styling?.textColor || '#4B5563' }}>
                            <span className="font-semibold">Doc No:</span>
                            <span className="font-bold" style={{ color: '#0f172a' }}>{details.number}</span>
                            <span className="font-semibold">Date:</span>
                            <span className="font-bold" style={{ color: '#0f172a' }}>{details.date}</span>
                            <span className="font-semibold">Due Date:</span>
                            <span className="font-bold" style={{ color: '#0f172a' }}>{details.dueDate}</span>
                          </div>
                        </div>
                      )}

                      {/* Billed From details block */}
                      {el.type === 'company_details' && (
                        <div className="w-full h-full text-left p-1 text-xs" style={{ color: el.styling?.textColor || '#374151' }}>
                          <h4 className="font-bold uppercase mb-1" style={{ color: el.styling?.themeColor || '#007BFF' }}>
                            Billed From:
                          </h4>
                          <p className="font-extrabold text-sm" style={{ color: '#0f172a' }}>{company.name}</p>
                          <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: '#4b5563' }}>{company.address}</p>
                          <div className="mt-1 font-semibold text-slate-500">
                            <p>Phone: <span style={{ color: '#1e293b' }}>{company.phone}</span></p>
                            <p>Email: <span style={{ color: '#1e293b' }}>{company.email}</span></p>
                          </div>
                        </div>
                      )}

                      {/* Billed To details block */}
                      {el.type === 'client_details' && (
                        <div className="w-full h-full text-left p-1 text-xs" style={{ color: el.styling?.textColor || '#374151' }}>
                          <h4 className="font-bold uppercase mb-1" style={{ color: el.styling?.themeColor || '#007BFF' }}>
                            Billed To:
                          </h4>
                          <p className="font-extrabold text-sm" style={{ color: '#0f172a' }}>{client.name}</p>
                          <p className="text-[11px] mt-0.5 leading-relaxed" style={{ color: '#4b5563' }}>{client.address}</p>
                          <div className="mt-1 font-semibold text-slate-500">
                            <p>Phone: <span style={{ color: '#1e293b' }}>{client.phone}</span></p>
                            <p>Email: <span style={{ color: '#1e293b' }}>{client.email}</span></p>
                          </div>
                        </div>
                      )}

                      {/* Items Grid Table */}
                      {el.type === 'items_table' && (
                        <div className="w-full h-full overflow-hidden" style={{ border: `1px solid ${el.styling?.borderColor || '#e2e8f0'}`, backgroundColor: '#ffffff', borderRadius: `${el.styling?.borderRadius || 8}px` }}>
                          <table className="w-full text-left text-[10px] border-collapse">
                            <thead>
                              <tr className="text-white font-bold" style={{ backgroundColor: el.styling?.headerBgColor || '#007BFF' }}>
                                <th className="py-2 px-2.5">#</th>
                                <th className="py-2 px-2.5">Item</th>
                                <th className="py-2 px-2.5 text-right">Qty</th>
                                <th className="py-2 px-2.5 text-right">Rate</th>
                                <th className="py-2 px-2.5 text-right">Total</th>
                              </tr>
                            </thead>
                            <tbody style={{ color: '#374151' }}>
                              {items.slice(0, 3).map((item, idx) => (
                                <tr key={item.id} style={{ borderBottom: `1px solid ${el.styling?.borderColor || '#f1f5f9'}`, backgroundColor: idx % 2 === 1 ? (el.styling?.alternateRowColor || '#f9fafb') : '#ffffff' }}>
                                  <td className="px-2.5 py-1.5 font-semibold" style={{ color: '#94a3b8' }}>{idx + 1}</td>
                                  <td className="px-2.5 py-1.5 font-bold truncate" style={{ color: '#0f172a' }}>{item.name}</td>
                                  <td className="px-2.5 py-1.5 text-right font-bold" style={{ color: '#0f172a' }}>{item.quantity}</td>
                                  <td className="px-2.5 py-1.5 text-right" style={{ color: '#475569' }}>{formatCurrency(item.price)}</td>
                                  <td className="px-2.5 py-1.5 text-right font-bold" style={{ color: '#020617' }}>{formatCurrency(item.quantity * item.price)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* Bank Info block */}
                      {el.type === 'bank_details' && (
                        <div
                          className="w-full h-full text-left p-1 text-[10px]"
                          style={{ color: el.styling?.textColor || '#4b5563' }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!el.locked) setEditingTextId(el.id);
                          }}
                        >
                          <h4 className="font-bold uppercase tracking-wider text-[9px] mb-0.5" style={{ color: el.styling?.themeColor || '#007BFF' }}>
                            Bank settlement:
                          </h4>
                          {editingTextId === el.id ? (
                            <textarea
                              autoFocus
                              value={company.bankDetails}
                              onChange={(e) => setCompany(prev => ({ ...prev, bankDetails: e.target.value }))}
                              onBlur={() => setEditingTextId(null)}
                              className="w-full h-[calc(100%-12px)] border border-blue-500 bg-white/95 p-1 resize-none outline-none focus:ring-1 focus:ring-blue-500 font-mono"
                            />
                          ) : (
                            <p className="leading-relaxed whitespace-pre-wrap font-medium">{company.bankDetails}</p>
                          )}
                        </div>
                      )}

                      {/* Totals calculations summary */}
                      {el.type === 'totals_summary' && (
                        <div className="w-full h-full p-3 flex flex-col gap-1.5 text-[10px]" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                          <div className="flex justify-between font-semibold" style={{ color: '#64748b' }}>
                            <span>Subtotal:</span>
                            <span className="font-bold" style={{ color: '#1e293b' }}>{formatCurrency(totals.subtotal)}</span>
                          </div>
                          <div className="flex justify-between font-semibold" style={{ color: '#64748b' }}>
                            <span>Tax ({details.taxPercentage}%):</span>
                            <span className="font-bold" style={{ color: '#1e293b' }}>{formatCurrency(totals.taxAmount)}</span>
                          </div>
                          <hr style={{ borderColor: '#e2e8f0', margin: '2px 0' }} />
                          <div className="flex justify-between items-center text-xs font-extrabold" style={{ color: '#0f172a' }}>
                            <span>Grand Total:</span>
                            <span style={{ color: el.styling?.themeColor || '#007BFF' }}>{formatCurrency(totals.grandTotal)}</span>
                          </div>
                        </div>
                      )}

                      {/* Notes text block */}
                      {el.type === 'notes' && (
                        <div
                          className="w-full h-full text-left p-1 text-[10px]"
                          style={{ color: el.styling?.textColor || '#6b7280' }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!el.locked) setEditingTextId(el.id);
                          }}
                        >
                          <h4 className="font-bold uppercase text-[8px] mb-0.5" style={{ color: '#94a3b8' }}>Notes:</h4>
                          {editingTextId === el.id ? (
                            <textarea
                              autoFocus
                              value={notes}
                              onChange={(e) => setNotes(e.target.value)}
                              onBlur={() => setEditingTextId(null)}
                              className="w-full h-[calc(100%-12px)] border border-blue-500 bg-white/95 p-1 resize-none outline-none focus:ring-1 focus:ring-blue-500 font-sans"
                            />
                          ) : (
                            <p className="leading-normal whitespace-pre-wrap">{notes}</p>
                          )}
                        </div>
                      )}

                      {/* Terms & Conditions */}
                      {el.type === 'terms' && (
                        <div
                          className="w-full h-full text-left p-1 text-[9px]"
                          style={{ color: el.styling?.textColor || '#9ca3af' }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!el.locked) setEditingTextId(el.id);
                          }}
                        >
                          <h4 className="font-bold uppercase tracking-widest text-[8px] mb-0.5" style={{ color: '#94a3b8' }}>Terms & Conditions:</h4>
                          {editingTextId === el.id ? (
                            <textarea
                              autoFocus
                              value={terms}
                              onChange={(e) => setTerms(e.target.value)}
                              onBlur={() => setEditingTextId(null)}
                              className="w-full h-[calc(100%-12px)] border border-blue-500 bg-white/95 p-1 resize-none outline-none focus:ring-1 focus:ring-blue-500 font-sans"
                            />
                          ) : (
                            <p className="leading-relaxed whitespace-pre-wrap">{terms}</p>
                          )}
                        </div>
                      )}

                      {/* Signature block */}
                      {el.type === 'signature' && (
                        <div
                          className="w-full h-full flex flex-col items-center justify-end text-center p-1 text-[10px]"
                          style={{ color: el.styling?.textColor || '#111827' }}
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!el.locked) setEditingTextId(el.id);
                          }}
                        >
                          {editingTextId === el.id ? (
                            <input
                              autoFocus
                              value={signature}
                              onChange={(e) => setSignature(e.target.value)}
                              onBlur={() => setEditingTextId(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') setEditingTextId(null);
                              }}
                              className="w-full border border-blue-500 bg-white/95 p-1 outline-none text-center font-serif italic font-bold"
                            />
                          ) : (
                            <div className="italic font-serif text-sm pb-0.5 px-4 mb-0.5 font-bold" style={{ borderBottom: '1.5px solid #cbd5e1' }}>
                              {signature}
                            </div>
                          )}
                          <p className="text-[8px] font-bold uppercase tracking-wider" style={{ color: '#94a3b8' }}>Authorized Signatory</p>
                        </div>
                      )}

                      {/* Custom Divider */}
                      {el.type === 'divider' && (
                        <div className="w-full h-1/2 border-b-2" style={{ borderColor: el.styling?.borderColor || '#CBD5E1', borderBottomStyle: el.styling?.borderStyle || 'solid' }} />
                      )}

                      {/* Custom Image Upload */}
                      {el.type === 'image' && (
                        <div className="w-full h-full flex items-center justify-center rounded-xl overflow-hidden relative" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          {el.content ? (
                            <img src={el.content} alt="custom added upload" className="w-full h-full object-cover" />
                          ) : (
                            <label className="w-full h-full flex flex-col items-center justify-center cursor-pointer" style={{ color: '#94a3b8' }}>
                              <ImageIcon className="w-6 h-6" />
                              <span className="text-[9px] font-bold uppercase mt-1">Upload Image</span>
                              <input type="file" accept="image/*" onChange={handleUploadImageContent} className="hidden" />
                            </label>
                          )}
                        </div>
                      )}

                      {/* UPI QR Code Block */}
                      {el.type === 'qrcode' && (
                        <div className="w-full h-full p-1 border flex flex-col items-center justify-center rounded-xl" style={{ backgroundColor: '#ffffff', borderColor: el.styling?.borderColor || '#e2e8f0' }}>
                          {el.content ? (
                            <img
                              src={`https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(el.content)}`}
                              alt="Scan QR Code"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center rounded-lg border" style={{ backgroundColor: '#f8fafc', borderColor: '#f1f5f9' }}>
                              <QrCode className="w-8 h-8 text-slate-800" />
                              <span className="text-[8px] font-bold text-slate-400 mt-1 uppercase">Enter QR Link</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Watermark layer */}
                      {el.type === 'watermark' && (
                        <div
                          className="w-full h-full flex items-center justify-center uppercase font-black tracking-widest whitespace-nowrap text-center p-2 flex-col"
                          style={{ opacity: el.styling?.watermarkOpacity !== undefined ? el.styling.watermarkOpacity : 0.08 }}
                        >
                          <span
                            style={{
                              fontSize: `${el.styling?.watermarkSize || 64}px`,
                              color: el.styling?.textColor || '#007BFF',
                              letterSpacing: '0.1em'
                            }}
                          >
                            {el.styling?.watermarkText || 'WATERMARK'}
                          </span>
                        </div>
                      )}

                      {/* Shape layer */}
                      {el.type === 'shape' && (
                        <div
                          className="w-full h-full border"
                          style={{
                            backgroundColor: el.styling?.bgColor || '#3B82F6',
                            borderRadius: `${el.styling?.borderRadius || 8}px`,
                            borderColor: el.styling?.borderColor || '#1D4ED8',
                            borderStyle: el.styling?.borderStyle || 'solid',
                            borderWidth: el.styling?.borderStyle === 'none' ? 0 : '1.5px'
                          }}
                        />
                      )}

                      {/* Custom Text Box */}
                      {el.type === 'text' && (
                        <div
                          className="w-full h-full flex items-center p-1.5"
                          onDoubleClick={(e) => {
                            e.stopPropagation();
                            if (!el.locked) setEditingTextId(el.id);
                          }}
                          style={{
                            justifyContent: el.styling?.textAlign === 'text-right' ? 'flex-end' : el.styling?.textAlign === 'text-center' ? 'center' : 'flex-start'
                          }}
                        >
                          {editingTextId === el.id ? (
                            <textarea
                              autoFocus
                              value={el.content || ''}
                              onChange={(e) => updateSelectedProperty('content', e.target.value)}
                              onBlur={() => setEditingTextId(null)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault();
                                  setEditingTextId(null);
                                }
                              }}
                              className="w-full h-full border border-blue-500 bg-white/95 p-1 resize-none outline-none focus:ring-1 focus:ring-blue-500 font-sans"
                              style={{
                                fontSize: `${el.styling?.fontSize || 16}px`,
                                fontWeight: el.styling?.fontWeight === 'font-bold' ? 'bold' : 'normal',
                                color: el.styling?.textColor || '#111827',
                                fontFamily: el.styling?.fontFamily === 'font-poppins' ? 'Poppins, sans-serif' : el.styling?.fontFamily === 'font-roboto' ? 'Roboto, sans-serif' : 'Inter, sans-serif',
                                textAlign: el.styling?.textAlign === 'text-right' ? 'right' : el.styling?.textAlign === 'text-center' ? 'center' : 'left'
                              }}
                            />
                          ) : (
                            <span
                              style={{
                                fontFamily: el.styling?.fontFamily === 'font-poppins' ? 'Poppins, sans-serif' : el.styling?.fontFamily === 'font-roboto' ? 'Roboto, sans-serif' : 'Inter, sans-serif',
                                fontSize: `${el.styling?.fontSize || 16}px`,
                                fontWeight: el.styling?.fontWeight === 'font-bold' ? 'bold' : 'normal',
                                color: el.styling?.textColor || '#111827'
                              }}
                            >
                              {el.content || 'Custom Text'}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </CanvasElementWrapper>
                );
              })
              )}

            </div>
          </div>
        </div>

        {/* Right Sidebar Pane: Element selection property panels */}
        <div className={`lg:col-span-3 bg-white border-l border-slate-200 flex flex-col h-full overflow-hidden text-left ${mobileTab === 'properties' ? 'flex' : 'hidden lg:flex'}`}>
          <div className="flex border-b border-slate-200">
            <button
              onClick={() => setRightSidebarTab('general')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 ${
                rightSidebarTab === 'general' ? 'border-slate-950 text-slate-950 font-black' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Layout
            </button>
            <button
              onClick={() => setRightSidebarTab('styling')}
              className={`flex-1 text-center py-3.5 text-xs font-bold transition-all border-b-2 ${
                rightSidebarTab === 'styling' ? 'border-slate-950 text-slate-950 font-black' : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              Properties
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-6">
            {!selectedElementId ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 py-20 px-4">
                <Layers className="w-10 h-10 text-slate-300 animate-pulse mb-3" />
                <p className="text-xs font-bold text-slate-500 uppercase tracking-wide">No Element Selected</p>
                <p className="text-[10px] text-slate-400 mt-1 leading-normal font-semibold">Select an element on the canvas to edit its properties, geometry coords, and typography styling rules.</p>
              </div>
            ) : (
              <div className="space-y-6">
                <div className="pb-3 border-b border-slate-100 flex items-center justify-between">
                  <div>
                    <h3 className="text-xs font-black text-slate-950 uppercase">{selectedElement.name}</h3>
                    <p className="text-[9px] font-bold text-slate-450 uppercase mt-0.5">ID: {selectedElement.id}</p>
                  </div>
                  <button
                    onClick={() => handleToggleLock(selectedElement.id)}
                    className="p-1.5 border border-slate-200 hover:bg-slate-50 rounded-xl text-slate-500"
                    title={selectedElement.locked ? 'Unlock' : 'Lock'}
                  >
                    {selectedElement.locked ? <Lock className="w-4 h-4 text-rose-500" /> : <Unlock className="w-4 h-4" />}
                  </button>
                </div>

                {rightSidebarTab === 'general' && (
                  <div className="space-y-5">
                    {/* Geometry placement numbers input fields */}
                    <div>
                      <h4 className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-2">Element Coordinates</h4>
                      <div className="grid grid-cols-2 gap-3 font-mono">
                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-0.5">X Coordinate (px)</label>
                          <input
                            type="number"
                            value={selectedElement.x}
                            disabled={selectedElement.locked}
                            onChange={(e) => updateSelectedProperty('x', Number(e.target.value))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-0.5">Y Coordinate (px)</label>
                          <input
                            type="number"
                            value={selectedElement.y}
                            disabled={selectedElement.locked}
                            onChange={(e) => updateSelectedProperty('y', Number(e.target.value))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-0.5">Width (px)</label>
                          <input
                            type="number"
                            value={selectedElement.width}
                            disabled={selectedElement.locked}
                            onChange={(e) => updateSelectedProperty('width', Number(e.target.value))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-400 uppercase mb-0.5">Height (px)</label>
                          <input
                            type="number"
                            value={selectedElement.height}
                            disabled={selectedElement.locked}
                            onChange={(e) => updateSelectedProperty('height', Number(e.target.value))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Rotation slider */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase">Rotation Angle</label>
                        <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">{selectedElement.rotation || 0}°</span>
                      </div>
                      <input
                        type="range"
                        min="-180"
                        max="180"
                        disabled={selectedElement.locked}
                        value={selectedElement.rotation || 0}
                        onChange={(e) => updateSelectedProperty('rotation', Number(e.target.value))}
                        className="w-full accent-brand-blue"
                      />
                    </div>

                    {/* Opacity slider */}
                    <div>
                      <div className="flex justify-between items-center mb-1">
                        <label className="block text-[10px] font-bold text-slate-500 uppercase">Layer Opacity</label>
                        <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                          {Math.round((selectedElement.styling?.opacity !== undefined ? selectedElement.styling.opacity : 1) * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min="0"
                        max="1"
                        step="0.05"
                        disabled={selectedElement.locked}
                        value={selectedElement.styling?.opacity !== undefined ? selectedElement.styling.opacity : 1}
                        onChange={(e) => updateSelectedProperty('opacity', Number(e.target.value), true)}
                        className="w-full accent-brand-blue"
                      />
                    </div>

                    {/* Quick toolbar actions replication for keyboard limits */}
                    <div className="pt-4 border-t border-slate-100 space-y-2">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleOrderChange(selectedElement.id, 'up')}
                          className="flex-1 py-2 text-xs font-bold rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          Bring Forward
                        </button>
                        <button
                          onClick={() => handleOrderChange(selectedElement.id, 'down')}
                          className="flex-1 py-2 text-xs font-bold rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          Send Backward
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleDuplicateElement(selectedElement.id)}
                          className="flex-1 py-2 text-xs font-bold rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Duplicate
                        </button>
                        <button
                          onClick={() => handleDeleteElement(selectedElement.id)}
                          className="flex-1 py-2 text-xs font-bold rounded-xl border border-rose-200 hover:bg-rose-50 text-rose-600 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>

                  </div>
                )}

                {rightSidebarTab === 'styling' && (
                  <div className="space-y-6">
                    {/* Content Inputs for Document-Linked Elements */}
                    
                    {/* Company Details (Billed From) */}
                    {selectedElement.type === 'company_details' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Billed From (Company Info)</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Company Name</label>
                          <input
                            type="text"
                            value={company.name || ''}
                            onChange={(e) => setCompany(prev => ({ ...prev, name: e.target.value }))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Company Address</label>
                          <textarea
                            rows="2"
                            value={company.address || ''}
                            onChange={(e) => setCompany(prev => ({ ...prev, address: e.target.value }))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Phone</label>
                            <input
                              type="text"
                              value={company.phone || ''}
                              onChange={(e) => setCompany(prev => ({ ...prev, phone: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Email</label>
                            <input
                              type="text"
                              value={company.email || ''}
                              onChange={(e) => setCompany(prev => ({ ...prev, email: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Client Details (Billed To) */}
                    {selectedElement.type === 'client_details' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Billed To (Client Info)</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Client Name</label>
                          <input
                            type="text"
                            value={client.name || ''}
                            onChange={(e) => setClient(prev => ({ ...prev, name: e.target.value }))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Client Address</label>
                          <textarea
                            rows="2"
                            value={client.address || ''}
                            onChange={(e) => setClient(prev => ({ ...prev, address: e.target.value }))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Phone</label>
                            <input
                              type="text"
                              value={client.phone || ''}
                              onChange={(e) => setClient(prev => ({ ...prev, phone: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Email</label>
                            <input
                              type="text"
                              value={client.email || ''}
                              onChange={(e) => setClient(prev => ({ ...prev, email: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Document Details Info */}
                    {selectedElement.type === 'invoice_info' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Document Information</h4>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Doc Type</label>
                            <select
                              value={details.docType || 'invoice'}
                              onChange={(e) => setDetails(prev => ({ ...prev, docType: e.target.value }))}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            >
                              <option value="invoice">Invoice</option>
                              <option value="quotation">Quotation</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Doc Number</label>
                            <input
                              type="text"
                              value={details.number || ''}
                              onChange={(e) => setDetails(prev => ({ ...prev, number: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Doc Date</label>
                            <input
                              type="date"
                              value={details.date || ''}
                              onChange={(e) => setDetails(prev => ({ ...prev, date: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Due Date</label>
                            <input
                              type="date"
                              value={details.dueDate || ''}
                              onChange={(e) => setDetails(prev => ({ ...prev, dueDate: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* Logo element editing */}
                    {selectedElement.type === 'logo' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Logo Settings</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Company Logo Image</label>
                          {company.logo ? (
                            <div className="relative w-full h-32 bg-slate-50 border border-dashed border-slate-300 rounded-2xl overflow-hidden flex items-center justify-center p-2">
                              <img src={company.logo} alt="Company Logo" className="max-h-full max-w-full object-contain" />
                              <button
                                onClick={() => setCompany(prev => ({ ...prev, logo: '' }))}
                                className="absolute top-2 right-2 p-1.5 bg-rose-500 hover:bg-rose-600 text-white rounded-full transition-colors shadow-md cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <label className="w-full h-32 bg-slate-50 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-2xl flex flex-col items-center justify-center cursor-pointer transition-colors p-4">
                              <ImageIcon className="w-8 h-8 text-slate-400" />
                              <span className="text-[10px] font-bold text-slate-600 uppercase mt-2">Upload Company Logo</span>
                              <span className="text-[8px] text-slate-400 font-semibold mt-1">PNG, JPG up to 2MB</span>
                              <input
                                type="file"
                                accept="image/*"
                                onChange={(e) => {
                                  const file = e.target.files[0];
                                  if (file) {
                                    const reader = new FileReader();
                                    reader.onloadend = () => {
                                      setCompany(prev => ({ ...prev, logo: reader.result }));
                                    };
                                    reader.readAsDataURL(file);
                                  }
                                }}
                                className="hidden"
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Bank Info block */}
                    {selectedElement.type === 'bank_details' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Bank Payment Details</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Settlement Bank Accounts</label>
                          <textarea
                            rows="4"
                            value={company.bankDetails || ''}
                            onChange={(e) => setCompany(prev => ({ ...prev, bankDetails: e.target.value }))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-mono"
                          />
                        </div>
                      </div>
                    )}

                    {/* Totals Summary editing */}
                    {selectedElement.type === 'totals_summary' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Tax & Discount Summary</h4>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Currency Symbol</label>
                            <input
                              type="text"
                              value={details.currency || '₹'}
                              onChange={(e) => setDetails(prev => ({ ...prev, currency: e.target.value }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-semibold"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Tax Rate (%)</label>
                            <input
                              type="number"
                              value={details.taxPercentage || 0}
                              onChange={(e) => setDetails(prev => ({ ...prev, taxPercentage: Number(e.target.value) }))}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-semibold"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Discount (%)</label>
                          <input
                            type="number"
                            value={details.discount || 0}
                            onChange={(e) => setDetails(prev => ({ ...prev, discount: Number(e.target.value) }))}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-semibold"
                          />
                        </div>
                      </div>
                    )}

                    {/* Notes text block */}
                    {selectedElement.type === 'notes' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Invoice Notes</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Client/Customer Notes</label>
                          <textarea
                            rows="4"
                            value={notes || ''}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                      </div>
                    )}

                    {/* Terms & Conditions */}
                    {selectedElement.type === 'terms' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Terms & Conditions</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Terms Content</label>
                          <textarea
                            rows="5"
                            value={terms || ''}
                            onChange={(e) => setTerms(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                          />
                        </div>
                      </div>
                    )}

                    {/* Signature block */}
                    {selectedElement.type === 'signature' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Authorized Signature</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Signatory Name</label>
                          <input
                            type="text"
                            value={signature || ''}
                            onChange={(e) => setSignature(e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue font-serif italic text-lg"
                          />
                        </div>
                      </div>
                    )}

                    {/* UPI QR Code Block content edit */}
                    {selectedElement.type === 'qrcode' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">QR Code Data</h4>
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">UPI ID, Website, or Payment URL</label>
                          <input
                            type="text"
                            disabled={selectedElement.locked}
                            value={selectedElement.content || ''}
                            onChange={(e) => updateSelectedProperty('content', e.target.value)}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            placeholder="e.g. upi://pay?pa=rexonexpvtltd@gmail.com"
                          />
                          <p className="text-[8px] text-slate-400 mt-1 leading-normal font-semibold">
                            Enter any UPI link, payment gateway link, or site URL. This automatically generates a real payment QR code on the canvas.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* 1. Custom Text editable box */}
                    {(selectedElement.type === 'text' || selectedElement.type === 'invoice_label') && (
                      <div>
                        <label className="block text-[10px] font-bold text-slate-500 uppercase mb-1">Content Text</label>
                        <textarea
                          rows="2"
                          disabled={selectedElement.locked}
                          value={selectedElement.content || ''}
                          onChange={(e) => updateSelectedProperty('content', e.target.value)}
                          className="w-full text-xs px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:border-brand-blue bg-slate-50/50"
                          placeholder="Text Box content..."
                        />
                      </div>
                    )}

                    {/* 2. Text typography style options */}
                    {['text', 'invoice_label', 'invoice_info', 'company_details', 'client_details', 'totals_summary', 'bank_details', 'notes', 'terms', 'signature', 'watermark'].includes(selectedElement.type) && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Typography Settings</h4>
                        
                        <div className="grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Font Family</label>
                            <select
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.fontFamily || 'font-sans'}
                              onChange={(e) => updateSelectedProperty('fontFamily', e.target.value, true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none cursor-pointer"
                            >
                              {fontOptions.map(f => (
                                <option key={f.value} value={f.value}>{f.name}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Font Size (px)</label>
                            <input
                              type="number"
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.fontSize || 12}
                              onChange={(e) => updateSelectedProperty('fontSize', Number(e.target.value), true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Font Weight</label>
                            <select
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.fontWeight || 'font-normal'}
                              onChange={(e) => updateSelectedProperty('fontWeight', e.target.value, true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none cursor-pointer"
                            >
                              <option value="font-normal">Regular</option>
                              <option value="font-bold">Bold</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Text Align</label>
                            <select
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.textAlign || 'text-left'}
                              onChange={(e) => updateSelectedProperty('textAlign', e.target.value, true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none cursor-pointer"
                            >
                              <option value="text-left">Left</option>
                              <option value="text-center">Center</option>
                              <option value="text-right">Right</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-3.5">
                          {renderColorInput(
                            'Font Color',
                            selectedElement.styling?.textColor || '#000000',
                            (color) => updateSelectedProperty('textColor', color, true)
                          )}
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Letter Spacing (px)</label>
                            <input
                              type="number"
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.letterSpacing || 0}
                              onChange={(e) => updateSelectedProperty('letterSpacing', Number(e.target.value), true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 3. Shape customization fields */}
                    {selectedElement.type === 'shape' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Shape Customizations</h4>
                        
                        {renderColorInput(
                          'Background Fill Color',
                          selectedElement.styling?.bgColor || '#3B82F6',
                          (color) => updateSelectedProperty('bgColor', color, true)
                        )}

                        <div className="grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Border Style</label>
                            <select
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.borderStyle || 'solid'}
                              onChange={(e) => updateSelectedProperty('borderStyle', e.target.value, true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none cursor-pointer"
                            >
                              <option value="solid">Solid border</option>
                              <option value="none">No Border</option>
                            </select>
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Border Radius (px)</label>
                            <input
                              type="number"
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.borderRadius || 8}
                              onChange={(e) => updateSelectedProperty('borderRadius', Number(e.target.value), true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                        </div>

                        {renderColorInput(
                          'Border Stroke Color',
                          selectedElement.styling?.borderColor || '#1D4ED8',
                          (color) => updateSelectedProperty('borderColor', color, true)
                        )}
                      </div>
                    )}

                    {/* 4. Table properties and spacing */}
                    {selectedElement.type === 'items_table' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Items Table Settings</h4>
                        
                        {renderColorInput(
                          'Header Theme Background',
                          selectedElement.styling?.headerBgColor || '#007BFF',
                          (color) => updateSelectedProperty('headerBgColor', color, true)
                        )}

                        {renderColorInput(
                          'Alternate Row Fill',
                          selectedElement.styling?.alternateRowColor || '#F9FAFB',
                          (color) => updateSelectedProperty('alternateRowColor', color, true)
                        )}

                        <div className="grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Cell Spacing (px)</label>
                            <input
                              type="number"
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.cellSpacing || 4}
                              onChange={(e) => updateSelectedProperty('cellSpacing', Number(e.target.value), true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Row Spacing (px)</label>
                            <input
                              type="number"
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.rowSpacing || 10}
                              onChange={(e) => updateSelectedProperty('rowSpacing', Number(e.target.value), true)}
                              className="w-full text-xs px-2 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                        </div>

                        {/* Add Line Items Section */}
                        <div className="pt-2 border-t border-slate-100">
                          <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-3">Manage Line Items</h4>
                          <div className="space-y-3.5 max-h-60 overflow-y-auto pr-1">
                            {items.map((item, index) => (
                              <div key={item.id} className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 relative">
                                <div className="flex justify-between items-center">
                                  <span className="text-[10px] font-bold text-slate-400 font-mono"># {index + 1}</span>
                                  <button
                                    onClick={() => handleDeleteItem(item.id)}
                                    className="text-rose-500 hover:text-rose-600 transition-colors p-1 cursor-pointer"
                                    title="Delete Item"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div>
                                  <label className="block text-[8px] text-slate-450 uppercase mb-0.5 font-bold">Item Name</label>
                                  <input
                                    type="text"
                                    value={item.name}
                                    onChange={(e) => handleUpdateItem(item.id, 'name', e.target.value)}
                                    className="w-full text-xs px-2 py-1 border border-slate-200 rounded focus:outline-none font-semibold text-slate-800"
                                  />
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                  <div>
                                    <label className="block text-[8px] text-slate-450 uppercase mb-0.5 font-bold">Quantity</label>
                                    <input
                                      type="number"
                                      value={item.quantity}
                                      onChange={(e) => handleUpdateItem(item.id, 'quantity', Number(e.target.value))}
                                      className="w-full text-xs px-2 py-1 border border-slate-200 rounded focus:outline-none font-semibold text-slate-800"
                                    />
                                  </div>
                                  <div>
                                    <label className="block text-[8px] text-slate-450 uppercase mb-0.5 font-bold">Price ({details.currency})</label>
                                    <input
                                      type="number"
                                      value={item.price}
                                      onChange={(e) => handleUpdateItem(item.id, 'price', Number(e.target.value))}
                                      className="w-full text-xs px-2 py-1 border border-slate-200 rounded focus:outline-none font-semibold text-slate-800 animate-none font-mono"
                                    />
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                          <button
                            onClick={handleAddItem}
                            className="w-full mt-3 py-2.5 bg-slate-900 hover:bg-blue-600 text-white text-xs font-bold rounded-xl transition-all flex items-center justify-center gap-1 cursor-pointer shadow-sm hover:shadow active:scale-98"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Add Line Item
                          </button>
                        </div>
                      </div>
                    )}

                    {/* 5. Watermark elements */}
                    {selectedElement.type === 'watermark' && (
                      <div className="space-y-4">
                        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest border-b pb-1">Watermark Settings</h4>
                        
                        <div>
                          <label className="block text-[9px] text-slate-550 uppercase mb-1">Watermark Display Text</label>
                          <input
                            type="text"
                            disabled={selectedElement.locked}
                            value={selectedElement.styling?.watermarkText || ''}
                            onChange={(e) => updateSelectedProperty('watermarkText', e.target.value, true)}
                            className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none focus:border-brand-blue"
                            placeholder="e.g. ORIGINAL COPY"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-3.5">
                          <div>
                            <label className="block text-[9px] text-slate-550 uppercase mb-1">Font Size (px)</label>
                            <input
                              type="number"
                              disabled={selectedElement.locked}
                              value={selectedElement.styling?.watermarkSize || 48}
                              onChange={(e) => updateSelectedProperty('watermarkSize', Number(e.target.value), true)}
                              className="w-full text-xs px-2.5 py-1.5 border border-slate-200 rounded-lg focus:outline-none"
                            />
                          </div>
                          {renderColorInput(
                            'Watermark Color',
                            selectedElement.styling?.textColor || '#007BFF',
                            (color) => updateSelectedProperty('textColor', color, true)
                          )}
                        </div>
                        <div>
                          <div className="flex justify-between items-center mb-1">
                            <label className="block text-[10px] font-bold text-slate-500 uppercase">Watermark Opacity</label>
                            <span className="text-[10px] font-mono font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                              {Math.round((selectedElement.styling?.watermarkOpacity !== undefined ? selectedElement.styling.watermarkOpacity : 0.08) * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min="0"
                            max="0.5"
                            step="0.01"
                            value={selectedElement.styling?.watermarkOpacity !== undefined ? selectedElement.styling.watermarkOpacity : 0.08}
                            onChange={(e) => updateSelectedProperty('watermarkOpacity', Number(e.target.value), true)}
                            className="w-full accent-brand-blue"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

      </div>

      <Footer />
    </div>
  );
}
