import { Router, type Response } from 'express';
import crypto from 'crypto';
import { User } from '../models/User';
import { Student } from '../models/Student';
import { Organizer } from '../models/Organizer';
import { Session } from '../models/Session';
import { SystemSetting } from '../models/SystemSetting';
import { Notification } from '../models/Notification';
import {
  bootstrapAdminSchema,
  forgotPasswordSchema,
  loginSchema,
  profileUpdateSchema,
  registerSchema,
  resetPasswordSchema,
} from '../validators/schemas';
import {
  hashPassword,
  hashToken,
  isValidObjectId,
  signAccessToken,
  signRefreshToken,
  verifyPassword,
  verifyRefreshToken,
} from '../utils/crypto';
import { requireAuth, requireSameOriginForCookieRoute, type AuthRequest } from '../middleware/auth';
import { authRateLimiter } from '../middleware/security';
import { recordAuditLog } from '../utils/audit';
import { sendEmail } from '../services/emailService';

const router = Router();

const REFRESH_COOKIE_NAME = 'quadra_refresh';

function setRefreshCookie(req: AuthRequest, res: Response, rawRefreshToken: string): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const maxAgeSeconds = 7 * 24 * 60 * 60;
  const parts = [
    `${REFRESH_COOKIE_NAME}=${encodeURIComponent(rawRefreshToken)}`,
    'Path=/api/auth',
    `Max-Age=${maxAgeSeconds}`,
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

function clearRefreshCookie(req: AuthRequest, res: Response): void {
  const isHttps = req.secure || req.get('x-forwarded-proto') === 'https';
  const parts = [
    `${REFRESH_COOKIE_NAME}=`,
    'Path=/api/auth',
    'Max-Age=0',
    'HttpOnly',
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function issueSessionTokens(
  req: AuthRequest,
  res: Response,
  user: { _id: unknown; role: 'super_admin' | 'organizer' | 'student'; email: string; name: string }
) {
  const userId = String(user._id);
  const sessionId = crypto.randomUUID();
  const refreshToken = signRefreshToken({ sub: userId, sessionId });
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  await Session.create({
    userId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt,
    userAgent: (req.get('user-agent') || '').slice(0, 200),
    ipAddress: req.ip || '',
  });

  setRefreshCookie(req, res, refreshToken);

  return signAccessToken({
    sub: userId,
    role: user.role,
    email: user.email,
    name: user.name,
  });
}

async function serializeUserProfile(userId: string) {
  const user = await User.findById(userId).lean();
  if (!user) return null;
  const [student, organizer] = await Promise.all([
    user.role === 'student' ? Student.findOne({ userId: user._id }).lean() : Promise.resolve(null),
    user.role === 'organizer' ? Organizer.findOne({ userId: user._id }).lean() : Promise.resolve(null),
  ]);
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    department: user.department,
    phone: user.phone,
    avatarUrl: user.avatarUrl,
    isEmailVerified: user.isEmailVerified,
    lastLoginAt: user.lastLoginAt,
    student,
    organizer,
  };
}

router.get('/bootstrap-status', async (req, res, next) => {
  try {
    const adminCount = await User.countDocuments({ role: 'super_admin' });
    const hasSessionCookie = Boolean(req.cookies?.[REFRESH_COOKIE_NAME]);
    res.json({ needsBootstrap: adminCount === 0, hasSessionCookie });
  } catch (err) {
    next(err);
  }
});

router.post('/bootstrap-admin', authRateLimiter, async (req: AuthRequest, res, next) => {
  try {
    const existingAdmins = await User.countDocuments({ role: 'super_admin' });
    if (existingAdmins > 0) {
      res.status(403).json({ error: 'Initial administrator account has already been claimed' });
      return;
    }

    const input = bootstrapAdminSchema.parse(req.body);
    const passwordHash = await hashPassword(input.password);

    const admin = await User.create({
      email: input.email.toLowerCase(),
      passwordHash,
      name: input.name,
      role: 'super_admin',
      department: 'Office of Student Affairs',
      phone: '+1 (555) 204-8800',
      avatarUrl: '/src/assets/images/avatar_director_profile_1795599898420.jpg',
      isEmailVerified: true,
      isActive: true,
      lastLoginAt: new Date(),
    });

    if (input.createSampleAccounts) {
      await User.updateMany(
        { email: { $in: ['organizer@quadra.edu', 'student@quadra.edu'] } },
        { $set: { passwordHash, isActive: true, isEmailVerified: true } }
      );
    }

    const accessToken = await issueSessionTokens(req, res, admin);
    const profile = await serializeUserProfile(admin._id.toString());

    await recordAuditLog({
      actorId: admin._id.toString(),
      actorRole: admin.role,
      action: 'admin.bootstrap_claimed',
      resourceType: 'User',
      resourceId: admin._id.toString(),
      details: `Claimed initial administrator workspace (${admin.email})`,
      req,
    });

    res.status(201).json({ accessToken, user: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/register', authRateLimiter, async (req: AuthRequest, res, next) => {
  try {
    const settings = await SystemSetting.findOne({ key: 'global' }).lean();
    if (settings && !settings.allowStudentSelfSignup) {
      res.status(403).json({ error: 'Student self-registration is currently disabled by administrator' });
      return;
    }

    const input = registerSchema.parse(req.body);
    const existingEmail = await User.findOne({ email: input.email.toLowerCase() }).lean();
    if (existingEmail) {
      res.status(409).json({ error: 'An account with this college email already exists' });
      return;
    }

    const existingStudentId = await Student.findOne({ studentId: input.studentId.toUpperCase() }).lean();
    if (existingStudentId) {
      res.status(409).json({ error: 'This Student ID is already registered' });
      return;
    }

    const passwordHash = await hashPassword(input.password);
    const rawVerifyToken = crypto.randomBytes(24).toString('hex');

    // Enforce strictly 'student' role on public registration
    const user = await User.create({
      email: input.email.toLowerCase(),
      passwordHash,
      name: input.name,
      role: 'student',
      department: input.department,
      phone: input.phone,
      isEmailVerified: false,
      verificationTokenHash: hashToken(rawVerifyToken),
      isActive: true,
      lastLoginAt: new Date(),
    });

    await Student.create({
      userId: user._id,
      studentId: input.studentId.toUpperCase(),
      department: input.department,
      course: input.course,
      semester: input.semester,
    });

    await Notification.create({
      userId: user._id,
      type: 'event_reminder',
      title: 'Welcome to Quadra Campus Events',
      message: 'Your student account is active. Browse upcoming events and claim your digital QR pass.',
      link: '/discover',
    });

    await sendEmail({
      to: user.email,
      subject: 'Verify your Quadra Student Account',
      text: `Welcome ${user.name}! Verify your email with code: ${rawVerifyToken}`,
    });

    const accessToken = await issueSessionTokens(req, res, user);
    const profile = await serializeUserProfile(user._id.toString());

    await recordAuditLog({
      actorId: user._id.toString(),
      actorRole: 'student',
      action: 'auth.student_registered',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: `Student registered (${input.studentId.toUpperCase()})`,
      req,
    });

    res.status(201).json({ accessToken, user: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/login', authRateLimiter, async (req: AuthRequest, res, next) => {
  try {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email.toLowerCase() }).select('+passwordHash');
    if (!user || !user.isActive) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const valid = await verifyPassword(input.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    user.lastLoginAt = new Date();
    await user.save();

    const accessToken = await issueSessionTokens(req, res, user);
    const profile = await serializeUserProfile(user._id.toString());

    await recordAuditLog({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'auth.login',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: `Signed in (${user.role})`,
      req,
    });

    res.json({ accessToken, user: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', requireSameOriginForCookieRoute, async (req: AuthRequest, res, next) => {
  try {
    const rawCookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (!rawCookieToken) {
      res.status(401).json({ error: 'No refresh session' });
      return;
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(rawCookieToken);
    } catch {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Invalid refresh token' });
      return;
    }

    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Account unavailable' });
      return;
    }

    const tokenHash = hashToken(rawCookieToken);
    const newRefreshToken = signRefreshToken({
      sub: user._id.toString(),
      sessionId: crypto.randomUUID(),
    });
    const newExpiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    // Atomic compare-and-swap rotation prevents concurrent reuse of the same refresh token
    const session = await Session.findOneAndUpdate(
      {
        userId: decoded.sub,
        refreshTokenHash: tokenHash,
        revokedAt: { $exists: false },
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          refreshTokenHash: hashToken(newRefreshToken),
          expiresAt: newExpiresAt,
        },
      },
      { new: true }
    );

    if (!session) {
      clearRefreshCookie(req, res);
      res.status(401).json({ error: 'Session revoked or expired' });
      return;
    }

    setRefreshCookie(req, res, newRefreshToken);

    const accessToken = signAccessToken({
      sub: user._id.toString(),
      role: user.role,
      email: user.email,
      name: user.name,
    });

    const profile = await serializeUserProfile(user._id.toString());
    res.json({ accessToken, user: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', requireSameOriginForCookieRoute, async (req: AuthRequest, res, next) => {
  try {
    const rawCookieToken = req.cookies?.[REFRESH_COOKIE_NAME] as string | undefined;
    if (rawCookieToken) {
      await Session.updateOne(
        { refreshTokenHash: hashToken(rawCookieToken) },
        { $set: { revokedAt: new Date() } }
      );
    }
    clearRefreshCookie(req, res);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const profile = await serializeUserProfile(req.user!.id);
    if (!profile) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
});

router.patch('/profile', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const input = profileUpdateSchema.parse(req.body);
    const userUpdate: Record<string, unknown> = {};
    if (input.name !== undefined) userUpdate.name = input.name;
    if (input.department !== undefined) userUpdate.department = input.department;
    if (input.phone !== undefined) userUpdate.phone = input.phone;

    await User.findByIdAndUpdate(req.user!.id, { $set: userUpdate });

    if (req.user!.role === 'student') {
      const studentUpdate: Record<string, unknown> = {};
      if (input.department !== undefined) studentUpdate.department = input.department;
      if (input.course !== undefined) studentUpdate.course = input.course;
      if (input.semester !== undefined) studentUpdate.semester = input.semester;
      if (Object.keys(studentUpdate).length > 0) {
        await Student.findOneAndUpdate({ userId: req.user!.id }, { $set: studentUpdate });
      }
    }

    if (req.user!.role === 'organizer') {
      const orgUpdate: Record<string, unknown> = {};
      if (input.organizationName !== undefined) orgUpdate.organizationName = input.organizationName;
      if (input.department !== undefined) orgUpdate.department = input.department;
      if (input.bio !== undefined) orgUpdate.bio = input.bio;
      if (input.phone !== undefined) orgUpdate.phone = input.phone;
      if (Object.keys(orgUpdate).length > 0) {
        await Organizer.findOneAndUpdate({ userId: req.user!.id }, { $set: orgUpdate });
      }
    }

    const profile = await serializeUserProfile(req.user!.id);
    res.json({ user: profile });
  } catch (err) {
    next(err);
  }
});

router.post('/forgot-password', authRateLimiter, async (req, res, next) => {
  try {
    const input = forgotPasswordSchema.parse(req.body);
    const user = await User.findOne({ email: input.email.toLowerCase(), isActive: true });
    if (user) {
      const resetToken = crypto.randomBytes(24).toString('hex');
      user.resetPasswordTokenHash = hashToken(resetToken);
      user.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();

      await sendEmail({
        to: user.email,
        subject: 'Quadra Password Reset Instructions',
        text: `Use this reset token within 30 minutes: ${resetToken}`,
      });
    }
    res.json({
      message: 'If an active account matches that email, password reset instructions have been sent.',
    });
  } catch (err) {
    next(err);
  }
});

router.post('/reset-password', authRateLimiter, async (req, res, next) => {
  try {
    const input = resetPasswordSchema.parse(req.body);
    const tokenHash = hashToken(input.token);
    const user = await User.findOne({
      resetPasswordTokenHash: tokenHash,
      resetPasswordExpires: { $gt: new Date() },
    });

    if (!user) {
      res.status(400).json({ error: 'Invalid or expired reset token' });
      return;
    }

    user.passwordHash = await hashPassword(input.password);
    user.resetPasswordTokenHash = undefined;
    user.resetPasswordExpires = undefined;
    await user.save();

    await Session.updateMany({ userId: user._id }, { $set: { revokedAt: new Date() } });

    await recordAuditLog({
      actorId: user._id.toString(),
      actorRole: user.role,
      action: 'auth.password_reset',
      resourceType: 'User',
      resourceId: user._id.toString(),
      details: 'Password reset completed and active sessions revoked',
      req,
    });

    res.json({ message: 'Password updated successfully. Please sign in.' });
  } catch (err) {
    next(err);
  }
});

router.post('/verify-email', authRateLimiter, async (req, res, next) => {
  try {
    const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
    if (!token) {
      res.status(400).json({ error: 'Verification token required' });
      return;
    }

    const user = await User.findOne({ verificationTokenHash: hashToken(token) });
    if (!user) {
      res.status(400).json({ error: 'Invalid verification token' });
      return;
    }

    user.isEmailVerified = true;
    user.verificationTokenHash = undefined;
    await user.save();
    res.json({ message: 'Email verified successfully' });
  } catch (err) {
    next(err);
  }
});

router.get('/sessions', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const sessions = await Session.find({
      userId: req.user!.id,
      revokedAt: { $exists: false },
      expiresAt: { $gt: new Date() },
    })
      .select('userAgent ipAddress createdAt expiresAt')
      .sort({ createdAt: -1 })
      .lean();
    res.json({ sessions });
  } catch (err) {
    next(err);
  }
});

router.delete('/sessions/:id', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const id = String(req.params.id);
    if (!isValidObjectId(id)) {
      res.status(400).json({ error: 'Invalid session ID' });
      return;
    }
    const result = await Session.findOneAndUpdate(
      { _id: id, userId: req.user!.id },
      { $set: { revokedAt: new Date() } },
      { new: true }
    );
    if (!result) {
      res.status(404).json({ error: 'Session not found' });
      return;
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

export default router;
