# Security Summary

**Reviewed Files**: 26
**Issues Resolved**: 6

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Analytics Access Control | `server/routes/analytics.ts` | 11 | Any signed-in student could request `/api/analytics/overview`, receiving participant registration details from recent activity. | High | Fixed | Restricted `/api/analytics/overview` to `super_admin` and `organizer` roles and scoped pending approvals strictly to `super_admin`. |
| Announcement Scoping | `server/routes/announcements.ts` | 22 | Passing `?eventId=<id>` skipped the organizer ownership and student registration filter check. | Medium | Fixed | Always apply role/ownership/registration scope first, then intersect with the requested `eventId`. |
| Spreadsheet Formula Injection | `server/routes/events.ts`, `server/routes/analytics.ts` | 740, 214 | Exported CSV and Excel cells did not neutralize leading formula characters (`=`, `+`, `-`, `@`). | Medium | Fixed | Prefixed leading formula trigger characters with `'` before exporting CSV and XLSX cells, and sanitized download filenames. |
| Event Banner URL Validation | `server/validators/schemas.ts` | 50 | `bannerUrl` accepted arbitrary URL schemes in event creation and update payloads. | Medium | Fixed | Added server-side validation allowing only relative `/...` paths or `http:`/`https:` URLs. |
| Refresh Token Rotation | `server/routes/auth.ts` | 335 | Refresh token session lookup and hash update ran in two separate database calls. | Medium | Fixed | Switched to an atomic `Session.findOneAndUpdate` compare-and-swap rotation so a refresh token can only be used once. |
| Vulnerable Dependency | `package.json`, `server/routes/analytics.ts` | 31, 2 | `exceljs` depended on `uuid@8.3.2`, which carried a moderate buffer bounds advisory. | Medium | Fixed | Replaced `exceljs` with `write-excel-file` (`write-excel-file/node`) and removed `exceljs` from `package.json`. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| Secrets & Key Boundaries | `server/config/env.ts` | Private database, SMTP, and JWT/HMAC signing secrets stay exclusively on the server via `process.env` with random per-process cryptographic fallbacks when unset. |
| Password Hashing & Sessions | `server/utils/crypto.ts`, `server/routes/auth.ts`, `src/services/api.ts` | Passwords use `bcryptjs` (cost 12); JWT access tokens stay in JS memory while refresh tokens use `HttpOnly; SameSite=None; Secure; Partitioned` cookies with origin checks. |
| Database & NoSQL Sanitization | `server/middleware/security.ts`, `server/validators/schemas.ts` | Zod schemas validate input types and `nosqlSanitizer` recursively strips `$` and `.` keys from request bodies, query params, and route params. |
| Upload & Path Confinement | `server/routes/events.ts`, `server/routes/uploads.ts` | Uploaded images are checked by JPEG/PNG/WebP magic bytes, assigned random UUID filenames, confined inside `.data/uploads` via `path.resolve` + `path.sep`, and served with `X-Content-Type-Options: nosniff`. |
| QR Ticketing & Capacity | `server/routes/registrations.ts`, `server/routes/attendance.ts` | Seat allocation uses atomic conditional updates, QR passes carry HMAC-SHA256 signatures verified via `timingSafeEqual`, and check-in atomically transitions `valid` -> `used`. |

## PoC Verification

### 1. Unauthorized Analytics Overview Access (Student Role)

#### Summary
| Field | Value |
|---|---|
| Issue Type | Missing Role Authorization |
| Impact | High |
| Affected File | `server/routes/analytics.ts:11` |
| Test Scenario | A signed-in `student` account sends `GET /api/analytics/overview` with a valid Bearer token. |

#### How It Was Fixed
Added `requireRole('super_admin', 'organizer')` middleware directly onto `GET /api/analytics/overview` and gated pending-approval lookups strictly to `super_admin`.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Student requests `GET /api/analytics/overview` with a valid Bearer token | `requireAuth` validates token and loads `role: 'student'` |
| 2 | Request reaches `requireRole('super_admin', 'organizer')` at `server/routes/analytics.ts:11` | `allowedRoles.includes('student')` evaluates to `false` |
| 3 | Middleware returns HTTP `403` (`Insufficient permissions for this action`) | **Handled Safely** |

#### Conclusion
**Fix Verified** - Student accounts can no longer read campus-wide analytics or other participants' registration records.

---

### 2. Event Announcement Scoping Bypass via `?eventId=`

#### Summary
| Field | Value |
|---|---|
| Issue Type | Cross-Event Access Bypass |
| Impact | Medium |
| Affected File | `server/routes/announcements.ts:22` |
| Test Scenario | A student requests `GET /api/announcements?eventId=<unregisteredEventId>`. |

#### How It Was Fixed
Moved role/ownership/registration scoping ahead of the optional `eventId` query parameter so `eventId` is only accepted when it is inside the user's owned or registered event list.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Student sends `GET /api/announcements?eventId=<otherEventId>` | Enters `req.user.role === 'student'` branch at `server/routes/announcements.ts:30` |
| 2 | Server loads only the student's non-cancelled `EventRegistration` event IDs | Checks `regIds.some(id => id.toString() === eventId)` |
| 3 | Since `<otherEventId>` is absent from `regIds`, filter resolves to `{ $in: [] }` | **Handled Safely** |

#### Conclusion
**Fix Verified** - Passing an arbitrary `eventId` query parameter no longer exposes announcements from events a user does not own or attend.

---

### 3. Unsafe Banner URL Scheme & CSV Formula Neutralization

#### Summary
| Field | Value |
|---|---|
| Issue Type | Input Validation & Export Neutralization |
| Impact | Medium |
| Affected File | `server/validators/schemas.ts:50`, `server/routes/events.ts:740` |
| Test Scenario | Submitting `bannerUrl: "javascript:alert(1)"` to event creation, or exporting a participant name starting with `=CMD()`. |

#### How It Was Fixed
Added a Zod `.refine()` check on `bannerUrl` rejecting anything other than relative `/...` paths or `http:`/`https:` URLs, and prefixed leading `=`, `+`, `-`, `@`, `\t`, `\r` characters with `'` in CSV/XLSX exporters.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | `eventCreateSchema.parse()` receives `bannerUrl: "javascript:alert(1)"` | Protocol check fails at `server/validators/schemas.ts:62` -> Zod throws HTTP `400` |
| 2 | `escapeCsv("=CMD()")` runs during participant export | Regex `/^[=+\-@\t\r]/` matches `=` at `server/routes/events.ts:742` |
| 3 | Cell is emitted as `"'=CMD()"` inside quotes | **Handled Safely** |

#### Conclusion
**Fix Verified** - Unsafe URL schemes are rejected on write and spreadsheet formula payloads are neutralized on export.
