import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { QrCode } from 'lucide-react';
import { apiFetch } from '../services/api';
import { PageTransition, SkeletonTable } from '../animations/motion';
import { formatDateTime } from '../utils/formatters';
import type { AttendanceRecord, CampusEvent } from '../types';

export function AttendancePage() {
  const [eventId, setEventId] = useState('all');

  const { data: eventsData } = useQuery({
    queryKey: ['events', 'attendance-select'],
    queryFn: () => apiFetch<{ events: CampusEvent[] }>('/api/events?scope=manage&limit=100'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['attendance', eventId],
    queryFn: () =>
      apiFetch<{ attendance: AttendanceRecord[] }>(
        eventId === 'all' ? '/api/attendance' : `/api/attendance?eventId=${encodeURIComponent(eventId)}`
      ),
  });

  const records = data?.attendance || [];

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Attendance Ledger
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Verified check-in timestamps, ticket verification methods, and staff audit trail.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <select
              aria-label="Filter attendance by event"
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
            <Link
              to="/check-in"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap"
            >
              <QrCode className="h-4 w-4" />
              Open QR Scanner
            </Link>
          </div>
        </div>

        {isLoading ? (
          <SkeletonTable rows={5} />
        ) : records.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center text-sm text-slate-500">
            No attendance records logged yet.
          </div>
        ) : (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">Ticket Code</th>
                    <th className="py-3 px-4">Event</th>
                    <th className="py-3 px-4">Method</th>
                    <th className="py-3 px-4">Verified By</th>
                    <th className="py-3 px-4 text-right">Checked-In At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {records.map((rec) => (
                    <tr key={rec._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                      <td className="py-3 px-4">
                        <p className="font-medium">{rec.registrationId?.studentName}</p>
                        <p className="text-xs font-mono text-slate-500">{rec.registrationId?.studentId}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{rec.ticketId?.ticketCode}</td>
                      <td className="py-3 px-4 text-xs">
                        {rec.eventId?.eventCode} · {rec.eventId?.title}
                      </td>
                      <td className="py-3 px-4 text-xs capitalize">
                        {rec.method.replace('_', ' ')}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">
                        {rec.checkedInBy?.name}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-right">
                        {formatDateTime(rec.checkedInAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </PageTransition>
  );
}
