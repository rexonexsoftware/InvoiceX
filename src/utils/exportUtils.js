import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

/**
 * Exports a DOM element as a crisp, multi-page PDF using html2canvas & jsPDF.
 */
export async function downloadAsPDF(element, filename = 'document.pdf', pageSize = 'a4', orientation = 'portrait') {
  if (!element) return;
  
  // High scale for print-quality text rendering
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff'
  });
  
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  
  const format = pageSize.toLowerCase() === 'letter' ? 'letter' : 'a4';
  const pdf = new jsPDF({
    orientation: orientation.toLowerCase() === 'landscape' ? 'landscape' : 'portrait',
    unit: 'mm',
    format: format
  });
  
  const pdfWidth = pdf.internal.pageSize.getWidth();
  const pdfHeight = pdf.internal.pageSize.getHeight();
  
  pdf.addImage(imgData, 'JPEG', 0, 0, pdfWidth, pdfHeight);
  pdf.save(filename);
}

/**
 * Downloads a DOM element as a PNG or JPEG image.
 */
export async function downloadAsImage(element, filename = 'document', format = 'png') {
  if (!element) return;
  
  const canvas = await html2canvas(element, {
    scale: 2,
    useCORS: true,
    logging: false,
    backgroundColor: '#ffffff'
  });
  
  const mimeType = format === 'png' ? 'image/png' : 'image/jpeg';
  const extension = format === 'png' ? 'png' : 'jpg';
  
  const imgData = canvas.toDataURL(mimeType);
  const link = document.createElement('a');
  link.download = `${filename}.${extension}`;
  link.href = imgData;
  link.click();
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
