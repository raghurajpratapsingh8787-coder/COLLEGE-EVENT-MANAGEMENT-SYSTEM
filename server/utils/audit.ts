import type { Request } from 'express';
import { AuditLog } from '../models/AuditLog';

export interface AuditEntryInput {
  actorId?: string;
  actorRole?: string;
  action: string;
  resourceType: string;
  resourceId?: string;
  details?: string;
  req?: Request;
}

export async function recordAuditLog(input: AuditEntryInput): Promise<void> {
  try {
    await AuditLog.create({
      actorId: input.actorId || undefined,
      actorRole: input.actorRole || 'system',
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId || '',
      details: (input.details || '').slice(0, 500),
      ipAddress: input.req?.ip || '',
      userAgent: (input.req?.get('user-agent') || '').slice(0, 200),
    });
  } catch {
    // Non-blocking audit persistence
  }
}
