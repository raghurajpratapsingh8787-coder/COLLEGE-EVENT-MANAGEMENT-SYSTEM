import { Router } from 'express';
import { EventApproval } from '../models/EventApproval';
import { Event } from '../models/Event';
import { Notification } from '../models/Notification';
import { approvalDecisionSchema } from '../validators/schemas';
import { isValidObjectId } from '../utils/crypto';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';
import { emitToUser } from '../services/socketService';

const router = Router();

router.get(
  '/',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const status = typeof req.query.status === 'string' ? req.query.status : '';
      const filter: Record<string, unknown> = {};
      if (req.user!.role === 'organizer') {
        filter.submittedBy = req.user!.id;
      }
      if (status && status !== 'all') {
        filter.status = status;
      }

      const approvals = await EventApproval.find(filter)
        .populate({
          path: 'eventId',
          populate: { path: 'categoryId', select: 'name slug color' },
        })
        .populate('submittedBy', 'name email department')
        .populate('reviewedBy', 'name email')
        .sort({ submittedAt: -1 })
        .lean();

      res.json({ approvals });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/review',
  requireAuth,
  requireRole('super_admin'),
  async (req: AuthRequest, res, next) => {
    try {
      const id = String(req.params.id);
      if (!isValidObjectId(id)) {
        res.status(400).json({ error: 'Invalid approval ID' });
        return;
      }

      const input = approvalDecisionSchema.parse(req.body);
      const approval = await EventApproval.findById(id);
      if (!approval) {
        res.status(404).json({ error: 'Approval request not found' });
        return;
      }

      approval.status = input.status;
      approval.comments = input.comments;
      approval.reviewedBy = req.user!.id as unknown as typeof approval.reviewedBy;
      approval.reviewedAt = new Date();
      await approval.save();

      const event = await Event.findById(approval.eventId);
      if (event) {
        if (input.status === 'approved') {
          event.status = 'approved';
        } else if (input.status === 'rejected') {
          event.status = 'cancelled';
        } else {
          event.status = 'draft';
        }
        await event.save();

        await Notification.create({
          userId: event.organizerId,
          type: 'event_approval',
          title: `Event ${input.status.replace('_', ' ')}: ${event.title}`,
          message:
            input.comments ||
            `Your event submission status was updated to ${input.status.replace('_', ' ')}.`,
          eventId: event._id,
          link: '/my-events',
        });

        emitToUser(event.organizerId.toString(), 'notification:new', {
          title: `Approval update: ${event.title}`,
        });
      }

      await recordAuditLog({
        actorId: req.user!.id,
        actorRole: req.user!.role,
        action: `approval.${input.status}`,
        resourceType: 'EventApproval',
        resourceId: approval._id.toString(),
        details: `Reviewed event approval (${input.status})`,
        req,
      });

      res.json({ approval, event });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
