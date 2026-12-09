import QRCode from 'qrcode';

// Same rule the server uses when the UPI ID is saved.
export const UPI_ID_RE = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z][a-zA-Z0-9.-]{1,48}$/;

const isRupee = (currency) => {
  const c = String(currency || '₹').trim().toUpperCase();
  return c === '₹' || c === 'INR' || c === 'RS' || c === 'RS.';
};

// upi://pay link understood by every UPI app (GPay, PhonePe, Paytm, BHIM, bank apps).
export function upiPayLink({ upiId, payeeName, amount, note }) {
  // The UPI ID goes in as is (it only holds safe characters): several UPI apps
  // do not accept "@" written as %40. Spaces as %20, not "+", for the same reason.
  const parts = [`pa=${upiId}`];
  if (payeeName) parts.push(`pn=${encodeURIComponent(String(payeeName).slice(0, 50))}`);
  if (amount > 0) parts.push(`am=${Number(amount).toFixed(2)}`);
  parts.push('cu=INR');
  if (note) parts.push(`tn=${encodeURIComponent(String(note).slice(0, 80))}`);
  return `upi://pay?${parts.join('&')}`;
}

// The QR as a PNG data URI, drawn synchronously on a canvas so it can go straight into
// both the React preview and uploaded-template HTML. PNG, not SVG: the PDF export
// (html2canvas) cannot draw SVG images. Cached, because the preview re-renders on every keystroke.
const qrCache = new Map();
export function qrPngDataUri(text, scale = 8) {
  if (qrCache.has(text)) return qrCache.get(text);
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'M' });
  const size = modules.size;
  const quiet = 4; // the white margin scanners need around the code
  const px = (size + quiet * 2) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, px, px);
  ctx.fillStyle = '#000';
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (modules.data[y * size + x]) ctx.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
    }
  }
  const uri = canvas.toDataURL('image/png');
  if (qrCache.size > 50) qrCache.clear();
  qrCache.set(text, uri);
  return uri;
}

/**
 * The UPI payment QR for a document, or null when it should not be shown:
 * only invoices, in rupees, with something still owed, a valid UPI ID, and not switched off.
 */
export function upiQrForDocument({ company = {}, details = {}, totals = {} }) {
  const upiId = String(company.upiId || '').trim();
  if (!upiId || !UPI_ID_RE.test(upiId)) return null;
  if (details.docType === 'quotation' || details.hideUpiQr) return null;
  if (!isRupee(details.currency)) return null;
  const status = String(details.status || '');
  if (status === 'Cancelled' || status === 'Paid') return null;
  const grand = Number(totals.grandTotal) || 0;
  const balance = Math.round((totals.balanceDue !== undefined ? Number(totals.balanceDue) || 0 : grand) * 100) / 100;
  if (balance <= 0) return null;
  const link = upiPayLink({
    upiId,
    payeeName: company.name,
    amount: balance,
    note: details.number ? `Invoice ${details.number}` : 'Invoice payment',
  });
  return { upiId, amount: balance, link, src: qrPngDataUri(link) };
}
