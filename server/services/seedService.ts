import { User } from '../models/User';
import { Student } from '../models/Student';
import { Organizer } from '../models/Organizer';
import { EventCategory } from '../models/EventCategory';
import { Event } from '../models/Event';
import { EventRegistration } from '../models/EventRegistration';
import { Ticket } from '../models/Ticket';
import { Attendance } from '../models/Attendance';
import { EventApproval } from '../models/EventApproval';
import { Notification } from '../models/Notification';
import { Announcement } from '../models/Announcement';
import { SystemSetting } from '../models/SystemSetting';
import { env } from '../config/env';
import { generateRandomCode, hashPassword, signTicketToken } from '../utils/crypto';

export async function ensureSeedData(): Promise<void> {
  await SystemSetting.findOneAndUpdate(
    { key: 'global' },
    { $setOnInsert: { key: 'global' } },
    { upsert: true, new: true }
  );

  // If ADMIN_BOOTSTRAP_PASSWORD is set in env and no super_admin exists yet, provision it
  const adminCount = await User.countDocuments({ role: 'super_admin' });
  if (adminCount === 0 && env.adminBootstrapPassword) {
    const passwordHash = await hashPassword(env.adminBootstrapPassword);
    await User.create({
      email: 'admin@quadra.edu',
      passwordHash,
      name: 'Elena Rostova',
      role: 'super_admin',
      department: 'Office of Student Affairs',
      phone: '+1 (555) 204-8800',
      avatarUrl: '/src/assets/images/avatar_director_profile_1795599898420.jpg',
      isEmailVerified: true,
      isActive: true,
    });
  }

  const categoryCount = await EventCategory.countDocuments();
  if (categoryCount > 0) {
    return;
  }

  const categories = await EventCategory.insertMany([
    {
      name: 'Engineering & AI',
      slug: 'engineering-ai',
      description: 'Hackathons, robotics labs, systems engineering summits, and coding sprints.',
      color: '#4f46e5',
      isActive: true,
    },
    {
      name: 'Performing Arts',
      slug: 'performing-arts',
      description: 'Annual cultural galas, orchestral showcases, theater, and campus film festivals.',
      color: '#d97706',
      isActive: true,
    },
    {
      name: 'Athletics & Track',
      slug: 'athletics-track',
      description: 'Inter-departmental tournaments, varsity invitationals, and marathon meets.',
      color: '#16a34a',
      isActive: true,
    },
    {
      name: 'Research & Seminars',
      slug: 'research-seminars',
      description: 'Keynote colloquiums, faculty symposiums, and industry leadership forums.',
      color: '#0284c7',
      isActive: true,
    },
    {
      name: 'Design & Maker Workshops',
      slug: 'design-maker-workshops',
      description: 'Hands-on CAD, PCB fabrication, and product architecture intensives.',
      color: '#7c3aed',
      isActive: true,
    },
  ]);

  // Create inactive sample profiles until claimed via first-run setup (never hardcoded active passwords)
  const placeholderHash = '$2b$12$DISABLEDACCOUNTPLACEHOLDERHASH0000000000000000000000';

  const organizerUser = await User.create({
    email: 'organizer@quadra.edu',
    passwordHash: placeholderHash,
    name: 'Marcus Vance',
    role: 'organizer',
    department: 'Computer Science',
    phone: '+1 (555) 391-4420',
    avatarUrl: '/src/assets/images/avatar_director_profile_1795599898420.jpg',
    isEmailVerified: true,
    isActive: false,
  });

  await Organizer.create({
    userId: organizerUser._id,
    organizationName: 'ACM Innovation Guild',
    department: 'Computer Science',
    title: 'Lead Program Coordinator',
    contactEmail: 'organizer@quadra.edu',
    phone: '+1 (555) 391-4420',
    bio: 'Coordinating flagship engineering hackathons, maker clinics, and campus showcases.',
    isApproved: true,
  });

  const sampleStudentsData = [
    {
      email: 'student@quadra.edu',
      name: 'Aria Chen',
      studentId: 'STU-2026-1042',
      department: 'Computer Science',
      course: 'B.Tech Computer Engineering',
      semester: 5,
    },
    {
      email: 'liam.okafor@quadra.edu',
      name: 'Liam Okafor',
      studentId: 'STU-2026-1188',
      department: 'Mechanical Engineering',
      course: 'B.S. Robotics',
      semester: 6,
    },
    {
      email: 'sofia.alvarez@quadra.edu',
      name: 'Sofia Alvarez',
      studentId: 'STU-2026-1290',
      department: 'Design & Media',
      course: 'B.Des Interaction Design',
      semester: 4,
    },
  ];

  const createdStudents = [];
  for (const s of sampleStudentsData) {
    const u = await User.create({
      email: s.email,
      passwordHash: placeholderHash,
      name: s.name,
      role: 'student',
      department: s.department,
      phone: '+1 (555) 812-3000',
      isEmailVerified: true,
      isActive: false,
    });
    const st = await Student.create({
      userId: u._id,
      studentId: s.studentId,
      department: s.department,
      course: s.course,
      semester: s.semester,
      graduationYear: 2028,
    });
    createdStudents.push({ user: u, student: st });
  }

  const now = new Date();
  const daysFromNow = (days: number) => new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

  const events = await Event.insertMany([
    {
      eventCode: 'QDR-HACK26',
      title: 'Westfield Autumn Hackathon 2026',
      description:
        'A 36-hour campus engineering sprint bringing together hardware builders, machine learning teams, and product designers in the Innovation Atrium.',
      bannerUrl: '/src/assets/images/event_tech_hackathon_1795599897455.jpg',
      categoryId: categories[0]._id,
      organizerId: organizerUser._id,
      organizerName: 'ACM Innovation Guild',
      department: 'Computer Science',
      venue: 'Innovation Atrium, Block C',
      eventDate: daysFromNow(14),
      startTime: '09:00',
      endTime: '21:00',
      registrationDeadline: daysFromNow(12),
      maxParticipants: 180,
      registeredCount: 3,
      waitlistCount: 0,
      attendedCount: 0,
      registrationFee: 0,
      eventType: 'Technical',
      status: 'registration_open',
      rules: 'Teams of 2-4 students. Carry valid university ID and laptop chargers.',
      contactInfo: 'hackathon@quadra.edu · +1 (555) 391-4420',
      featured: true,
    },
    {
      eventCode: 'QDR-GALA26',
      title: 'Grand Performing Arts Showcase',
      description:
        'An evening concert and theatrical showcase featuring the campus chamber orchestra, contemporary ensembles, and acoustic soloists.',
      bannerUrl: '/src/assets/images/event_cultural_gala_1795599897418.jpg',
      categoryId: categories[1]._id,
      organizerId: organizerUser._id,
      organizerName: 'Collegiate Arts Council',
      department: 'Fine & Performing Arts',
      venue: 'Founders Auditorium',
      eventDate: daysFromNow(21),
      startTime: '18:30',
      endTime: '21:30',
      registrationDeadline: daysFromNow(19),
      maxParticipants: 320,
      registeredCount: 2,
      waitlistCount: 0,
      attendedCount: 0,
      registrationFee: 15,
      eventType: 'Cultural',
      status: 'registration_open',
      rules: 'Doors close 15 minutes before curtain. Digital QR pass required at entry.',
      contactInfo: 'arts@quadra.edu · Founders Hall Desk',
      featured: true,
    },
    {
      eventCode: 'QDR-ROBO26',
      title: 'Autonomous Kinematics & PCB Workshop',
      description:
        'Hands-on technical clinic covering 6-axis robotic actuator control, embedded firmware flashing, and sensor calibration.',
      bannerUrl: '/src/assets/images/event_workshop_robotics_1795599897486.jpg',
      categoryId: categories[4]._id,
      organizerId: organizerUser._id,
      organizerName: 'Robotics & Automation Society',
      department: 'Mechanical Engineering',
      venue: 'Mechatronics Lab 204',
      eventDate: daysFromNow(7),
      startTime: '14:00',
      endTime: '17:30',
      registrationDeadline: daysFromNow(6),
      maxParticipants: 40,
      registeredCount: 2,
      waitlistCount: 0,
      attendedCount: 0,
      registrationFee: 10,
      eventType: 'Workshop',
      status: 'registration_open',
      rules: 'Closed-toe shoes required inside Mechatronics Lab.',
      contactInfo: 'robotics@quadra.edu · Lab 204',
      featured: false,
    },
    {
      eventCode: 'QDR-TRACK26',
      title: 'Inter-Departmental Athletics Invitational',
      description:
        'Annual varsity track, relay, and field meet hosted at the Westfield Athletics Complex with live timing boards.',
      bannerUrl: '/src/assets/images/event_sports_championship_1795599898427.jpg',
      categoryId: categories[2]._id,
      organizerId: organizerUser._id,
      organizerName: 'Department of Athletics',
      department: 'Physical Education',
      venue: 'Westfield Stadium Complex',
      eventDate: daysFromNow(28),
      startTime: '08:00',
      endTime: '18:00',
      registrationDeadline: daysFromNow(25),
      maxParticipants: 250,
      registeredCount: 1,
      waitlistCount: 0,
      attendedCount: 0,
      registrationFee: 0,
      eventType: 'Sports',
      status: 'published',
      rules: 'Medical clearance form mandatory for track competitors.',
      contactInfo: 'athletics@quadra.edu · Stadium Gate A',
      featured: true,
    },
    {
      eventCode: 'QDR-SYMP26',
      title: 'Distributed Systems & Security Colloquium',
      description:
        'Research seminar examining zero-trust campus infrastructure, consensus protocols, and applied cryptography.',
      bannerUrl: '/src/assets/images/event_tech_hackathon_1795599897455.jpg',
      categoryId: categories[3]._id,
      organizerId: organizerUser._id,
      organizerName: 'Systems Research Lab',
      department: 'Computer Science',
      venue: 'Turing Lecture Theater',
      eventDate: daysFromNow(-10),
      startTime: '10:00',
      endTime: '16:00',
      registrationDeadline: daysFromNow(-12),
      maxParticipants: 120,
      registeredCount: 3,
      waitlistCount: 0,
      attendedCount: 2,
      registrationFee: 0,
      eventType: 'Seminar',
      status: 'completed',
      rules: 'Open to all undergraduate and graduate researchers.',
      contactInfo: 'systems@quadra.edu',
      featured: false,
    },
    {
      eventCode: 'QDR-DES26',
      title: 'Industrial Design & Rapid Prototyping Sprint',
      description:
        'Pending admin approval: intensive weekend studio exploring sustainable material fabrication and ergonomic user testing.',
      bannerUrl: '/src/assets/images/event_workshop_robotics_1795599897486.jpg',
      categoryId: categories[4]._id,
      organizerId: organizerUser._id,
      organizerName: 'Design Studio Collective',
      department: 'Design & Media',
      venue: 'Architecture Studio B',
      eventDate: daysFromNow(34),
      startTime: '10:00',
      endTime: '17:00',
      registrationDeadline: daysFromNow(30),
      maxParticipants: 50,
      registeredCount: 0,
      waitlistCount: 0,
      attendedCount: 0,
      registrationFee: 20,
      eventType: 'Competition',
      status: 'pending_approval',
      rules: 'Bring sketchbook and prototyping kit.',
      contactInfo: 'design@quadra.edu',
      featured: false,
    },
  ]);

  await EventApproval.create({
    eventId: events[5]._id,
    submittedBy: organizerUser._id,
    status: 'pending',
    comments: 'Submitted budget and studio safety plan for Dean review.',
    submittedAt: daysFromNow(-1),
  });

  // Seed realistic registrations, signed tickets, and completed attendance
  const regSpecs = [
    { event: events[0], student: createdStudents[0], status: 'confirmed' as const },
    { event: events[0], student: createdStudents[1], status: 'confirmed' as const },
    { event: events[0], student: createdStudents[2], status: 'confirmed' as const },
    { event: events[1], student: createdStudents[0], status: 'confirmed' as const },
    { event: events[1], student: createdStudents[2], status: 'confirmed' as const },
    { event: events[2], student: createdStudents[1], status: 'confirmed' as const },
    { event: events[2], student: createdStudents[0], status: 'confirmed' as const },
    { event: events[3], student: createdStudents[1], status: 'confirmed' as const },
    { event: events[4], student: createdStudents[0], status: 'attended' as const },
    { event: events[4], student: createdStudents[1], status: 'attended' as const },
    { event: events[4], student: createdStudents[2], status: 'no_show' as const },
  ];

  for (const spec of regSpecs) {
    const reg = await EventRegistration.create({
      eventId: spec.event._id,
      userId: spec.student.user._id,
      studentName: spec.student.user.name,
      studentId: spec.student.student.studentId,
      collegeEmail: spec.student.user.email,
      phone: spec.student.user.phone,
      department: spec.student.student.department,
      course: spec.student.student.course,
      semester: spec.student.student.semester,
      status: spec.status,
      registeredAt: daysFromNow(-3),
      checkedInAt: spec.status === 'attended' ? daysFromNow(-10) : undefined,
    });

    const ticketCode = generateRandomCode('QDR');
    const signedToken = signTicketToken({
      ticketCode,
      eventId: spec.event._id.toString(),
      registrationId: reg._id.toString(),
      userId: spec.student.user._id.toString(),
    });

    const ticket = await Ticket.create({
      ticketCode,
      signedToken,
      registrationId: reg._id,
      eventId: spec.event._id,
      userId: spec.student.user._id,
      status: spec.status === 'attended' ? 'used' : 'valid',
      issuedAt: daysFromNow(-3),
      checkedInAt: spec.status === 'attended' ? daysFromNow(-10) : undefined,
      checkedInBy: spec.status === 'attended' ? organizerUser._id : undefined,
    });

    if (spec.status === 'attended') {
      await Attendance.create({
        eventId: spec.event._id,
        registrationId: reg._id,
        ticketId: ticket._id,
        userId: spec.student.user._id,
        checkedInBy: organizerUser._id,
        checkedInAt: daysFromNow(-10),
        method: 'qr_scan',
      });
    }
  }

  await Announcement.create({
    eventId: events[0]._id,
    authorId: organizerUser._id,
    title: 'Hardware Kits & Check-In Schedule',
    message:
      'Doors at Innovation Atrium Block C open at 08:15 AM. Bring your Quadra digital QR ticket for fast check-in and hardware kit allocation.',
    targetAudience: 'confirmed_only',
    recipientCount: 3,
    sentAt: daysFromNow(-1),
  });

  await Notification.create({
    userId: createdStudents[0].user._id,
    type: 'registration_confirmed',
    title: 'Seat Confirmed: Westfield Autumn Hackathon 2026',
    message: 'Your registration is confirmed and your digital QR ticket is ready in My Registrations.',
    eventId: events[0]._id,
    isRead: false,
    link: '/registrations',
  });
}
