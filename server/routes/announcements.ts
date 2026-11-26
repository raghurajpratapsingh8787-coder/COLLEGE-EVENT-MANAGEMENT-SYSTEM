import { Router } from 'express';
import { Announcement } from '../models/Announcement';
import { Event } from '../models/Event';
import { EventRegistration } from '../models/EventRegistration';
import { Notification } from '../models/Notification';
import { SystemSetting } from '../models/SystemSetting';
import { announcementSchema } from '../validators/schemas';
import { isValidObjectId } from '../utils/crypto';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { announcementRateLimiter } from '../middleware/security';
import { emitToUser } from '../services/socketService';
import { sendEmail } from '../services/emailService';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : '';
    const filter: Record<string, unknown> = {};

    if (req.user!.role === 'organizer') {
      const owned = await Event.find({ organizerId: req.user!.id }).select('_id').lean();
      const ownedIds = owned.map((e) => e._id);
      if (eventId && isValidObjectId(eventId)) {
        filter.eventId = ownedIds.some((id) => id.toString() === eventId) ? eventId : { $in: [] };
      } else {
        filter.eventId = { $in: ownedIds };
      }
    } else if (req.user!.role === 'student') {
      const regs = await EventRegistration.find({
        userId: req.user!.id,
        status: { $ne: 'cancelled' },
      })
        .select('eventId')
        .lean();
      const regIds = regs.map((r) => r.eventId);
      if (eventId && isValidObjectId(eventId)) {
        filter.eventId = regIds.some((id) => id.toString() === eventId) ? eventId : { $in: [] };
      } else {
        filter.eventId = { $in: regIds };
      }
    } else if (eventId && isValidObjectId(eventId)) {
      filter.eventId = eventId;
    }

    const announcements = await Announcement.find(filter)
      .populate('eventId', 'title eventCode')
      .populate('authorId', 'name role')
      .sort({ sentAt: -1 })
      .limit(50)
      .lean();

    res.json({ announcements });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  announcementRateLimiter,
  async (req: AuthRequest, res, next) => {
    try {
      const input = announcementSchema.parse(req.body);
      if (!isValidObjectId(input.eventId)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const event = await Event.findById(input.eventId).lean();
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }

      if (req.user!.role !== 'super_admin' && event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'You can only send announcements for your own events' });
        return;
      }

      const regFilter: Record<string, unknown> = { eventId: event._id };
      if (input.targetAudience === 'confirmed_only') {
        regFilter.status = { $in: ['confirmed', 'attended'] };
      } else if (input.targetAudience === 'waitlisted_only') {
        regFilter.status = 'waitlisted';
      } else {
        regFilter.status = { $ne: 'cancelled' };
      }

      const settings = await SystemSetting.findOne({ key: 'global' }).lean();
      const maxRecipients = settings?.maxAnnouncementRecipients || 1000;

      const recipients = await EventRegistration.find(regFilter)
        .select('userId collegeEmail studentName')
        .limit(maxRecipients)
        .lean();

      const announcement = await Announcement.create({
        eventId: event._id,
        authorId: req.user!.id,
        title: input.title,
        message: input.message,
        targetAudience: input.targetAudience,
        recipientCount: recipients.length,
        sentAt: new Date(),
      });

      if (recipients.length > 0) {
        await Notification.insertMany(
          recipients.map((r) => ({
            userId: r.userId,
            type: 'announcement',
            title: `${event.title}: ${input.title}`,
            message: input.message,
            eventId: event._id,
            link: `/events/${event._id.toString()}`,
          }))
        );

        for (const r of recipients) {
          emitToUser(r.userId.toString(), 'notification:new', {
            title: `${event.title}: ${input.title}`,
          });
          await sendEmail({
            to: r.collegeEmail,
            subject: `[${event.eventCode}] ${input.title}`,
            text: `Hello ${r.studentName},\n\n${input.message}\n\nEvent: ${event.title}`,
          });
        }
      }

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'announcement.sent',
        resourceType: 'Announcement',
        resourceId: announcement._id.toString(),
        details: `Sent announcement to ${recipients.length} recipients for ${event.eventCode}`,
        req,
      });

      res.status(201).json({ announcement });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
