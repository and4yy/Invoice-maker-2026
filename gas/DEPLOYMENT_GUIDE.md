# MS GLOBAL — Invoice & Estimate Management Deployment Guide

## 1. Live Web App (AI Studio / Google Workspace OAuth)
This React + TypeScript application connects directly to your Google account:
1. Click **Sign in with Google** and grant access to Google Sheets, Google Drive, and Gmail.
2. On first sign-in, the app automatically creates **MS GLOBAL - Invoice & Estimate DB** in your Google Drive with all 11 required tabs:
   - `Company_Settings`, `Users`, `Customers`, `Products_Services`, `Invoices`, `Invoice_Items`, `Invoice_Payments`, `Estimates`, `Estimate_Items`, `Document_Counters`, `Activity_Logs`.
3. The first signed-in Google account is registered as **Administrator**.
4. Open **Company Settings** to upload your logo (saved to `MS GLOBAL Assets` in Drive) and configure bank details, tax rules, currencies, and numbering prefixes.

## 2. Google Apps Script Web App Deployment (`gas/`)
If you also want to host the standalone Google Apps Script Web App inside Google Workspace:
1. Open [script.google.com](https://script.google.com) and create a new project named **MS GLOBAL Invoicing**.
2. Copy `Code.gs`, `Database.gs`, `Numbering.gs`, `PdfService.gs`, `AuthAndEmail.gs`, and `appsscript.json` from `/gas/`.
3. Run `ensureDatabaseSchema_()` once from the Apps Script editor to authorize Sheets, Drive, and Mail permissions and initialize the 11-sheet database.
4. Click **Deploy → New deployment → Web app**:
   - **Execute as:** Me (the Administrator deploying the script, so `LockService` and `SpreadsheetApp` operate under a single authoritative database owner).
   - **Who has access:** Anyone with Google account (or *Anyone within your Google Workspace organization* for internal company use).
5. Note on `Session.getActiveUser().getEmail()`: In consumer `@gmail.com` accounts, `Session.getActiveUser().getEmail()` is only populated when the user runs under the same Google Workspace domain or grants explicit consent. For consumer Gmail teams, use the Firebase/Google Sign-In OAuth client included in this web app.

## 3. Verification & Testing Checklist
- [ ] Initial 11-tab Google Sheets creation & header formatting
- [ ] Company logo upload to Google Drive & persistence
- [ ] Company settings persistence (bank info blank unless configured)
- [ ] Customer creation, editing, and profile totals
- [ ] Product/service catalogue creation and selection in line items
- [ ] Invoice creation with automatic `INV-YYYY-0001` numbering
- [ ] Sequential numbering protection & year rollover check
- [ ] Line total, overall discount, optional tax, additional charges, balance due math
- [ ] Multiple partial payments & automatic status transition (`Unpaid` → `Partially Paid` → `Paid` / `Overdue`)
- [ ] Estimate creation, status updates, and Convert to Invoice (preserving estimate & preventing duplicate conversion unless permitted)
- [ ] Multi-page A4 PDF export with repeating headers
- [ ] WhatsApp click-to-chat formatting & Gmail email delivery with PDF attachment
- [ ] Role-based access restriction (Staff vs Administrator)
- [ ] Data persistence after browser refresh
