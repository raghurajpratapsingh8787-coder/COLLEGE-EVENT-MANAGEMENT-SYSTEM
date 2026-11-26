import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signTicketToken,
  verifyTicketToken,
  validateImageMagicBytes,
  hashPassword,
  verifyPassword,
} from '../utils/crypto';
import { eventCreateSchema, registrationCreateSchema } from '../validators/schemas';

test('signed QR ticket tokens verify cleanly and reject forged payloads', () => {
  const payload = {
    ticketCode: 'QDR-AABBCC',
    eventId: '65f1a2b3c4d5e6f7a8b9c0d1',
    registrationId: '65f1a2b3c4d5e6f7a8b9c0d2',
    userId: '65f1a2b3c4d5e6f7a8b9c0d3',
  };
  const secret = 'test-secret-32-chars-minimum-value';
  const token = signTicketToken(payload, secret);

  const verified = verifyTicketToken(token, secret);
  assert.deepEqual(verified, payload);

  // Tamper with payload
  const [, sig] = token.split('.');
  const tamperedBody = Buffer.from(JSON.stringify({ ...payload, userId: 'attacker' })).toString('base64url');
  assert.equal(verifyTicketToken(`${tamperedBody}.${sig}`, secret), null);

  // Wrong secret
  assert.equal(verifyTicketToken(token, 'wrong-secret'), null);
});

test('image magic-byte validation accepts JPEG/PNG/WebP and blocks spoofed SVG/scripts', () => {
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
  assert.equal(validateImageMagicBytes(jpeg).valid, true);
  assert.equal(validateImageMagicBytes(jpeg).ext, 'jpg');

  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
  assert.equal(validateImageMagicBytes(png).valid, true);
  assert.equal(validateImageMagicBytes(png).ext, 'png');

  const svg = Buffer.from('<svg onload="alert(1)"></svg>', 'utf8');
  assert.equal(validateImageMagicBytes(svg).valid, false);
});

test('password hashing and verification works with bcryptjs', async () => {
  const hash = await hashPassword('CampusSecure!2026');
  assert.notEqual(hash, 'CampusSecure!2026');
  assert.equal(await verifyPassword('CampusSecure!2026', hash), true);
  assert.equal(await verifyPassword('WrongPass', hash), false);
});

test('event schema validates registration deadline <= event date', () => {
  const valid = eventCreateSchema.safeParse({
    title: 'Systems Symposium',
    description: 'Annual distributed systems seminar for undergraduates.',
    categoryId: '65f1a2b3c4d5e6f7a8b9c0d1',
    department: 'Computer Science',
    venue: 'Hall A',
    eventDate: '2026-12-20',
    startTime: '10:00',
    endTime: '16:00',
    registrationDeadline: '2026-12-18',
    maxParticipants: 100,
    registrationFee: 0,
    eventType: 'Seminar',
    contactInfo: 'events@quadra.edu',
  });
  assert.equal(valid.success, true);

  const invalid = eventCreateSchema.safeParse({
    title: 'Systems Symposium',
    description: 'Annual distributed systems seminar for undergraduates.',
    categoryId: '65f1a2b3c4d5e6f7a8b9c0d1',
    department: 'Computer Science',
    venue: 'Hall A',
    eventDate: '2026-12-10',
    startTime: '10:00',
    endTime: '16:00',
    registrationDeadline: '2026-12-15',
    maxParticipants: 100,
    registrationFee: 0,
    eventType: 'Seminar',
    contactInfo: 'events@quadra.edu',
  });
  assert.equal(invalid.success, false);
});

test('registration schema blocks NoSQL operator objects in fields', () => {
  const malicious = registrationCreateSchema.safeParse({
    eventId: '65f1a2b3c4d5e6f7a8b9c0d1',
    studentName: { $gt: '' },
    studentId: 'STU-101',
    collegeEmail: 'student@quadra.edu',
    phone: '5551234567',
    department: 'CSE',
    course: 'B.Tech',
    semester: 4,
  });
  assert.equal(malicious.success, false);
});

test('event schema blocks unsafe javascript: and protocol-relative bannerUrl schemes', () => {
  const base = {
    title: 'Security Workshop',
    description: 'Hands-on secure coding workshop for campus builders.',
    categoryId: '65f1a2b3c4d5e6f7a8b9c0d1',
    department: 'Computer Science',
    venue: 'Lab 2',
    eventDate: '2026-12-20',
    startTime: '10:00',
    endTime: '12:00',
    registrationDeadline: '2026-12-18',
    maxParticipants: 40,
    registrationFee: 0,
    eventType: 'Workshop' as const,
    contactInfo: 'sec@quadra.edu',
  };

  assert.equal(eventCreateSchema.safeParse({ ...base, bannerUrl: 'javascript:alert(1)' }).success, false);
  assert.equal(eventCreateSchema.safeParse({ ...base, bannerUrl: '//evil.example/img.png' }).success, false);
  assert.equal(eventCreateSchema.safeParse({ ...base, bannerUrl: '/api/uploads/test.jpg' }).success, true);
  assert.equal(eventCreateSchema.safeParse({ ...base, bannerUrl: 'https://example.edu/banner.png' }).success, true);
});

