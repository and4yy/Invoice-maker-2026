import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  BarChart3,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  FilePlus2,
  FileText,
  History,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  RefreshCw,
  Settings,
  Shield,
  Users,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  AppUser,
  CompanySettings,
  Customer,
  DatabaseState,
  Estimate,
  EstimateStatus,
  Invoice,
  InvoicePayment,
  NavSection,
  ProductService,
  ShareMode,
} from './types';
import { getAccessToken, googleSignIn, initAuth, logout } from './services/authService';
import {
  allocateNextDocumentNumber,
  appendActivityLog,
  findOrCreateSpreadsheet,
  loadDatabase,
  recordInvoicePayment,
  saveCompanySettings,
  saveCustomerRecord,
  saveEstimateRecord,
  saveInvoiceRecord,
  saveProductRecord,
  saveUserRecord,
  SHEET_NAMES,
} from './services/googleWorkspaceService';
import { addDaysISO, calcDocumentTotals, computeInvoiceStatus, todayISO } from './utils/formatters';
import { DashboardView } from './components/DashboardView';
import { InvoiceEditor } from './components/InvoiceEditor';
import { EstimateEditor } from './components/EstimateEditor';
import { EstimateHistoryView, InvoiceHistoryView } from './components/HistoryView';
import { CustomersView } from './components/CustomersView';
import { ProductsView } from './components/ProductsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { UsersView } from './components/UsersView';
import { DocumentPreviewModal } from './components/DocumentPreviewModal';
import { useLanguage } from './i18n';

export default function App() {
  const { lang, toggleLang, t, translateRole } = useLanguage();
  const [needsAuth, setNeedsAuth] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);

  const [db, setDb] = useState<DatabaseState | null>(null);
  const [sheetMap, setSheetMap] = useState<Record<string, number>>({});
  const [isLoadingDb, setIsLoadingDb] = useState(false);
  const [dbError, setDbError] = useState<string | null>(null);

  const [nav, setNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [editingInvoice, setEditingInvoice] = useState<Invoice | null>(null);
  const [editingEstimate, setEditingEstimate] = useState<Estimate | null>(null);

  const [previewState, setPreviewState] = useState<{
    open: boolean;
    kind: 'INVOICE' | 'ESTIMATE';
    id: string;
  }>({ open: false, kind: 'INVOICE', id: '' });

  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => {
      setToast((curr) => (curr?.msg === msg ? null : curr));
    }, 4500);
  }, []);

  const bootstrapDatabase = useCallback(async (user: User) => {
    const email = (user.email || '').toLowerCase();
    const displayName = user.displayName || email;
    try {
      setIsLoadingDb(true);
      setDbError(null);
      const { spreadsheetId, spreadsheetUrl, sheetMap: map } = await findOrCreateSpreadsheet(
        email,
        displayName
      );
      setSheetMap(map);
      const loaded = await loadDatabase(spreadsheetId, spreadsheetUrl);
      setDb(loaded);
    } catch (err: any) {
      const message = err?.message || 'Failed to connect to Google Sheets database.';
      if (message === 'AUTH_REQUIRED' || message === 'AUTH_EXPIRED') {
        setNeedsAuth(true);
      } else {
        setDbError(message);
      }
    } finally {
      setIsLoadingDb(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user) => {
        setFirebaseUser(user);
        setNeedsAuth(false);
        bootstrapDatabase(user);
      },
      (user) => {
        setFirebaseUser(user);
        setNeedsAuth(true);
      }
    );
    return () => unsubscribe();
  }, [bootstrapDatabase]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    setDbError(null);
    try {
      const res = await googleSignIn();
      setFirebaseUser(res.user);
      setNeedsAuth(false);
      await bootstrapDatabase(res.user);
    } catch (err: any) {
      if (err?.code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setDbError(
          `Domain "${host}" must be added to Firebase Authentication Authorized Domains & Google OAuth origins to sign in from this link.`
        );
      } else {
        setDbError(err?.message || t.googleSignInFailed);
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    setDb(null);
    setFirebaseUser(null);
    setNeedsAuth(true);
  };

  const refreshDb = useCallback(async () => {
    if (!db) return;
    try {
      setIsLoadingDb(true);
      const reloaded = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
      setDb(reloaded);
      notify(t.syncedMsg, 'success');
    } catch (err: any) {
      if (err?.message === 'AUTH_EXPIRED' || err?.message === 'AUTH_REQUIRED') {
        setNeedsAuth(true);
      } else {
        notify(err?.message || t.syncFailed, 'error');
      }
    } finally {
      setIsLoadingDb(false);
    }
  }, [db, notify, t.syncedMsg, t.syncFailed]);

  // Resolve current AppUser from Users sheet; allow any signed-in link user automatically
  const currentUser = useMemo<AppUser | null>(() => {
    if (!db || !firebaseUser?.email) return null;
    const email = firebaseUser.email.toLowerCase().trim();
    const matched = db.users.find((u) => u.email.toLowerCase().trim() === email);
    if (matched) return matched;
    const hasActiveAdmin = db.users.some(
      (u) => u.role === 'Administrator' && u.status === 'Active'
    );
    const now = new Date().toISOString();
    return {
      user_id: 'link-user',
      email,
      name: firebaseUser.displayName || email,
      role: hasActiveAdmin ? 'Staff' : 'Administrator',
      status: 'Active',
      can_record_payments: true,
      created_at: now,
      updated_at: now,
      last_login: now,
    };
  }, [db, firebaseUser]);

  const isAdmin = currentUser?.role === 'Administrator';

  // Handlers
  const handleSaveInvoice = async (
    invoice: Invoice,
    isNew: boolean,
    initialPayment?: InvoicePayment | null,
    saveNewCustomer?: Customer | null
  ): Promise<Invoice> => {
    if (!db || !currentUser) throw new Error('Database not connected');

    if (saveNewCustomer) {
      await saveCustomerRecord(
        db.spreadsheetId,
        saveNewCustomer,
        currentUser.email,
        currentUser.role
      );
    }

    let finalInvoice = { ...invoice };
    if (isNew || !finalInvoice.invoice_number) {
      finalInvoice.invoice_number = await allocateNextDocumentNumber(
        db.spreadsheetId,
        'INVOICE',
        db.settings
      );
    }

    await saveInvoiceRecord(
      db.spreadsheetId,
      sheetMap,
      finalInvoice,
      currentUser.email,
      currentUser.role,
      isNew
    );

    if (initialPayment && initialPayment.amount > 0) {
      const paymentWithNum = {
        ...initialPayment,
        invoice_number: finalInvoice.invoice_number,
      };
      finalInvoice = await recordInvoicePayment(
        db.spreadsheetId,
        finalInvoice,
        paymentWithNum,
        currentUser.email,
        currentUser.role
      );
    }

    const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
    setDb(updatedDb);
    const persisted =
      updatedDb.invoices.find((i) => i.invoice_id === finalInvoice.invoice_id) || finalInvoice;
    setEditingInvoice(persisted);
    return persisted;
  };

  const handleRecordPayment = async (
    invoice: Invoice,
    payment: InvoicePayment
  ): Promise<Invoice> => {
    if (!db || !currentUser) throw new Error('Database not connected');
    if (currentUser.role !== 'Administrator' && !currentUser.can_record_payments) {
      throw new Error('You do not have permission to record payments.');
    }
    const updated = await recordInvoicePayment(
      db.spreadsheetId,
      invoice,
      payment,
      currentUser.email,
      currentUser.role
    );
    const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
    setDb(updatedDb);
    const persisted =
      updatedDb.invoices.find((i) => i.invoice_id === updated.invoice_id) || updated;
    setEditingInvoice(persisted);
    return persisted;
  };

  const handleSaveEstimate = async (
    estimate: Estimate,
    isNew: boolean,
    saveNewCustomer?: Customer | null
  ): Promise<Estimate> => {
    if (!db || !currentUser) throw new Error('Database not connected');

    if (saveNewCustomer) {
      await saveCustomerRecord(
        db.spreadsheetId,
        saveNewCustomer,
        currentUser.email,
        currentUser.role
      );
    }

    const finalEstimate = { ...estimate };
    if (isNew || !finalEstimate.estimate_number) {
      finalEstimate.estimate_number = await allocateNextDocumentNumber(
        db.spreadsheetId,
        'ESTIMATE',
        db.settings
      );
    }

    await saveEstimateRecord(
      db.spreadsheetId,
      sheetMap,
      finalEstimate,
      currentUser.email,
      currentUser.role,
      isNew
    );

    const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
    setDb(updatedDb);
    const persisted =
      updatedDb.estimates.find((e) => e.estimate_id === finalEstimate.estimate_id) || finalEstimate;
    setEditingEstimate(persisted);
    return persisted;
  };

  const handleConvertEstimateToInvoice = async (estimate: Estimate) => {
    if (!db || !currentUser) return;
    if (
      estimate.converted_invoice_id &&
      !(isAdmin && db.settings.allow_duplicate_estimate_conversion)
    ) {
      notify(
        `Estimate ${estimate.estimate_number} has already been converted to Invoice ${estimate.converted_invoice_number}.`,
        'error'
      );
      return;
    }

    try {
      const newInvoiceId = crypto.randomUUID();
      const newInvoiceNumber = await allocateNextDocumentNumber(
        db.spreadsheetId,
        'INVOICE',
        db.settings
      );
      const today = todayISO();
      const newItems = estimate.items.map((it, idx) => ({
        ...it,
        item_id: crypto.randomUUID(),
        parent_id: newInvoiceId,
        line_order: idx + 1,
      }));
      const totals = calcDocumentTotals({
        items: newItems,
        overallDiscount: estimate.overall_discount,
        taxEnabled: estimate.tax_enabled,
        taxRate: estimate.tax_rate,
        additionalCharges: estimate.additional_charges,
      });

      const newInvoice: Invoice = {
        invoice_id: newInvoiceId,
        invoice_number: newInvoiceNumber,
        invoice_date: today,
        due_date: addDaysISO(today, 14),
        customer_id: estimate.customer_id,
        customer_name: estimate.customer_name,
        customer_contact: estimate.customer_contact,
        customer_email: estimate.customer_email,
        customer_address: estimate.customer_address,
        customer_reg_no: estimate.customer_reg_no,
        reference_po: '',
        currency: estimate.currency,
        subtotal: totals.subtotal,
        overall_discount: totals.overallDiscount,
        tax_enabled: estimate.tax_enabled,
        tax_rate: totals.taxRate,
        tax_amount: totals.taxAmount,
        additional_charges: totals.additionalCharges,
        grand_total: totals.grandTotal,
        amount_paid: 0,
        balance_due: totals.grandTotal,
        payment_status: computeInvoiceStatus(totals.grandTotal, 0, addDaysISO(today, 14)),
        notes: estimate.notes,
        terms: db.settings.default_invoice_terms || estimate.terms,
        source_estimate_id: estimate.estimate_id,
        source_estimate_number: estimate.estimate_number,
        pdf_drive_file_id: '',
        pdf_drive_link: '',
        share_mode: db.settings.default_share_mode || 'private',
        archived: false,
        created_by: currentUser.email,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
        items: newItems,
        payments: [],
      };

      await saveInvoiceRecord(
        db.spreadsheetId,
        sheetMap,
        newInvoice,
        currentUser.email,
        currentUser.role,
        true
      );

      const updatedEstimate: Estimate = {
        ...estimate,
        status: 'Converted to Invoice',
        converted_invoice_id: newInvoiceId,
        converted_invoice_number: newInvoiceNumber,
        updated_at: new Date().toISOString(),
      };
      await saveEstimateRecord(
        db.spreadsheetId,
        sheetMap,
        updatedEstimate,
        currentUser.email,
        currentUser.role,
        false
      );

      await appendActivityLog(db.spreadsheetId, {
        user_email: currentUser.email,
        user_role: currentUser.role,
        action: 'CONVERT_ESTIMATE',
        entity_type: 'Estimate',
        entity_id: estimate.estimate_id,
        entity_number: estimate.estimate_number,
        details: `Converted Estimate ${estimate.estimate_number} to Invoice ${newInvoiceNumber}`,
      });

      const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
      setDb(updatedDb);
      setEditingInvoice(
        updatedDb.invoices.find((i) => i.invoice_id === newInvoiceId) || newInvoice
      );
      setNav('create-invoice');
      notify(
        `Converted ${estimate.estimate_number} → Invoice ${newInvoiceNumber}`,
        'success'
      );
    } catch (err: any) {
      notify(err?.message || 'Conversion failed', 'error');
    }
  };

  const handleDuplicateInvoice = (inv: Invoice) => {
    const newId = crypto.randomUUID();
    const today = todayISO();
    const clone: Invoice = {
      ...inv,
      invoice_id: '',
      invoice_number: '',
      invoice_date: today,
      due_date: addDaysISO(today, 14),
      amount_paid: 0,
      balance_due: inv.grand_total,
      payment_status: 'Unpaid',
      source_estimate_id: '',
      source_estimate_number: '',
      pdf_drive_file_id: '',
      pdf_drive_link: '',
      archived: false,
      payments: [],
      items: inv.items.map((it, idx) => ({
        ...it,
        item_id: crypto.randomUUID(),
        parent_id: newId,
        line_order: idx + 1,
      })),
    };
    setEditingInvoice(clone);
    setNav('create-invoice');
  };

  const handleDuplicateEstimate = (est: Estimate) => {
    const newId = crypto.randomUUID();
    const today = todayISO();
    const clone: Estimate = {
      ...est,
      estimate_id: '',
      estimate_number: '',
      estimate_date: today,
      valid_until: addDaysISO(today, 30),
      status: 'Draft',
      converted_invoice_id: '',
      converted_invoice_number: '',
      pdf_drive_file_id: '',
      pdf_drive_link: '',
      archived: false,
      items: est.items.map((it, idx) => ({
        ...it,
        item_id: crypto.randomUUID(),
        parent_id: newId,
        line_order: idx + 1,
      })),
    };
    setEditingEstimate(clone);
    setNav('create-estimate');
  };

  const handleDriveLinked = async (
    fileId: string,
    webViewLink: string,
    shareMode: ShareMode
  ) => {
    if (!db || !currentUser) return;
    if (previewState.kind === 'INVOICE') {
      const inv = db.invoices.find((i) => i.invoice_id === previewState.id);
      if (!inv) return;
      const updated = {
        ...inv,
        pdf_drive_file_id: fileId,
        pdf_drive_link: webViewLink,
        share_mode: shareMode,
      };
      await saveInvoiceRecord(
        db.spreadsheetId,
        sheetMap,
        updated,
        currentUser.email,
        currentUser.role,
        false
      );
    } else {
      const est = db.estimates.find((e) => e.estimate_id === previewState.id);
      if (!est) return;
      const updated = {
        ...est,
        pdf_drive_file_id: fileId,
        pdf_drive_link: webViewLink,
        share_mode: shareMode,
      };
      await saveEstimateRecord(
        db.spreadsheetId,
        sheetMap,
        updated,
        currentUser.email,
        currentUser.role,
        false
      );
    }
    const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
    setDb(updatedDb);
  };

  const previewDoc = useMemo(() => {
    if (!db || !previewState.open) return null;
    if (previewState.kind === 'INVOICE') {
      return db.invoices.find((i) => i.invoice_id === previewState.id) || null;
    }
    return db.estimates.find((e) => e.estimate_id === previewState.id) || null;
  }, [db, previewState]);

  const previewCustomer = useMemo(() => {
    if (!db || !previewDoc) return undefined;
    return db.customers.find(
      (c) =>
        c.customer_id === previewDoc.customer_id ||
        c.name.toLowerCase() === previewDoc.customer_name.toLowerCase()
    );
  }, [db, previewDoc]);

  const navigateTo = (section: NavSection) => {
    if (section === 'create-invoice') {
      setEditingInvoice(null);
    } else if (section === 'create-estimate') {
      setEditingEstimate(null);
    }
    setNav(section);
    setMobileMenuOpen(false);
  };

  // Sign-In View
  if (needsAuth || !getAccessToken()) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-4">
        <div className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-sm p-8 space-y-6">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={toggleLang}
              className="min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold border border-slate-200 text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <Languages className="w-3.5 h-3.5 text-[#0F2744]" />
              <span>{t.switchLabel}</span>
            </button>
          </div>
          <div className="flex flex-col items-center text-center">
            <img
              src="/assets/aistudio/MS_Global_logo_39be3aac.svg"
              alt="MS GLOBAL"
              referrerPolicy="no-referrer"
              className="h-16 w-auto object-contain mb-4"
            />
            <h1 className="text-xl font-bold text-[#0F2744]">MS GLOBAL</h1>
            <p className="text-xs text-slate-500 mt-1">{t.appTitle}</p>
            <p className="text-xs text-slate-500 mt-0.5">{t.regShort}</p>
          </div>

          <div className="border-t border-b border-slate-100 py-4 text-xs text-slate-600 space-y-1.5">
            <p>
              {t.signInDescPrefix} <strong>{t.googleSheets}</strong> {t.databaseWord}{' '}
              <strong>{t.googleDrive}</strong> {t.pdfLogoStorage}{' '}
              <strong>{t.gmailWord}</strong> {t.deliveryWord}
            </p>
          </div>

          {dbError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{dbError}</span>
            </div>
          )}

          <div className="flex flex-col items-center gap-3">
            <button
              type="button"
              onClick={handleLogin}
              disabled={isLoggingIn}
              className="gsi-material-button w-full"
            >
              <div className="gsi-material-button-state"></div>
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    ></path>
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    ></path>
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    ></path>
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    ></path>
                    <path fill="none" d="M0 0h48v48H0z"></path>
                  </svg>
                </div>
                <span className="gsi-material-button-contents">
                  {isLoggingIn ? t.connectingWorkspace : t.signInGoogle}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Loading DB State
  if (isLoadingDb && !db) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex flex-col items-center justify-center p-6 text-center">
        <RefreshCw className="w-8 h-8 text-[#0F2744] animate-spin mb-3" />
        <h2 className="text-base font-bold text-slate-900">{t.initializingDb}</h2>
        <p className="text-xs text-slate-500 mt-1">{t.verifyingSheets}</p>
      </div>
    );
  }

  // Error State
  if (dbError && !db) {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-center">
          <AlertCircle className="w-10 h-10 text-red-600 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">{t.unableToLoadDb}</h2>
          <p className="text-xs text-slate-600">{dbError}</p>
          <div className="flex gap-2 justify-center">
            <button
              type="button"
              onClick={() => firebaseUser && bootstrapDatabase(firebaseUser)}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold bg-[#0F2744] text-white rounded-xl"
            >
              {t.retryConnection}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="min-h-[42px] px-4 py-2 text-xs font-medium border border-slate-300 rounded-xl"
            >
              {t.signOut}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Access Denied only if user is explicitly marked Disabled in Users sheet
  if (db && currentUser && currentUser.status === 'Disabled') {
    return (
      <div className="min-h-screen bg-[#F4F6F9] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-center">
          <Shield className="w-10 h-10 text-red-600 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">{t.accessRestricted}</h2>
          <p className="text-xs text-slate-600">
            {t.accountLabel} <strong>{firebaseUser?.email}</strong> {t.currentlyDisabled}.{' '}
            {t.contactAdmin}
          </p>
          <button
            type="button"
            onClick={handleLogout}
            className="min-h-[42px] px-4 py-2 text-xs font-semibold bg-[#0F2744] text-white rounded-xl"
          >
            {t.signOut}
          </button>
        </div>
      </div>
    );
  }

  if (!db || !currentUser) return null;

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.FC<{ className?: string }>;
    adminOnly?: boolean;
  }> = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'create-invoice', label: t.nav['create-invoice'], icon: PlusCircle },
    { id: 'invoice-history', label: t.nav['invoice-history'], icon: History },
    { id: 'create-estimate', label: t.nav['create-estimate'], icon: FilePlus2 },
    { id: 'estimate-history', label: t.nav['estimate-history'], icon: FileCheck2 },
    { id: 'customers', label: t.nav.customers, icon: Users },
    { id: 'products', label: t.nav.products, icon: Package },
    { id: 'reports', label: t.nav.reports, icon: BarChart3 },
    { id: 'settings', label: t.nav.settings, icon: Settings, adminOnly: true },
    { id: 'users', label: t.nav.users, icon: Shield, adminOnly: true },
  ];

  const visibleNavItems = navItems.filter((item) => !item.adminOnly || isAdmin);

  return (
    <div className="min-h-screen bg-[#F4F6F9] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:start-0 bg-[#0F2744] text-white z-30">
        <div className="p-5 border-b border-white/10 flex items-center gap-3">
          <img
            src={db.settings.logo_data_url || '/assets/aistudio/MS_Global_logo_39be3aac.svg'}
            alt={db.settings.company_name}
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain bg-white rounded-md p-1"
          />
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight truncate">
              {db.settings.company_name}
            </div>
            <div className="text-[11px] text-slate-300 font-mono-num truncate">
              {db.settings.registration_number}
            </div>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = nav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#2563EB] text-white font-semibold'
                    : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <button
            type="button"
            onClick={toggleLang}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 flex items-center gap-2"
          >
            <Languages className="w-4 h-4 shrink-0" />
            <span>{t.switchLabel}</span>
          </button>

          <div className="px-3 py-2 bg-white/5 rounded-xl flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">{currentUser.name}</div>
              <div className="text-[11px] text-slate-300 truncate">{translateRole(currentUser.role)}</div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              title={t.signOut}
              className="p-2 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Sticky Top App Bar (52px) */}
      <header className="lg:hidden sticky top-0 z-30 h-[52px] bg-[#0F2744] text-white px-4 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <img
            src={db.settings.logo_data_url || '/assets/aistudio/MS_Global_logo_39be3aac.svg'}
            alt={db.settings.company_name}
            referrerPolicy="no-referrer"
            className="h-7 w-auto object-contain bg-white rounded px-1 py-0.5 shrink-0"
          />
          <span className="text-sm font-bold truncate">{db.settings.company_name}</span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            aria-label={t.switchLabel}
            className="min-h-[36px] px-2.5 py-1 text-xs font-semibold rounded-lg bg-white/10 hover:bg-white/20 text-white"
          >
            {t.shortToggle}
          </button>
          <button
            type="button"
            onClick={refreshDb}
            aria-label={t.syncSheets}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10"
          >
            <RefreshCw className={`w-4 h-4 ${isLoadingDb ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label={t.menuMobile}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 lg:ps-64 flex flex-col min-w-0">
        {/* Desktop Top Utility Strip */}
        <div className="hidden lg:flex items-center justify-between px-8 py-3.5 bg-white border-b border-slate-200">
          <div className="text-xs text-slate-500">
            {visibleNavItems.find((n) => n.id === nav)?.label}
          </div>
          <div className="flex items-center gap-3">
            {db.spreadsheetUrl && (
              <a
                href={db.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-medium text-slate-600 hover:text-[#0F2744] inline-flex items-center gap-1"
              >
                <span>{t.googleSheetDb}</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
            <button
              type="button"
              onClick={refreshDb}
              disabled={isLoadingDb}
              className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoadingDb ? 'animate-spin' : ''}`} />
              <span>{isLoadingDb ? t.syncing : t.syncSheets}</span>
            </button>
          </div>
        </div>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 lg:pb-10">
          {nav === 'dashboard' && (
            <DashboardView
              db={db}
              onNavigate={navigateTo}
              onPreviewInvoice={(inv) =>
                setPreviewState({ open: true, kind: 'INVOICE', id: inv.invoice_id })
              }
              onPreviewEstimate={(est) =>
                setPreviewState({ open: true, kind: 'ESTIMATE', id: est.estimate_id })
              }
            />
          )}

          {nav === 'create-invoice' && (
            <InvoiceEditor
              initialInvoice={editingInvoice}
              customers={db.customers}
              products={db.products}
              settings={db.settings}
              currentUser={currentUser}
              onSaveInvoice={handleSaveInvoice}
              onRecordPayment={handleRecordPayment}
              onPreview={(inv) =>
                setPreviewState({ open: true, kind: 'INVOICE', id: inv.invoice_id })
              }
              onCancel={() => navigateTo('invoice-history')}
              onNotify={notify}
            />
          )}

          {nav === 'invoice-history' && (
            <InvoiceHistoryView
              invoices={db.invoices}
              settings={db.settings}
              isAdmin={isAdmin}
              onCreateNew={() => navigateTo('create-invoice')}
              onView={(inv) =>
                setPreviewState({ open: true, kind: 'INVOICE', id: inv.invoice_id })
              }
              onEdit={(inv) => {
                setEditingInvoice(inv);
                setNav('create-invoice');
              }}
              onDuplicate={handleDuplicateInvoice}
              onArchive={async (inv) => {
                await saveInvoiceRecord(
                  db.spreadsheetId,
                  sheetMap,
                  { ...inv, archived: true },
                  currentUser.email,
                  currentUser.role,
                  false
                );
                await appendActivityLog(db.spreadsheetId, {
                  user_email: currentUser.email,
                  user_role: currentUser.role,
                  action: 'ARCHIVE_INVOICE',
                  entity_type: 'Invoice',
                  entity_id: inv.invoice_id,
                  entity_number: inv.invoice_number,
                  details: `Archived invoice ${inv.invoice_number}`,
                });
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
              }}
              onNotify={notify}
            />
          )}

          {nav === 'create-estimate' && (
            <EstimateEditor
              initialEstimate={editingEstimate}
              customers={db.customers}
              products={db.products}
              settings={db.settings}
              currentUser={currentUser}
              onSaveEstimate={handleSaveEstimate}
              onConvertToInvoice={handleConvertEstimateToInvoice}
              onPreview={(est) =>
                setPreviewState({ open: true, kind: 'ESTIMATE', id: est.estimate_id })
              }
              onCancel={() => navigateTo('estimate-history')}
              onNotify={notify}
            />
          )}

          {nav === 'estimate-history' && (
            <EstimateHistoryView
              estimates={db.estimates}
              settings={db.settings}
              isAdmin={isAdmin}
              onCreateNew={() => navigateTo('create-estimate')}
              onView={(est) =>
                setPreviewState({ open: true, kind: 'ESTIMATE', id: est.estimate_id })
              }
              onEdit={(est) => {
                setEditingEstimate(est);
                setNav('create-estimate');
              }}
              onDuplicate={handleDuplicateEstimate}
              onUpdateStatus={async (est, newStatus: EstimateStatus) => {
                await saveEstimateRecord(
                  db.spreadsheetId,
                  sheetMap,
                  { ...est, status: newStatus },
                  currentUser.email,
                  currentUser.role,
                  false
                );
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
                notify(`Estimate ${est.estimate_number} marked as ${newStatus}`, 'success');
              }}
              onConvertToInvoice={handleConvertEstimateToInvoice}
              onArchive={async (est) => {
                await saveEstimateRecord(
                  db.spreadsheetId,
                  sheetMap,
                  { ...est, archived: true },
                  currentUser.email,
                  currentUser.role,
                  false
                );
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
              }}
              onNotify={notify}
            />
          )}

          {nav === 'customers' && (
            <CustomersView
              customers={db.customers}
              invoices={db.invoices}
              estimates={db.estimates}
              settings={db.settings}
              onSaveCustomer={async (cust) => {
                await saveCustomerRecord(
                  db.spreadsheetId,
                  cust,
                  currentUser.email,
                  currentUser.role
                );
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
              }}
              onPreviewInvoice={(inv) =>
                setPreviewState({ open: true, kind: 'INVOICE', id: inv.invoice_id })
              }
              onPreviewEstimate={(est) =>
                setPreviewState({ open: true, kind: 'ESTIMATE', id: est.estimate_id })
              }
              onNotify={notify}
            />
          )}

          {nav === 'products' && (
            <ProductsView
              products={db.products}
              settings={db.settings}
              onSaveProduct={async (prod) => {
                await saveProductRecord(
                  db.spreadsheetId,
                  prod,
                  currentUser.email,
                  currentUser.role
                );
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
              }}
              onNotify={notify}
            />
          )}

          {nav === 'reports' && <ReportsView db={db} onNotify={notify} />}

          {nav === 'settings' && (
            <SettingsView
              settings={db.settings}
              isAdmin={isAdmin}
              onSaveSettings={async (updated: CompanySettings) => {
                await saveCompanySettings(
                  db.spreadsheetId,
                  updated,
                  currentUser.email,
                  currentUser.role
                );
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
              }}
              onNotify={notify}
            />
          )}

          {nav === 'users' && (
            <UsersView
              users={db.users}
              currentUser={currentUser}
              onSaveUser={async (u) => {
                await saveUserRecord(db.spreadsheetId, u, currentUser.email, currentUser.role);
                const updatedDb = await loadDatabase(db.spreadsheetId, db.spreadsheetUrl);
                setDb(updatedDb);
              }}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (64px) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 items-center">
        <button
          type="button"
          onClick={() => navigateTo('dashboard')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'dashboard' ? 'text-[#0F2744] font-semibold' : 'text-slate-500'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span className="text-[10px] mt-1">{t.homeMobile}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('invoice-history')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'invoice-history' ? 'text-[#0F2744] font-semibold' : 'text-slate-500'
          }`}
        >
          <FileText className="w-5 h-5" />
          <span className="text-[10px] mt-1">{t.invoicesMobile}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('create-invoice')}
          className="flex flex-col items-center justify-center h-full text-[#2563EB] font-semibold"
        >
          <PlusCircle className="w-6 h-6" />
          <span className="text-[10px] mt-0.5">{t.newInvMobile}</span>
        </button>
        <button
          type="button"
          onClick={() => navigateTo('estimate-history')}
          className={`flex flex-col items-center justify-center h-full ${
            nav === 'estimate-history' ? 'text-[#0F2744] font-semibold' : 'text-slate-500'
          }`}
        >
          <FileCheck2 className="w-5 h-5" />
          <span className="text-[10px] mt-1">{t.estimatesMobile}</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center h-full text-slate-500"
        >
          <Menu className="w-5 h-5" />
          <span className="text-[10px] mt-1">{t.menuMobile}</span>
        </button>
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex justify-end">
          <div className="w-80 max-w-[85vw] bg-white h-full flex flex-col shadow-xl">
            <div className="p-4 bg-[#0F2744] text-white flex items-center justify-between">
              <div>
                <div className="text-sm font-bold">{db.settings.company_name}</div>
                <div className="text-xs text-slate-300">
                  {currentUser.email} ({translateRole(currentUser.role)})
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium flex items-center gap-3 ${
                      active ? 'bg-[#0F2744] text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="pt-3 mt-3 border-t border-slate-200 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    toggleLang();
                    setMobileMenuOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium text-slate-700 hover:bg-slate-100 flex items-center gap-3"
                >
                  <Languages className="w-4 h-4" />
                  <span>{t.switchLabel}</span>
                </button>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl text-sm font-medium text-red-700 hover:bg-red-50 flex items-center gap-3"
                >
                  <LogOut className="w-4 h-4" />
                  <span>{t.signOut}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Document Preview & Share Modal */}
      <DocumentPreviewModal
        open={previewState.open}
        kind={previewState.kind}
        document={previewDoc}
        customer={previewCustomer}
        settings={db.settings}
        isAdmin={isAdmin}
        onClose={() => setPreviewState({ ...previewState, open: false })}
        onDriveLinked={handleDriveLinked}
        onNotify={notify}
      />

      {/* Toast Notification */}
      {toast && (
        <div className="fixed top-4 end-4 z-[60] max-w-sm bg-white border border-slate-200 shadow-lg rounded-xl px-4 py-3 flex items-center gap-2.5 text-sm">
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          )}
          <span className="font-medium text-slate-800">{toast.msg}</span>
        </div>
      )}
    </div>
  );
}
