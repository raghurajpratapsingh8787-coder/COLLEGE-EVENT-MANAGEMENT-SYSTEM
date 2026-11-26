import { Router } from 'express';
import crypto from 'crypto';
import path from 'path';
import fs from 'fs/promises';
import multer from 'multer';
import { Event } from '../models/Event';
import { EventCategory } from '../models/EventCategory';
import { EventApproval } from '../models/EventApproval';
import { EventRegistration } from '../models/EventRegistration';
import { Ticket } from '../models/Ticket';
import { Notification } from '../models/Notification';
import { User } from '../models/User';
import { SystemSetting } from '../models/SystemSetting';
import { eventCreateSchema } from '../validators/schemas';
import {
  generateRandomCode,
  isValidObjectId,
  validateImageMagicBytes,
} from '../utils/crypto';
import { optionalAuth, requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';
import { emitGlobal, emitToRole, emitToUser } from '../services/socketService';
import { sendEmail } from '../services/emailService';
import { env } from '../config/env';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
});

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

router.post(
  '/upload-banner',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  upload.single('banner'),
  async (req: AuthRequest, res, next) => {
    try {
      if (!req.file || !req.file.buffer) {
        res.status(400).json({ error: 'No banner image file uploaded' });
        return;
      }

      const check = validateImageMagicBytes(req.file.buffer);
      if (!check.valid) {
        res.status(400).json({ error: 'Invalid image signature. Only JPEG, PNG, or WebP are allowed.' });
        return;
      }

      const filename = `${crypto.randomUUID()}.${check.ext}`;
      const targetPath = path.resolve(env.paths.uploadDir, filename);
      if (!targetPath.startsWith(env.paths.uploadDir + path.sep)) {
        res.status(400).json({ error: 'Invalid upload destination' });
        return;
      }

      await fs.writeFile(targetPath, req.file.buffer);

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'event.banner_uploaded',
        resourceType: 'Upload',
        resourceId: filename,
        details: `Uploaded banner (${check.mime}, ${req.file.size} bytes)`,
        req,
      });

      res.status(201).json({ url: `/api/uploads/${filename}` });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const scope = String(req.query.scope || 'discover');
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categoryId = typeof req.query.categoryId === 'string' ? req.query.categoryId.trim() : '';
    const department = typeof req.query.department === 'string' ? req.query.department.trim() : '';
    const eventType = typeof req.query.eventType === 'string' ? req.query.eventType.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const price = typeof req.query.price === 'string' ? req.query.price.trim() : '';
    const featured = req.query.featured === 'true';
    const dateFrom = typeof req.query.dateFrom === 'string' ? req.query.dateFrom : '';
    const dateTo = typeof req.query.dateTo === 'string' ? req.query.dateTo : '';
    const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'eventDate';
    const sortOrder = req.query.sortOrder === 'desc' ? -1 : 1;

    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 24));
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {};

    if (scope === 'mine') {
      if (!req.user) {
        res.status(401).json({ error: 'Authentication required' });
        return;
      }
      filter.organizerId = req.user.id;
    } else if (scope === 'manage') {
      if (!req.user || (req.user.role !== 'super_admin' && req.user.role !== 'organizer')) {
        res.status(403).json({ error: 'Unauthorized directory access' });
        return;
      }
      if (req.user.role === 'organizer') {
        filter.organizerId = req.user.id;
      }
    } else {
      // Public discovery scope
      filter.status = { $in: ['published', 'registration_open', 'registration_closed', 'completed'] };
    }

    if (status && status !== 'all') {
      if (scope === 'discover') {
        if (['published', 'registration_open', 'registration_closed', 'completed'].includes(status)) {
          filter.status = status;
        }
      } else {
        filter.status = status;
      }
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: regex }, { organizerName: regex }, { venue: regex }, { eventCode: regex }];
    }

    if (categoryId && isValidObjectId(categoryId)) {
      filter.categoryId = categoryId;
    }

    if (department && department !== 'all') {
      filter.department = department;
    }

    if (eventType && eventType !== 'all') {
      filter.eventType = eventType;
    }

    if (price === 'free') {
      filter.registrationFee = 0;
    } else if (price === 'paid') {
      filter.registrationFee = { $gt: 0 };
    }

    if (featured) {
      filter.featured = true;
    }

    if (dateFrom || dateTo) {
      const dateCond: Record<string, Date> = {};
      if (dateFrom) {
        const d = new Date(dateFrom);
        if (!Number.isNaN(d.getTime())) dateCond.$gte = d;
      }
      if (dateTo) {
        const d = new Date(dateTo);
        if (!Number.isNaN(d.getTime())) dateCond.$lte = d;
      }
      if (Object.keys(dateCond).length > 0) {
        filter.eventDate = dateCond;
      }
    }

    const allowedSortFields = new Set(['eventDate', 'createdAt', 'registeredCount', 'title', 'maxParticipants']);
    const sortField = allowedSortFields.has(sortBy) ? sortBy : 'eventDate';

    const [items, total] = await Promise.all([
      Event.find(filter)
        .populate('categoryId', 'name slug color')
        .sort({ [sortField]: sortOrder })
        .skip(skip)
        .limit(limit)
        .lean(),
      Event.countDocuments(filter),
    ]);

    res.json({
      events: items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const event = await Event.findById(id).populate('categoryId', 'name slug color').lean();
    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    const publicStatuses = ['published', 'registration_open', 'registration_closed', 'completed', 'cancelled'];
    const isOwner = req.user && event.organizerId.toString() === req.user.id;
    const isAdmin = req.user?.role === 'super_admin';

    if (!publicStatuses.includes(event.status) && !isOwner && !isAdmin) {
      res.status(403).json({ error: 'This event is not publicly visible yet' });
      return;
    }

    let myRegistration = null;
    if (req.user) {
      myRegistration = await EventRegistration.findOne({
        eventId: event._id,
        userId: req.user.id,
        status: { $ne: 'cancelled' },
      }).lean();
    }

    res.json({ event, myRegistration });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('super_admin', 'organizer'), async (req: AuthRequest, res, next) => {
  try {
    const input = eventCreateSchema.parse(req.body);
    if (!isValidObjectId(input.categoryId)) {
      res.status(400).json({ error: 'Invalid event category ID' });
      return;
    }

    const category = await EventCategory.findById(input.categoryId).lean();
    if (!category) {
      res.status(404).json({ error: 'Selected event category not found' });
      return;
    }

    const settings = await SystemSetting.findOne({ key: 'global' }).lean();
    const requireApproval = settings ? settings.requireEventApproval : true;

    let initialStatus = input.status || 'draft';
    if (req.user!.role === 'organizer' && requireApproval) {
      if (['approved', 'published', 'registration_open'].includes(initialStatus)) {
        initialStatus = 'pending_approval';
      }
    }

    const eventCode = (input.eventCode || generateRandomCode('QDR', 3)).toUpperCase();
    const existingCode = await Event.findOne({ eventCode }).lean();
    if (existingCode) {
      res.status(409).json({ error: `Event ID ${eventCode} already exists` });
      return;
    }

    const event = await Event.create({
      eventCode,
      title: input.title,
      description: input.description,
      bannerUrl: input.bannerUrl || '/src/assets/images/event_tech_hackathon_1795599897455.jpg',
      categoryId: category._id,
      organizerId: req.user!.id,
      organizerName: input.organizerName || req.user!.name,
      department: input.department,
      venue: input.venue,
      eventDate: new Date(input.eventDate),
      startTime: input.startTime,
      endTime: input.endTime,
      registrationDeadline: new Date(input.registrationDeadline),
      maxParticipants: input.maxParticipants,
      registrationFee: input.registrationFee,
      eventType: input.eventType,
      status: initialStatus,
      rules: input.rules || 'Carry a valid college ID card and your Quadra digital QR pass.',
      contactInfo: input.contactInfo,
      featured: req.user!.role === 'super_admin' ? Boolean(input.featured) : false,
    });

    if (initialStatus === 'pending_approval') {
      await EventApproval.create({
        eventId: event._id,
        submittedBy: req.user!.id,
        status: 'pending',
        comments: 'Submitted for administrative review.',
      });

      const admins = await User.find({ role: 'super_admin', isActive: true }).select('_id').lean();
      for (const admin of admins) {
        await Notification.create({
          userId: admin._id,
          type: 'event_approval',
          title: 'New Event Pending Approval',
          message: `"${event.title}" submitted by ${event.organizerName} awaits review.`,
          eventId: event._id,
          link: '/approvals',
        });
      }
      emitToRole('super_admin', 'approval:requested', { eventId: event._id.toString(), title: event.title });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'event.created',
      resourceType: 'Event',
      resourceId: event._id.toString(),
      details: `Created event "${event.title}" (${event.status})`,
      req,
    });

    const populated = await Event.findById(event._id).populate('categoryId', 'name slug color').lean();
    res.status(201).json({ event: populated });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('super_admin', 'organizer'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const existing = await Event.findById(id);
    if (!existing) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    if (req.user!.role !== 'super_admin' && existing.organizerId.toString() !== req.user!.id) {
      res.status(403).json({ error: 'You can only edit events you created' });
      return;
    }

    const input = eventCreateSchema.parse(req.body);
    if (!isValidObjectId(input.categoryId)) {
      res.status(400).json({ error: 'Invalid category ID' });
      return;
    }

    if (input.maxParticipants < existing.registeredCount) {
      res.status(400).json({
        error: `Capacity cannot be reduced below current confirmed registrations (${existing.registeredCount})`,
      });
      return;
    }

    const scheduleChanged =
      existing.venue !== input.venue ||
      existing.eventDate.toISOString().slice(0, 10) !== new Date(input.eventDate).toISOString().slice(0, 10) ||
      existing.startTime !== input.startTime;

    existing.title = input.title;
    existing.description = input.description;
    if (input.bannerUrl) existing.bannerUrl = input.bannerUrl;
    existing.categoryId = input.categoryId as unknown as typeof existing.categoryId;
    if (input.organizerName) existing.organizerName = input.organizerName;
    existing.department = input.department;
    existing.venue = input.venue;
    existing.eventDate = new Date(input.eventDate);
    existing.startTime = input.startTime;
    existing.endTime = input.endTime;
    existing.registrationDeadline = new Date(input.registrationDeadline);
    existing.maxParticipants = input.maxParticipants;
    existing.registrationFee = input.registrationFee;
    existing.eventType = input.eventType;
    if (input.rules !== undefined) existing.rules = input.rules;
    existing.contactInfo = input.contactInfo;

    if (req.user!.role === 'super_admin') {
      if (input.status) existing.status = input.status;
      if (input.featured !== undefined) existing.featured = input.featured;
    } else if (input.status === 'pending_approval' || input.status === 'draft') {
      existing.status = input.status;
    }

    await existing.save();

    if (scheduleChanged) {
      const regs = await EventRegistration.find({
        eventId: existing._id,
        status: { $in: ['confirmed', 'waitlisted'] },
      })
        .select('userId')
        .lean();

      if (regs.length > 0) {
        await Notification.insertMany(
          regs.map((r) => ({
            userId: r.userId,
            type: 'event_updated',
            title: `Schedule Updated: ${existing.title}`,
            message: `Updated venue/time: ${existing.venue} on ${existing.eventDate.toDateString()} at ${existing.startTime}.`,
            eventId: existing._id,
            link: `/events/${existing._id.toString()}`,
          }))
        );
        for (const r of regs) {
          emitToUser(r.userId.toString(), 'notification:new', {
            title: `Schedule Updated: ${existing.title}`,
          });
        }
      }
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'event.updated',
      resourceType: 'Event',
      resourceId: existing._id.toString(),
      details: `Updated event "${existing.title}"`,
      req,
    });

    const populated = await Event.findById(existing._id).populate('categoryId', 'name slug color').lean();
    res.json({ event: populated });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/duplicate',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const source = await Event.findById(id).lean();
      if (!source) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (req.user!.role !== 'super_admin' && source.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Unauthorized to duplicate this event' });
        return;
      }

      const copy = await Event.create({
        eventCode: generateRandomCode('QDR', 3),
        title: `${source.title} (Copy)`,
        description: source.description,
        bannerUrl: source.bannerUrl,
        categoryId: source.categoryId,
        organizerId: req.user!.id,
        organizerName: source.organizerName,
        department: source.department,
        venue: source.venue,
        eventDate: source.eventDate,
        startTime: source.startTime,
        endTime: source.endTime,
        registrationDeadline: source.registrationDeadline,
        maxParticipants: source.maxParticipants,
        registrationFee: source.registrationFee,
        eventType: source.eventType,
        status: 'draft',
        rules: source.rules,
        contactInfo: source.contactInfo,
        featured: false,
      });

      const populated = await Event.findById(copy._id).populate('categoryId', 'name slug color').lean();
      res.status(201).json({ event: populated });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/submit-approval',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const event = await Event.findById(id);
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (req.user!.role !== 'super_admin' && event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Only the event owner can submit for approval' });
        return;
      }

      event.status = 'pending_approval';
      await event.save();

      await EventApproval.create({
        eventId: event._id,
        submittedBy: req.user!.id,
        status: 'pending',
        comments: typeof req.body?.comments === 'string' ? req.body.comments.slice(0, 500) : 'Submitted for approval',
      });

      const admins = await User.find({ role: 'super_admin', isActive: true }).select('_id').lean();
      for (const admin of admins) {
        await Notification.create({
          userId: admin._id,
          type: 'event_approval',
          title: 'Event Approval Requested',
          message: `"${event.title}" is awaiting review.`,
          eventId: event._id,
          link: '/approvals',
        });
      }
      emitToRole('super_admin', 'approval:requested', { eventId: event._id.toString(), title: event.title });

      res.json({ event });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/publish',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const event = await Event.findById(id);
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }

      const isAdmin = req.user!.role === 'super_admin';
      const isOwner = event.organizerId.toString() === req.user!.id;
      if (!isAdmin && !isOwner) {
        res.status(403).json({ error: 'Unauthorized' });
        return;
      }

      const settings = await SystemSetting.findOne({ key: 'global' }).lean();
      const requireApproval = settings ? settings.requireEventApproval : true;
      if (!isAdmin && requireApproval && !['approved', 'published', 'registration_open'].includes(event.status)) {
        res.status(403).json({ error: 'Event must be approved by an administrator before publishing' });
        return;
      }

      event.status = 'registration_open';
      await event.save();

      emitGlobal('event:updated', { eventId: event._id.toString(), status: event.status });

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'event.published',
        resourceType: 'Event',
        resourceId: event._id.toString(),
        details: `Published event "${event.title}"`,
        req,
      });

      res.json({ event });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/cancel',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const event = await Event.findById(id);
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (req.user!.role !== 'super_admin' && event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Unauthorized to cancel this event' });
        return;
      }

      event.status = 'cancelled';
      await event.save();

      await Ticket.updateMany({ eventId: event._id, status: 'valid' }, { $set: { status: 'cancelled' } });

      const regs = await EventRegistration.find({
        eventId: event._id,
        status: { $in: ['confirmed', 'waitlisted'] },
      })
        .select('userId collegeEmail studentName')
        .lean();

      if (regs.length > 0) {
        await Notification.insertMany(
          regs.map((r) => ({
            userId: r.userId,
            type: 'event_cancelled',
            title: `Event Cancelled: ${event.title}`,
            message: `We regret to inform you that "${event.title}" scheduled for ${event.eventDate.toDateString()} has been cancelled.`,
            eventId: event._id,
            link: '/registrations',
          }))
        );
        for (const r of regs) {
          emitToUser(r.userId.toString(), 'notification:new', { title: `Event Cancelled: ${event.title}` });
          await sendEmail({
            to: r.collegeEmail,
            subject: `Cancelled: ${event.title}`,
            text: `Hello ${r.studentName}, "${event.title}" has been cancelled by the organizers.`,
          });
        }
      }

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'event.cancelled',
        resourceType: 'Event',
        resourceId: event._id.toString(),
        details: `Cancelled event "${event.title}"`,
        req,
      });

      res.json({ event });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/:id', requireAuth, requireRole('super_admin', 'organizer'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const event = await Event.findById(id);
    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    if (req.user!.role !== 'super_admin') {
      if (event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Unauthorized to delete this event' });
        return;
      }
      if (!['draft', 'cancelled'].includes(event.status)) {
        res.status(400).json({ error: 'Only draft or cancelled events can be deleted by organizers' });
        return;
      }
    }

    await Promise.all([
      EventRegistration.deleteMany({ eventId: event._id }),
      Ticket.deleteMany({ eventId: event._id }),
      EventApproval.deleteMany({ eventId: event._id }),
      Event.findByIdAndDelete(event._id),
    ]);

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'event.deleted',
      resourceType: 'Event',
      resourceId: event._id.toString(),
      details: `Deleted event "${event.title}"`,
      req,
    });

    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/:id/participants/export',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }
      const event = await Event.findById(id).lean();
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (req.user!.role !== 'super_admin' && event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Unauthorized' });
        return;
      }

      const regs = await EventRegistration.find({ eventId: event._id }).sort({ registeredAt: 1 }).lean();
      const header = ['Student Name', 'Student ID', 'College Email', 'Phone', 'Department', 'Course', 'Semester', 'Status', 'Registered At'];
      const escapeCsv = (val: unknown) => {
        const s = String(val ?? '');
        const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
        return `"${safe.replace(/"/g, '""')}"`;
      };
      const rows = regs.map((r) =>
        [
          r.studentName,
          r.studentId,
          r.collegeEmail,
          r.phone,
          r.department,
          r.course,
          r.semester,
          r.status,
          new Date(r.registeredAt).toISOString(),
        ]
          .map(escapeCsv)
          .join(',')
      );

      const safeFilename = event.eventCode.replace(/[^a-zA-Z0-9_-]/g, '');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}-participants.csv"`);
      res.send([header.map(escapeCsv).join(','), ...rows].join('\n'));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
