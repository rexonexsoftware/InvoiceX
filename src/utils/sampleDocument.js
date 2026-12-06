import { buildTemplateData } from './templateData.js';

/**
 * Sample invoice/quotation used by the admin template previews (built-in and uploaded),
 * so every template is shown with the same realistic data.
 */

export const SAMPLE_COMPANY = {
  logo: '',
  name: 'Acme Digital Solutions Pvt Ltd',
  address: '2nd Floor, 14 MG Road, Bengaluru, Karnataka 560001',
  phone: '+91 98450 12345',
  email: 'billing@acmedigital.in',
  website: 'www.acmedigital.in',
  gstNumber: '29ABCDE1234F1Z5',
  state: '29-Karnataka',
  bankDetails: 'HDFC Bank\nAccount No.: 50100123456789\nIFSC: HDFC0000123',
};

export const SAMPLE_CLIENT = {
  name: 'Priya Sharma',
  companyName: 'Sharma Textiles',
  address: '45 Brigade Road, Bengaluru, Karnataka 560025',
  shippingAddress: '45 Brigade Road, Bengaluru, Karnataka 560025',
  phone: '+91 90030 67890',
  email: 'priya@sharmatextiles.in',
  gstNumber: '29PQRSX6789K1Z2',
  state: '29-Karnataka',
};

export const SAMPLE_ITEMS = [
  { id: 1, name: 'Website Redesign', description: 'UI/UX and frontend development', hsnCode: '998314', quantity: 1, price: 45000, discount: 0, tax: 18 },
  { id: 2, name: 'SEO Optimisation', description: 'On-page SEO for 20 pages', hsnCode: '998361', quantity: 2, price: 7500, discount: 500, tax: 18 },
  { id: 3, name: 'Hosting (12 months)', description: 'Managed cloud hosting', hsnCode: '998315', quantity: 1, price: 6000, discount: 0, tax: 18 },
].map(i => ({ ...i, amount: i.quantity * i.price - i.discount }));

export const SAMPLE_NOTES = 'Thank you for your business!';
export const SAMPLE_TERMS = 'Payment due within 30 days. Late payments attract 1.5% monthly interest.';
export const SAMPLE_SIGNATURE = 'Rahul Mehta';

export function sampleDetails(docType = 'Invoice') {
  const isQuote = String(docType).toLowerCase() === 'quotation';
  return {
    docType: isQuote ? 'quotation' : 'invoice',
    number: isQuote ? 'QT-2026-014' : 'INV-2026-042',
    date: '2026-12-06',
    dueDate: '2027-01-05',
    validityDate: '2026-12-21',
    currency: '₹',
    taxPercentage: 18,
    discount: 0,
    placeOfSupply: '29-Karnataka',
    paymentTerms: 'net-30',
    gstEnabled: true,
    status: 'Issued',
    shippingCharge: 0,
    otherCharge: 0,
    cessRate: 0,
    paidAmount: 0,
  };
}

// Same-state sale, 18% GST split into CGST + SGST
export function sampleTotals() {
  const subtotal = SAMPLE_ITEMS.reduce((s, i) => s + i.quantity * i.price, 0);
  const discountAmount = SAMPLE_ITEMS.reduce((s, i) => s + i.discount, 0);
  const taxableAmount = subtotal - discountAmount;
  const taxAmount = Math.round(taxableAmount * 0.18 * 100) / 100;
  const raw = taxableAmount + taxAmount;
  const grandTotal = Math.round(raw);
  return {
    subtotal,
    discountAmount,
    taxableAmount,
    taxAmount,
    cgstAmount: taxAmount / 2,
    sgstAmount: taxAmount / 2,
    igstAmount: 0,
    cessAmount: 0,
    shippingCharge: 0,
    otherCharge: 0,
    cessRate: 0,
    roundingAdjustment: Math.round((grandTotal - raw) * 100) / 100,
    grandTotal,
    paidAmount: 0,
    balanceDue: grandTotal,
  };
}

// Ready-to-render template data for the sample document (used by previews/thumbnails)
export function sampleTemplateData(docType = 'Invoice') {
  return buildTemplateData({
    company: SAMPLE_COMPANY,
    client: SAMPLE_CLIENT,
    details: sampleDetails(docType),
    items: SAMPLE_ITEMS,
    totals: sampleTotals(),
    notes: SAMPLE_NOTES,
    terms: SAMPLE_TERMS,
    signature: SAMPLE_SIGNATURE,
  });
}
