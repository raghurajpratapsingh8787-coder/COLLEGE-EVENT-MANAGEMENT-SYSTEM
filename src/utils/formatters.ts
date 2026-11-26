import type { EventStatus, RegistrationStatus } from '../types';

export function formatEventDate(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDateTime(dateStr: string): string {
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return 'TBD';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatFee(fee: number): string {
  if (!fee || fee <= 0) return 'Free';
  return `$${fee.toFixed(2).replace(/\.00$/, '')}`;
}

export function calculateAvailableSeats(maxParticipants: number, registeredCount: number): number {
  return Math.max(0, maxParticipants - registeredCount);
}

export function calculateFillPercentage(maxParticipants: number, registeredCount: number): number {
  if (maxParticipants <= 0) return 0;
  return Math.min(100, Math.round((registeredCount / maxParticipants) * 100));
}

export function getEventStatusLabel(status: EventStatus): string {
  const labels: Record<EventStatus, string> = {
    draft: 'Draft',
    pending_approval: 'Pending Approval',
    approved: 'Approved',
    published: 'Published',
    registration_open: 'Registration Open',
    registration_closed: 'Registration Closed',
    completed: 'Completed',
    cancelled: 'Cancelled',
  };
  return labels[status] || status;
}

export function getEventStatusTone(status: EventStatus): string {
  switch (status) {
    case 'registration_open':
    case 'published':
    case 'approved':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'pending_approval':
      return 'text-amber-700 dark:text-amber-400';
    case 'cancelled':
    case 'registration_closed':
      return 'text-rose-700 dark:text-rose-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function getRegistrationStatusLabel(status: RegistrationStatus): string {
  const labels: Record<RegistrationStatus, string> = {
    pending: 'Pending',
    confirmed: 'Confirmed',
    waitlisted: 'Waitlisted',
    cancelled: 'Cancelled',
    attended: 'Attended',
    no_show: 'No-Show',
  };
  return labels[status] || status;
}

export function getRegistrationStatusTone(status: RegistrationStatus): string {
  switch (status) {
    case 'confirmed':
    case 'attended':
      return 'text-emerald-700 dark:text-emerald-400';
    case 'waitlisted':
    case 'pending':
      return 'text-amber-700 dark:text-amber-400';
    case 'cancelled':
    case 'no_show':
      return 'text-rose-700 dark:text-rose-400';
    default:
      return 'text-slate-600 dark:text-slate-400';
  }
}

export function isSafeImageUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (url.startsWith('/')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
