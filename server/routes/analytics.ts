import { Router } from 'express';
import ExcelJS from 'exceljs';
import { Event } from '../models/Event';
import { EventCategory } from '../models/EventCategory';
import { EventRegistration } from '../models/EventRegistration';
import { EventApproval } from '../models/EventApproval';
import { AuditLog } from '../models/AuditLog';
import { requireAuth, requireRole, type AuthRequest } from '../middleware/auth';

const router = Router();

router.get('/overview', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const now = new Date();
    const dateFrom = typeof req.query.dateFrom === 'string' && req.query.dateFrom ? new Date(req.query.dateFrom) : null;
    const dateTo = typeof req.query.dateTo === 'string' && req.query.dateTo ? new Date(req.query.dateTo) : null;

    const eventMatch: Record<string, unknown> = {};
    if (req.user!.role === 'organizer') {
      eventMatch.organizerId = req.user!.id;
    }
    if (dateFrom && !Number.isNaN(dateFrom.getTime())) {
      eventMatch.eventDate = { ...(eventMatch.eventDate as object), $gte: dateFrom };
    }
    if (dateTo && !Number.isNaN(dateTo.getTime())) {
      eventMatch.eventDate = { ...(eventMatch.eventDate as object), $lte: dateTo };
    }

    const scopedEvents = await Event.find(eventMatch).populate('categoryId', 'name color').lean();
    const scopedEventIds = scopedEvents.map((e) => e._id);

    const regMatch: Record<string, unknown> =
      req.user!.role === 'organizer' ? { eventId: { $in: scopedEventIds } } : {};

    const [
      totalCategories,
      pendingApprovalsCount,
      registrations,
      recentRegistrations,
      pendingApprovalsList,
      recentActivity,
    ] = await Promise.all([
      EventCategory.countDocuments({ isActive: true }),
      EventApproval.countDocuments({
        status: 'pending',
        ...(req.user!.role === 'organizer' ? { submittedBy: req.user!.id } : {}),
      }),
      EventRegistration.find(regMatch).lean(),
      EventRegistration.find(regMatch)
        .populate('eventId', 'title eventCode')
        .sort({ registeredAt: -1 })
        .limit(6)
        .lean(),
      EventApproval.find({ status: 'pending' })
        .populate('eventId', 'title eventCode organizerName eventDate department')
        .sort({ submittedAt: -1 })
        .limit(5)
        .lean(),
      req.user!.role === 'super_admin'
        ? AuditLog.find().populate('actorId', 'name role').sort({ createdAt: -1 }).limit(8).lean()
        : Promise.resolve([]),
    ]);

    const totalEvents = scopedEvents.length;
    const upcomingEventsCount = scopedEvents.filter(
      (e) => new Date(e.eventDate) >= now && e.status !== 'cancelled' && e.status !== 'completed'
    ).length;
    const completedEventsCount = scopedEvents.filter((e) => e.status === 'completed').length;

    const activeRegistrations = registrations.filter((r) => r.status !== 'cancelled');
    const totalRegistrations = activeRegistrations.length;
    const uniqueParticipantIds = new Set(activeRegistrations.map((r) => r.userId.toString()));
    const totalParticipants = uniqueParticipantIds.size;

    const attendedRegs = registrations.filter((r) => r.status === 'attended').length;
    const eligibleForAttendance = registrations.filter((r) =>
      ['confirmed', 'attended', 'no_show'].includes(r.status)
    ).length;
    const attendanceRate =
      eligibleForAttendance > 0 ? Math.round((attendedRegs / eligibleForAttendance) * 100) : 0;

    // Monthly event creation aggregation (sorted chronologically)
    const monthlyMap = new Map<string, { sortKey: string; month: string; events: number; registrations: number }>();
    const toMonthParts = (d: Date) => ({
      sortKey: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      month: d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' }),
    });

    for (const ev of scopedEvents) {
      const { sortKey, month } = toMonthParts(new Date(ev.eventDate));
      const entry = monthlyMap.get(sortKey) || { sortKey, month, events: 0, registrations: 0 };
      entry.events += 1;
      monthlyMap.set(sortKey, entry);
    }
    for (const reg of activeRegistrations) {
      const { sortKey, month } = toMonthParts(new Date(reg.registeredAt));
      const entry = monthlyMap.get(sortKey) || { sortKey, month, events: 0, registrations: 0 };
      entry.registrations += 1;
      monthlyMap.set(sortKey, entry);
    }
    const monthlyCreation = Array.from(monthlyMap.values())
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map(({ month, events, registrations }) => ({ month, events, registrations }));

    // Category distribution
    const catMap = new Map<string, { name: string; events: number; registrations: number; color: string }>();
    for (const ev of scopedEvents) {
      const cat = ev.categoryId as unknown as { name?: string; color?: string } | null;
      const name = cat?.name || ev.eventType;
      const color = cat?.color || '#4f46e5';
      const entry = catMap.get(name) || { name, events: 0, registrations: 0, color };
      entry.events += 1;
      entry.registrations += ev.registeredCount;
      catMap.set(name, entry);
    }
    const categoryDistribution = Array.from(catMap.values());

    // Department participation
    const deptMap = new Map<string, number>();
    for (const reg of activeRegistrations) {
      deptMap.set(reg.department, (deptMap.get(reg.department) || 0) + 1);
    }
    const departmentParticipation = Array.from(deptMap.entries())
      .map(([department, participants]) => ({ department, participants }))
      .sort((a, b) => b.participants - a.participants);

    // Attendance status breakdown
    const statusCounts = {
      confirmed: registrations.filter((r) => r.status === 'confirmed').length,
      attended: attendedRegs,
      waitlisted: registrations.filter((r) => r.status === 'waitlisted').length,
      cancelled: registrations.filter((r) => r.status === 'cancelled').length,
      noShow: registrations.filter((r) => r.status === 'no_show').length,
    };

    const attendanceAnalytics = [
      { label: 'Confirmed', count: statusCounts.confirmed },
      { label: 'Attended', count: statusCounts.attended },
      { label: 'Waitlisted', count: statusCounts.waitlisted },
      { label: 'Cancelled', count: statusCounts.cancelled },
      { label: 'No-Show', count: statusCounts.noShow },
    ];

    // Registration conversion (capacity vs registered vs attended per top event)
    const registrationConversion = scopedEvents.slice(0, 6).map((ev) => ({
      name: ev.eventCode,
      title: ev.title,
      capacity: ev.maxParticipants,
      registered: ev.registeredCount,
      attended: ev.attendedCount,
      fillRate: ev.maxParticipants > 0 ? Math.round((ev.registeredCount / ev.maxParticipants) * 100) : 0,
    }));

    const upcomingEvents = scopedEvents
      .filter((e) => new Date(e.eventDate) >= now && e.status !== 'cancelled')
      .sort((a, b) => new Date(a.eventDate).getTime() - new Date(b.eventDate).getTime())
      .slice(0, 5);

    const recentEvents = [...scopedEvents]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 5);

    const popularEvents = [...scopedEvents]
      .sort((a, b) => b.registeredCount - a.registeredCount)
      .slice(0, 5);

    res.json({
      kpis: {
        totalEvents,
        upcomingEvents: upcomingEventsCount,
        completedEvents: completedEventsCount,
        totalRegistrations,
        totalParticipants,
        pendingApprovals: pendingApprovalsCount,
        totalCategories,
        attendanceRate,
      },
      statusCounts,
      charts: {
        monthlyCreation,
        categoryDistribution,
        departmentParticipation,
        attendanceAnalytics,
        registrationConversion,
      },
      lists: {
        upcomingEvents,
        recentEvents,
        recentRegistrations,
        pendingApprovals: req.user!.role === 'super_admin' ? pendingApprovalsList : [],
        popularEvents,
        recentActivity,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/export',
  requireAuth,
  requireRole('super_admin', 'organizer'),
  async (req: AuthRequest, res, next) => {
    try {
      const format = String(req.query.format || 'csv').toLowerCase();
      const filter: Record<string, unknown> = {};
      if (req.user!.role === 'organizer') {
        filter.organizerId = req.user!.id;
      }

      const events = await Event.find(filter)
        .populate('categoryId', 'name')
        .sort({ eventDate: -1 })
        .lean();

      if (format === 'xlsx') {
        const workbook = new ExcelJS.Workbook();
        const sheet = workbook.addWorksheet('Event Analytics');
        sheet.columns = [
          { header: 'Event Code', key: 'eventCode', width: 16 },
          { header: 'Title', key: 'title', width: 34 },
          { header: 'Category', key: 'category', width: 22 },
          { header: 'Department', key: 'department', width: 22 },
          { header: 'Date', key: 'eventDate', width: 16 },
          { header: 'Status', key: 'status', width: 18 },
          { header: 'Registered', key: 'registeredCount', width: 14 },
          { header: 'Capacity', key: 'maxParticipants', width: 14 },
          { header: 'Attended', key: 'attendedCount', width: 14 },
          { header: 'Fee ($)', key: 'registrationFee', width: 12 },
        ];

        for (const ev of events) {
          const cat = ev.categoryId as unknown as { name?: string } | null;
          sheet.addRow({
            eventCode: ev.eventCode,
            title: ev.title,
            category: cat?.name || ev.eventType,
            department: ev.department,
            eventDate: new Date(ev.eventDate).toISOString().slice(0, 10),
            status: ev.status,
            registeredCount: ev.registeredCount,
            maxParticipants: ev.maxParticipants,
            attendedCount: ev.attendedCount,
            registrationFee: ev.registrationFee,
          });
        }

        res.setHeader(
          'Content-Type',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
        res.setHeader('Content-Disposition', 'attachment; filename="quadra-event-report.xlsx"');
        await workbook.xlsx.write(res);
        res.end();
        return;
      }

      const escapeCsv = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
      const headers = [
        'Event Code',
        'Title',
        'Category',
        'Department',
        'Event Date',
        'Status',
        'Registered',
        'Capacity',
        'Waitlisted',
        'Attended',
        'Fee',
      ];
      const rows = events.map((ev) => {
        const cat = ev.categoryId as unknown as { name?: string } | null;
        return [
          ev.eventCode,
          ev.title,
          cat?.name || ev.eventType,
          ev.department,
          new Date(ev.eventDate).toISOString().slice(0, 10),
          ev.status,
          ev.registeredCount,
          ev.maxParticipants,
          ev.waitlistCount,
          ev.attendedCount,
          ev.registrationFee,
        ]
          .map(escapeCsv)
          .join(',');
      });

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="quadra-event-report.csv"');
      res.send([headers.map(escapeCsv).join(','), ...rows].join('\n'));
    } catch (err) {
      next(err);
    }
  }
);

export default router;
