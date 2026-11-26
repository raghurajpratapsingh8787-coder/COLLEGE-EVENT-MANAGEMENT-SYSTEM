import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { jsPDF } from 'jspdf';
import { Download, Printer, FileSpreadsheet, FileText } from 'lucide-react';
import { apiDownload, apiFetch } from '../services/api';
import { PageTransition } from '../animations/motion';
import type { OverviewAnalytics } from '../types';

export function ReportsPage() {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const params = new URLSearchParams();
  if (dateFrom) params.set('dateFrom', dateFrom);
  if (dateTo) params.set('dateTo', dateTo);

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'reports', dateFrom, dateTo],
    queryFn: () => apiFetch<OverviewAnalytics>(`/api/analytics/overview?${params.toString()}`),
  });

  const handleDownloadPdf = () => {
    if (!data) return;
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    doc.setFontSize(18);
    doc.text('Quadra Campus Event Analytics Report', 40, 50);
    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 40, 70);

    let y = 110;
    const lines = [
      `Total Events: ${data.kpis.totalEvents}`,
      `Upcoming Events: ${data.kpis.upcomingEvents}`,
      `Completed Events: ${data.kpis.completedEvents}`,
      `Total Active Registrations: ${data.kpis.totalRegistrations}`,
      `Unique Participants: ${data.kpis.totalParticipants}`,
      `Overall Attendance Rate: ${data.kpis.attendanceRate}%`,
      `Confirmed: ${data.statusCounts.confirmed} | Attended: ${data.statusCounts.attended} | Waitlisted: ${data.statusCounts.waitlisted}`,
      `Cancelled: ${data.statusCounts.cancelled} | No-Show: ${data.statusCounts.noShow}`,
    ];
    doc.setFontSize(11);
    for (const line of lines) {
      doc.text(line, 40, y);
      y += 22;
    }

    y += 18;
    doc.setFontSize(13);
    doc.text('Top Events Capacity & Attendance', 40, y);
    y += 22;
    doc.setFontSize(10);
    for (const row of data.charts.registrationConversion) {
      doc.text(
        `${row.name} — ${row.title.slice(0, 38)} | Reg: ${row.registered}/${row.capacity} (${row.fillRate}%) | Attended: ${row.attended}`,
        40,
        y
      );
      y += 18;
    }
    doc.save('quadra-analytics-report.pdf');
  };

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Analytics & Reports
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Database-backed participation reports, cancellation rates, and multi-format exports.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <button
              type="button"
              onClick={() => apiDownload('/api/analytics/export?format=csv', 'quadra-event-report.csv')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => apiDownload('/api/analytics/export?format=xlsx', 'quadra-event-report.xlsx')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={handleDownloadPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium"
            >
              <FileText className="h-3.5 w-3.5" />
              PDF
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Report
            </button>
          </div>
        </div>

        {/* Date Range Filters */}
        <div className="flex flex-wrap items-end gap-4 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 print:hidden">
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">From Event Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-500 mb-1">To Event Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className="px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
          </div>
          {(dateFrom || dateTo) && (
            <button
              type="button"
              onClick={() => {
                setDateFrom('');
                setDateTo('');
              }}
              className="px-3 py-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              Reset Range
            </button>
          )}
        </div>

        {isLoading || !data ? (
          <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800 animate-pulse" />
        ) : (
          <>
            {/* Summary Breakdown Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Confirmed</p>
                <p className="font-mono text-2xl font-bold tabular-nums mt-1">{data.statusCounts.confirmed}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Attended</p>
                <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-emerald-600 dark:text-emerald-400">
                  {data.statusCounts.attended}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Waitlisted</p>
                <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-amber-600 dark:text-amber-400">
                  {data.statusCounts.waitlisted}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-xs text-slate-500">Cancelled</p>
                <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-rose-600 dark:text-rose-400">
                  {data.statusCounts.cancelled}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                <p className="text-xs text-slate-500">No-Show</p>
                <p className="font-mono text-2xl font-bold tabular-nums mt-1 text-slate-600 dark:text-slate-300">
                  {data.statusCounts.noShow}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <h2 className="font-display text-base font-semibold mb-4">Category-Wise Registrations</h2>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.charts.categoryDistribution}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.15} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                      <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" allowDecimals={false} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#0f172a',
                          borderColor: '#1e293b',
                          color: '#f8fafc',
                          borderRadius: '8px',
                          fontSize: '12px',
                        }}
                      />
                      <Bar dataKey="registrations" name="Registrations" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <h2 className="font-display text-base font-semibold mb-4">Event Capacity Conversion</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 pr-3">Event</th>
                        <th className="py-2 px-3 text-right">Registered</th>
                        <th className="py-2 px-3 text-right">Capacity</th>
                        <th className="py-2 px-3 text-right">Attended</th>
                        <th className="py-2 pl-3 text-right">Fill %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {data.charts.registrationConversion.map((row) => (
                        <tr key={row.name}>
                          <td className="py-2.5 pr-3 font-medium truncate max-w-[180px]">
                            {row.title}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.registered}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.capacity}</td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums">{row.attended}</td>
                          <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-semibold">
                            {row.fillRate}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </PageTransition>
  );
}
