import 'dotenv/config';
import http from 'http';
import path from 'path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { createServer as createViteServer } from 'vite';
import { env } from './server/config/env';
import { connectDatabase, disconnectDatabase } from './server/config/database';
import { ensureSeedData } from './server/services/seedService';
import { initSocketServer } from './server/services/socketService';
import {
  createCorsMiddleware,
  createHelmetMiddleware,
  errorHandler,
  globalApiLimiter,
  nosqlSanitizer,
} from './server/middleware/security';

import authRoutes from './server/routes/auth';
import eventRoutes from './server/routes/events';
import registrationRoutes from './server/routes/registrations';
import ticketRoutes from './server/routes/tickets';
import attendanceRoutes from './server/routes/attendance';
import approvalRoutes from './server/routes/approvals';
import categoryRoutes from './server/routes/categories';
import notificationRoutes from './server/routes/notifications';
import announcementRoutes from './server/routes/announcements';
import analyticsRoutes from './server/routes/analytics';
import adminRoutes from './server/routes/admin';
import uploadRoutes from './server/routes/uploads';

async function startServer() {
  let dbReady = false;
  let dbInitError: Error | null = null;

  const dbInitPromise = (async () => {
    await connectDatabase();
    await ensureSeedData();
    dbReady = true;
  })().catch((err) => {
    dbInitError = err instanceof Error ? err : new Error(String(err));
    console.error('Failed to initialize Quadra database:', dbInitError);
  });

  const app = express();
  app.set('trust proxy', 1);

  app.use(createHelmetMiddleware());
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));
  app.use(cookieParser());
  app.use(nosqlSanitizer);
  app.use('/api', globalApiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      dbReady,
      service: 'quadra-events',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', async (_req, res, next) => {
    if (!dbReady) {
      await dbInitPromise;
    }
    if (dbInitError) {
      res.status(503).json({ error: 'Database is initializing or unavailable' });
      return;
    }
    next();
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/registrations', registrationRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/attendance', attendanceRoutes);
  app.use('/api/approvals', approvalRoutes);
  app.use('/api/categories', categoryRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/announcements', announcementRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/uploads', uploadRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found' });
  });

  app.use(errorHandler);

  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  if (env.nodeEnv !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true' ? { server: httpServer } : false,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  httpServer.listen(env.port, '0.0.0.0', () => {
    console.log(`Quadra server running on http://0.0.0.0:${env.port}`);
  });

  const shutdown = async () => {
    await disconnectDatabase();
    httpServer.close(() => process.exit(0));
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start Quadra server:', err);
  process.exit(1);
});
