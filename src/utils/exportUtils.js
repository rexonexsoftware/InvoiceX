import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

// Store reference to native getComputedStyle on module load to avoid recursion
const nativeGetComputedStyle = typeof window !== 'undefined' ? window.getComputedStyle : null;

// Resilient constructor resolvers for bundler compatibility
const html2canvasFn = html2canvas.default || html2canvas;
const getJsPDFConstructor = () => {
  if (typeof jsPDF === 'function') return jsPDF;
  if (jsPDF && typeof jsPDF.jsPDF === 'function') return jsPDF.jsPDF;
  if (jsPDF && typeof jsPDF.default === 'function') return jsPDF.default;
  return jsPDF;
};

function oklabToRgb(L, valA, valB) {
  const l_ = L + 0.3963377774 * valA + 0.2158037573 * valB;
  const m_ = L - 0.1055613458 * valA - 0.0638541728 * valB;
  const s_ = L - 0.0894841775 * valA - 1.2914855480 * valB;

  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const b = -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s;

  const gamma = (c) => {
    return c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
  };

  const R = Math.round(Math.max(0, Math.min(255, gamma(r) * 255)));
  const G = Math.round(Math.max(0, Math.min(255, gamma(g) * 255)));
  const B = Math.round(Math.max(0, Math.min(255, gamma(b) * 255)));

  return { R, G, B };
}

function oklchToRgb(L, C, H) {
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);
  return oklabToRgb(L, a, b);
}

function parseAndConvertColor(colorStr) {
  const clean = colorStr.replace(/,/g, ' ').replace(/\s+/g, ' ').trim();
  const match = clean.match(/(oklch|oklab)\(([^)]+)\)/i);
  if (!match) return 'rgb(0, 0, 0)';
  
  const type = match[1].toLowerCase();
  const partsStr = match[2].trim().split(/\s*\/\s*|\s+/);
  
  const parsePercent = (str, scale = 1) => {
    if (str.endsWith('%')) {
      return (parseFloat(str) / 100) * scale;
    }
    return parseFloat(str);
  };
  
  try {
    const L = parsePercent(partsStr[0], 1);
    const second = parseFloat(partsStr[1] || '0');
    const third = parseFloat(partsStr[2] || '0');
    const alphaStr = partsStr[3];
    const alpha = alphaStr ? parsePercent(alphaStr, 1) : 1;
    
    let R, G, B;
    if (type === 'oklch') {
      const rgb = oklchToRgb(L, second, third);
      R = rgb.R; G = rgb.G; B = rgb.B;
    } else {
      const rgb = oklabToRgb(L, second, third);
      R = rgb.R; G = rgb.G; B = rgb.B;
    }
    
    if (alpha === 1) {
      return `rgb(${R}, ${G}, ${B})`;
    } else {
      return `rgba(${R}, ${G}, ${B}, ${alpha})`;
    }
  } catch (e) {
    return 'rgb(0, 0, 0)';
  }
}

function resolveColorToRgb(colorStr) {
  if (!colorStr) return colorStr;
  if (colorStr.includes('oklch') || colorStr.includes('oklab')) {
    return colorStr.replace(/(oklch|oklab)\([^)]+\)/g, (match) => {
      return parseAndConvertColor(match);
    });
  }
  return colorStr;
}

// Proxies CSSStyleDeclaration to clean computed color property values
function getComputedStyleProxy(el, pseudoEl) {
  const style = nativeGetComputedStyle ? nativeGetComputedStyle(el, pseudoEl) : window.getComputedStyle(el, pseudoEl);
  
  return new Proxy(style, {
    get(target, prop) {
      const val = target[prop];
      if (typeof val === 'string' && (val.includes('oklch') || val.includes('oklab'))) {
        return resolveColorToRgb(val);
      }
      if (typeof val === 'function') {
        if (prop === 'getPropertyValue') {
          return function(propertyName) {
            const rawVal = target.getPropertyValue(propertyName);
            if (typeof rawVal === 'string' && (rawVal.includes('oklch') || rawVal.includes('oklab'))) {
              return resolveColorToRgb(rawVal);
            }
            return rawVal;
          };
        }
        return val.bind(target);
      }
      return val;
    }
  });
}

// Temporarily cleans oklch/oklab colors from stylesheets to prevent html2canvas parsing crashes
function cleanStyleSheets() {
  const originalStyles = [];
  
  for (let i = 0; i < document.styleSheets.length; i++) {
    const sheet = document.styleSheets[i];
    try {
      if (sheet.ownerNode && (sheet.ownerNode.tagName === 'STYLE' || sheet.ownerNode.tagName === 'style')) {
        const ownerNode = sheet.ownerNode;
        const originalText = ownerNode.textContent;
        
        if (originalText.includes('oklch') || originalText.includes('oklab')) {
          // Replace unsupported color space functions with fallback color representation
          const cleanedText = originalText.replace(/(oklch|oklab)\([^)]+\)/g, (match) => {
            return parseAndConvertColor(match);
          });
          
          originalStyles.push({ node: ownerNode, text: originalText });
          ownerNode.textContent = cleanedText;
        }
      }
    } catch (e) {
      console.warn('Could not clean stylesheet:', e);
    }
  }
  
  return () => {
    for (const style of originalStyles) {
      style.node.textContent = style.text;
    }
  };
}

// Snapshot of the document at its real A4 layout size, whatever the zoom on screen
async function captureElement(element) {
  return html2canvasFn(element, {
    scale: 2, // print-quality text
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff',
    windowWidth: Math.max(1280, element.scrollWidth),
    onclone: (doc) => {
      const scaler = doc.getElementById(element.id)?.closest('[data-a4-scaler]');
      if (scaler) { scaler.style.transform = 'none'; scaler.style.marginLeft = '0'; }
    },
  });
}

/**
 * Renders a DOM element to an A4 (or letter) PDF, keeping its proportions, and returns the jsPDF document.
 */
async function renderPdf(element, pageSize = 'a4', orientation = 'portrait') {
  if (!element) throw new Error('Nothing to export.');

  const originalGetComputedStyle = window.getComputedStyle;
  window.getComputedStyle = getComputedStyleProxy;
  const restoreStyles = cleanStyleSheets();

  try {
    const canvas = await captureElement(element);

    const format = pageSize.toLowerCase() === 'letter' ? 'letter' : 'a4';
    const PDFConstructor = getJsPDFConstructor();
    const pdf = new PDFConstructor({
      orientation: orientation.toLowerCase() === 'landscape' ? 'landscape' : 'portrait',
      unit: 'mm',
      format: format
    });

    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = pdf.internal.pageSize.getHeight();

    // Keep the real proportions: full page width, and as many pages as the document needs.
    // (Stretching the picture to fill one page distorted all the text.)
    const pagePx = Math.floor(canvas.width * (pdfHeight / pdfWidth));
    const tolerance = Math.round(pagePx * 0.02); // a few pixels over one page: keep it on one page
    if (canvas.height <= pagePx + tolerance) {
      const h = Math.min(pdfHeight, (canvas.height / canvas.width) * pdfWidth);
      pdf.addImage(canvas.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pdfWidth, h);
      return pdf;
    }
    for (let y = 0, page = 0; y < canvas.height; y += pagePx, page++) {
      const sliceH = Math.min(pagePx, canvas.height - y);
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = sliceH;
      const ctx = slice.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, slice.width, slice.height);
      ctx.drawImage(canvas, 0, y, canvas.width, sliceH, 0, 0, canvas.width, sliceH);
      if (page > 0) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, pdfWidth, (sliceH / canvas.width) * pdfWidth);
    }
    return pdf;
  } finally {
    restoreStyles();
    window.getComputedStyle = originalGetComputedStyle;
  }
}

/**
 * Exports a DOM element as a crisp PDF using html2canvas & jsPDF and downloads it.
 */
export async function downloadAsPDF(element, filename = 'document.pdf', pageSize = 'a4', orientation = 'portrait') {
  try {
    const pdf = await renderPdf(element, pageSize, orientation);
    pdf.save(filename);
  } catch (err) {
    console.error('Failed to generate PDF document:', err);
    throw err;
  }
}

/**
 * Same PDF as downloadAsPDF, returned as a Blob (for email attachments and the phone share menu).
 */
export async function pdfBlob(element, pageSize = 'a4', orientation = 'portrait') {
  const pdf = await renderPdf(element, pageSize, orientation);
  return pdf.output('blob');
}

/**
 * Blob -> base64 string (without the data: prefix), for sending to the server.
 */
export function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '');
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * Downloads a DOM element as a PNG or JPEG image.
 */
export async function downloadAsImage(element, filename = 'document', format = 'png') {
  if (!element) {
    console.error('downloadAsImage: element is null');
    return;
  }
  
  const originalGetComputedStyle = window.getComputedStyle;
  window.getComputedStyle = getComputedStyleProxy;
  const restoreStyles = cleanStyleSheets();
  
  try {
    const canvas = await captureElement(element);

    const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
    const extension = format === 'png' ? 'png' : 'jpg';
    
    const imgData = canvas.toDataURL(mimeType);
    const link = document.createElement('a');
    link.download = `${filename}.${extension}`;
    link.href = imgData;
    link.click();
  } catch (err) {
    console.error('Failed to download image document:', err);
    throw err;
  } finally {
    restoreStyles();
    window.getComputedStyle = originalGetComputedStyle;
  }
}

/**
 * Exports invoice/quotation schema details into an HTML document readable by Microsoft Word (.doc).
 */
export function downloadAsDocx(docData, filename = 'document.doc') {
  const { company, client, details, items, totals, notes, terms, signature } = docData;
  const htmlString = `
    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
    <head><title>Document</title><style>
      body { font-family: Arial, sans-serif; color: #333; }
      .header { border-bottom: 2px solid #007BFF; padding-bottom: 10px; margin-bottom: 20px; }
      .col-grid { width: 100%; }
      .col-half { width: 50%; vertical-align: top; }
      .table-items { width: 100%; border-collapse: collapse; margin-top: 20px; }
      .table-items th { background-color: #007BFF; color: white; padding: 8px; text-align: left; }
      .table-items td { padding: 8px; border-bottom: 1px solid #ddd; }
    </style></head>
    <body>
      <div class="header">
        <h2>${(details?.docType || 'Invoice').toUpperCase()}: ${details?.number || ''}</h2>
        <p>Date: ${details?.date || ''} | Due Date: ${details?.dueDate || ''}</p>
      </div>
      <table class="col-grid">
        <tr>
          <td class="col-half">
            <h3>Billed From:</h3>
            <strong>${company?.name || ''}</strong><br/>
            ${(company?.address || '').replace(/\n/g, '<br/>')}<br/>
            Phone: ${company?.phone || ''}<br/>
            Email: ${company?.email || ''}
          </td>
          <td class="col-half">
            <h3>Billed To:</h3>
            <strong>${client?.name || ''}</strong><br/>
            ${client?.companyName || ''}<br/>
            ${(client?.address || '').replace(/\n/g, '<br/>')}<br/>
            Phone: ${client?.phone || ''}<br/>
            Email: ${client?.email || ''}
          </td>
        </tr>
      </table>
      <table class="table-items">
        <thead>
          <tr><th>Item Description</th><th>Quantity</th><th>Rate</th><th>Total</th></tr>
        </thead>
        <tbody>
          ${(items || []).map(item => `
            <tr>
              <td><strong>${item.name || ''}</strong><br/>${item.description || ''}</td>
              <td>${item.quantity || 0}</td>
              <td>${details?.currency || ''} ${item.price || 0}</td>
              <td>${details?.currency || ''} ${(item.quantity || 0) * (item.price || 0)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      <div style="margin-top: 30px; text-align: right;">
        <p>Subtotal: ${details?.currency || ''} ${totals?.subtotal || 0}</p>
        <p>Tax Amount: ${details?.currency || ''} ${totals?.taxAmount || 0}</p>
        <p><strong>Grand Total: ${details?.currency || ''} ${totals?.grandTotal || 0}</strong></p>
      </div>
      <div style="margin-top: 50px;">
        <p><strong>Terms:</strong> ${terms || ''}</p>
        <p><strong>Notes:</strong> ${notes || ''}</p>
      </div>
    </body>
    </html>
  `;

  const blob = new Blob(['\ufeff' + htmlString], { type: 'application/msword' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
}
