import { Router } from 'express';
import { EventCategory } from '../models/EventCategory';
import { Event } from '../models/Event';
import { categorySchema } from '../validators/schemas';
import { isValidObjectId } from '../utils/crypto';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';
import { recordAuditLog } from '../utils/audit';

const router = Router();

router.get('/', async (_req, res, next) => {
  try {
    const categories = await EventCategory.find().sort({ name: 1 }).lean();
    const counts = await Event.aggregate([
      { $group: { _id: '$categoryId', count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
    const enriched = categories.map((cat) => ({
      ...cat,
      eventCount: countMap.get(cat._id.toString()) || 0,
    }));
    res.json({ categories: enriched });
  } catch (err) {
    next(err);
  }
});

router.post('/', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const input = categorySchema.parse(req.body);
    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const category = await EventCategory.create({
      name: input.name,
      slug,
      description: input.description,
      color: input.color,
      isActive: input.isActive,
    });

    await recordAuditLog({
      actorId: req.user!.id,
      actorRole: req.user!.role,
      action: 'category.created',
      resourceType: 'EventCategory',
      resourceId: category._id.toString(),
      details: `Created category "${category.name}"`,
      req,
    });

    res.status(201).json({ category });
  } catch (err) {
    next(err);
  }
});

router.put('/:id', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid category ID' });
      return;
    }
    const input = categorySchema.parse(req.body);
    const slug = input.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    const category = await EventCategory.findByIdAndUpdate(
      id,
      {
        $set: {
          name: input.name,
          slug,
          description: input.description,
          color: input.color,
          isActive: input.isActive,
        },
      },
      { new: true }
    );

    if (!category) {
      res.status(404).json({ error: 'Category not found' });
      return;
    }
    res.json({ category });
  } catch (err) {
    next(err);
  }
});

router.delete('/:id', requireAuth, requireRole('super_admin'), async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid category ID' });
      return;
    }
    const usedCount = await Event.countDocuments({ categoryId: id });
    if (usedCount > 0) {
      res.status(400).json({ error: `Cannot delete category used by ${usedCount} existing events` });
      return;
    }
    await EventCategory.findByIdAndDelete(id);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
