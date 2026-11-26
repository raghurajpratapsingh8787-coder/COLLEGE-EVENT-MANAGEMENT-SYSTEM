import { Router } from 'express';
import { Notification } from '../models/Notification';
import { isValidObjectId } from '../utils/crypto';
import { requireAuth, type AuthRequest } from '../middleware/auth';

const router = Router();

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const notifications = await Notification.find({ userId: req.user!.id })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    const unreadCount = await Notification.countDocuments({ userId: req.user!.id, isRead: false });
    res.json({ notifications, unreadCount });
  } catch (err) {
    next(err);
  }
});

router.post('/mark-all-read', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    await Notification.updateMany(
      { userId: req.user!.id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid notification ID' });
      return;
    }
    const notif = await Notification.findOneAndUpdate(
      { _id: id, userId: req.user!.id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!notif) {
      res.status(404).json({ error: 'Notification not found' });
      return;
    }
    res.json({ notification: notif });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid notification ID' });
      return;
    }
    await Notification.findOneAndDelete({ _id: id, userId: req.user!.id });
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
