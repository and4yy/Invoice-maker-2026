/**
 * MS GLOBAL — Server-Side RBAC & Email Service (AuthAndEmail.gs)
 */

function requireAuthorizedUser_() {
  var email = (Session.getActiveUser().getEmail() || '').toLowerCase().trim();
  ensureDatabaseSchema_();
  var ss = getSpreadsheet_();
  var usersSheet = ss.getSheetByName('Users');
  var lastRow = usersSheet.getLastRow();
  var now = new Date().toISOString();

  if (!email) {
    return {
      user_id: 'link-user',
      email: 'link-user@msglobal.local',
      name: 'Link User',
      role: 'Staff',
      status: 'Active',
      can_record_payments: true
    };
  }

  var rows = lastRow > 1 ? usersSheet.getRange(2, 1, lastRow - 1, 9).getValues() : [];
  var hasActiveAdmin = false;
  for (var i = 0; i < rows.length; i++) {
    if (rows[i][3] === 'Administrator' && rows[i][4] !== 'Disabled') {
      hasActiveAdmin = true;
    }
    if (String(rows[i][1]).toLowerCase().trim() === email) {
      if (rows[i][4] === 'Disabled') {
        throw new Error('Your account is disabled. Contact an Administrator.');
      }
      usersSheet.getRange(i + 2, 9).setValue(now);
      return {
        user_id: rows[i][0],
        email: email,
        name: rows[i][2],
        role: rows[i][3],
        status: rows[i][4],
        can_record_payments: String(rows[i][5]) === 'true'
      };
    }
  }

  var assignedRole = hasActiveAdmin ? 'Staff' : 'Administrator';
  var newId = Utilities.getUuid();
  usersSheet.appendRow([newId, email, email, assignedRole, 'Active', 'true', now, now, now]);
  return {
    user_id: newId,
    email: email,
    name: email,
    role: assignedRole,
    status: 'Active',
    can_record_payments: true
  };
}

function requireAdminUser_() {
  var user = requireAuthorizedUser_();
  if (user.role !== 'Administrator') {
    throw new Error('Forbidden: Administrator role is required.');
  }
  return user;
}

function requirePaymentPermission_() {
  var user = requireAuthorizedUser_();
  if (user.role !== 'Administrator' && !user.can_record_payments) {
    throw new Error('Forbidden: Payment recording is not enabled for your account.');
  }
  return user;
}

function sendDocumentEmail_(kind, docId, toEmail, subject, bodyText, attachPdf, user) {
  if (!toEmail || toEmail.indexOf('@') === -1) {
    throw new Error('Valid recipient email address is required.');
  }
  var ss = getSpreadsheet_();
  var options = {};
  if (attachPdf) {
    var pdfInfo = generateDocumentPdfToDrive_(kind, docId, 'private', user);
    var file = DriveApp.getFileById(pdfInfo.fileId);
    options.attachments = [file.getAs(MimeType.PDF)];
  }
  MailApp.sendEmail(toEmail, subject, bodyText, options);
  logActivity_(ss, user, 'SEND_EMAIL', kind, docId, toEmail, 'Sent ' + kind + ' email to ' + toEmail);
  return { sent: true };
}
