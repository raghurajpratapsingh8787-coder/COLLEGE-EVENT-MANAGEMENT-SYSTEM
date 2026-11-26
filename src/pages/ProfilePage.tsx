import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck, Monitor, Trash2 } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageTransition } from '../animations/motion';
import { formatDateTime } from '../utils/formatters';

interface SessionRow {
  _id: string;
  userAgent: string;
  ipAddress: string;
  createdAt: string;
  expiresAt: string;
}

export function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [name, setName] = useState(user?.name || '');
  const [department, setDepartment] = useState(user?.department || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [course, setCourse] = useState(user?.student?.course || '');
  const [semester, setSemester] = useState(user?.student?.semester || 1);
  const [organizationName, setOrganizationName] = useState(user?.organizer?.organizationName || '');
  const [bio, setBio] = useState(user?.organizer?.bio || '');

  useEffect(() => {
    if (user) {
      setName(user.name);
      setDepartment(user.department);
      setPhone(user.phone);
      setCourse(user.student?.course || '');
      setSemester(user.student?.semester || 1);
      setOrganizationName(user.organizer?.organizationName || '');
      setBio(user.organizer?.bio || '');
    }
  }, [user]);

  const { data: sessionsData } = useQuery({
    queryKey: ['auth', 'sessions'],
    queryFn: () => apiFetch<{ sessions: SessionRow[] }>('/api/auth/sessions'),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          department,
          phone,
          ...(user?.role === 'student' ? { course, semester: Number(semester) } : {}),
          ...(user?.role === 'organizer' ? { organizationName, bio } : {}),
        }),
      }),
    onSuccess: async () => {
      await refreshProfile();
      showToast('Profile updated', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    },
  });

  const revokeSession = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/auth/sessions/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['auth', 'sessions'] });
      showToast('Session revoked', 'info');
    },
  });

  if (!user) return null;

  return (
    <PageTransition>
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Profile & Security Sessions
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage your academic details and active authentication sessions.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="font-display text-lg font-semibold">{user.name}</p>
              <p className="text-xs text-slate-500">
                {user.email} · <span className="capitalize">{user.role.replace('_', ' ')}</span>
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-4 w-4" />
              {user.isEmailVerified ? 'Verified Account' : 'Verification Pending'}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateMutation.mutate();
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Full Name</label>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Department</label>
                <input
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Phone</label>
                <input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
              {user.role === 'student' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Course</label>
                  <input
                    value={course}
                    onChange={(e) => setCourse(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
              {user.role === 'organizer' && (
                <div>
                  <label className="block text-xs font-medium mb-1">Organization / Club</label>
                  <input
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </div>
              )}
            </div>

            {user.role === 'student' && (
              <div className="w-40">
                <label className="block text-xs font-medium mb-1">Semester</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={semester}
                  onChange={(e) => setSemester(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            {user.role === 'organizer' && (
              <div>
                <label className="block text-xs font-medium mb-1">Organizer Bio</label>
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={updateMutation.isPending}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
              >
                {updateMutation.isPending ? 'Saving...' : 'Update Profile'}
              </button>
            </div>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <Monitor className="h-4 w-4 text-indigo-500" />
            Active Refresh Sessions
          </h2>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {(sessionsData?.sessions || []).map((s) => (
              <div key={s._id} className="py-3 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0">
                  <p className="font-medium truncate max-w-md">{s.userAgent || 'Browser Session'}</p>
                  <p className="text-slate-500 font-mono mt-0.5">
                    IP: {s.ipAddress || 'local'} · Started {formatDateTime(s.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Revoke session"
                  onClick={() => revokeSession.mutate(s._id)}
                  className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 shrink-0"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
