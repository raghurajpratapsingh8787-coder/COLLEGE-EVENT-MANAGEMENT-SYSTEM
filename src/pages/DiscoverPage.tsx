import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Calendar, MapPin, ArrowRight, Search, SlidersHorizontal } from 'lucide-react';
import { apiFetch } from '../services/api';
import { EventImage } from '../components/EventImage';
import { PageTransition, SkeletonCard, StaggerGrid, StaggerItem } from '../animations/motion';
import {
  calculateAvailableSeats,
  formatEventDate,
  formatFee,
  getEventStatusLabel,
  getEventStatusTone,
} from '../utils/formatters';
import type { CampusEvent, EventCategory } from '../types';

const EVENT_TYPE_TABS = ['all', 'Technical', 'Cultural', 'Sports', 'Workshop', 'Seminar', 'Competition'];

export function DiscoverPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';

  const [search, setSearch] = useState(initialSearch);
  const [categoryId, setCategoryId] = useState('all');
  const [department, setDepartment] = useState('all');
  const [eventType, setEventType] = useState('all');
  const [price, setPrice] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);

  const { data: catData } = useQuery({
    queryKey: ['categories'],
    queryFn: () => apiFetch<{ categories: EventCategory[] }>('/api/categories'),
  });

  const queryStr = useMemo(() => {
    const p = new URLSearchParams({ scope: 'discover', limit: '50' });
    if (search.trim()) p.set('search', search.trim());
    if (categoryId !== 'all') p.set('categoryId', categoryId);
    if (department !== 'all') p.set('department', department);
    if (eventType !== 'all') p.set('eventType', eventType);
    if (price !== 'all') p.set('price', price);
    if (dateFrom) p.set('dateFrom', dateFrom);
    return p.toString();
  }, [search, categoryId, department, eventType, price, dateFrom]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['events', 'discover', queryStr],
    queryFn: () => apiFetch<{ events: CampusEvent[] }>(`/api/events?${queryStr}`),
  });

  const events = data?.events || [];
  const featuredEvent = useMemo(
    () => events.find((e) => e.featured) || events[0] || null,
    [events]
  );

  const departments = useMemo(() => {
    const set = new Set(events.map((e) => e.department).filter(Boolean));
    return ['all', ...Array.from(set)];
  }, [events]);

  const handleSearchChange = (val: string) => {
    setSearch(val);
    if (val) {
      setSearchParams({ search: val }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  return (
    <PageTransition>
      <div className="space-y-8">
        {/* Hero Featured Spotlight */}
        {featuredEvent && !search && eventType === 'all' && categoryId === 'all' && (
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
            <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
              <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    <span className="text-indigo-600 dark:text-indigo-400 font-semibold">Featured Event</span>
                    <span aria-hidden="true">·</span>
                    <span>{featuredEvent.eventType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{featuredEvent.eventCode}</span>
                  </div>
                  <h1 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
                    {featuredEvent.title}
                  </h1>
                  <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl line-clamp-3">
                    {featuredEvent.description}
                  </p>
                </div>

                <div className="space-y-5">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-slate-400" />
                      {formatEventDate(featuredEvent.eventDate)} · {featuredEvent.startTime}
                    </span>
                    <span className="inline-flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      {featuredEvent.venue}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white font-medium">
                      {calculateAvailableSeats(featuredEvent.maxParticipants, featuredEvent.registeredCount)} seats open
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <Link
                      to={`/events/${featuredEvent._id}`}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors whitespace-nowrap"
                    >
                      View Event & Register
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Organized by {featuredEvent.organizerName}
                    </span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 min-h-[240px] lg:min-h-[340px] relative">
                <EventImage
                  src={featuredEvent.bannerUrl}
                  alt={featuredEvent.title}
                  className="w-full h-full lg:absolute lg:inset-0"
                />
              </div>
            </div>
          </section>
        )}

        {/* Filter & Search Bar */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-white">
                Campus Event Directory
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Browse upcoming workshops, hackathons, cultural showcases, and athletics meets.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  aria-label="Filter events by title or organizer"
                  value={search}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  placeholder="Title, organizer, venue..."
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowAdvancedFilters((p) => !p)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-sm font-medium transition-colors whitespace-nowrap ${
                  showAdvancedFilters
                    ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                Filters
              </button>
            </div>
          </div>

          {/* Segmented Event Type Filter Tabs */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
            {EVENT_TYPE_TABS.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setEventType(type)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  eventType === type
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {type === 'all' ? 'All Events' : type}
              </button>
            ))}
          </div>

          {showAdvancedFilters && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Category
                </label>
                <select
                  aria-label="Filter by category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="all">All Categories</option>
                  {(catData?.categories || []).map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Department
                </label>
                <select
                  aria-label="Filter by department"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {departments.map((d) => (
                    <option key={d} value={d}>
                      {d === 'all' ? 'All Departments' : d}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  Admission Fee
                </label>
                <select
                  aria-label="Filter by fee"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="all">Free & Paid</option>
                  <option value="free">Free Events Only</option>
                  <option value="paid">Paid Events Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                  From Date
                </label>
                <input
                  type="date"
                  aria-label="Filter from date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
          )}
        </section>

        {/* Events Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : isError ? (
          <div className="rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
            <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
              Unable to load events right now. Please try refreshing.
            </p>
          </div>
        ) : events.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
            <p className="font-display text-base font-semibold text-slate-900 dark:text-white">
              No matching events found
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Adjust your category, department, or search filters to discover more upcoming campus programs.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setCategoryId('all');
                setDepartment('all');
                setEventType('all');
                setPrice('all');
                setDateFrom('');
                setSearchParams({}, { replace: true });
              }}
              className="inline-flex items-center px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <StaggerGrid className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {events.map((ev) => {
              const catName =
                typeof ev.categoryId === 'object' && ev.categoryId ? ev.categoryId.name : ev.eventType;
              const seatsLeft = calculateAvailableSeats(ev.maxParticipants, ev.registeredCount);

              return (
                <StaggerItem key={ev._id}>
                  <Link
                    to={`/events/${ev._id}`}
                    className="group flex flex-col h-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
                  >
                    <div className="h-44 overflow-hidden bg-slate-100 dark:bg-slate-800">
                      <EventImage
                        src={ev.bannerUrl}
                        alt={ev.title}
                        className="w-full h-full group-hover:scale-[1.03] transition-transform duration-300"
                      />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                          <span className="truncate font-medium">
                            {catName} · {ev.eventType}
                          </span>
                          <span className={`font-medium shrink-0 ${getEventStatusTone(ev.status)}`}>
                            {getEventStatusLabel(ev.status)}
                          </span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors line-clamp-2">
                          {ev.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                          {ev.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs text-slate-600 dark:text-slate-400">
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{formatEventDate(ev.eventDate)} · {ev.startTime}</span>
                          <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-200">
                            {formatFee(ev.registrationFee)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate">{ev.venue}</span>
                          <span className="font-mono tabular-nums shrink-0">
                            {seatsLeft > 0 ? `${seatsLeft} / ${ev.maxParticipants} left` : 'Waitlist Open'}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </StaggerItem>
              );
            })}
          </StaggerGrid>
        )}
      </div>
    </PageTransition>
  );
}
