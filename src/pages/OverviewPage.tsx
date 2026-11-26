import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import { ArrowRight, CalendarDays, Plus } from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { AnimatedCounter, PageTransition, StaggerGrid, StaggerItem } from '../animations/motion';
import { formatDateTime, formatEventDate, getEventStatusLabel, getEventStatusTone } from '../utils/formatters';
import type { OverviewAnalytics } from '../types';

export function OverviewPage() {
  const { user } = useAuth();

  const { data, isLoading } = useQuery({
    queryKey: ['analytics', 'overview'],
    queryFn: () => apiFetch<OverviewAnalytics>('/api/analytics/overview'),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-28 rounded-xl bg-slate-200 dark:bg-slate-800" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
          <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
    );
  }

  const statCards = [
    { label: 'Total Events', value: data.kpis.totalEvents, sub: 'Managed campus events' },
    { label: 'Upcoming Events', value: data.kpis.upcomingEvents, sub: 'Scheduled & active' },
    { label: 'Completed Events', value: data.kpis.completedEvents, sub: 'Concluded sessions' },
    { label: 'Total Registrations', value: data.kpis.totalRegistrations, sub: 'Active bookings' },
    { label: 'Total Participants', value: data.kpis.totalParticipants, sub: 'Unique students' },
    { label: 'Pending Approvals', value: data.kpis.pendingApprovals, sub: 'Awaiting review' },
    { label: 'Event Categories', value: data.kpis.totalCategories, sub: 'Active tracks' },
    { label: 'Attendance Rate', value: data.kpis.attendanceRate, suffix: '%', sub: 'Verified check-ins' },
  ];

  return (
    <PageTransition>
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Campus Operations Overview
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Live database metrics, registration velocity, and upcoming schedules.
            </p>
          </div>
          {user && user.role !== 'student' && (
            <Link
              to="/events/new"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              Create Event
            </Link>
          )}
        </div>

        {/* 8 Animated KPI Cards */}
        <StaggerGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {statCards.map((card) => (
            <StaggerItem key={card.label}>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="font-display text-3xl font-bold text-slate-900 dark:text-white mt-2">
                  <AnimatedCounter value={card.value} suffix={card.suffix} />
                </p>
                <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">{card.sub}</p>
              </div>
            </StaggerItem>
          ))}
        </StaggerGrid>

        {/* Charts Row 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display text-base font-semibold">Event & Registration Trends</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Monthly schedule & booking activity</p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.charts.monthlyCreation}>
                  <defs>
                    <linearGradient id="regGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#4f46e5" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#4f46e5" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.15} />
                  <XAxis dataKey="month" tick={{ fontSize: 12 }} stroke="#94a3b8" />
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
                  <Area
                    type="monotone"
                    dataKey="registrations"
                    name="Registrations"
                    stroke="#4f46e5"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#regGrad)"
                  />
                  <Area
                    type="monotone"
                    dataKey="events"
                    name="Events"
                    stroke="#10b981"
                    strokeWidth={2}
                    fillOpacity={0}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between">
            <div>
              <h2 className="font-display text-base font-semibold">Category Distribution</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">Events grouped by track</p>
            </div>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data.charts.categoryDistribution}
                    dataKey="events"
                    nameKey="name"
                    innerRadius={46}
                    outerRadius={74}
                    paddingAngle={3}
                  >
                    {data.charts.categoryDistribution.map((entry, idx) => (
                      <Cell key={idx} fill={entry.color || '#4f46e5'} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0f172a',
                      borderColor: '#1e293b',
                      color: '#f8fafc',
                      borderRadius: '8px',
                      fontSize: '12px',
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {data.charts.categoryDistribution.map((cat) => (
                <div key={cat.name} className="flex items-center justify-between gap-2 text-xs">
                  <span className="flex items-center gap-1.5 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-xs shrink-0"
                      style={{ backgroundColor: cat.color || '#4f46e5' }}
                    />
                    <span className="truncate text-slate-600 dark:text-slate-300">{cat.name}</span>
                  </span>
                  <span className="font-mono tabular-nums text-slate-500 shrink-0">{cat.events}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Charts Row 2 */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-base font-semibold">Department Participation</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Registrations by academic department</p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.departmentParticipation}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.15} />
                  <XAxis dataKey="department" tick={{ fontSize: 11 }} stroke="#94a3b8" />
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
                  <Bar dataKey="participants" name="Participants" fill="#4f46e5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
            <h2 className="font-display text-base font-semibold">Attendance & Registration Conversion</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">Confirmed vs attended breakdown</p>
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.charts.attendanceAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.15} />
                  <XAxis dataKey="label" tick={{ fontSize: 12 }} stroke="#94a3b8" />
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
                  <Bar dataKey="count" name="Count" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Operational Lists: Upcoming Calendar, Popular Events, Recent Registrations, Pending Approvals */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-indigo-500" />
                Upcoming Event Calendar
              </h2>
              <Link to="/discover" className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline">
                All
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.lists.upcomingEvents.map((ev) => (
                <Link
                  key={ev._id}
                  to={`/events/${ev._id}`}
                  className="py-3 flex items-center justify-between gap-3 hover:opacity-80 transition-opacity"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{ev.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {formatEventDate(ev.eventDate)} · {ev.venue}
                    </p>
                  </div>
                  <span className={`text-xs font-medium shrink-0 ${getEventStatusTone(ev.status)}`}>
                    {getEventStatusLabel(ev.status)}
                  </span>
                </Link>
              ))}
              {data.lists.upcomingEvents.length === 0 && (
                <p className="py-6 text-xs text-slate-500 text-center">No upcoming events scheduled</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">Popular Events</h2>
              <Link to="/reports" className="text-xs text-indigo-600 dark:text-indigo-400 hover:underline">
                Reports
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.lists.popularEvents.map((ev) => (
                <div key={ev._id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{ev.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                      {ev.eventCode} · {ev.department}
                    </p>
                  </div>
                  <span className="font-mono text-xs tabular-nums font-semibold shrink-0">
                    {ev.registeredCount}/{ev.maxParticipants}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold">
                {user?.role === 'super_admin' && data.lists.pendingApprovals.length > 0
                  ? 'Pending Event Approvals'
                  : 'Recent Registrations'}
              </h2>
              <Link
                to={user?.role === 'super_admin' ? '/approvals' : '/registrations'}
                className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Open <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {user?.role === 'super_admin' && data.lists.pendingApprovals.length > 0 ? (
                data.lists.pendingApprovals.map((app) => (
                  <div key={app._id} className="py-3 space-y-1">
                    <p className="text-sm font-medium truncate">{app.eventId?.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {app.eventId?.organizerName} · {app.eventId?.department}
                    </p>
                  </div>
                ))
              ) : (
                data.lists.recentRegistrations.slice(0, 5).map((reg) => {
                  const evTitle = typeof reg.eventId === 'object' ? reg.eventId.title : 'Event';
                  return (
                    <div key={reg._id} className="py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{reg.studentName}</p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{evTitle}</p>
                      </div>
                      <span className="text-[11px] font-mono text-slate-400 shrink-0">
                        {formatDateTime(reg.registeredAt)}
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </PageTransition>
  );
}
