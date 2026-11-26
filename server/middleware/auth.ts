import type { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, type UserRole } from '../utils/crypto';
import { User } from '../models/User';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    role: UserRole;
    email: string;
    name: string;
  };
}

export async function requireAuth(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = verifyAccessToken(token);
    const dbUser = await User.findById(payload.sub).select('role email name isActive').lean();
    if (!dbUser || !dbUser.isActive) {
      res.status(401).json({ error: 'Account inactive or not found' });
      return;
    }

    req.user = {
      id: payload.sub,
      role: dbUser.role as UserRole,
      email: dbUser.email,
      name: dbUser.name,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired access token' });
  }
}

export async function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    try {
      const payload = verifyAccessToken(token);
      const dbUser = await User.findById(payload.sub).select('role email name isActive').lean();
      if (dbUser && dbUser.isActive) {
        req.user = {
          id: payload.sub,
          role: dbUser.role as UserRole,
          email: dbUser.email,
          name: dbUser.name,
        };
      }
    } catch {
      // Proceed unauthenticated
    }
  }
  next();
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action' });
      return;
    }
    next();
  };
}

export function requireSameOriginForCookieRoute(req: Request, res: Response, next: NextFunction): void {
  const origin = req.get('origin');
  const host = req.get('x-forwarded-host') || req.get('host');
  const requestedWith = req.get('x-requested-with');

  if (requestedWith === 'XMLHttpRequest' || requestedWith === 'QuadraSPA') {
    next();
    return;
  }

  if (origin && host) {
    try {
      const originUrl = new URL(origin);
      if (originUrl.host === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }

  // Allow non-browser test clients without Origin when explicitly using refresh cookie header
  if (!origin) {
    next();
    return;
  }

  res.status(403).json({ error: 'Cross-origin request blocked' });
}
