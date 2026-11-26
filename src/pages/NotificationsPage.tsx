import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, Check, Trash2, Megaphone, CheckCheck } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { PageTransition } from '../animations/motion';
import { formatDateTime } from '../utils/formatters';
import type { AnnouncementItem, CampusEvent, NotificationItem } from '../types';

export function NotificationsPage() {
  const { user } = useAuth();
  const { showToast } = useToast();
  const queryClient = useQueryClient();

  const [eventId, setEventId] = useState('');
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetAudience, setTargetAudience] = useState<'all_registered' | 'confirmed_only' | 'waitlisted_only'>(
    'all_registered'
  );

  const { data: notifData, isLoading } = useQuery({
    queryKey: ['notifications'],
    queryFn: () =>
      apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
  });

  const { data: announcementsData } = useQuery({
    queryKey: ['announcements'],
    queryFn: () => apiFetch<{ announcements: AnnouncementItem[] }>('/api/announcements'),
  });

  const { data: eventsData } = useQuery({
    queryKey: ['events', 'announce-select'],
    queryFn: () => apiFetch<{ events: CampusEvent[] }>('/api/events?scope=manage&limit=50'),
    enabled: Boolean(user && user.role !== 'student'),
  });

  const markRead = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/notifications/${id}/read`, { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/api/notifications/mark-all-read', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const deleteNotif = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/notifications/${id}`, { method: 'DELETE' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const sendAnnouncement = useMutation({
    mutationFn: () =>
      apiFetch('/api/announcements', {
        method: 'POST',
        body: JSON.stringify({ eventId, title, message, targetAudience }),
      }),
    onSuccess: () => {
      setTitle('');
      setMessage('');
      queryClient.invalidateQueries({ queryKey: ['announcements'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      showToast('Announcement dispatched to registered participants', 'success');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Failed to send announcement', 'error');
    },
  });

  const notifications = notifData?.notifications || [];
  const announcements = announcementsData?.announcements || [];

  return (
    <PageTransition>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Notifications & Announcements
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Real-time ticket alerts, approval updates, and organizer event broadcasts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => markAllRead.mutate()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <CheckCheck className="h-4 w-4" />
            Mark All Read
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Inbox */}
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="font-display text-base font-semibold flex items-center gap-2">
                <Bell className="h-4 w-4 text-indigo-500" />
                Inbox ({notifData?.unreadCount ?? 0} unread)
              </h2>
            </div>

            {isLoading ? (
              <div className="p-6 space-y-3 animate-pulse">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="h-14 rounded bg-slate-200 dark:bg-slate-800" />
                ))}
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">No notifications yet.</div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {notifications.map((n) => (
                  <div
                    key={n._id}
                    className={`p-4 flex items-start justify-between gap-4 ${
                      n.isRead ? 'opacity-70' : 'bg-indigo-50/40 dark:bg-indigo-500/5'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-white">{n.title}</p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{n.message}</p>
                      <p className="text-[11px] font-mono text-slate-400">
                        {formatDateTime(n.createdAt)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {!n.isRead && (
                        <button
                          type="button"
                          aria-label={`Mark notification ${n.title} as read`}
                          onClick={() => markRead.mutate(n._id)}
                          className="p-1.5 rounded text-indigo-600 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                      <button
                        type="button"
                        aria-label={`Delete notification ${n.title}`}
                        onClick={() => deleteNotif.mutate(n._id)}
                        className="p-1.5 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Announcements & Broadcast Composer */}
          <div className="lg:col-span-5 space-y-6">
            {user && user.role !== 'student' && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
                <h2 className="font-display text-base font-semibold flex items-center gap-2">
                  <Megaphone className="h-4 w-4 text-indigo-500" />
                  Send Event Announcement
                </h2>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    sendAnnouncement.mutate();
                  }}
                  className="space-y-3"
                >
                  <div>
                    <label className="block text-xs font-medium mb-1">Target Event</label>
                    <select
                      required
                      value={eventId}
                      onChange={(e) => setEventId(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="">Select an event...</option>
                      {(eventsData?.events || []).map((ev) => (
                        <option key={ev._id} value={ev._id}>
                          {ev.eventCode} — {ev.title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Audience</label>
                    <select
                      value={targetAudience}
                      onChange={(e) =>
                        setTargetAudience(
                          e.target.value as 'all_registered' | 'confirmed_only' | 'waitlisted_only'
                        )
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="all_registered">All Registered & Waitlisted</option>
                      <option value="confirmed_only">Confirmed Attendees Only</option>
                      <option value="waitlisted_only">Waitlisted Students Only</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Subject</label>
                    <input
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Venue check-in instructions"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium mb-1">Message</label>
                    <textarea
                      required
                      rows={3}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Share schedule reminders or venue updates..."
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={sendAnnouncement.isPending}
                    className="w-full py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
                  >
                    {sendAnnouncement.isPending ? 'Dispatching...' : 'Send Announcement'}
                  </button>
                </form>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
              <h2 className="font-display text-base font-semibold">Recent Announcements</h2>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {announcements.map((a) => (
                  <div key={a._id} className="py-3 space-y-1">
                    <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400">
                      {a.eventId?.eventCode} · {a.recipientCount} recipients
                    </p>
                    <p className="text-sm font-medium">{a.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{a.message}</p>
                    <p className="text-[11px] font-mono text-slate-400">{formatDateTime(a.sentAt)}</p>
                  </div>
                ))}
                {announcements.length === 0 && (
                  <p className="py-6 text-xs text-slate-500 text-center">No announcements dispatched</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
