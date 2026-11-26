import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Search, Download, UserX, XCircle } from 'lucide-react';
import { apiDownload, apiFetch, ApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { PageTransition, SkeletonTable } from '../animations/motion';
import {
  formatDateTime,
  getRegistrationStatusLabel,
  getRegistrationStatusTone,
} from '../utils/formatters';
import type { CampusEvent, EventRegistration } from '../types';

export function ParticipantsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [eventId, setEventId] = useState('all');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');

  const { data: eventsData } = useQuery({
    queryKey: ['events', 'manage-select'],
    queryFn: () => apiFetch<{ events: CampusEvent[] }>('/api/events?scope=manage&limit=100'),
  });

  const params = new URLSearchParams();
  if (eventId !== 'all') params.set('eventId', eventId);
  if (status !== 'all') params.set('status', status);
  if (search.trim()) params.set('search', search.trim());

  const { data, isLoading } = useQuery({
    queryKey: ['registrations', 'manage', eventId, status, search],
    queryFn: () =>
      apiFetch<{ registrations: EventRegistration[] }>(`/api/registrations?${params.toString()}`),
  });

  const statusAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'cancel' | 'no-show' }) =>
      apiFetch(`/api/registrations/${id}/${action}`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      showToast('Participant record updated', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    },
  });

  const registrations = data?.registrations || [];

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Event Participants
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Inspect registered students, manage waitlists, and download participant rosters.
            </p>
          </div>
          {eventId !== 'all' && (
            <button
              type="button"
              onClick={() =>
                apiDownload(
                  `/api/events/${eventId}/participants/export`,
                  `participants-${eventId}.csv`
                )
              }
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Download Event Roster CSV
            </button>
          )}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student name, ID, email, department..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </div>
          <select
            aria-label="Filter participants by event"
            value={eventId}
            onChange={(e) => setEventId(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="all">All Events</option>
            {(eventsData?.events || []).map((ev) => (
              <option key={ev._id} value={ev._id}>
                {ev.eventCode} — {ev.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter participants by status"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed</option>
            <option value="waitlisted">Waitlisted</option>
            <option value="attended">Attended</option>
            <option value="no_show">No-Show</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

        {isLoading ? (
          <SkeletonTable rows={6} />
        ) : registrations.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
            No matching participant records found.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Student ID</th>
                    <th className="py-3 px-4">Department & Course</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Registered</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {registrations.map((reg) => {
                    const ev = typeof reg.eventId === 'object' ? (reg.eventId as CampusEvent) : null;
                    return (
                      <tr key={reg._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                        <td className="py-3 px-4">
                          <p className="font-medium">{reg.studentName}</p>
                          <p className="text-xs text-slate-500">{reg.collegeEmail}</p>
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums">{reg.studentId}</td>
                        <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                          {reg.department} · {reg.course} (Sem {reg.semester})
                        </td>
                        <td className="py-3 px-4 text-xs font-medium">
                          {ev ? `${ev.eventCode} · ${ev.title}` : 'Event'}
                        </td>
                        <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-500">
                          {formatDateTime(reg.registeredAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`text-xs font-medium ${getRegistrationStatusTone(reg.status)}`}>
                            {getRegistrationStatusLabel(reg.status)}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            {reg.status === 'confirmed' && (
                              <button
                                type="button"
                                title="Mark No-Show"
                                aria-label={`Mark ${reg.studentName} as no-show`}
                                onClick={() =>
                                  statusAction.mutate({ id: reg._id, action: 'no-show' })
                                }
                                className="p-1.5 rounded text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                              >
                                <UserX className="h-4 w-4" />
                              </button>
                            )}
                            {['confirmed', 'waitlisted'].includes(reg.status) && (
                              <button
                                type="button"
                                title="Cancel registration"
                                aria-label={`Cancel ${reg.studentName} registration`}
                                onClick={() =>
                                  statusAction.mutate({ id: reg._id, action: 'cancel' })
                                }
                                className="p-1.5 rounded text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <XCircle className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
