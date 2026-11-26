import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, X, MessageSquareWarning } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageTransition, SkeletonTable } from '../animations/motion';
import { formatDateTime, formatEventDate } from '../utils/formatters';
import type { EventApprovalItem } from '../types';

export function ApprovalsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('pending');
  const [commentsMap, setCommentsMap] = useState<Record<string, string>>({});

  const { data, isLoading } = useQuery({
    queryKey: ['approvals', statusFilter],
    queryFn: () =>
      apiFetch<{ approvals: EventApprovalItem[] }>(`/api/approvals?status=${statusFilter}`),
  });

  const reviewMutation = useMutation({
    mutationFn: ({
      id,
      status,
      comments,
    }: {
      id: string;
      status: 'approved' | 'rejected' | 'changes_requested';
      comments: string;
    }) =>
      apiFetch(`/api/approvals/${id}/review`, {
        method: 'POST',
        body: JSON.stringify({ status, comments }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['approvals'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      showToast('Approval decision recorded', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Review failed', 'error');
    },
  });

  const approvals = data?.approvals || [];

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Event Approvals
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Review organizer event submissions, venue readiness, and publish authorizations.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            {(['pending', 'approved', 'changes_requested', 'rejected', 'all'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  statusFilter === s
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <SkeletonTable rows={4} />
        ) : approvals.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
            No event approval requests in this queue.
          </div>
        ) : (
          <div className="space-y-4">
            {approvals.map((item) => (
              <div
                key={item._id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono">{item.eventId?.eventCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>Submitted {formatDateTime(item.submittedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize font-semibold text-indigo-600 dark:text-indigo-400">
                        {item.status.replace('_', ' ')}
                      </span>
                    </div>
                    <Link
                      to={item.eventId ? `/events/${item.eventId._id}` : '/events'}
                      className="font-display text-lg font-semibold text-slate-900 dark:text-white hover:underline block"
                    >
                      {item.eventId?.title || 'Submitted Event'}
                    </Link>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Organizer: {item.submittedBy?.name} ({item.submittedBy?.email}) ·{' '}
                      {item.eventId ? formatEventDate(item.eventId.eventDate) : ''} ·{' '}
                      {item.eventId?.venue}
                    </p>
                  </div>

                  {user?.role === 'super_admin' && item.status === 'pending' && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          reviewMutation.mutate({
                            id: item._id,
                            status: 'approved',
                            comments: commentsMap[item._id] || 'Approved for publication',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewMutation.mutate({
                            id: item._id,
                            status: 'changes_requested',
                            comments: commentsMap[item._id] || 'Please update venue or schedule details',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-amber-300 dark:border-amber-800 text-amber-700 dark:text-amber-300 text-xs font-medium"
                      >
                        <MessageSquareWarning className="h-3.5 w-3.5" />
                        Request Changes
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          reviewMutation.mutate({
                            id: item._id,
                            status: 'rejected',
                            comments: commentsMap[item._id] || 'Event proposal declined',
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs font-medium"
                      >
                        <X className="h-3.5 w-3.5" />
                        Reject
                      </button>
                    </div>
                  )}
                </div>

                {user?.role === 'super_admin' && item.status === 'pending' ? (
                  <input
                    type="text"
                    value={commentsMap[item._id] || ''}
                    onChange={(e) =>
                      setCommentsMap((prev) => ({ ...prev, [item._id]: e.target.value }))
                    }
                    placeholder="Optional review comments for organizer..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                ) : (
                  item.comments && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-100 dark:border-slate-800">
                      Notes: {item.comments}
                    </p>
                  )
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </PageTransition>
  );
}
