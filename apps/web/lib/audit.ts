import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';

export interface AuditEvent {
  organizationId: string;
  branchId?: string | null;
  actorType?: string | null;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
}

type AuditClient = Pick<PrismaClient, 'auditLog'> | Prisma.TransactionClient;

export async function recordAuditEvent(client: AuditClient, event: AuditEvent): Promise<void> {
  await client.auditLog.create({
    data: {
      organizationId: event.organizationId,
      branchId: event.branchId ?? null,
      actorType: event.actorType ?? 'system',
      actorId: event.actorId ?? null,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId ?? null,
      details: event.details ? JSON.stringify(event.details) : null,
    },
  });
}
