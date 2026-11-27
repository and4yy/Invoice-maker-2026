/**
 * MS GLOBAL — Invoice & Estimate Management Web App
 * Google Apps Script Entry Point (Code.gs)
 */

function doGet(e) {
  var template = HtmlService.createTemplateFromFile('Index');
  return template
    .evaluate()
    .setTitle('MS GLOBAL — Invoice & Estimate Management')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function apiBootstrap() {
  var user = requireAuthorizedUser_();
  ensureDatabaseSchema_();
  return getFullDatabaseState_(user);
}

function apiSaveSettings(settingsObj) {
  var user = requireAdminUser_();
  return saveSettingsRecord_(settingsObj, user);
}

function apiSaveUser(userObj) {
  var actor = requireAdminUser_();
  return saveUserRecord_(userObj, actor);
}

function apiSaveCustomer(customerObj) {
  var user = requireAuthorizedUser_();
  return saveCustomerRecord_(customerObj, user);
}

function apiSaveProduct(productObj) {
  var user = requireAuthorizedUser_();
  return saveProductRecord_(productObj, user);
}

function apiSaveInvoice(invoiceObj, isNew, initialPayment) {
  var user = requireAuthorizedUser_();
  return saveInvoiceWithLock_(invoiceObj, isNew, initialPayment, user);
}

function apiRecordPayment(invoiceId, paymentObj) {
  var user = requirePaymentPermission_();
  return recordPaymentWithLock_(invoiceId, paymentObj, user);
}

function apiSaveEstimate(estimateObj, isNew) {
  var user = requireAuthorizedUser_();
  return saveEstimateWithLock_(estimateObj, isNew, user);
}

function apiConvertEstimateToInvoice(estimateId) {
  var user = requireAuthorizedUser_();
  return convertEstimateToInvoiceWithLock_(estimateId, user);
}

function apiArchiveDocument(entityType, entityId) {
  var user = requireAdminUser_();
  return archiveDocumentRecord_(entityType, entityId, user);
}

function apiUploadLogo(base64Data, mimeType, fileName) {
  var user = requireAdminUser_();
  return uploadLogoToDrive_(base64Data, mimeType, fileName, user);
}

function apiGenerateAndSavePdf(kind, docId, shareMode) {
  var user = requireAuthorizedUser_();
  return generateDocumentPdfToDrive_(kind, docId, shareMode, user);
}

function apiSendDocumentEmail(kind, docId, toEmail, subject, bodyText, attachPdf) {
  var user = requireAuthorizedUser_();
  return sendDocumentEmail_(kind, docId, toEmail, subject, bodyText, attachPdf, user);
}
