import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Eye,
  Edit3,
  Copy,
  Send,
  CheckCircle,
  XCircle,
  Trash2,
  Download,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { apiDownload, apiFetch, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EventImage } from '../components/EventImage';
import { PageTransition, SkeletonTable } from '../animations/motion';
import { formatEventDate, getEventStatusLabel, getEventStatusTone } from '../utils/formatters';
import type { CampusEvent } from '../types';

export function EventsDirectoryPage({ scope }: { scope: 'manage' | 'mine' }) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [sortBy, setSortBy] = useState('eventDate');
  const [page, setPage] = useState(1);

  const queryParams = new URLSearchParams({
    scope,
    page: String(page),
    limit: '10',
    sortBy,
    sortOrder: 'desc',
  });
  if (search.trim()) queryParams.set('search', search.trim());
  if (status !== 'all') queryParams.set('status', status);

  const { data, isLoading } = useQuery({
    queryKey: ['events', scope, page, search, status, sortBy],
    queryFn: () =>
      apiFetch<{
        events: CampusEvent[];
        pagination: { page: number; limit: number; total: number; pages: number };
      }>(`/api/events?${queryParams.toString()}`),
  });

  const actionMutation = useMutation({
    mutationFn: ({ url, method = 'POST' }: { url: string; method?: string }) =>
      apiFetch(url, { method }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
      showToast('Event updated', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    },
  });

  const events = data?.events || [];
  const pagination = data?.pagination || { page: 1, pages: 1, total: 0 };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              {scope === 'mine' ? 'My Events' : 'All Campus Events'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Manage schedules, publication status, duplicates, and participant exports.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                apiDownload('/api/analytics/export?format=csv', 'quadra-events-directory.csv')
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <Link
              to="/events/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </Link>
          </div>
        </div>

        {/* Filter Bar */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search events directory"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search title, event code, organizer, venue..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </div>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="all">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="published">Published</option>
            <option value="registration_open">Registration Open</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            aria-label="Sort events"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="eventDate">Sort by Event Date</option>
            <option value="createdAt">Sort by Created Date</option>
            <option value="registeredCount">Sort by Registrations</option>
            <option value="title">Sort by Title</option>
          </select>
        </div>

        {/* Table */}
        {isLoading ? (
          <SkeletonTable rows={6} />
        ) : events.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
            <p className="font-display text-base font-semibold">No events found</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create your first campus event or adjust your search criteria.
            </p>
            <Link
              to="/events/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-3">Event</th>
                    <th className="py-3 px-2.5">Category</th>
                    <th className="py-3 px-2.5">Organizer</th>
                    <th className="py-3 px-2.5">Venue</th>
                    <th className="py-3 px-2.5">Date</th>
                    <th className="py-3 px-2.5 text-right">Reg / Cap</th>
                    <th className="py-3 px-2.5">Status</th>
                    <th className="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {events.map((ev) => {
                    const catName =
                      typeof ev.categoryId === 'object' && ev.categoryId
                        ? ev.categoryId.name
                        : ev.eventType;
                    return (
                      <tr
                        key={ev._id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <div className="h-9 w-12 rounded-md overflow-hidden shrink-0 border border-slate-200 dark:border-slate-700">
                              <EventImage src={ev.bannerUrl} alt={ev.title} className="w-full h-full" />
                            </div>
                            <div className="min-w-0">
                              <p
                                title={ev.title}
                                className="font-medium text-slate-900 dark:text-white truncate max-w-[165px]"
                              >
                                {ev.title}
                              </p>
                              <p className="text-[11px] font-mono text-slate-400">{ev.eventCode}</p>
                            </div>
                          </div>
                        </td>
                        <td
                          title={catName}
                          className="py-3 px-2.5 text-xs text-slate-600 dark:text-slate-300 max-w-[120px] truncate"
                        >
                          {catName}
                        </td>
                        <td
                          title={ev.organizerName}
                          className="py-3 px-2.5 text-xs text-slate-600 dark:text-slate-300 max-w-[130px] truncate"
                        >
                          {ev.organizerName}
                        </td>
                        <td
                          title={ev.venue}
                          className="py-3 px-2.5 text-xs text-slate-600 dark:text-slate-300 max-w-[120px] truncate"
                        >
                          {ev.venue}
                        </td>
                        <td className="py-3 px-2.5 text-xs font-mono tabular-nums whitespace-nowrap">
                          {formatEventDate(ev.eventDate)}
                        </td>
                        <td className="py-3 px-2.5 text-xs font-mono tabular-nums text-right whitespace-nowrap">
                          {ev.registeredCount} / {ev.maxParticipants}
                        </td>
                        <td className="py-3 px-2.5 whitespace-nowrap">
                          <span className={`text-xs font-medium ${getEventStatusTone(ev.status)}`}>
                            {getEventStatusLabel(ev.status)}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-0.5">
                            <Link
                              to={`/events/${ev._id}`}
                              aria-label={`View ${ev.title}`}
                              title="View event"
                              className="p-1 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Link>
                            <Link
                              to={`/events/${ev._id}/edit`}
                              aria-label={`Edit ${ev.title}`}
                              title="Edit event"
                              className="p-1 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Link>
                            <button
                              type="button"
                              aria-label={`Duplicate ${ev.title}`}
                              title="Duplicate event"
                              onClick={() =>
                                actionMutation.mutate({ url: `/api/events/${ev._id}/duplicate` })
                              }
                              className="p-1 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                            {ev.status === 'draft' && (
                              <button
                                type="button"
                                aria-label={`Submit ${ev.title} for approval`}
                                title="Submit for approval"
                                onClick={() =>
                                  actionMutation.mutate({ url: `/api/events/${ev._id}/submit-approval` })
                                }
                                className="p-1 rounded-md text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/30"
                              >
                                <Send className="h-3.5 w-3.5" />
                              </button>
                            )}
                            {(user?.role === 'super_admin' || ev.status === 'approved') &&
                              ev.status !== 'registration_open' &&
                              ev.status !== 'cancelled' && (
                                <button
                                  type="button"
                                  aria-label={`Publish ${ev.title}`}
                                  title="Publish event"
                                  onClick={() =>
                                    actionMutation.mutate({ url: `/api/events/${ev._id}/publish` })
                                  }
                                  className="p-1 rounded-md text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/30"
                                >
                                  <CheckCircle className="h-3.5 w-3.5" />
                                </button>
                              )}
                            {ev.status !== 'cancelled' && (
                              <button
                                type="button"
                                aria-label={`Cancel ${ev.title}`}
                                title="Cancel event"
                                onClick={() =>
                                  actionMutation.mutate({ url: `/api/events/${ev._id}/cancel` })
                                }
                                className="p-1 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              aria-label={`Export participants for ${ev.title}`}
                              title="Export participant CSV"
                              onClick={() =>
                                apiDownload(
                                  `/api/events/${ev._id}/participants/export`,
                                  `${ev.eventCode}-participants.csv`
                                )
                              }
                              className="p-1 rounded-md text-slate-500 hover:text-indigo-600 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <Download className="h-3.5 w-3.5" />
                            </button>
                            {(user?.role === 'super_admin' || ['draft', 'cancelled'].includes(ev.status)) && (
                              <button
                                type="button"
                                aria-label={`Delete ${ev.title}`}
                                title="Delete event"
                                onClick={() =>
                                  actionMutation.mutate({
                                    url: `/api/events/${ev._id}`,
                                    method: 'DELETE',
                                  })
                                }
                                className="p-1 rounded-md text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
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

            {pagination.pages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  Page {pagination.page} of {pagination.pages} ({pagination.total} events)
                </span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    aria-label="Previous page"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={page >= pagination.pages}
                    onClick={() => setPage((p) => p + 1)}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                    aria-label="Next page"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </PageTransition>
  );
}
