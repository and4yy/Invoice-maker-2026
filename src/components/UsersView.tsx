import React, { useState } from 'react';
import { Edit3, Plus, Shield, ShieldAlert, X } from 'lucide-react';
import { AppUser, UserRole, UserStatus } from '../types';
import { formatDisplayDate } from '../utils/formatters';
import { useLanguage } from '../i18n';

interface UsersViewProps {
  users: AppUser[];
  currentUser: AppUser;
  onSaveUser: (user: AppUser) => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const UsersView: React.FC<UsersViewProps> = ({
  users,
  currentUser,
  onSaveUser,
  onNotify,
}) => {
  const { t, translateRole, translateStatus } = useLanguage();
  const [editing, setEditing] = useState<AppUser | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  if (currentUser.role !== 'Administrator') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2 max-w-lg mx-auto mt-8">
        <ShieldAlert className="w-8 h-8 text-red-600 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">{t.users.adminRequired}</h2>
        <p className="text-sm text-slate-600">{t.users.adminOnlyDesc}</p>
      </div>
    );
  }

  const startNew = () => {
    const now = new Date().toISOString();
    setEditing({
      user_id: crypto.randomUUID(),
      email: '',
      name: '',
      role: 'Staff',
      status: 'Active',
      can_record_payments: true,
      created_at: now,
      updated_at: now,
      last_login: '',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.email.trim()) {
      onNotify(t.users.emailReqErr, 'error');
      return;
    }
    try {
      setIsSaving(true);
      await onSaveUser(editing);
      onNotify(t.users.savedToast.replace('{email}', editing.email), 'success');
      setEditing(null);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save user', 'error');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {t.users.title}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">{t.users.subtitle}</p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="min-h-[42px] px-4 py-2 text-sm font-semibold bg-[#0F2744] text-white rounded-xl hover:bg-[#193B66] inline-flex items-center justify-center gap-2"
        >
          <Plus className="w-4 h-4" />
          <span>{t.users.addTeamUser}</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4 text-start">{t.users.userCol}</th>
                <th className="py-3 px-4 text-start">{t.users.roleCol}</th>
                <th className="py-3 px-4 text-start">{t.users.recordPaymentsCol}</th>
                <th className="py-3 px-4 text-start">{t.users.statusCol}</th>
                <th className="py-3 px-4 text-start">{t.users.lastLoginCol}</th>
                <th className="py-3 px-4 text-end">{t.common.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.user_id} className="hover:bg-slate-50/80">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{u.name || u.email}</div>
                    <div className="text-xs text-slate-500 font-mono-num" dir="ltr">
                      {u.email}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-md border ${
                        u.role === 'Administrator'
                          ? 'bg-[#0F2744] text-white border-[#0F2744]'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      <Shield className="w-3 h-3" />
                      <span>{translateRole(u.role)}</span>
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700">
                    {u.role === 'Administrator' || u.can_record_payments
                      ? t.users.allowed
                      : t.users.restricted}
                  </td>
                  <td className="py-3 px-4">
                    <span
                      className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
                        u.status === 'Active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-red-50 text-red-700 border-red-200'
                      }`}
                    >
                      {translateStatus(u.status)}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs font-mono-num text-slate-500">
                    {u.last_login ? formatDisplayDate(u.last_login) : '—'}
                  </td>
                  <td className="py-3 px-4 text-end">
                    <button
                      type="button"
                      onClick={() => setEditing(u)}
                      className="p-2 text-slate-600 hover:text-[#0F2744] hover:bg-slate-100 rounded-lg"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-xs p-0 sm:p-4">
          <form
            onSubmit={handleSubmit}
            className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl border border-slate-200 shadow-xl p-4 sm:p-6 space-y-4 max-h-[90dvh] overflow-y-auto pb-safe"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {users.some((u) => u.user_id === editing.user_id)
                  ? t.users.editUser
                  : t.users.addUser}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="p-2 text-slate-500 hover:bg-slate-100 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.users.googleEmailReq}
                </label>
                <input
                  type="email"
                  dir="ltr"
                  required
                  value={editing.email}
                  onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  {t.users.fullName}
                </label>
                <input
                  type="text"
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.users.role}
                  </label>
                  <select
                    value={editing.role}
                    onChange={(e) => setEditing({ ...editing, role: e.target.value as UserRole })}
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Administrator">{translateRole('Administrator')}</option>
                    <option value="Staff">{translateRole('Staff')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    {t.common.status}
                  </label>
                  <select
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({ ...editing, status: e.target.value as UserStatus })
                    }
                    className="w-full min-h-[42px] px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Active">{translateStatus('Active')}</option>
                    <option value="Disabled">{translateStatus('Disabled')}</option>
                  </select>
                </div>
              </div>

              {editing.role === 'Staff' && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.can_record_payments}
                    onChange={(e) =>
                      setEditing({ ...editing, can_record_payments: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-slate-300"
                  />
                  <span>{t.users.allowStaffPay}</span>
                </label>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="w-full sm:w-auto min-h-[44px] px-4 py-2 text-sm font-medium border border-slate-300 rounded-xl text-slate-700"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="w-full sm:w-auto min-h-[44px] px-5 py-2 text-sm font-semibold bg-[#0F2744] text-white rounded-xl"
              >
                {isSaving ? t.common.saving : t.users.saveUser}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
