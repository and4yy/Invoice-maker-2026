/**
 * MS GLOBAL — Concurrency-Safe Sequential Document Numbering (Numbering.gs)
 * Uses LockService.getScriptLock() to prevent duplicate numbers under concurrent requests.
 */

function allocateNextDocumentNumber_(ss, docType, prefix, startNumber) {
  var year = new Date().getFullYear();
  var safePrefix = String(prefix || (docType === 'INVOICE' ? 'INV' : 'EST')).trim();
  var minStart = Math.max(1, parseInt(startNumber, 10) || 1);
  var counterKey = docType + '_' + year;

  var countersSheet = ss.getSheetByName('Document_Counters');
  var docSheet = ss.getSheetByName(docType === 'INVOICE' ? 'Invoices' : 'Estimates');

  var lastCounter = 0;
  var counterRowIdx = -1;
  var cLastRow = countersSheet.getLastRow();
  if (cLastRow > 1) {
    var cValues = countersSheet.getRange(2, 1, cLastRow - 1, 5).getValues();
    for (var i = 0; i < cValues.length; i++) {
      if (String(cValues[i][0]) === counterKey) {
        counterRowIdx = i + 2;
        lastCounter = parseInt(cValues[i][3], 10) || 0;
        break;
      }
    }
  }

  // Verify against all existing issued numbers to guarantee zero reuse or collisions
  var maxExisting = 0;
  var dLastRow = docSheet.getLastRow();
  if (dLastRow > 1) {
    var existingNums = docSheet.getRange(2, 2, dLastRow - 1, 1).getValues();
    var pattern = new RegExp('^' + safePrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '-' + year + '-(\\d+)$');
    for (var j = 0; j < existingNums.length; j++) {
      var m = pattern.exec(String(existingNums[j][0]));
      if (m) {
        var n = parseInt(m[1], 10);
        if (n > maxExisting) maxExisting = n;
      }
    }
  }

  var nextNum = Math.max(lastCounter + 1, maxExisting + 1, minStart);
  var padded = ('0000' + nextNum).slice(-4);
  var docNumber = safePrefix + '-' + year + '-' + padded;
  var now = new Date().toISOString();

  if (counterRowIdx > 0) {
    countersSheet.getRange(counterRowIdx, 1, 1, 5).setValues([[counterKey, safePrefix, year, nextNum, now]]);
  } else {
    countersSheet.appendRow([counterKey, safePrefix, year, nextNum, now]);
  }

  return docNumber;
}

function saveInvoiceWithLock_(invoiceObj, isNew, initialPayment, user) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = getSpreadsheet_();
    var settings = readSettingsMap_(ss);
    var now = new Date().toISOString();
    var docId = invoiceObj.invoice_id || Utilities.getUuid();
    var docNumber = invoiceObj.invoice_number;

    if (isNew || !docNumber) {
      docNumber = allocateNextDocumentNumber_(ss, 'INVOICE', settings.invoice_prefix, settings.invoice_start_number);
    }

    // Server-side recalculation for financial integrity
    var items = invoiceObj.items || [];
    var subtotal = 0;
    for (var i = 0; i < items.length; i++) {
      var qty = Math.max(0, Number(items[i].quantity) || 0);
      var price = Math.max(0, Number(items[i].unit_price) || 0);
      var disc = Math.max(0, Number(items[i].discount) || 0);
      var lineTotal = Math.round(Math.max(0, qty * price - disc) * 100) / 100;
      items[i].line_total = lineTotal;
      subtotal += lineTotal;
    }
    subtotal = Math.round(subtotal * 100) / 100;
    var overallDisc = Math.round(Math.max(0, Number(invoiceObj.overall_discount) || 0) * 100) / 100;
    var taxEnabled = String(invoiceObj.tax_enabled) === 'true';
    var taxRate = taxEnabled ? Math.max(0, Number(invoiceObj.tax_rate) || 0) : 0;
    var taxAmount = taxEnabled ? Math.round(Math.max(0, subtotal - overallDisc) * (taxRate / 100) * 100) / 100 : 0;
    var extra = Math.round(Math.max(0, Number(invoiceObj.additional_charges) || 0) * 100) / 100;
    var grandTotal = Math.round(Math.max(0, subtotal - overallDisc + taxAmount + extra) * 100) / 100;

    if (initialPayment && Number(initialPayment.amount) > 0) {
      var paySheet = ss.getSheetByName('Invoice_Payments');
      paySheet.appendRow([
        initialPayment.payment_id || Utilities.getUuid(),
        docId,
        docNumber,
        initialPayment.payment_date || now.slice(0, 10),
        Math.round(Number(initialPayment.amount) * 100) / 100,
        initialPayment.method || 'Bank Transfer',
        initialPayment.reference || '',
        initialPayment.notes || '',
        user.email,
        now
      ]);
    }

    var paidSum = sumInvoicePayments_(ss, docId);
    var balanceDue = Math.round(Math.max(0, grandTotal - paidSum) * 100) / 100;
    var status = computePaymentStatus_(grandTotal, paidSum, invoiceObj.due_date);

    var row = [
      docId, docNumber, invoiceObj.invoice_date, invoiceObj.due_date,
      invoiceObj.customer_id || '', invoiceObj.customer_name, invoiceObj.customer_contact || '',
      invoiceObj.customer_email || '', invoiceObj.customer_address || '', invoiceObj.customer_reg_no || '',
      invoiceObj.reference_po || '', invoiceObj.currency || settings.default_currency || 'MVR',
      subtotal, overallDisc, taxEnabled, taxRate, taxAmount, extra, grandTotal, paidSum, balanceDue, status,
      invoiceObj.notes || '', invoiceObj.terms || '',
      invoiceObj.source_estimate_id || '', invoiceObj.source_estimate_number || '',
      invoiceObj.pdf_drive_file_id || '', invoiceObj.pdf_drive_link || '',
      invoiceObj.share_mode || settings.default_share_mode || 'private',
      Boolean(invoiceObj.archived), invoiceObj.created_by || user.email, invoiceObj.created_at || now, now
    ];

    upsertRowByUniqueId_(ss.getSheetByName('Invoices'), docId, row);
    syncLineItems_(ss.getSheetByName('Invoice_Items'), docId, items);
    logActivity_(ss, user, isNew ? 'CREATE_INVOICE' : 'UPDATE_INVOICE', 'Invoice', docId, docNumber, 'Saved invoice ' + docNumber);

    return { invoice_id: docId, invoice_number: docNumber };
  } finally {
    lock.releaseLock();
  }
}
