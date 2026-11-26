import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, Calendar, MapPin, XCircle } from 'lucide-react';
import { apiFetch, ApiError } from '../services/api';
import { useToast } from '../context/ToastContext';
import { Modal } from '../components/Modal';
import { QrCodeDisplay } from '../components/QrCodeDisplay';
import { PageTransition, SkeletonTable } from '../animations/motion';
import {
  formatEventDate,
  getRegistrationStatusLabel,
  getRegistrationStatusTone,
} from '../utils/formatters';
import type { CampusEvent, EventRegistration } from '../types';

export function RegistrationsPage() {
  const { showToast } = useToast();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'all' | 'confirmed' | 'waitlisted' | 'attended' | 'cancelled'>('all');
  const [selectedTicketReg, setSelectedTicketReg] = useState<EventRegistration | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['registrations', 'mine'],
    queryFn: () => apiFetch<{ registrations: EventRegistration[] }>('/api/registrations/mine'),
  });

  const cancelMutation = useMutation({
    mutationFn: (regId: string) =>
      apiFetch(`/api/registrations/${regId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['registrations'] });
      queryClient.invalidateQueries({ queryKey: ['events'] });
      showToast('Registration cancelled', 'info');
    },
    onError: (err) => {
      showToast(err instanceof ApiError ? err.message : 'Unable to cancel', 'error');
    },
  });

  const regs = (data?.registrations || []).filter((r) =>
    tab === 'all' ? true : r.status === tab
  );

  const selectedEvent =
    selectedTicketReg && typeof selectedTicketReg.eventId === 'object'
      ? (selectedTicketReg.eventId as CampusEvent)
      : null;

  return (
    <PageTransition>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              My Registrations & Digital Tickets
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Access your confirmed passes, QR codes, waitlist position, and participation history.
            </p>
          </div>
          <Link
            to="/discover"
            className="inline-flex items-center px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-medium whitespace-nowrap shrink-0"
          >
            Browse More Events
          </Link>
        </div>

        {/* Filter Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto w-fit max-w-full">
          {(['all', 'confirmed', 'waitlisted', 'attended', 'cancelled'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setTab(status)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                tab === status
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {isLoading ? (
          <SkeletonTable rows={4} />
        ) : regs.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-12 text-center space-y-3">
            <p className="font-display text-base font-semibold">No registrations in this view</p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Discover upcoming events and register to generate your cryptographic QR pass.
            </p>
            <Link
              to="/discover"
              className="inline-flex items-center px-4 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium"
            >
              Discover Events
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {regs.map((reg) => {
              const ev = typeof reg.eventId === 'object' ? (reg.eventId as CampusEvent) : null;
              return (
                <div
                  key={reg._id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-slate-500">{ev?.eventCode || 'EVENT'}</span>
                      <span className={`font-semibold ${getRegistrationStatusTone(reg.status)}`}>
                        {getRegistrationStatusLabel(reg.status)}
                      </span>
                    </div>
                    <Link
                      to={ev ? `/events/${ev._id}` : '/discover'}
                      className="font-display text-base font-semibold text-slate-900 dark:text-white hover:text-indigo-600 dark:hover:text-indigo-400 block"
                    >
                      {ev?.title || 'Campus Event'}
                    </Link>
                    {ev && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5" />
                          {formatEventDate(ev.eventDate)} · {ev.startTime}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5" />
                          {ev.venue}
                        </span>
                      </div>
                    )}
                    {reg.ticket && (
                      <p className="text-xs font-mono text-slate-600 dark:text-slate-300 pt-1">
                        Ticket ID: {reg.ticket.ticketCode}
                      </p>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                    {reg.ticket && reg.status !== 'cancelled' ? (
                      <button
                        type="button"
                        onClick={() => setSelectedTicketReg(reg)}
                        className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-medium"
                      >
                        <QrCode className="h-3.5 w-3.5" />
                        Open QR Ticket
                      </button>
                    ) : (
                      <span className="text-xs text-slate-400">
                        {reg.status === 'waitlisted'
                          ? 'Ticket issued automatically on seat promotion'
                          : 'No active pass'}
                      </span>
                    )}

                    {['confirmed', 'waitlisted'].includes(reg.status) && (
                      <button
                        type="button"
                        disabled={cancelMutation.isPending}
                        onClick={() => cancelMutation.mutate(reg._id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-200 dark:border-rose-900 text-rose-600 dark:text-rose-400 text-xs font-medium hover:bg-rose-50 dark:hover:bg-rose-950/30"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Cancel Seat
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Digital QR Pass Modal */}
        <Modal
          open={Boolean(selectedTicketReg && selectedTicketReg.ticket && selectedEvent)}
          onClose={() => setSelectedTicketReg(null)}
          title="Digital Admission Pass"
          subtitle={selectedEvent ? `${selectedEvent.title} · ${selectedEvent.venue}` : undefined}
        >
          {selectedTicketReg && selectedTicketReg.ticket && selectedEvent && (
            <QrCodeDisplay
              ticketCode={selectedTicketReg.ticket.ticketCode}
              signedToken={selectedTicketReg.ticket.signedToken}
              eventTitle={selectedEvent.title}
              eventCode={selectedEvent.eventCode}
              venue={selectedEvent.venue}
              eventDate={selectedEvent.eventDate}
              startTime={selectedEvent.startTime}
              studentName={selectedTicketReg.studentName}
              studentId={selectedTicketReg.studentId}
              status={selectedTicketReg.ticket.status}
            />
          )}
        </Modal>
      </div>
    </PageTransition>
  );
}
