import { Router } from 'express';
import { Event } from '../models/Event';
import { EventRegistration } from '../models/EventRegistration';
import { Ticket } from '../models/Ticket';
import { Notification } from '../models/Notification';
import { registrationCreateSchema } from '../validators/schemas';
import { generateRandomCode, isValidObjectId, signTicketToken } from '../utils/crypto';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { emitGlobal, emitToUser } from '../services/socketService';
import { sendEmail } from '../services/emailService';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.post('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = registrationCreateSchema.parse(req.body);
    if (!isValidObjectId(input.eventId)) {
      res.status(400).json({ error: 'Invalid event ID' });
      return;
    }

    const event = await Event.findById(input.eventId);
    if (!event) {
      res.status(404).json({ error: 'Event not found' });
      return;
    }

    if (!['published', 'registration_open'].includes(event.status)) {
      res.status(400).json({ error: 'Registrations are not currently open for this event' });
      return;
    }

    const now = new Date();
    if (event.registrationDeadline < now) {
      res.status(400).json({ error: 'Registration deadline has passed for this event' });
      return;
    }

    const existing = await EventRegistration.findOne({
      eventId: event._id,
      userId: req.user!.id,
      status: { $ne: 'cancelled' },
    }).lean();

    if (existing) {
      res.status(409).json({ error: 'You are already registered for this event' });
      return;
    }

    // Atomic seat allocation preventing race condition overflow
    const allocatedEvent = await Event.findOneAndUpdate(
      {
        _id: event._id,
        status: { $in: ['published', 'registration_open'] },
        registrationDeadline: { $gte: now },
        $expr: { $lt: ['$registeredCount', '$maxParticipants'] },
      },
      { $inc: { registeredCount: 1 } },
      { new: true }
    );

    let registrationStatus: 'confirmed' | 'waitlisted' = 'confirmed';
    let updatedEvent = allocatedEvent;

    if (!allocatedEvent) {
      // Capacity reached: atomically allocate waitlist spot
      updatedEvent = await Event.findOneAndUpdate(
        {
          _id: event._id,
          status: { $in: ['published', 'registration_open'] },
          registrationDeadline: { $gte: now },
        },
        { $inc: { waitlistCount: 1 } },
        { new: true }
      );
      if (!updatedEvent) {
        res.status(400).json({ error: 'Registration closed or deadline passed' });
        return;
      }
      registrationStatus = 'waitlisted';
    }

    let registration;
    try {
      registration = await EventRegistration.create({
        eventId: event._id,
        userId: req.user!.id,
        studentName: input.studentName,
        studentId: input.studentId.toUpperCase(),
        collegeEmail: input.collegeEmail.toLowerCase(),
        phone: input.phone,
        department: input.department,
        course: input.course,
        semester: input.semester,
        status: registrationStatus,
        registeredAt: new Date(),
      });
    } catch (err) {
      // Rollback atomic counter if duplicate index triggered
      if (registrationStatus === 'confirmed') {
        await Event.findByIdAndUpdate(event._id, { $inc: { registeredCount: -1 } });
      } else {
        await Event.findByIdAndUpdate(event._id, { $inc: { waitlistCount: -1 } });
      }
      throw err;
    }

    let ticket = null;
    if (registrationStatus === 'confirmed') {
      const ticketCode = generateRandomCode('QDR');
      const signedToken = signTicketToken({
        ticketCode,
        eventId: event._id.toString(),
        registrationId: registration._id.toString(),
        userId: req.user!.id,
      });

      ticket = await Ticket.create({
        ticketCode,
        signedToken,
        registrationId: registration._id,
        eventId: event._id,
        userId: req.user!.id,
        status: 'valid',
        issuedAt: new Date(),
      });

      await Notification.create({
        userId: req.user!.id,
        type: 'registration_confirmed',
        title: `Registration Confirmed: ${event.title}`,
        message: `Seat confirmed! Ticket ID ${ticketCode} is ready for check-in at ${event.venue}.`,
        eventId: event._id,
        link: '/registrations',
      });

      await sendEmail({
        to: input.collegeEmail,
        subject: `Ticket Confirmed: ${event.title}`,
        text: `Hi ${input.studentName}, your seat for ${event.title} is confirmed. Ticket Code: ${ticketCode}. Venue: ${event.venue}.`,
      });
    } else {
      await Notification.create({
        userId: req.user!.id,
        type: 'registration_confirmed',
        title: `Added to Waitlist: ${event.title}`,
        message: `Event capacity is currently full. You have been placed on the priority waitlist.`,
        eventId: event._id,
        link: '/registrations',
      });
    }

    emitToUser(req.user!.id, 'notification:new', {
      title: registrationStatus === 'confirmed' ? `Confirmed: ${event.title}` : `Waitlisted: ${event.title}`,
    });
    emitGlobal('registration:updated', {
      eventId: event._id.toString(),
      registeredCount: updatedEvent?.registeredCount ?? event.registeredCount,
      waitlistCount: updatedEvent?.waitlistCount ?? event.waitlistCount,
    });

    res.status(201).json({ registration, ticket, event: updatedEvent });
  } catch (err) {
    next(err);
  }
});

router.get('/mine', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const registrations = await EventRegistration.find({ userId: req.user!.id })
      .populate({
        path: 'eventId',
        populate: { path: 'categoryId', select: 'name slug color' },
      })
      .sort({ registeredAt: -1 })
      .lean();

    const regIds = registrations.map((r) => r._id);
    const tickets = await Ticket.find({ registrationId: { $in: regIds } }).lean();
    const ticketByReg = new Map(tickets.map((t) => [t.registrationId.toString(), t]));

    const enriched = registrations.map((r) => ({
      ...r,
      ticket: ticketByReg.get(r._id.toString()) || null,
    }));

    res.json({ registrations: enriched });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : '';
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

      const filter: Record<string, unknown> = {};
      if (req.user!.role === 'organizer') {
        const ownedEvents = await Event.find({ organizerId: req.user!.id }).select('_id').lean();
        const ownedIds = ownedEvents.map((e) => e._id);
        filter.eventId = eventId && isValidObjectId(eventId)
          ? ownedIds.some((id) => id.toString() === eventId)
            ? eventId
            : { $in: [] }
          : { $in: ownedIds };
      } else if (eventId && isValidObjectId(eventId)) {
        filter.eventId = eventId;
      }

      if (status && status !== 'all') {
        filter.status = status;
      }

      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [{ studentName: regex }, { studentId: regex }, { collegeEmail: regex }, { department: regex }];
      }

      const registrations = await EventRegistration.find(filter)
        .populate('eventId', 'title eventCode eventDate venue status')
        .sort({ registeredAt: -1 })
        .limit(200)
        .lean();

      res.json({ registrations });
    } catch (err) {
      next(err);
    }
  }
);

router.post('/:id/cancel', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid registration ID' });
      return;
    }

    const reg = await EventRegistration.findById(id);
    if (!reg) {
      res.status(404).json({ error: 'Registration not found' });
      return;
    }

    const event = await Event.findById(reg.eventId);
    if (!event) {
      res.status(404).json({ error: 'Associated event not found' });
      return;
    }

    const isOwnerStudent = reg.userId.toString() === req.user!.id;
    const isAdmin = req.user!.role === 'super_admin';
    const isEventOrganizer = req.user!.role === 'organizer' && event.organizerId.toString() === req.user!.id;

    if (!isOwnerStudent && !isAdmin && !isEventOrganizer) {
      res.status(403).json({ error: 'Unauthorized to cancel this registration' });
      return;
    }

    if (reg.status === 'cancelled') {
      res.status(400).json({ error: 'Registration is already cancelled' });
      return;
    }
    if (reg.status === 'attended') {
      res.status(400).json({ error: 'Checked-in registrations cannot be cancelled' });
      return;
    }

    const previousStatus = reg.status;
    reg.status = 'cancelled';
    reg.cancelledAt = new Date();
    await reg.save();

    await Ticket.updateOne({ registrationId: reg._id }, { $set: { status: 'cancelled' } });

    if (previousStatus === 'confirmed') {
      // Promote earliest waitlisted student if one exists
      const nextWaitlisted = await EventRegistration.findOneAndUpdate(
        { eventId: event._id, status: 'waitlisted' },
        { $set: { status: 'confirmed' } },
        { sort: { registeredAt: 1 }, new: true }
      );

      if (nextWaitlisted) {
        await Event.findByIdAndUpdate(event._id, { $inc: { waitlistCount: -1 } });

        const ticketCode = generateRandomCode('QDR');
        const signedToken = signTicketToken({
          ticketCode,
          eventId: event._id.toString(),
          registrationId: nextWaitlisted._id.toString(),
          userId: nextWaitlisted.userId.toString(),
        });

        await Ticket.create({
          ticketCode,
          signedToken,
          registrationId: nextWaitlisted._id,
          eventId: event._id,
          userId: nextWaitlisted.userId,
          status: 'valid',
          issuedAt: new Date(),
        });

        await Notification.create({
          userId: nextWaitlisted.userId,
          type: 'waitlist_promoted',
          title: `Waitlist Promoted: ${event.title}`,
          message: `A seat opened up! Your registration is now confirmed with ticket ${ticketCode}.`,
          eventId: event._id,
          link: '/registrations',
        });

        emitToUser(nextWaitlisted.userId.toString(), 'notification:new', {
          title: `Promoted from Waitlist: ${event.title}`,
        });

        await sendEmail({
          to: nextWaitlisted.collegeEmail,
          subject: `Seat Confirmed (Waitlist Promoted): ${event.title}`,
          text: `Great news ${nextWaitlisted.studentName}! You have been promoted from the waitlist. Ticket Code: ${ticketCode}.`,
        });
      } else {
        await Event.findByIdAndUpdate(event._id, { $inc: { registeredCount: -1 } });
      }
    } else if (previousStatus === 'waitlisted') {
      await Event.findByIdAndUpdate(event._id, { $inc: { waitlistCount: -1 } });
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'registration.cancelled',
      resourceType: 'EventRegistration',
      resourceId: reg._id.toString(),
      details: `Cancelled ${previousStatus} registration for event ${event.eventCode}`,
      req,
    });

    emitGlobal('registration:updated', { eventId: event._id.toString() });
    res.json({ registration: reg });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/:id/no-show',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid registration ID' });
        return;
      }
      const reg = await EventRegistration.findById(id);
      if (!reg) {
        res.status(404).json({ error: 'Registration not found' });
        return;
      }
      const event = await Event.findById(reg.eventId).lean();
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }
      if (req.user!.role !== 'super_admin' && event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Unauthorized' });
        return;
      }
      if (reg.status !== 'confirmed') {
        res.status(400).json({ error: 'Only confirmed registrations can be marked no-show' });
        return;
      }

      reg.status = 'no_show';
      await reg.save();
      await Ticket.updateOne({ registrationId: reg._id }, { $set: { status: 'expired' } });
      res.json({ registration: reg });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
