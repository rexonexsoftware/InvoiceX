import { upiQrForDocument } from './upi';
/**
 * Builds the data object that uploaded HTML templates are rendered with.
 *
 * This is the single source of truth for template placeholders. It is used by the real
 * invoice screen (InvoiceMockup), the drag-and-drop editor (CustomizePage), the Templates
 * page thumbnails and the admin preview, so every place renders a template identically.
 *
 * The full list of placeholders is documented in docs/TEMPLATES.md.
 */

// ---------- Amount in words (Indian numbering: thousand, lakh, crore) ----------
const WORDS = {
  0: '', 1: 'One', 2: 'Two', 3: 'Three', 4: 'Four', 5: 'Five', 6: 'Six', 7: 'Seven', 8: 'Eight', 9: 'Nine',
  10: 'Ten', 11: 'Eleven', 12: 'Twelve', 13: 'Thirteen', 14: 'Fourteen', 15: 'Fifteen', 16: 'Sixteen',
  17: 'Seventeen', 18: 'Eighteen', 19: 'Nineteen', 20: 'Twenty', 30: 'Thirty', 40: 'Forty', 50: 'Fifty',
  60: 'Sixty', 70: 'Seventy', 80: 'Eighty', 90: 'Ninety'
};
const GROUPS = ['', 'Thousand', 'Lakh', 'Crore'];

const formatTens = (num) => {
  if (num < 20) return WORDS[num];
  const digit = num % 10;
  return WORDS[Math.floor(num / 10) * 10] + (digit ? ' ' + WORDS[digit] : '');
};

const formatHundreds = (num) => {
  const hundred = Math.floor(num / 100);
  const remainder = num % 100;
  return (hundred ? WORDS[hundred] + ' Hundred' : '') + (remainder ? (hundred ? ' and ' : '') + formatTens(remainder) : '');
};

export function convertNumberToWords(amount) {
  amount = Number(amount) || 0;
  if (amount === 0) return 'Zero Rupees only';

  let integerPart = Math.floor(amount);
  const decimalPart = Math.round((amount - integerPart) * 100);
  let wordStr;

  if (integerPart > 0) {
    const parts = [integerPart % 1000];
    integerPart = Math.floor(integerPart / 1000);
    while (integerPart > 0) {
      parts.push(integerPart % 100);
      integerPart = Math.floor(integerPart / 100);
    }
    const partsWords = [];
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] > 0) {
        const partWord = i === 0 ? formatHundreds(parts[i]) : formatTens(parts[i]);
        partsWords.unshift(partWord + (GROUPS[i] ? ' ' + GROUPS[i] : ''));
      }
    }
    wordStr = partsWords.join(' ') + ' Rupees';
  } else {
    wordStr = 'Zero Rupees';
  }

  if (decimalPart > 0) wordStr += ' and ' + formatTens(decimalPart) + ' Paise';
  return wordStr + ' only';
}

// ---------- Formatting helpers ----------
export function formatMoney(value, currency = '₹') {
  const n = Number(value) || 0;
  return `${currency} ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

const PAYMENT_TERMS = {
  'due-on-receipt': 'Due on receipt',
  'net-15': 'Net 15 days',
  'net-30': 'Net 30 days',
  'net-45': 'Net 45 days',
  'net-60': 'Net 60 days',
};

const stateCode = (s) => {
  const str = String(s || '').trim().toLowerCase();
  const m = str.match(/^(\d+)/);
  return m ? m[1] : str;
};

/**
 * @param {object} doc - { company, client, details, items, totals, notes, terms, signature }
 *   totals is the object calculated by DocumentContext (subtotal, taxAmount, cgstAmount, ...).
 */
export function buildTemplateData({ company = {}, client = {}, details = {}, items = [], totals = {}, notes = '', terms = '', signature = '' }) {
  const currency = details.currency || '₹';
  const money = (v) => formatMoney(v, currency);
  const isQuotation = details.docType === 'quotation';
  const gstEnabled = !!details.gstEnabled;

  const num = (v) => Number(v) || 0;

  // Show the split the calculation actually produced. Only when there is no tax yet, fall back
  // to the same state rule DocumentContext uses (a missing state counts as inter-state).
  const splitTax = num(totals.cgstAmount) + num(totals.sgstAmount);
  const interTax = num(totals.igstAmount);
  const sellerCode = stateCode(company.state);
  const supplyCode = stateCode(details.placeOfSupply || client.state);
  const sameState = splitTax > 0 || interTax > 0
    ? splitTax >= interTax
    : !!sellerCode && !!supplyCode && sellerCode === supplyCode;
  const subtotal = num(totals.subtotal);
  const discountAmount = num(totals.discountAmount);
  const taxAmount = num(totals.taxAmount);
  const taxable = totals.taxableAmount !== undefined ? num(totals.taxableAmount) : Math.max(0, subtotal - discountAmount);
  const grandTotal = num(totals.grandTotal);
  const paid = num(totals.paidAmount);
  const balance = totals.balanceDue !== undefined ? num(totals.balanceDue) : grandTotal - paid;

  const upi = upiQrForDocument({ company, details, totals });

  const docTitle = isQuotation ? 'Quotation' : (gstEnabled ? 'Tax Invoice' : 'Invoice');
  const dueLabel = isQuotation ? 'Valid Until' : 'Due Date';
  const dueValue = isQuotation ? (details.validityDate || '') : (details.dueDate || '');

  return {
    // Document
    doc_title: docTitle,
    doc_type: isQuotation ? 'Quotation' : 'Invoice',
    is_quotation: isQuotation,
    is_invoice: !isQuotation,
    gst_enabled: gstEnabled,
    invoice_number: details.number || '',
    invoice_date: formatDate(details.date),
    due_date: formatDate(dueValue),
    due_label: dueLabel,
    valid_until: formatDate(details.validityDate),
    place_of_supply: details.placeOfSupply || client.state || '',
    payment_terms: PAYMENT_TERMS[details.paymentTerms] || details.paymentTerms || '',
    status: details.status || '',

    // Parties (raw objects: company.name, company.gstNumber, client.address, ...)
    company,
    client,
    details,

    // Money (pre-formatted with currency)
    currency,
    subtotal: money(subtotal),
    discount: money(discountAmount),
    taxable_amount: money(taxable),
    tax: money(taxAmount),
    cgst: money(totals.cgstAmount),
    sgst: money(totals.sgstAmount),
    igst: money(totals.igstAmount),
    cess: money(totals.cessAmount),
    shipping: money(totals.shippingCharge),
    other_charges: money(totals.otherCharge),
    round_off: money(totals.roundingAdjustment),
    grand_total: money(grandTotal),
    amount_paid: money(paid),
    balance_due: money(balance),
    amount_in_words: convertNumberToWords(grandTotal),
    tax_rate: `${num(details.taxPercentage) || 18}%`,

    // Flags for {% if %} blocks (true/false)
    has_discount: discountAmount > 0,
    show_cgst_sgst: gstEnabled && sameState,
    show_igst: gstEnabled && !sameState,
    has_cess: num(totals.cessAmount) > 0,
    has_shipping: num(totals.shippingCharge) > 0,
    has_other_charges: num(totals.otherCharge) > 0,
    has_round_off: Math.abs(num(totals.roundingAdjustment)) > 0.001,
    has_payment: paid > 0,

    // UPI payment QR (only on unpaid rupee invoices with a UPI ID): <img src="{{ upi_qr }}">
    has_upi_qr: !!upi,
    upi_qr: upi ? upi.src : '',
    upi_id: company.upiId || '',
    upi_amount: upi ? money(upi.amount) : '',

    notes,
    terms,
    signature,

    items: items.map((item, idx) => {
      const qty = num(item.quantity);
      const rate = num(item.price);
      const disc = num(item.discount);
      const itemTaxable = Math.max(0, qty * rate - disc);
      const taxRate = num(item.tax) || num(details.taxPercentage);
      return {
        ...item,
        index: idx,
        index_1: idx + 1,
        hsn: item.hsnCode || '',
        quantity: qty,
        price: money(rate),
        discount: money(disc),
        has_discount: disc > 0,
        taxable: money(itemTaxable),
        tax: gstEnabled ? `${taxRate}%` : '0%',
        tax_amount: money(gstEnabled ? itemTaxable * taxRate / 100 : 0),
        total: money(itemTaxable + (gstEnabled ? itemTaxable * taxRate / 100 : 0)), // incl. GST
        amount: money(item.amount !== undefined ? item.amount : itemTaxable),
      };
    }),
  };
}
