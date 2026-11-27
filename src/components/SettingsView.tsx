import React, { useState } from 'react';
import { CloudUpload, RotateCcw, Save, ShieldAlert } from 'lucide-react';
import { CompanySettings, ShareMode } from '../types';
import { uploadFileToDrive } from '../services/googleWorkspaceService';
import { ConfirmDialog } from './ConfirmDialog';
import { useLanguage } from '../i18n';

interface SettingsViewProps {
  settings: CompanySettings;
  isAdmin: boolean;
  onSaveSettings: (updated: CompanySettings) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  isAdmin,
  onSaveSettings,
  onNotify,
}) => {
  const { t } = useLanguage();
  const [form, setForm] = useState<CompanySettings>(settings);
  const [additionalCurrenciesText, setAdditionalCurrenciesText] = useState(
    (settings.additional_currencies || []).join(', ')
  );
  const [isUploadingLogo, setIsUploadingLogo] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmSaveOpen, setConfirmSaveOpen] = useState(false);

  if (!isAdmin) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 max-w-lg mx-auto mt-8">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">{t.settings.adminRequired}</h2>
        <p className="text-sm text-slate-600">{t.settings.adminOnlyDesc}</p>
      </div>
    );
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      onNotify(t.settings.logoTypeErr, 'error');
      return;
    }

    try {
      setIsUploadingLogo(true);
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error('Failed to read image file'));
        reader.readAsDataURL(file);
      });

      const uploaded = await uploadFileToDrive({
        blob: file,
        fileName: `ms-global-logo-${Date.now()}-${file.name}`,
        mimeType: file.type,
        folderType: 'assets',
        shareMode: 'private',
      });

      setForm((prev) => ({
        ...prev,
        logo_drive_file_id: uploaded.fileId,
        logo_data_url: dataUrl,
      }));
      onNotify(t.settings.logoUploadedToast, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Logo upload failed', 'error');
    } finally {
      setIsUploadingLogo(false);
    }
  };

  const handleConfirmSave = async () => {
    try {
      setIsSaving(true);
      const parsedCurrencies = additionalCurrenciesText
        .split(',')
        .map((c) => c.trim().toUpperCase())
        .filter((c) => c.length > 0 && c !== form.default_currency.toUpperCase());

      const updated: CompanySettings = {
        ...form,
        additional_currencies: Array.from(new Set(parsedCurrencies)),
      };
      await onSaveSettings(updated);
      setConfirmSaveOpen(false);
      onNotify(t.settings.savedToast, 'success');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save settings', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {t.settings.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.settings.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={() => setConfirmSaveOpen(true)}
          className="min-h-[42px] px-5 py-2 text-sm font-semibold bg-[#0F2744] text-white rounded-xl hover:bg-[#193B66] inline-flex items-center justify-center gap-2"
        >
          <Save className="w-4 h-4" />
          <span>{t.settings.saveSettings}</span>
        </button>
      </div>

      {/* Logo & Identity */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <h2 className="text-base font-semibold text-slate-900">{t.settings.logoAndProfile}</h2>

        <div className="flex flex-col sm:flex-row sm:items-center gap-4 p-4 bg-slate-50 border border-slate-200 rounded-xl">
          <img
            src={form.logo_data_url || '/assets/aistudio/MS_Global_logo_39be3aac.svg'}
            alt="Company logo preview"
            referrerPolicy="no-referrer"
            className="h-14 w-auto object-contain bg-white border border-slate-200 rounded-lg p-2"
          />
          <div className="flex-1 space-y-2">
            <div className="text-xs text-slate-600">
              {form.logo_drive_file_id
                ? t.settings.logoDriveStored.replace('{id}', form.logo_drive_file_id.slice(0, 12))
                : t.settings.logoDefaultDesc}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="min-h-[38px] px-3.5 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-800 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1.5">
                <CloudUpload className="w-4 h-4 text-[#2563EB]" />
                <span>{isUploadingLogo ? t.settings.uploadingLogo : t.settings.uploadLogo}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoUpload}
                  disabled={isUploadingLogo}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() =>
                  setForm({
                    ...form,
                    logo_drive_file_id: '',
                    logo_data_url: '/assets/aistudio/MS_Global_logo_39be3aac.svg',
                  })
                }
                className="min-h-[38px] px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.settings.resetDefault}</span>
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.companyName}
            </label>
            <input
              type="text"
              value={form.company_name}
              onChange={(e) => setForm({ ...form, company_name: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.registrationNumber}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.registration_number}
              onChange={(e) => setForm({ ...form, registration_number: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.contactNumber}
            </label>
            <input
              type="tel"
              dir="ltr"
              value={form.contact_number}
              onChange={(e) => setForm({ ...form, contact_number: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.emailOptional}
            </label>
            <input
              type="email"
              dir="ltr"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder={t.settings.leaveBlank}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.websiteOptional}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.website}
              onChange={(e) => setForm({ ...form, website: e.target.value })}
              placeholder="https://..."
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.taxRegOptional}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.tax_registration_number}
              onChange={(e) => setForm({ ...form, tax_registration_number: e.target.value })}
              placeholder={t.settings.onlyIfEntered}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.sloganOptional}
            </label>
            <input
              type="text"
              value={form.slogan}
              onChange={(e) => setForm({ ...form, slogan: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.businessAddress}
            </label>
            <textarea
              rows={2}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Bank & Payment Instructions */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">{t.settings.bankSection}</h2>
          <p className="text-xs text-slate-500">{t.settings.bankSectionSub}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.bankName}
            </label>
            <input
              type="text"
              value={form.bank_name}
              onChange={(e) => setForm({ ...form, bank_name: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.bankAccountName}
            </label>
            <input
              type="text"
              value={form.bank_account_name}
              onChange={(e) => setForm({ ...form, bank_account_name: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.bankAccountNumber}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.bank_account_number}
              onChange={(e) => setForm({ ...form, bank_account_number: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.bankBranch}
            </label>
            <input
              type="text"
              value={form.bank_branch}
              onChange={(e) => setForm({ ...form, bank_branch: e.target.value })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.paymentInstructions}
            </label>
            <textarea
              rows={2}
              value={form.payment_instructions}
              onChange={(e) => setForm({ ...form, payment_instructions: e.target.value })}
              placeholder={t.settings.paymentInstrPlaceholder}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      {/* Tax, Currencies, Numbering & Sharing Controls */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-5">
        <h2 className="text-base font-semibold text-slate-900">{t.settings.taxCurrencySection}</h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.defaultCurrency}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.default_currency}
              onChange={(e) => setForm({ ...form, default_currency: e.target.value.toUpperCase() })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.additionalCurrencies}
            </label>
            <input
              type="text"
              dir="ltr"
              value={additionalCurrenciesText}
              onChange={(e) => setAdditionalCurrenciesText(e.target.value)}
              placeholder="USD, EUR"
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
        </div>

        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3">
          <label className="flex items-center gap-2.5 text-sm font-semibold text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={form.tax_enabled}
              onChange={(e) => setForm({ ...form, tax_enabled: e.target.checked })}
              className="w-4 h-4 rounded border-slate-300"
            />
            <span>{t.settings.enableTaxDefault}</span>
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.settings.taxLabel}
              </label>
              <input
                type="text"
                value={form.tax_label}
                onChange={(e) => setForm({ ...form, tax_label: e.target.value })}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-1.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                {t.settings.taxRate}
              </label>
              <input
                type="number"
                dir="ltr"
                inputMode="decimal"
                min="0"
                step="any"
                value={form.tax_rate}
                onChange={(e) => setForm({ ...form, tax_rate: parseFloat(e.target.value) || 0 })}
                className="w-full min-h-[44px] sm:min-h-[40px] px-3 py-1.5 text-base sm:text-sm bg-white border border-slate-300 rounded-lg font-mono-num"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.invoicePrefix}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.invoice_prefix}
              onChange={(e) => setForm({ ...form, invoice_prefix: e.target.value.toUpperCase() })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.invoiceStart}
            </label>
            <input
              type="number"
              dir="ltr"
              min="1"
              value={form.invoice_start_number}
              onChange={(e) =>
                setForm({ ...form, invoice_start_number: parseInt(e.target.value, 10) || 1 })
              }
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.estimatePrefix}
            </label>
            <input
              type="text"
              dir="ltr"
              value={form.estimate_prefix}
              onChange={(e) => setForm({ ...form, estimate_prefix: e.target.value.toUpperCase() })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.estimateStart}
            </label>
            <input
              type="number"
              dir="ltr"
              min="1"
              value={form.estimate_start_number}
              onChange={(e) =>
                setForm({ ...form, estimate_start_number: parseInt(e.target.value, 10) || 1 })
              }
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg font-mono-num"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.drivePolicy}
            </label>
            <select
              value={form.default_share_mode}
              onChange={(e) => setForm({ ...form, default_share_mode: e.target.value as ShareMode })}
              className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
            >
              <option value="private">{t.settings.policyPrivate}</option>
              <option value="anyoneWithLink">{t.settings.policyPublic}</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={form.allow_duplicate_estimate_conversion}
                onChange={(e) =>
                  setForm({ ...form, allow_duplicate_estimate_conversion: e.target.checked })
                }
                className="w-4 h-4 rounded border-slate-300"
              />
              <span>{t.settings.allowDuplicateConv}</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.defaultInvTerms}
            </label>
            <textarea
              rows={3}
              value={form.default_invoice_terms}
              onChange={(e) => setForm({ ...form, default_invoice_terms: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              {t.settings.defaultEstTerms}
            </label>
            <textarea
              rows={3}
              value={form.default_estimate_terms}
              onChange={(e) => setForm({ ...form, default_estimate_terms: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
            />
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={confirmSaveOpen}
        title={t.settings.confirmTitle}
        description={t.settings.confirmDesc}
        confirmLabel={t.settings.saveSettings}
        isBusy={isSaving}
        onConfirm={handleConfirmSave}
        onCancel={() => setConfirmSaveOpen(false)}
      />
    </div>
  );
};
