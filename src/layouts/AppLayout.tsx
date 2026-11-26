import React, { useMemo, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { AnimatePresence, motion } from 'motion/react';
import {
  LayoutDashboard,
  Compass,
  CalendarDays,
  PlusSquare,
  FolderKanban,
  Ticket,
  Users,
  QrCode,
  ClipboardCheck,
  Tags,
  ShieldCheck,
  BarChart3,
  Bell,
  Settings,
  UserCircle,
  LogOut,
  Search,
  Sun,
  Moon,
  Menu,
  X,
  LogIn,
  CheckCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { apiFetch } from '../services/api';
import { formatDateTime } from '../utils/formatters';
import type { NotificationItem, UserRole } from '../types';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles?: UserRole[];
}

const ALL_NAV_ITEMS: NavItem[] = [
  { to: '/overview', label: 'Overview', icon: LayoutDashboard, roles: ['super_admin', 'organizer', 'student'] },
  { to: '/discover', label: 'Discover Events', icon: Compass },
  { to: '/events', label: 'All Events', icon: CalendarDays, roles: ['super_admin', 'organizer'] },
  { to: '/events/new', label: 'Create Event', icon: PlusSquare, roles: ['super_admin', 'organizer'] },
  { to: '/my-events', label: 'My Events', icon: FolderKanban, roles: ['super_admin', 'organizer'] },
  { to: '/registrations', label: 'Registrations', icon: Ticket, roles: ['super_admin', 'organizer', 'student'] },
  { to: '/participants', label: 'Participants', icon: Users, roles: ['super_admin', 'organizer'] },
  { to: '/check-in', label: 'QR Check-in', icon: QrCode, roles: ['super_admin', 'organizer'] },
  { to: '/attendance', label: 'Attendance', icon: ClipboardCheck, roles: ['super_admin', 'organizer'] },
  { to: '/categories', label: 'Categories', icon: Tags, roles: ['super_admin'] },
  { to: '/approvals', label: 'Event Approvals', icon: ShieldCheck, roles: ['super_admin', 'organizer'] },
  { to: '/reports', label: 'Reports', icon: BarChart3, roles: ['super_admin', 'organizer'] },
  { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['super_admin', 'organizer', 'student'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['super_admin'] },
  { to: '/profile', label: 'Profile', icon: UserCircle, roles: ['super_admin', 'organizer', 'student'] },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [searchInput, setSearchInput] = useState('');

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiFetch<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications'),
    enabled: Boolean(user),
    refetchInterval: 30000,
  });

  const markAllRead = useMutation({
    mutationFn: () => apiFetch('/api/notifications/mark-all-read', { method: 'POST' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const visibleNavItems = useMemo(() => {
    if (!user) {
      return ALL_NAV_ITEMS.filter((item) => !item.roles);
    }
    return ALL_NAV_ITEMS.filter((item) => !item.roles || item.roles.includes(user.role));
  }, [user]);

  const currentNavLabel = useMemo(() => {
    if (location.pathname === '/login') return 'Sign In';
    if (location.pathname === '/register') return 'Student Registration';
    if (location.pathname === '/forgot-password') return 'Forgot Password';
    if (location.pathname === '/reset-password') return 'Reset Password';
    if (location.pathname.endsWith('/edit')) return 'Edit Event';
    const matched = ALL_NAV_ITEMS.find((item) => location.pathname.startsWith(item.to));
    if (matched) return matched.label;
    if (location.pathname.startsWith('/events/')) return 'Event Details';
    return 'Discover Events';
  }, [location.pathname]);

  const todayFormatted = useMemo(
    () =>
      new Date().toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      }),
    []
  );

  const handleGlobalSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchInput.trim();
    if (q) {
      navigate(`/discover?search=${encodeURIComponent(q)}`);
    } else {
      navigate('/discover');
    }
    setMobileOpen(false);
  };

  const handleLogout = async () => {
    await logout();
    navigate('/discover');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 shrink-0">
        <Link
          to="/discover"
          onClick={() => setMobileOpen(false)}
          className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap"
        >
          Quadra
        </Link>
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav aria-label="Primary sidebar navigation" className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `flex items-center justify-between gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-slate-100'
                }`
              }
            >
              <span className="flex items-center gap-3 truncate">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.to === '/notifications' && (notifData?.unreadCount ?? 0) > 0 && (
                <span className="font-mono text-xs tabular-nums text-indigo-600 dark:text-indigo-400 font-semibold">
                  {notifData?.unreadCount}
                </span>
              )}
            </NavLink>
          );
        })}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800 shrink-0">
        {user ? (
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            <span>Logout</span>
          </button>
        ) : (
          <Link
            to="/login"
            onClick={() => setMobileOpen(false)}
            className="w-full flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign In</span>
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">{sidebarContent}</aside>

      {/* Mobile Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            />
            <motion.aside
              initial={{ x: -264 }}
              animate={{ x: 0 }}
              exit={{ x: -264 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 w-64 h-full"
            >
              {sidebarContent}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md flex items-center justify-between gap-4">
          {/* Left: Mobile Menu + Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-slate-400 dark:text-slate-500">Quadra</span>
              <span className="hidden sm:inline text-slate-300 dark:text-slate-700">/</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {currentNavLabel}
              </span>
            </div>
          </div>

          {/* Center: Global Search */}
          <form onSubmit={handleGlobalSearch} className="hidden md:flex items-center flex-1 max-w-md">
            <div className="relative w-full">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Global event search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search campus events, organizers, venues..."
                className="w-full pl-9 pr-4 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          </form>

          {/* Right: Date, Theme, Notifications, Profile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <span className="hidden xl:inline text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {todayFormatted}
            </span>

            <button
              type="button"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {user && (
              <div className="relative">
                <button
                  type="button"
                  aria-label="Toggle notification center"
                  onClick={() => setNotifOpen((p) => !p)}
                  className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                >
                  <Bell className="h-4 w-4" />
                  {(notifData?.unreadCount ?? 0) > 0 && (
                    <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-indigo-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                      {notifData?.unreadCount}
                    </span>
                  )}
                </button>

                <AnimatePresence>
                  {notifOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 8, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.15 }}
                      className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xl z-40 overflow-hidden"
                    >
                      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <span className="text-sm font-semibold">Notifications</span>
                        <button
                          type="button"
                          onClick={() => markAllRead.mutate()}
                          className="inline-flex items-center gap-1 text-xs text-indigo-600 dark:text-indigo-400 hover:underline"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                        {(notifData?.notifications || []).slice(0, 6).map((n) => (
                          <div
                            key={n._id}
                            className={`px-4 py-3 text-xs ${
                              n.isRead ? 'opacity-70' : 'bg-indigo-50/40 dark:bg-indigo-500/5'
                            }`}
                          >
                            <p className="font-medium text-slate-900 dark:text-slate-100">{n.title}</p>
                            <p className="text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</p>
                            <p className="text-[11px] font-mono text-slate-400 mt-1">
                              {formatDateTime(n.createdAt)}
                            </p>
                          </div>
                        ))}
                        {(notifData?.notifications?.length || 0) === 0 && (
                          <div className="px-4 py-8 text-center text-xs text-slate-500">
                            No notifications yet
                          </div>
                        )}
                      </div>
                      <Link
                        to="/notifications"
                        onClick={() => setNotifOpen(false)}
                        className="block px-4 py-2.5 text-center text-xs font-medium text-indigo-600 dark:text-indigo-400 border-t border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                      >
                        View all notifications
                      </Link>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )}

            {user ? (
              <Link
                key="topbar-profile-link"
                to="/profile"
                className="flex items-center gap-2.5 pl-2 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors"
              >
                <div className="h-6 w-6 rounded-md bg-indigo-600 text-white text-xs font-semibold flex items-center justify-center shrink-0">
                  {user.name.slice(0, 1).toUpperCase()}
                </div>
                <div className="hidden sm:block text-left leading-tight">
                  <p className="text-xs font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {user.name}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize whitespace-nowrap">
                    {user.role.replace('_', ' ')}
                  </p>
                </div>
              </Link>
            ) : (
              <Link
                key="topbar-signin-link"
                to="/login"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
