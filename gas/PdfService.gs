/**
 * MS GLOBAL — Google Drive & Multi-Page A4 PDF Service (PdfService.gs)
 */

function getOrCreateDriveFolder_(folderName) {
  var folders = DriveApp.getFoldersByName(folderName);
  if (folders.hasNext()) {
    return folders.next();
  }
  return DriveApp.createFolder(folderName);
}

function uploadLogoToDrive_(base64Data, mimeType, fileName, user) {
  var folder = getOrCreateDriveFolder_('MS GLOBAL Assets');
  var cleanBase64 = base64Data.indexOf(',') > -1 ? base64Data.split(',')[1] : base64Data;
  var blob = Utilities.newBlob(Utilities.base64Decode(cleanBase64), mimeType, fileName);
  var file = folder.createFile(blob);

  var ss = getSpreadsheet_();
  logActivity_(ss, user, 'UPLOAD_LOGO', 'Company_Settings', file.getId(), fileName, 'Uploaded company logo to Google Drive');
  return { fileId: file.getId(), webViewLink: file.getUrl() };
}

function generateDocumentPdfToDrive_(kind, docId, shareMode, user) {
  var ss = getSpreadsheet_();
  var settings = readSettingsMap_(ss);
  var doc = kind === 'INVOICE' ? getInvoiceById_(ss, docId) : getEstimateById_(ss, docId);
  if (!doc) throw new Error(kind + ' not found.');

  var html = buildPrintableHtml_(kind, doc, settings);
  var pdfBlob = HtmlService.createHtmlOutput(html).getAs('application/pdf');
  var docNumber = kind === 'INVOICE' ? doc.invoice_number : doc.estimate_number;
  var safeSlug = (settings.company_name || 'MS GLOBAL').replace(/\s+/g, '-');
  pdfBlob.setName(safeSlug + '-' + docNumber + '.pdf');

  var folder = getOrCreateDriveFolder_('MS GLOBAL PDFs');
  var file = folder.createFile(pdfBlob);

  if (shareMode === 'anyoneWithLink') {
    file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } else {
    file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
  }

  logActivity_(ss, user, 'GENERATE_PDF', kind, docId, docNumber, 'Generated PDF in Google Drive (' + file.getName() + ')');
  return { fileId: file.getId(), webViewLink: file.getUrl(), fileName: file.getName() };
}

function buildPrintableHtml_(kind, doc, settings) {
  var isInvoice = kind === 'INVOICE';
  var docNum = isInvoice ? doc.invoice_number : doc.estimate_number;
  var rowsHtml = (doc.items || []).map(function (it, idx) {
    return '<tr>' +
      '<td style="text-align:center">' + (idx + 1) + '</td>' +
      '<td>' + escapeHtml_(it.description) + '</td>' +
      '<td style="text-align:right">' + it.quantity + '</td>' +
      '<td style="text-align:center">' + escapeHtml_(it.unit) + '</td>' +
      '<td style="text-align:right;white-space:nowrap">' + Number(it.unit_price).toFixed(2) + '</td>' +
      '<td style="text-align:right;white-space:nowrap">' + (Number(it.discount) > 0 ? Number(it.discount).toFixed(2) : '—') + '</td>' +
      '<td style="text-align:right;font-weight:bold;white-space:nowrap">' + Number(it.line_total).toFixed(2) + '</td>' +
      '</tr>';
  }).join('');

  return '<!DOCTYPE html><html><head><style>' +
    '@page { size: A4; margin: 15mm; }' +
    'body { font-family: Arial, sans-serif; color: #0f172a; font-size: 11px; }' +
    'table { width: 100%; border-collapse: collapse; margin-top: 14px; }' +
    'thead { display: table-header-group; }' +
    'tr { page-break-inside: avoid; }' +
    'th { background: #0F2744; color: #fff; padding: 7px; text-align: left; font-size: 10px; }' +
    'td { border-bottom: 1px solid #e2e8f0; padding: 7px; }' +
    '</style></head><body>' +
    '<div style="display:flex;justify-content:space-between;border-bottom:1px solid #cbd5e1;padding-bottom:12px;">' +
    '<div><h2 style="margin:0;color:#0F2744;">' + escapeHtml_(settings.company_name) + '</h2>' +
    '<div>Reg. No: ' + escapeHtml_(settings.registration_number) + '</div>' +
    '<div>' + escapeHtml_(settings.address) + '</div>' +
    '<div>Tel: ' + escapeHtml_(settings.contact_number) + '</div>' +
    (settings.email ? '<div>Email: ' + escapeHtml_(settings.email) + '</div>' : '') +
    (settings.website ? '<div>Web: ' + escapeHtml_(settings.website) + '</div>' : '') +
    (settings.tax_registration_number ? '<div>Tax Reg: ' + escapeHtml_(settings.tax_registration_number) + '</div>' : '') +
    '</div>' +
    '<div style="text-align:right;"><h1 style="margin:0;color:#0F2744;">' + kind + '</h1>' +
    '<div style="font-weight:bold;color:#2563EB;">' + escapeHtml_(docNum) + '</div>' +
    '<div>Date: ' + escapeHtml_(isInvoice ? doc.invoice_date : doc.estimate_date) + '</div>' +
    '<div>' + (isInvoice ? 'Due: ' : 'Valid Until: ') + escapeHtml_(isInvoice ? doc.due_date : doc.valid_until) + '</div>' +
    '</div></div>' +
    '<div style="margin-top:14px;"><strong>' + (isInvoice ? 'Bill To:' : 'Prepared For:') + '</strong><br/>' +
    '<strong>' + escapeHtml_(doc.customer_name) + '</strong><br/>' +
    (doc.customer_address ? escapeHtml_(doc.customer_address) + '<br/>' : '') +
    (doc.customer_contact ? 'Tel: ' + escapeHtml_(doc.customer_contact) + ' ' : '') +
    (doc.customer_email ? 'Email: ' + escapeHtml_(doc.customer_email) : '') + '</div>' +
    '<table><thead><tr><th>No.</th><th>Description</th><th style="text-align:right;white-space:nowrap">Qty</th><th style="text-align:center;white-space:nowrap">Unit</th><th style="text-align:right;white-space:nowrap">Unit Price</th><th style="text-align:right;white-space:nowrap">Discount</th><th style="text-align:right;white-space:nowrap">Total</th></tr></thead>' +
    '<tbody>' + rowsHtml + '</tbody></table>' +
    '<div style="margin-top:16px;text-align:right;">' +
    '<div>Subtotal: ' + doc.currency + ' ' + Number(doc.subtotal).toFixed(2) + '</div>' +
    (Number(doc.overall_discount) > 0 ? '<div>Discount: - ' + doc.currency + ' ' + Number(doc.overall_discount).toFixed(2) + '</div>' : '') +
    (doc.tax_enabled ? '<div>Tax: ' + doc.currency + ' ' + Number(doc.tax_amount).toFixed(2) + '</div>' : '') +
    (Number(doc.additional_charges) > 0 ? '<div>Additional Charges: ' + doc.currency + ' ' + Number(doc.additional_charges).toFixed(2) + '</div>' : '') +
    '<div style="font-size:14px;font-weight:bold;color:#0F2744;margin-top:6px;">Grand Total: ' + doc.currency + ' ' + Number(doc.grand_total).toFixed(2) + '</div>' +
    '</div>' +
    '<div style="margin-top:40px;display:flex;justify-content:' + (isInvoice ? 'space-between' : 'flex-end') + ';">' +
    (isInvoice ? '<div>__________________________<br/>Authorized Signature</div>' : '') +
    '<div><strong>Thank you for your business!</strong></div></div>' +
    '</body></html>';
}

function escapeHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
