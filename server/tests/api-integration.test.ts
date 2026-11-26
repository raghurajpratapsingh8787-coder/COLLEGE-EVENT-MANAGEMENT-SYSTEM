import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = 'http://localhost:3000';

async function api(path: string, options: RequestInit & { token?: string } = {}) {
  const { token, headers, ...rest } = options;
  const h = new Headers(headers || {});
  h.set('Content-Type', 'application/json');
  h.set('X-Requested-With', 'QuadraSPA');
  if (token) h.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${BASE_URL}${path}`, { ...rest, headers: h });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

test('End-to-end API security, atomic registration, waitlist promotion, and QR check-in', async () => {
  // 1. Health & Public Discovery
  const health = await api('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.status, 'ok');

  const eventsRes = await api('/api/events?scope=discover');
  assert.equal(eventsRes.status, 200);
  assert.ok(Array.isArray(eventsRes.body.events) && eventsRes.body.events.length >= 4);

  const catsRes = await api('/api/categories');
  assert.equal(catsRes.status, 200);
  const categoryId = catsRes.body.categories[0]._id;

  // 2. Public registration forces student role and blocks unauthorized admin actions
  const suffix = Date.now().toString().slice(-6);
  const s1Res = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Test Student One',
      email: `test1.${suffix}@quadra.edu`,
      password: 'Password!2026',
      studentId: `STU-T1-${suffix}`,
      department: 'Computer Science',
      course: 'B.Tech',
      semester: 4,
      phone: '5550101010',
    }),
  });
  assert.equal(s1Res.status, 201);
  assert.equal(s1Res.body.user.role, 'student');
  const s1Token = s1Res.body.accessToken as string;

  const s2Res = await api('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Test Student Two',
      email: `test2.${suffix}@quadra.edu`,
      password: 'Password!2026',
      studentId: `STU-T2-${suffix}`,
      department: 'Mechanical Engineering',
      course: 'B.S.',
      semester: 5,
      phone: '5550202020',
    }),
  });
  assert.equal(s2Res.status, 201);
  const s2Token = s2Res.body.accessToken as string;

  // Student cannot create events or access admin users
  const forbiddenEvent = await api('/api/events', {
    method: 'POST',
    token: s1Token,
    body: JSON.stringify({ title: 'Unauthorized' }),
  });
  assert.equal(forbiddenEvent.status, 403);

  const forbiddenAdmin = await api('/api/admin/users', { token: s1Token });
  assert.equal(forbiddenAdmin.status, 403);

  // 3. Sign in as Organizer & Admin (activated during bootstrap)
  const adminLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@quadra.edu', password: 'QuadraAdmin!2026' }),
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.body.accessToken as string;

  const orgLogin = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'organizer@quadra.edu', password: 'QuadraAdmin!2026' }),
  });
  assert.equal(orgLogin.status, 200);
  const orgToken = orgLogin.body.accessToken as string;

  // 4. Create 1-seat event as Admin (registration_open) to test atomic capacity + waitlist + promotion
  const createEv = await api('/api/events', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({
      eventCode: `TST-${suffix}`,
      title: `Capacity Test Event ${suffix}`,
      description: 'Automated test event verifying atomic capacity and QR check-in.',
      categoryId,
      department: 'Computer Science',
      venue: 'Test Lab 101',
      eventDate: '2027-01-15',
      startTime: '10:00',
      endTime: '12:00',
      registrationDeadline: '2027-01-14',
      maxParticipants: 1,
      registrationFee: 0,
      eventType: 'Workshop',
      status: 'registration_open',
      contactInfo: 'test@quadra.edu',
    }),
  });
  assert.equal(createEv.status, 201);
  const testEventId = createEv.body.event._id as string;

  // Student 1 gets confirmed seat + signed ticket
  const reg1 = await api('/api/registrations', {
    method: 'POST',
    token: s1Token,
    body: JSON.stringify({
      eventId: testEventId,
      studentName: 'Test Student One',
      studentId: `STU-T1-${suffix}`,
      collegeEmail: `test1.${suffix}@quadra.edu`,
      phone: '5550101010',
      department: 'Computer Science',
      course: 'B.Tech',
      semester: 4,
    }),
  });
  assert.equal(reg1.status, 201);
  assert.equal(reg1.body.registration.status, 'confirmed');
  assert.ok(reg1.body.ticket?.signedToken);

  // Duplicate registration by Student 1 blocked (409)
  const dupReg1 = await api('/api/registrations', {
    method: 'POST',
    token: s1Token,
    body: JSON.stringify({
      eventId: testEventId,
      studentName: 'Test Student One',
      studentId: `STU-T1-${suffix}`,
      collegeEmail: `test1.${suffix}@quadra.edu`,
      phone: '5550101010',
      department: 'Computer Science',
      course: 'B.Tech',
      semester: 4,
    }),
  });
  assert.equal(dupReg1.status, 409);

  // Student 2 gets waitlisted because maxParticipants=1
  const reg2 = await api('/api/registrations', {
    method: 'POST',
    token: s2Token,
    body: JSON.stringify({
      eventId: testEventId,
      studentName: 'Test Student Two',
      studentId: `STU-T2-${suffix}`,
      collegeEmail: `test2.${suffix}@quadra.edu`,
      phone: '5550202020',
      department: 'Mechanical Engineering',
      course: 'B.S.',
      semester: 5,
    }),
  });
  assert.equal(reg2.status, 201);
  assert.equal(reg2.body.registration.status, 'waitlisted');
  assert.equal(reg2.body.ticket, null);

  // Student 1 cancels -> Student 2 automatically promoted to confirmed with a valid ticket!
  const cancel1 = await api(`/api/registrations/${reg1.body.registration._id}/cancel`, {
    method: 'POST',
    token: s1Token,
  });
  assert.equal(cancel1.status, 200);

  const s2Regs = await api('/api/registrations/mine', { token: s2Token });
  const promoted = s2Regs.body.registrations.find(
    (r: { _id: string }) => r._id === reg2.body.registration._id
  );
  assert.equal(promoted.status, 'confirmed');
  assert.ok(promoted.ticket?.signedToken);

  // 5. QR Check-in verification + Duplicate check-in prevention + Forged token rejection
  const forgedCheckIn = await api('/api/attendance/check-in', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({
      eventId: testEventId,
      tokenOrCode: 'eyJhbGciOi.forgedSignature',
      method: 'qr_scan',
    }),
  });
  assert.equal(forgedCheckIn.status, 400);

  // Student cannot perform check-in (403)
  const studentCheckIn = await api('/api/attendance/check-in', {
    method: 'POST',
    token: s1Token,
    body: JSON.stringify({
      eventId: testEventId,
      tokenOrCode: promoted.ticket.signedToken,
      method: 'qr_scan',
    }),
  });
  assert.equal(studentCheckIn.status, 403);

  // Valid check-in by Admin succeeds
  const validCheckIn = await api('/api/attendance/check-in', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({
      eventId: testEventId,
      tokenOrCode: promoted.ticket.signedToken,
      method: 'qr_scan',
    }),
  });
  assert.equal(validCheckIn.status, 200);
  assert.equal(validCheckIn.body.ticket.status, 'used');

  // Duplicate check-in blocked (409)
  const dupCheckIn = await api('/api/attendance/check-in', {
    method: 'POST',
    token: adminToken,
    body: JSON.stringify({
      eventId: testEventId,
      tokenOrCode: promoted.ticket.signedToken,
      method: 'qr_scan',
    }),
  });
  assert.equal(dupCheckIn.status, 409);

  // Cleanup test event as Admin
  const delRes = await api(`/api/events/${testEventId}`, {
    method: 'DELETE',
    token: adminToken,
  });
  assert.equal(delRes.status, 200);
  assert.ok(orgToken.length > 10);
});
