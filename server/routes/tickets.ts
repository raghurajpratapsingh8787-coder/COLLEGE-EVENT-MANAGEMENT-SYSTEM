import { Router } from 'express';
import { Ticket } from '../models/Ticket';
import { Event } from '../models/Event';
import { isValidObjectId } from '../utils/crypto';
import { requireAuth, type AuthRequest } from '../middleware/auth';

const router = Router();

router.get('/mine', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const tickets = await Ticket.find({ userId: req.user!.id })
      .populate({
        path: 'eventId',
        select: 'title eventCode venue eventDate startTime endTime bannerUrl organizerName status',
      })
      .populate({
        path: 'registrationId',
        select: 'studentName studentId collegeEmail department course semester status',
      })
      .sort({ issuedAt: -1 })
      .lean();

    res.json({ tickets });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid ticket ID' });
      return;
    }

    const ticket = await Ticket.findById(id)
      .populate('eventId')
      .populate('registrationId')
      .lean();

    if (!ticket) {
      res.status(404).json({ error: 'Ticket not found' });
      return;
    }

    const event = await Event.findById(ticket.eventId).select('organizerId').lean();
    const isOwner = ticket.userId.toString() === req.user!.id;
    const isAdmin = req.user!.role === 'super_admin';
    const isEventOrganizer = req.user!.role === 'organizer' && event?.organizerId.toString() === req.user!.id;

    if (!isOwner && !isAdmin && !isEventOrganizer) {
      res.status(403).json({ error: 'Unauthorized to view this ticket' });
      return;
    }

    res.json({ ticket });
  } catch (err) {
    next(err);
  }
});

export default router;
