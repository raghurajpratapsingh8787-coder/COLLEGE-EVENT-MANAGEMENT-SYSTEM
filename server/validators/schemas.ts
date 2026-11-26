import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(160),
  password: z.string().min(8).max(128),
  studentId: z.string().trim().min(3).max(40),
  department: z.string().trim().min(2).max(100),
  course: z.string().trim().min(2).max(100),
  semester: z.coerce.number().int().min(1).max(12),
  phone: z.string().trim().min(7).max(30),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(128),
});

export const bootstrapAdminSchema = z.object({
  name: z.string().trim().min(2).max(120).default('Campus Admin'),
  email: z.string().trim().email().max(160).default('admin@quadra.edu'),
  password: z.string().min(8).max(128),
  createSampleAccounts: z.boolean().optional().default(true),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  course: z.string().trim().max(100).optional(),
  semester: z.coerce.number().int().min(1).max(12).optional(),
  organizationName: z.string().trim().max(120).optional(),
  bio: z.string().trim().max(500).optional(),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email().max(160),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(10).max(200),
  password: z.string().min(8).max(128),
});

export const eventCreateSchema = z
  .object({
    eventCode: z.string().trim().min(3).max(30).optional(),
    title: z.string().trim().min(3).max(160),
    description: z.string().trim().min(10).max(4000),
    bannerUrl: z
      .string()
      .trim()
      .max(500)
      .optional()
      .default('')
      .refine(
        (val) => {
          if (!val) return true;
          if (/^\/(?!\/)/.test(val)) return true;
          try {
            const parsed = new URL(val);
            return parsed.protocol === 'https:' || parsed.protocol === 'http:';
          } catch {
            return false;
          }
        },
        { message: 'Banner URL must be a relative path or an http/https URL' }
      ),
    categoryId: z.string().trim().min(10).max(40),
    organizerName: z.string().trim().min(2).max(120).optional(),
    department: z.string().trim().min(2).max(100),
    venue: z.string().trim().min(2).max(160),
    eventDate: z.string().min(4),
    startTime: z.string().min(3).max(20),
    endTime: z.string().min(3).max(20),
    registrationDeadline: z.string().min(4),
    maxParticipants: z.coerce.number().int().min(1).max(10000),
    registrationFee: z.coerce.number().min(0).max(100000).default(0),
    eventType: z.enum([
      'Technical',
      'Cultural',
      'Sports',
      'Academic',
      'Workshop',
      'Seminar',
      'Competition',
      'Fest',
      'Other',
    ]),
    status: z
      .enum([
        'draft',
        'pending_approval',
        'approved',
        'published',
        'registration_open',
        'registration_closed',
        'completed',
        'cancelled',
      ])
      .optional(),
    rules: z.string().trim().max(2000).optional(),
    contactInfo: z.string().trim().min(3).max(200),
    featured: z.boolean().optional().default(false),
  })
  .refine(
    (data) => {
      const evDate = new Date(data.eventDate);
      const dlDate = new Date(data.registrationDeadline);
      return !Number.isNaN(evDate.getTime()) && !Number.isNaN(dlDate.getTime()) && dlDate <= evDate;
    },
    {
      message: 'Registration deadline must be on or before the event date',
      path: ['registrationDeadline'],
    }
  );

export const registrationCreateSchema = z.object({
  eventId: z.string().trim().min(10).max(40),
  studentName: z.string().trim().min(2).max(120),
  studentId: z.string().trim().min(3).max(40),
  collegeEmail: z.string().trim().email().max(160),
  phone: z.string().trim().min(7).max(30),
  department: z.string().trim().min(2).max(100),
  course: z.string().trim().min(2).max(100),
  semester: z.coerce.number().int().min(1).max(12),
});

export const approvalDecisionSchema = z.object({
  status: z.enum(['approved', 'rejected', 'changes_requested']),
  comments: z.string().trim().max(1000).optional().default(''),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(300).optional().default(''),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#4f46e5'),
  isActive: z.boolean().optional().default(true),
});

export const checkInSchema = z.object({
  eventId: z.string().trim().min(10).max(40),
  tokenOrCode: z.string().trim().min(4).max(1000),
  method: z.enum(['qr_scan', 'manual_token']).optional().default('qr_scan'),
});

export const announcementSchema = z.object({
  eventId: z.string().trim().min(10).max(40),
  title: z.string().trim().min(3).max(160),
  message: z.string().trim().min(5).max(2000),
  targetAudience: z.enum(['all_registered', 'confirmed_only', 'waitlisted_only']).default('all_registered'),
});

export const systemSettingsSchema = z.object({
  institutionName: z.string().trim().min(2).max(160).optional(),
  academicTerm: z.string().trim().min(2).max(80).optional(),
  supportEmail: z.string().trim().email().max(160).optional(),
  allowStudentSelfSignup: z.boolean().optional(),
  requireEventApproval: z.boolean().optional(),
  emailNotificationsEnabled: z.boolean().optional(),
  maxAnnouncementRecipients: z.coerce.number().int().min(10).max(10000).optional(),
});
