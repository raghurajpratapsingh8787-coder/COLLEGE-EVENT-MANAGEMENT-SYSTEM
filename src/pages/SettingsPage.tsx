import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Shield, Settings as SettingsIcon, ScrollText } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PageTransition } from '../animations/motion';
import { formatDateTime } from '../utils/formatters';
import type { SystemSettingsData, UserRole } from '../types';

interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  isActive: boolean;
  createdAt: string;
}

interface AuditLogRow {
  _id: string;
  actorRole: string;
  action: string;
  resourceType: string;
  details: string;
  createdAt: string;
  actorId?: { name: string; email: string };
}

export function SettingsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [formState, setFormState] = useState<SystemSettingsData>({
    institutionName: '',
    academicTerm: '',
    supportEmail: '',
    allowStudentSelfSignup: true,
    requireEventApproval: true,
    emailNotificationsEnabled: true,
    maxAnnouncementRecipients: 1000,
  });

  const { data: settingsData } = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: () => apiFetch<{ settings: SystemSettingsData }>('/api/admin/settings'),
  });

  const { data: usersData } = useQuery({
    queryKey: ['admin', 'users'],
    queryFn: () => apiFetch<{ users: AdminUserRow[] }>('/api/admin/users'),
  });

  const { data: logsData } = useQuery({
    queryKey: ['admin', 'audit-logs'],
    queryFn: () => apiFetch<{ logs: AuditLogRow[] }>('/api/admin/audit-logs'),
  });

  useEffect(() => {
    if (settingsData?.settings) {
      setFormState(settingsData.settings);
    }
  }, [settingsData]);

  const saveSettings = useMutation({
    mutationFn: () =>
      apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(formState),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'settings'] });
      showToast('Platform settings saved', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Save failed', 'error');
    },
  });

  const updateUserRole = useMutation({
    mutationFn: ({ id, role }: { id: string; role: UserRole }) =>
      apiFetch(`/api/admin/users/${id}/role`, {
        method: 'PATCH',
        body: JSON.stringify({ role }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      showToast('User role updated', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Role update failed', 'error');
    },
  });

  const toggleUserActive = useMutation({
    mutationFn: ({ id, isActive }: { id: string; isActive: boolean }) =>
      apiFetch(`/api/admin/users/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      showToast('Account status updated', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Status update failed', 'error');
    },
  });

  return (
    <PageTransition>
      <div className="space-y-8">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Platform Settings & Governance
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Configure institutional policies, manage user roles, and inspect security audit logs.
          </p>
        </div>

        {/* System Configuration */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <SettingsIcon className="h-4 w-4 text-indigo-500" />
            Institutional Configuration
          </h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              saveSettings.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Institution Name</label>
                <input
                  value={formState.institutionName}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, institutionName: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Academic Term</label>
                <input
                  value={formState.academicTerm}
                  onChange={(e) => setFormState((s) => ({ ...s, academicTerm: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Support Email</label>
                <input
                  type="email"
                  value={formState.supportEmail}
                  onChange={(e) => setFormState((s) => ({ ...s, supportEmail: e.target.value }))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-6 pt-2 text-sm">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formState.allowStudentSelfSignup}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, allowStudentSelfSignup: e.target.checked }))
                  }
                />
                Allow public student self-registration
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formState.requireEventApproval}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, requireEventApproval: e.target.checked }))
                  }
                />
                Require admin approval before organizer publishing
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={formState.emailNotificationsEnabled}
                  onChange={(e) =>
                    setFormState((s) => ({ ...s, emailNotificationsEnabled: e.target.checked }))
                  }
                />
                Enable outgoing SMTP notifications
              </label>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saveSettings.isPending}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
              >
                {saveSettings.isPending ? 'Saving...' : 'Save Configuration'}
              </button>
            </div>
          </form>
        </div>

        {/* User Role Management */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <Shield className="h-4 w-4 text-indigo-500" />
              User Accounts & Role Access Control
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs text-slate-500">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Department</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(usersData?.users || []).map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 px-4">
                      <p className="font-medium">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                      {u.department}
                    </td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Role for ${u.email}`}
                        value={u.role}
                        onChange={(e) =>
                          updateUserRole.mutate({ id: u.id, role: e.target.value as UserRole })
                        }
                        className="px-2.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                      >
                        <option value="student">Student</option>
                        <option value="organizer">Organizer</option>
                        <option value="super_admin">Super Admin</option>
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <button
                        type="button"
                        onClick={() =>
                          toggleUserActive.mutate({ id: u.id, isActive: !u.isActive })
                        }
                        className={`text-xs font-medium hover:underline ${
                          u.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600'
                        }`}
                      >
                        {u.isActive ? 'Active' : 'Suspended'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Security Audit Log */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-base font-semibold flex items-center gap-2">
              <ScrollText className="h-4 w-4 text-indigo-500" />
              Administrative Security Audit Trail
            </h2>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
            {(logsData?.logs || []).map((log) => (
              <div key={log._id} className="px-6 py-3 flex items-center justify-between gap-4 text-xs">
                <div>
                  <p className="font-mono font-medium text-slate-900 dark:text-slate-100">
                    {log.action} · {log.resourceType}
                  </p>
                  <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                    {log.details} ({log.actorId?.email || log.actorRole})
                  </p>
                </div>
                <span className="font-mono tabular-nums text-slate-400 shrink-0">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
