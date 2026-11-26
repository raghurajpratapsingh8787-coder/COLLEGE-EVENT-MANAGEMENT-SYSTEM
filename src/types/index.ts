export type UserRole = 'super_admin' | 'organizer' | 'student';

export type EventType =
  | 'Technical'
  | 'Cultural'
  | 'Sports'
  | 'Academic'
  | 'Workshop'
  | 'Seminar'
  | 'Competition'
  | 'Fest'
  | 'Other';

export type EventStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'published'
  | 'registration_open'
  | 'registration_closed'
  | 'completed'
  | 'cancelled';

export type RegistrationStatus =
  | 'pending'
  | 'confirmed'
  | 'waitlisted'
  | 'cancelled'
  | 'attended'
  | 'no_show';

export interface StudentProfile {
  _id: string;
  studentId: string;
  department: string;
  course: string;
  semester: number;
  graduationYear: number;
}

export interface OrganizerProfile {
  _id: string;
  organizationName: string;
  department: string;
  title: string;
  contactEmail: string;
  phone: string;
  bio: string;
  isApproved: boolean;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  department: string;
  phone: string;
  avatarUrl: string;
  isEmailVerified: boolean;
  lastLoginAt?: string;
  student?: StudentProfile | null;
  organizer?: OrganizerProfile | null;
}

export interface EventCategory {
  _id: string;
  name: string;
  slug: string;
  description: string;
  color: string;
  isActive: boolean;
  eventCount?: number;
}

export interface CampusEvent {
  _id: string;
  eventCode: string;
  title: string;
  description: string;
  bannerUrl: string;
  categoryId: EventCategory | string;
  organizerId: string;
  organizerName: string;
  department: string;
  venue: string;
  eventDate: string;
  startTime: string;
  endTime: string;
  registrationDeadline: string;
  maxParticipants: number;
  registeredCount: number;
  waitlistCount: number;
  attendedCount: number;
  registrationFee: number;
  eventType: EventType;
  status: EventStatus;
  rules: string;
  contactInfo: string;
  featured: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TicketItem {
  _id: string;
  ticketCode: string;
  signedToken: string;
  registrationId: string | EventRegistration;
  eventId: string | CampusEvent;
  userId: string;
  status: 'valid' | 'used' | 'cancelled' | 'expired';
  issuedAt: string;
  checkedInAt?: string;
}

export interface EventRegistration {
  _id: string;
  eventId: CampusEvent | string;
  userId: string;
  studentName: string;
  studentId: string;
  collegeEmail: string;
  phone: string;
  department: string;
  course: string;
  semester: number;
  status: RegistrationStatus;
  registeredAt: string;
  cancelledAt?: string;
  checkedInAt?: string;
  ticket?: TicketItem | null;
}

export interface EventApprovalItem {
  _id: string;
  eventId: CampusEvent;
  submittedBy: { _id: string; name: string; email: string; department: string };
  reviewedBy?: { _id: string; name: string; email: string };
  status: 'pending' | 'approved' | 'rejected' | 'changes_requested';
  comments: string;
  submittedAt: string;
  reviewedAt?: string;
}

export interface AttendanceRecord {
  _id: string;
  eventId: {
    _id: string;
    title: string;
    eventCode: string;
    eventDate: string;
    venue: string;
    registeredCount: number;
    maxParticipants: number;
  };
  registrationId: {
    studentName: string;
    studentId: string;
    collegeEmail: string;
    department: string;
    course: string;
    semester: number;
  };
  ticketId: {
    ticketCode: string;
    status: string;
  };
  checkedInBy: { name: string; email: string };
  checkedInAt: string;
  method: 'qr_scan' | 'manual_token';
}

export interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  eventId?: string;
  isRead: boolean;
  link: string;
  createdAt: string;
}

export interface AnnouncementItem {
  _id: string;
  eventId: { _id: string; title: string; eventCode: string };
  authorId: { name: string; role: string };
  title: string;
  message: string;
  targetAudience: 'all_registered' | 'confirmed_only' | 'waitlisted_only';
  recipientCount: number;
  sentAt: string;
}

export interface OverviewAnalytics {
  kpis: {
    totalEvents: number;
    upcomingEvents: number;
    completedEvents: number;
    totalRegistrations: number;
    totalParticipants: number;
    pendingApprovals: number;
    totalCategories: number;
    attendanceRate: number;
  };
  statusCounts: {
    confirmed: number;
    attended: number;
    waitlisted: number;
    cancelled: number;
    noShow: number;
  };
  charts: {
    monthlyCreation: Array<{ month: string; events: number; registrations: number }>;
    categoryDistribution: Array<{ name: string; events: number; registrations: number; color: string }>;
    departmentParticipation: Array<{ department: string; participants: number }>;
    attendanceAnalytics: Array<{ label: string; count: number }>;
    registrationConversion: Array<{
      name: string;
      title: string;
      capacity: number;
      registered: number;
      attended: number;
      fillRate: number;
    }>;
  };
  lists: {
    upcomingEvents: CampusEvent[];
    recentEvents: CampusEvent[];
    recentRegistrations: EventRegistration[];
    pendingApprovals: EventApprovalItem[];
    popularEvents: CampusEvent[];
    recentActivity: Array<{
      _id: string;
      action: string;
      actorRole: string;
      details: string;
      createdAt: string;
    }>;
  };
}

export interface SystemSettingsData {
  institutionName: string;
  academicTerm: string;
  supportEmail: string;
  allowStudentSelfSignup: boolean;
  requireEventApproval: boolean;
  emailNotificationsEnabled: boolean;
  maxAnnouncementRecipients: number;
}
