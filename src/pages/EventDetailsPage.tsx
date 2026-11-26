import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowLeft,
  Calendar,
  Clock,
  MapPin,
  Users,
  Ticket,
  ShieldAlert,
  Phone,
  CheckCircle2,
} from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { EventImage } from '../components/EventImage';
import { Modal } from '../components/Modal';
import { PageTransition } from '../animations/motion';
import {
  calculateAvailableSeats,
  calculateFillPercentage,
  formatEventDate,
  formatFee,
  getEventStatusLabel,
  getEventStatusTone,
  getRegistrationStatusLabel,
} from '../utils/formatters';
import type { CampusEvent, EventRegistration } from '../types';

const regFormSchema = z.object({
  studentName: z.string().trim().min(2, 'Full name is required'),
  studentId: z.string().trim().min(3, 'Student ID is required'),
  collegeEmail: z.string().trim().email('Valid college email required'),
  phone: z.string().trim().min(7, 'Phone number required'),
  department: z.string().trim().min(2, 'Department is required'),
  course: z.string().trim().min(2, 'Course is required'),
  semester: z.coerce.number().int().min(1).max(12),
});

type RegFormValues = z.infer<typeof regFormSchema>;

export function EventDetailsPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [modalOpen, setModalOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['events', 'detail', id],
    queryFn: () =>
      apiFetch<{ event: CampusEvent; myRegistration: EventRegistration | null }>(`/api/events/${id}`),
    enabled: Boolean(id),
  });

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<RegFormValues>({
    resolver: zodResolver(regFormSchema) as never,
  });

  useEffect(() => {
    if (user) {
      reset({
        studentName: user.name,
        studentId: user.student?.studentId || '',
        collegeEmail: user.email,
        phone: user.phone || '',
        department: user.student?.department || user.department || '',
        course: user.student?.course || '',
        semester: user.student?.semester || 1,
      });
    }
  }, [user, reset]);

  const registerMutation = useMutation({
    mutationFn: (values: RegFormValues) =>
      apiFetch<{ registration: EventRegistration; ticket: unknown }>('/api/registrations', {
        method: 'POST',
        body: JSON.stringify({ ...values, eventId: id }),
      }),
    onSuccess: (res) => {
      setModalOpen(false);
      queryClient.invalidateQueries({ queryKey: ['events', 'detail', id] });
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      queryClient.invalidateQueries({ queryKey: ['tickets'] });
      showToast(
        res.registration.status === 'waitlisted'
          ? 'Added to event waitlist'
          : 'Registration confirmed & QR pass generated',
        'success'
      );
    },
    onError: (err) => {
      const msg = err instanceof ApiError ? err.message : 'Unable to register';
      showToast(msg, 'error');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: (regId: string) =>
      apiFetch(`/api/registrations/${regId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['events', 'detail', id] });
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      showToast('Registration cancelled', 'info');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Cancellation failed', 'error');
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-72 rounded-xl bg-slate-200 dark:bg-slate-800" />
        <div className="h-40 rounded-xl bg-slate-200 dark:bg-slate-800" />
      </div>
    );
  }

  if (isError || !data?.event) {
    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-4">
        <p className="font-display text-lg font-semibold">Event unavailable</p>
        <Link to="/discover" className="text-sm text-indigo-600 dark:text-indigo-400 hover:underline">
          Back to Discover Events
        </Link>
      </div>
    );
  }

  const { event, myRegistration } = data;
  const catName =
    typeof event.categoryId === 'object' && event.categoryId ? event.categoryId.name : event.eventType;
  const seatsLeft = calculateAvailableSeats(event.maxParticipants, event.registeredCount);
  const fillPct = calculateFillPercentage(event.maxParticipants, event.registeredCount);
  const deadlinePassed = new Date(event.registrationDeadline) < new Date();
  const isOpen = ['published', 'registration_open'].includes(event.status) && !deadlinePassed;

  return (
    <PageTransition>
      <div className="space-y-6 max-w-5xl mx-auto">
        <Link
          to="/discover"
          className="inline-flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Discover Events
        </Link>

        {/* Banner & Title Header */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="h-64 sm:h-80 w-full relative">
            <EventImage src={event.bannerUrl} alt={event.title} className="w-full h-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/35 to-transparent" />
            <div className="absolute bottom-0 inset-x-0 p-6 sm:p-8 text-white space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
                <span className="font-mono">{event.eventCode}</span>
                <span aria-hidden="true">·</span>
                <span>{catName}</span>
                <span aria-hidden="true">·</span>
                <span>{event.eventType}</span>
                <span aria-hidden="true">·</span>
                <span>{event.department}</span>
              </div>
              <h1 className="font-display text-2xl sm:text-4xl font-bold text-balance">{event.title}</h1>
            </div>
          </div>

          {/* Primary Action & Capacity Strip */}
          <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800">
            <div className="space-y-1.5 flex-1 max-w-md">
              <div className="flex items-center justify-between text-xs">
                <span className={`font-semibold ${getEventStatusTone(event.status)}`}>
                  {getEventStatusLabel(event.status)}
                </span>
                <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                  {event.registeredCount} / {event.maxParticipants} registered
                  {event.waitlistCount > 0 ? ` (${event.waitlistCount} waitlisted)` : ''}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all duration-300"
                  style={{ width: `${fillPct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {myRegistration ? (
                <>
                  <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    {getRegistrationStatusLabel(myRegistration.status)}
                  </span>
                  <Link
                    to="/registrations"
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium"
                  >
                    <Ticket className="h-4 w-4" />
                    View Digital Pass
                  </Link>
                  {['confirmed', 'waitlisted'].includes(myRegistration.status) && (
                    <button
                      type="button"
                      disabled={cancelMutation.isPending}
                      onClick={() => cancelMutation.mutate(myRegistration._id)}
                      className="px-4 py-2 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-sm font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      Cancel Registration
                    </button>
                  )}
                </>
              ) : isOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    if (!user) {
                      navigate('/login');
                      return;
                    }
                    setModalOpen(true);
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium transition-colors"
                >
                  <Ticket className="h-4 w-4" />
                  {seatsLeft > 0 ? 'Register for Event' : 'Join Waitlist'}
                </button>
              ) : (
                <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                  {deadlinePassed ? 'Registration deadline passed' : 'Registration currently unavailable'}
                </span>
              )}
            </div>
          </div>

          {/* Details Body */}
          <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-6">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-2">
                  About This Event
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {event.description}
                </p>
              </div>

              <div className="pt-6 border-t border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white mb-2 flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-slate-400" />
                  Participation Rules & Guidelines
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {event.rules}
                </p>
              </div>
            </div>

            <div className="lg:col-span-4 space-y-4 text-sm">
              <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 space-y-3.5">
                <div className="flex items-start gap-3">
                  <Calendar className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Event Date</p>
                    <p className="font-medium">{formatEventDate(event.eventDate)}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Schedule</p>
                    <p className="font-medium font-mono tabular-nums">
                      {event.startTime} – {event.endTime}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <MapPin className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Venue</p>
                    <p className="font-medium">{event.venue}</p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Users className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Organizer & Fee</p>
                    <p className="font-medium">{event.organizerName}</p>
                    <p className="text-xs font-mono text-indigo-600 dark:text-indigo-400 mt-0.5">
                      Admission: {formatFee(event.registrationFee)}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Phone className="h-4 w-4 text-slate-400 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Contact</p>
                    <p className="font-medium break-words">{event.contactInfo}</p>
                  </div>
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-500 dark:text-slate-400">
                  Registration closes {formatEventDate(event.registrationDeadline)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Registration Modal */}
        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title={seatsLeft > 0 ? 'Complete Event Registration' : 'Join Event Waitlist'}
          subtitle={`${event.title} · ${formatEventDate(event.eventDate)}`}
        >
          <form onSubmit={handleSubmit((v) => registerMutation.mutate(v))} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Student Name
                </label>
                <input
                  {...register('studentName')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.studentName && (
                  <p className="text-xs text-rose-500 mt-1">{errors.studentName.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Student ID
                </label>
                <input
                  {...register('studentId')}
                  placeholder="STU-2026-1001"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.studentId && (
                  <p className="text-xs text-rose-500 mt-1">{errors.studentId.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  College Email
                </label>
                <input
                  type="email"
                  {...register('collegeEmail')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.collegeEmail && (
                  <p className="text-xs text-rose-500 mt-1">{errors.collegeEmail.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Phone Number
                </label>
                <input
                  {...register('phone')}
                  placeholder="+1 (555) 019-2834"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.phone && (
                  <p className="text-xs text-rose-500 mt-1">{errors.phone.message}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Department
                </label>
                <input
                  {...register('department')}
                  placeholder="Computer Science"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.department && (
                  <p className="text-xs text-rose-500 mt-1">{errors.department.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Course
                </label>
                <input
                  {...register('course')}
                  placeholder="B.Tech CSE"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.course && (
                  <p className="text-xs text-rose-500 mt-1">{errors.course.message}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Semester
                </label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  {...register('semester')}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                />
                {errors.semester && (
                  <p className="text-xs text-rose-500 mt-1">{errors.semester.message}</p>
                )}
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={registerMutation.isPending}
                className="px-5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-medium"
              >
                {registerMutation.isPending
                  ? 'Submitting...'
                  : seatsLeft > 0
                  ? 'Confirm Registration'
                  : 'Join Waitlist'}
              </button>
            </div>
          </form>
        </Modal>
      </div>
    </PageTransition>
  );
}
