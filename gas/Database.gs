/**
 * MS GLOBAL — Google Sheets Database Setup & Operations (Database.gs)
 */

var DB_PROP_KEY = 'MS_GLOBAL_SPREADSHEET_ID';

var SHEETS_SCHEMA = {
  Company_Settings: ['setting_key', 'setting_value', 'updated_at', 'updated_by'],
  Users: ['user_id', 'email', 'name', 'role', 'status', 'can_record_payments', 'created_at', 'updated_at', 'last_login'],
  Customers: ['customer_id', 'name', 'contact_number', 'whatsapp_number', 'email', 'address', 'registration_number', 'notes', 'created_at', 'updated_at', 'business_name', 'customer_type', 'default_currency'],
  Products_Services: ['product_id', 'code', 'name', 'description', 'unit', 'default_price', 'status', 'track_inventory', 'stock_qty', 'created_at', 'updated_at'],
  Invoices: ['invoice_id', 'invoice_number', 'invoice_date', 'due_date', 'customer_id', 'customer_name', 'customer_contact', 'customer_email', 'customer_address', 'customer_reg_no', 'reference_po', 'currency', 'subtotal', 'overall_discount', 'tax_enabled', 'tax_rate', 'tax_amount', 'additional_charges', 'grand_total', 'amount_paid', 'balance_due', 'payment_status', 'notes', 'terms', 'source_estimate_id', 'source_estimate_number', 'pdf_drive_file_id', 'pdf_drive_link', 'share_mode', 'archived', 'created_by', 'created_at', 'updated_at'],
  Invoice_Items: ['item_id', 'invoice_id', 'line_order', 'product_id', 'description', 'quantity', 'unit', 'unit_price', 'discount', 'line_total'],
  Invoice_Payments: ['payment_id', 'invoice_id', 'invoice_number', 'payment_date', 'amount', 'method', 'reference', 'notes', 'recorded_by', 'created_at'],
  Estimates: ['estimate_id', 'estimate_number', 'estimate_date', 'valid_until', 'customer_id', 'customer_name', 'customer_contact', 'customer_email', 'customer_address', 'customer_reg_no', 'currency', 'subtotal', 'overall_discount', 'tax_enabled', 'tax_rate', 'tax_amount', 'additional_charges', 'grand_total', 'status', 'notes', 'terms', 'converted_invoice_id', 'converted_invoice_number', 'pdf_drive_file_id', 'pdf_drive_link', 'share_mode', 'archived', 'created_by', 'created_at', 'updated_at'],
  Estimate_Items: ['item_id', 'estimate_id', 'line_order', 'product_id', 'description', 'quantity', 'unit', 'unit_price', 'discount', 'line_total'],
  Document_Counters: ['counter_key', 'prefix', 'year', 'last_number', 'updated_at'],
  Activity_Logs: ['log_id', 'timestamp', 'user_email', 'user_role', 'action', 'entity_type', 'entity_id', 'entity_number', 'details']
};

function getSpreadsheet_() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty(DB_PROP_KEY);
  if (ssId) {
    try {
      return SpreadsheetApp.openById(ssId);
    } catch (err) {
      Logger.log('Could not open stored spreadsheet ID: ' + err);
    }
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    props.setProperty(DB_PROP_KEY, active.getId());
    return active;
  }
  var created = SpreadsheetApp.create('MS GLOBAL - Invoice & Estimate DB');
  props.setProperty(DB_PROP_KEY, created.getId());
  return created;
}

/**
 * Run once manually or automatically on bootstrap to create all 11 sheets & headers.
 */
function ensureDatabaseSchema_() {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var ss = getSpreadsheet_();
    var sheetNames = Object.keys(SHEETS_SCHEMA);

    sheetNames.forEach(function (name) {
      var sheet = ss.getSheetByName(name);
      var headers = SHEETS_SCHEMA[name];
      if (!sheet) {
        sheet = ss.insertSheet(name);
      }
      if (sheet.getLastRow() === 0) {
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.getRange(1, 1, 1, headers.length)
          .setBackground('#0F2744')
          .setFontColor('#FFFFFF')
          .setFontWeight('bold');
        sheet.setFrozenRows(1);
      }
    });

    // Seed default Company_Settings if empty
    var settingsSheet = ss.getSheetByName('Company_Settings');
    if (settingsSheet.getLastRow() <= 1) {
      var now = new Date().toISOString();
      var owner = Session.getEffectiveUser().getEmail() || 'admin';
      var defaults = [
        ['company_name', 'MS GLOBAL', now, owner],
        ['registration_number', 'SP26202026', now, owner],
        ['address', 'Vaareyvilla, B. Dharavandhoo, Maldives', now, owner],
        ['contact_number', '+960 7927336', now, owner],
        ['country', 'Maldives', now, owner],
        ['default_currency', 'MVR', now, owner],
        ['additional_currencies', '["USD"]', now, owner],
        ['email', '', now, owner],
        ['website', '', now, owner],
        ['tax_registration_number', '', now, owner],
        ['slogan', '', now, owner],
        ['bank_name', '', now, owner],
        ['bank_account_name', '', now, owner],
        ['bank_account_number', '', now, owner],
        ['bank_branch', '', now, owner],
        ['payment_instructions', '', now, owner],
        ['tax_enabled', 'false', now, owner],
        ['tax_label', 'GST', now, owner],
        ['tax_rate', '8', now, owner],
        ['invoice_prefix', 'INV', now, owner],
        ['invoice_start_number', '1', now, owner],
        ['estimate_prefix', 'EST', now, owner],
        ['estimate_start_number', '1', now, owner],
        ['default_share_mode', 'private', now, owner],
        ['allow_duplicate_estimate_conversion', 'false', now, owner]
      ];
      settingsSheet.getRange(2, 1, defaults.length, 4).setValues(defaults);
    }

    // Seed initial Administrator if Users sheet is empty
    var usersSheet = ss.getSheetByName('Users');
    if (usersSheet.getLastRow() <= 1) {
      var adminEmail = (Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || '').toLowerCase();
      if (adminEmail) {
        var ts = new Date().toISOString();
        usersSheet.appendRow([Utilities.getUuid(), adminEmail, adminEmail, 'Administrator', 'Active', true, ts, ts, ts]);
      }
    }

    // Seed Document_Counters for current year if empty
    var countersSheet = ss.getSheetByName('Document_Counters');
    if (countersSheet.getLastRow() <= 1) {
      var year = new Date().getFullYear();
      var ts2 = new Date().toISOString();
      countersSheet.getRange(2, 1, 2, 5).setValues([
        ['INVOICE_' + year, 'INV', year, 0, ts2],
        ['ESTIMATE_' + year, 'EST', year, 0, ts2]
      ]);
    }

    ensureDefaultCustomers_(ss);
  } finally {
    lock.releaseLock();
  }
}

function ensureDefaultCustomers_(ss) {
  var sheet = ss.getSheetByName('Customers');
  var lastRow = sheet.getLastRow();
  var existingIds = {};
  var existingNames = {};

  if (lastRow > 1) {
    var existing = sheet.getRange(2, 1, lastRow - 1, Math.min(13, sheet.getLastColumn())).getValues();
    for (var i = 0; i < existing.length; i++) {
      if (existing[i][0]) existingIds[String(existing[i][0]).trim()] = true;
      if (existing[i][1]) existingNames[String(existing[i][1]).trim().toLowerCase()] = true;
      if (existing[i][10]) existingNames[String(existing[i][10]).trim().toLowerCase()] = true;
    }
  }

  var now = new Date().toISOString();
  var defaults = [
    ['cust-default-dharavandhoo-council', 'Dharavandhoo Council', '+960 6600002', '+960 6600002', 'info@dharavandhoo.gov.mv', 'Huvandhumaa Magu, B. Dharavandhoo, 06060, Maldives', '', 'Dharavandhoo Island Council', now, now, 'Dharavandhoo Council', 'Government', 'MVR'],
    ['cust-default-dharavandhoo-health-center', 'Dharavandhoo Health Center', '+960 6600040', '+960 6600040', '', 'B. Dharavandhoo, Baa Atoll, Maldives', '', 'Local health centre', now, now, 'Baa Dharavandhoo Health Centre', 'Healthcare', 'MVR'],
    ['cust-default-maldives-islamic-bank', 'Maldives Islamic Bank', '+960 3325555', '+960 3325555', 'info@mib.com.mv', 'Medhuziyaaraidhoshuge, 20097 Medhuziyaarai Magu, Male, Maldives', '', 'Head Office', now, now, 'Maldives Islamic Bank PLC', 'Bank', 'MVR'],
    ['cust-default-dhiraagu', 'Dhiraagu', '+960 3322802', '+960 3322802', '123@dhiraagu.com.mv', 'Dhiraagu Head Office, Ameenee Magu, PO Box 2082, Male 20403, Maldives', '', 'Customer care: 123', now, now, 'Dhivehi Raajjeyge Gulhun PLC', 'Telecommunications', 'MVR'],
    ['cust-default-ooredoo', 'Ooredoo', '+960 9611000', '+960 9611000', '', '10966 Bageechaa Higun, Hulhumale Phase 1, Maldives', '', 'Head Office', now, now, 'Ooredoo Maldives PLC', 'Telecommunications', 'MVR'],
    ['cust-default-maldivian', 'Maldivian', '+960 3331260', '+960 3331260', 'info@iasl.aero', 'Dar Al Eman Building, Ground Floor, Majeedhee Magu, Male, Maldives', '', 'Customer care: 1671', now, now, 'Island Aviation Services Limited', 'Aviation', 'MVR'],
    ['cust-default-stelco', 'STELCO', '+960 3320982', '+960 3320982', 'admin@stelco.com.mv', 'Ameenee Magu, Male 20349, Maldives', '', 'Customer care: 1545', now, now, 'State Electric Company Limited', 'Utilities', 'MVR']
  ];

  var toAppend = [];
  for (var j = 0; j < defaults.length; j++) {
    var row = defaults[j];
    var id = row[0];
    var nameKey = row[1].toLowerCase();
    var bizKey = row[10].toLowerCase();
    if (!existingIds[id] && !existingNames[nameKey] && !existingNames[bizKey]) {
      toAppend.push(row);
      existingIds[id] = true;
      existingNames[nameKey] = true;
      existingNames[bizKey] = true;
    }
  }
  if (toAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, 13).setValues(toAppend);
  }
}

function upsertRowByUniqueId_(sheet, idValue, rowValues) {
  var lastRow = sheet.getLastRow();
  if (lastRow > 1) {
    var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
    for (var i = 0; i < ids.length; i++) {
      if (String(ids[i][0]) === String(idValue)) {
        sheet.getRange(i + 2, 1, 1, rowValues.length).setValues([rowValues]);
        return;
      }
    }
  }
  sheet.appendRow(rowValues);
}

function logActivity_(ss, user, action, entityType, entityId, entityNumber, details) {
  var logSheet = ss.getSheetByName('Activity_Logs');
  logSheet.appendRow([
    Utilities.getUuid(),
    new Date().toISOString(),
    user.email,
    user.role,
    action,
    entityType,
    entityId,
    entityNumber,
    details
  ]);
}
