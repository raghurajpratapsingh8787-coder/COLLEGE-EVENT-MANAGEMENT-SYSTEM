import crypto from 'crypto';
import path from 'path';
import fs from 'fs';

const fallbackAccessSecret = crypto.randomBytes(32).toString('hex');
const fallbackRefreshSecret = crypto.randomBytes(32).toString('hex');
const fallbackTicketSecret = crypto.randomBytes(32).toString('hex');

const dataDir = path.resolve(process.cwd(), '.data');
const uploadDir = path.resolve(dataDir, 'uploads');
const mongoDbDir = path.resolve(dataDir, 'mongodb');

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}
if (!fs.existsSync(mongoDbDir)) {
  fs.mkdirSync(mongoDbDir, { recursive: true });
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,
  appUrl: process.env.APP_URL || 'http://localhost:3000',
  mongodbUri: process.env.MONGODB_URI || '',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET || fallbackAccessSecret,
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || fallbackRefreshSecret,
  ticketSigningSecret: process.env.TICKET_SIGNING_SECRET || fallbackTicketSecret,
  adminBootstrapPassword: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:3000')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.SMTP_FROM || 'Quadra Campus Events <noreply@quadra.edu>',
  },
  paths: {
    dataDir,
    uploadDir,
    mongoDbDir,
  },
};
