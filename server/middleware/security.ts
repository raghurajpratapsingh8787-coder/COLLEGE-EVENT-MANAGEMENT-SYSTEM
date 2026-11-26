import type { Request, Response, NextFunction, ErrorRequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import cors from 'cors';
import { ZodError } from 'zod';
import { env } from '../config/env';

export function createHelmetMiddleware() {
  return helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    frameguard: false,
  });
}

export function createCorsMiddleware() {
  return cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      if (
        env.corsOrigins.includes(origin) ||
        origin.startsWith('http://localhost:') ||
        origin.endsWith('.run.app')
      ) {
        callback(null, true);
        return;
      }
      callback(new Error('CORS policy rejected origin'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  });
}

export const globalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 800,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests. Please slow down and try again shortly.' },
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many authentication attempts. Please wait 15 minutes.' },
});

export const announcementRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Announcement rate limit reached. Please wait before sending more broadcasts.' },
});

// Strip MongoDB $-operator keys recursively from query/body payloads
function sanitizeObject(obj: unknown): void {
  if (!obj || typeof obj !== 'object') return;
  if (Array.isArray(obj)) {
    for (const item of obj) sanitizeObject(item);
    return;
  }
  const record = obj as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (key.startsWith('$') || key.includes('.')) {
      delete record[key];
    } else {
      sanitizeObject(record[key]);
    }
  }
}

export function nosqlSanitizer(req: Request, _res: Response, next: NextFunction): void {
  if (req.body) sanitizeObject(req.body);
  if (req.query) sanitizeObject(req.query);
  if (req.params) sanitizeObject(req.params);
  next();
}

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
    return;
  }

  if (err && typeof err === 'object' && 'code' in err && (err as { code: number }).code === 11000) {
    res.status(409).json({ error: 'Duplicate record conflict' });
    return;
  }

  if (err && typeof err === 'object' && 'name' in err && (err as { name: string }).name === 'MulterError') {
    const code = (err as { code?: string }).code;
    res.status(code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      error: code === 'LIMIT_FILE_SIZE' ? 'Uploaded image exceeds 3 MB size limit' : 'Invalid file upload',
    });
    return;
  }

  const status = (err && typeof err === 'object' && 'status' in err && Number((err as { status: number }).status)) || 500;
  const message =
    status < 500 && err instanceof Error ? err.message : 'An unexpected server error occurred';

  res.status(status).json({ error: message });
};
