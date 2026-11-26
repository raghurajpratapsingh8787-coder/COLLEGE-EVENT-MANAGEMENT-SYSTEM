import { Router } from 'express';
import { User } from '../models/User';
import { Organizer } from '../models/Organizer';
import { AuditLog } from '../models/AuditLog';
import { SystemSetting } from '../models/SystemSetting';
import { systemSettingsSchema } from '../validators/schemas';
import { isValidObjectId } from '../utils/crypto';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/users', requireAuth, requireRole('super_admin'), async (_req, res, next) => {
  try {
    const users = await User.find().sort({ createdAt: -1 }).lean();
    res.json({
      users: users.map((u) => ({
        id: u._id.toString(),
        email: u.email,
        name: u.name,
        role: u.role,
        department: u.department,
        phone: u.phone,
        isActive: u.isActive,
        isEmailVerified: u.isEmailVerified,
        lastLoginAt: u.lastLoginAt,
        createdAt: u.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/role', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    const role = req.body?.role;
    if (!['super_admin', 'organizer', 'student'].includes(role)) {
      res.status(400).json({ error: 'Invalid role specified' });
      return;
    }

    if (id === req.user!.id && role !== 'super_admin') {
      res.status(400).json({ error: 'Cannot downgrade your own super_admin account' });
      return;
    }

    const user = await User.findByIdAndUpdate(id, { $set: { role } }, { new: true });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    if (role === 'organizer') {
      await Organizer.findOneAndUpdate(
        { userId: user._id },
        {
          $setOnInsert: {
            userId: user._id,
            organizationName: `${user.department} Council`,
            department: user.department,
            contactEmail: user.email,
            phone: user.phone,
            isApproved: true,
          },
        },
        { upsert: true }
      );
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'admin.user_role_updated',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: `Changed role of ${user.email} to ${role}`,
      req,
    });

    res.json({ user: { id: user._id.toString(), role: user.role, isActive: user.isActive } });
  } catch (err) {
    next(err);
  }
});

router.patch('/users/:id/status', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid user ID' });
      return;
    }

    if (id === req.user!.id) {
      res.status(400).json({ error: 'Cannot deactivate your own account' });
      return;
    }

    const isActive = Boolean(req.body?.isActive);
    const user = await User.findByIdAndUpdate(id, { $set: { isActive } }, { new: true });
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'admin.user_status_updated',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: `Set ${user.email} active=${isActive}`,
      req,
    });

    res.json({ user: { id: user._id.toString(), isActive: user.isActive } });
  } catch (err) {
    next(err);
  }
});

router.get('/audit-logs', requireAuth, requireRole('super_admin'), async (_req, res, next) => {
  try {
    const logs = await AuditLog.find()
      .populate('actorId', 'name email role')
      .sort({ createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ logs });
  } catch (err) {
    next(err);
  }
});

router.get('/settings', requireAuth, async (_req, res, next) => {
  try {
    const settings = await SystemSetting.findOne({ key: 'global' }).lean();
    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const input = systemSettingsSchema.parse(req.body);
    const settings = await SystemSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: { ...input, updatedBy: req.user!.id } },
      { upsert: true, new: true }
    );

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'admin.settings_updated',
      resourceType: 'SystemSetting',
      resourceId: 'global',
      details: 'Updated global system configuration',
      req,
    });

    res.json({ settings });
  } catch (err) {
    next(err);
  }
});

export default router;
