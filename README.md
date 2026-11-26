# Quadra — College Event Management System

Quadra is a production-grade College Event Management SaaS platform built with React, TypeScript, Tailwind CSS, Framer Motion (`motion`), Express.js, Socket.IO, and MongoDB/Mongoose.

## Core Capabilities

- **Event Management & Discovery**: Full event CRUD, banner uploads with magic-byte verification, event duplication, approval workflows, live search, and multi-criteria filtering.
- **Student Registration & Atomic Capacity**: Race-condition-safe atomic seat allocation via MongoDB `findOneAndUpdate`, automatic waitlist placement, and automatic waitlist promotion upon cancellation.
- **Digital Tickets & QR Check-In**: HMAC-SHA256 signed QR ticket tokens, PDF ticket downloads (`jspdf`), live webcam and image-upload QR scanning (`jsqr`), and atomic one-time check-in enforcement.
- **Real-Time Communication**: Socket.IO real-time updates for notifications, registrations, approvals, and live attendance counts, paired with Nodemailer SMTP email dispatch.
- **Analytics & Multi-Format Reporting**: Database-backed KPI counters, Recharts visualizations, date range filtering, and CSV, Excel (`.xlsx`), PDF, and printable reports.
- **Role-Based Security**: JWT access tokens held in memory, rotating HTTP-only refresh sessions stored hashed in MongoDB, `bcryptjs` password hashing, Helmet headers, CORS allowlist, rate limiting, NoSQL injection sanitization, and administrative audit logging.

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables by copying `.env.example` to `.env`:
   - `MONGODB_URI` (optional — automatically starts a persistent local MongoDB WiredTiger instance in `.data/mongodb` when unset)
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` (optional — enables outgoing email notifications)
   - `ADMIN_BOOTSTRAP_PASSWORD` (optional — pre-provisions `admin@quadra.edu`; otherwise claim it securely via the First-Run Setup form on `/login`)
3. Start the full-stack server on port 3000:
   ```bash
   npm run dev
   ```
4. Run unit tests & type checks:
   ```bash
   npm run test
   npm run lint
   npm run build
   ```

## Documentation

See `docs/ARCHITECTURE.md` for full database schemas, REST API endpoint references, security architecture, deployment instructions, and troubleshooting.
