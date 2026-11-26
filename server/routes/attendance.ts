import { Router } from 'express';
import { Event } from '../models/Event';
import { Ticket } from '../models/Ticket';
import { EventRegistration } from '../models/EventRegistration';
import { Attendance } from '../models/Attendance';
import { checkInSchema } from '../validators/schemas';
import { isValidObjectId, verifyTicketToken } from '../utils/crypto';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';
import { emitGlobal } from '../services/socketService';

const router = Router();

router.post(
  '/check-in',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const input = checkInSchema.parse(req.body);
      if (!isValidObjectId(input.eventId)) {
        res.status(400).json({ error: 'Invalid event ID' });
        return;
      }

      const event = await Event.findById(input.eventId);
      if (!event) {
        res.status(404).json({ error: 'Event not found' });
        return;
      }

      if (req.user!.role !== 'super_admin' && event.organizerId.toString() !== req.user!.id) {
        res.status(403).json({ error: 'Only authorized staff for this event can perform check-in' });
        return;
      }

      let ticketQuery: Record<string, unknown>;
      const raw = input.tokenOrCode.trim();

      if (raw.includes('.')) {
        const verified = verifyTicketToken(raw);
        if (!verified) {
          res.status(400).json({ error: 'Invalid or forged QR ticket signature' });
          return;
        }
        if (verified.eventId !== event._id.toString()) {
          res.status(400).json({ error: 'Ticket belongs to a different event' });
          return;
        }
        ticketQuery = { ticketCode: verified.ticketCode, signedToken: raw };
      } else {
        ticketQuery = { ticketCode: raw.toUpperCase() };
      }

      const existingTicket = await Ticket.findOne(ticketQuery)
        .populate('registrationId')
        .lean();

      if (!existingTicket) {
        res.status(404).json({ error: 'Ticket not found in system' });
        return;
      }

      if (existingTicket.eventId.toString() !== event._id.toString()) {
        res.status(400).json({ error: 'Ticket does not match the selected event' });
        return;
      }

      if (existingTicket.status === 'used') {
        res.status(409).json({
          error: 'Duplicate check-in blocked: this ticket has already been scanned',
          checkedInAt: existingTicket.checkedInAt,
        });
        return;
      }

      if (existingTicket.status !== 'valid') {
        res.status(400).json({ error: `Ticket is ${existingTicket.status} and cannot be checked in` });
        return;
      }

      // Atomic transition from valid -> used prevents simultaneous double check-in
      const now = new Date();
      const updatedTicket = await Ticket.findOneAndUpdate(
        { _id: existingTicket._id, status: 'valid' },
        { $set: { status: 'used', checkedInAt: now, checkedInBy: req.user!.id } },
        { new: true }
      );

      if (!updatedTicket) {
        res.status(409).json({ error: 'Duplicate check-in detected during verification' });
        return;
      }

      const registration = await EventRegistration.findOneAndUpdate(
        { _id: existingTicket.registrationId, status: 'confirmed' },
        { $set: { status: 'attended', checkedInAt: now } },
        { new: true }
      );

      if (!registration) {
        // Rollback if registration wasn't confirmed
        await Ticket.findByIdAndUpdate(existingTicket._id, {
          $set: { status: 'valid' },
          $unset: { checkedInAt: 1, checkedInBy: 1 },
        });
        res.status(400).json({ error: 'Registration is not in confirmed state' });
        return;
      }

      const attendance = await Attendance.create({
        eventId: event._id,
        registrationId: registration._id,
        ticketId: updatedTicket._id,
        userId: existingTicket.userId,
        checkedInBy: req.user!.id,
        checkedInAt: now,
        method: input.method,
      });

      const updatedEvent = await Event.findByIdAndUpdate(
        event._id,
        { $inc: { attendedCount: 1 } },
        { new: true }
      ).lean();

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: 'attendance.checked_in',
        resourceType: 'Ticket',
        resourceId: updatedTicket.ticketCode,
        details: `Checked in ${registration.studentName} (${registration.studentId}) for ${event.eventCode}`,
        req,
      });

      emitGlobal('attendance:checked_in', {
        eventId: event._id.toString(),
        attendedCount: updatedEvent?.attendedCount ?? event.attendedCount + 1,
      });

      res.json({
        attendance,
        ticket: updatedTicket,
        registration,
        event: updatedEvent,
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get(
  '/',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const eventId = typeof req.query.eventId === 'string' ? req.query.eventId : '';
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

      const records = await Attendance.find(filter)
        .populate('eventId', 'title eventCode eventDate venue registeredCount maxParticipants')
        .populate('registrationId', 'studentName studentId collegeEmail department course semester')
        .populate('ticketId', 'ticketCode status')
        .populate('checkedInBy', 'name email')
        .sort({ checkedInAt: -1 })
        .limit(200)
        .lean();

      res.json({ attendance: records });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
