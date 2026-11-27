/**
 * MS GLOBAL — Server-Side RBAC & Email Service (AuthAndEmail.gs)
 */

function requireAuthorizedUser_() {
  var email = (Session.getActiveUser().getEmail() || '').toLowerCase().trim();
  if (!email) {
    throw new Error('Authentication required. Deploy the Web App with "Execute as: Me" and "Who has access: Anyone with Google account" or domain users.');
  }
  ensureDatabaseSchema_();
  var ss = getSpreadsheet_();
  var usersSheet = ss.getSheetByName('Users');
  var lastRow = usersSheet.getLastRow();
  if (lastRow <= 1) {
    throw new Error('No users registered in Users sheet.');
  }
  var rows = usersSheet.getRange(2, 1, lastRow - 1, 9).getValues();
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1]).toLowerCase().trim() === email) {
      if (rows[i][4] !== 'Active') {
        throw new Error('Your account is disabled. Contact an Administrator.');
      }
      usersSheet.getRange(i + 2, 9).setValue(new Date().toISOString());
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
  throw new Error('Access denied: ' + email + ' is not authorized in Users sheet.');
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
