# Quadra Architecture, Database & Security Guide

## 1. Database Architecture (MongoDB & Mongoose)

All persistence is backed by 14 Mongoose models under `server/models/`:
1. `User`: Core identity (`email`, `passwordHash` excluded by default, `role`: `super_admin | organizer | student`, verification & reset token hashes).
2. `Student`: Student academic metadata (`studentId` unique uppercase, `department`, `course`, `semester`).
3. `Organizer`: Organizer club/department details linked to `User`.
4. `EventCategory`: Event tracks with unique slugs and color codes.
5. `Event`: Events with atomic counters (`registeredCount`, `waitlistCount`, `attendedCount`), text search index, and date validation.
6. `EventRegistration`: Student bookings with a partial unique index on `{ eventId, userId }` where `status != 'cancelled'` to prevent duplicate bookings.
7. `Ticket`: Cryptographically signed admission passes (`ticketCode` + HMAC `signedToken`) with `valid | used | cancelled | expired` lifecycle.
8. `EventApproval`: Organizer-to-admin approval audit trail (`pending | approved | rejected | changes_requested`).
9. `Attendance`: One-time check-in ledger with unique constraints on `ticketId` and `registrationId`.
10. `Notification`: User-scoped in-app notifications with read timestamps.
11. `Announcement`: Organizer event broadcasts with audience targeting and recipient caps.
12. `AuditLog`: Security and administrative action trail.
13. `Session`: Rotating refresh token hashes with MongoDB TTL expiration.
14. `SystemSetting`: Institutional configuration singleton.

## 2. REST API Endpoints

- `GET /api/health`: Health check.
- `GET /api/auth/bootstrap-status`, `POST /api/auth/bootstrap-admin`: First-run admin claim.
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me`, `PATCH /api/auth/profile`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id`.
- `GET /api/events`, `GET /api/events/:id`, `POST /api/events`, `PUT /api/events/:id`, `POST /api/events/:id/duplicate`, `POST /api/events/:id/submit-approval`, `POST /api/events/:id/publish`, `POST /api/events/:id/cancel`, `DELETE /api/events/:id`, `POST /api/events/upload-banner`, `GET /api/events/:id/participants/export`.
- `POST /api/registrations`, `GET /api/registrations/mine`, `GET /api/registrations`, `POST /api/registrations/:id/cancel`, `POST /api/registrations/:id/no-show`.
- `GET /api/tickets/mine`, `GET /api/tickets/:id`.
- `POST /api/attendance/check-in`, `GET /api/attendance`.
- `GET /api/approvals`, `POST /api/approvals/:id/review`.
- `GET /api/categories`, `POST /api/categories`, `PUT /api/categories/:id`, `DELETE /api/categories/:id`.
- `GET /api/notifications`, `POST /api/notifications/mark-all-read`, `PATCH /api/notifications/:id/read`, `DELETE /api/notifications/:id`.
- `GET /api/announcements`, `POST /api/announcements`.
- `GET /api/analytics/overview`, `GET /api/analytics/export?format=csv|xlsx`.
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role`, `PATCH /api/admin/users/:id/status`, `GET /api/admin/audit-logs`, `GET /api/admin/settings`, `PUT /api/admin/settings`.

## 3. Security Controls

- **Authentication**: Short-lived JWT access tokens (15m) kept strictly in React memory (`AuthContext`); rotating 7-day refresh tokens stored as SHA-256 hashes in MongoDB and delivered via `HttpOnly` cookies with origin checks (`X-Requested-With` / `Origin`).
- **Role Enforcement**: Public signup strictly forces `student`. Only `super_admin` can approve/reject events, manage categories, update settings, or change user roles. Organizers are scoped to events where `event.organizerId === req.user.id`.
- **QR Ticket Integrity**: QR payloads carry HMAC-SHA256 signatures verified via `crypto.timingSafeEqual`. Check-in transitions `Ticket.status` atomically from `valid` to `used` to eliminate replay and concurrent double-scan races.
- **Upload Safety**: Banner uploads inspect magic bytes (`JPEG`, `PNG`, `WebP`), enforce a 3 MB limit, assign random UUID filenames, and serve via a path-traversal-guarded route with `X-Content-Type-Options: nosniff`.

## 4. Deployment & Troubleshooting

- **Production Build**: Run `npm run build` followed by `NODE_ENV=production npm start`.
- **MongoDB Lock Contention**: If an unclean shutdown leaves a lock in `.data/mongodb`, the database config automatically falls back to a clean ephemeral MongoDB instance so the server stays operational.
