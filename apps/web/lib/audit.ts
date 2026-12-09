import 'server-only';
import crypto from 'node:crypto';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { withSqliteRetry } from './sqlite-retry';

export type AuditSeverity = 'DEBUG' | 'INFO' | 'WARN' | 'ERROR' | 'FATAL';
export type AuditOutcome = 'SUCCESS' | 'FAILURE' | 'DENIED' | 'PARTIAL';

export interface AuditEvent {
  organizationId: string;
  branchId?: string | null;
  actorType?: string | null;
  actorId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown> | null;
  severity?: AuditSeverity;
  category?: string | null;
  outcome?: AuditOutcome;
  correlationId?: string | null;
}

type AuditClient = Pick<PrismaClient, 'auditLog'> | Prisma.TransactionClient;

export interface AuditHashInput {
  organizationId: string;
  branchId: string | null;
  actorType: string | null;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  details: string | null;
  severity: string;
  category: string | null;
  outcome: string;
  correlationId: string | null;
  createdAt: Date;
}

/**
 * Canonical, deterministic serialization for audit integrity hashes.
 * Field order is fixed so verification does not depend on object insertion order.
 */
export function canonicalAuditEvent(event: AuditHashInput): string {
  return JSON.stringify({
    organizationId: event.organizationId,
    branchId: event.branchId,
    actorType: event.actorType,
    actorId: event.actorId,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId,
    details: event.details,
    severity: event.severity,
    category: event.category,
    outcome: event.outcome,
    correlationId: event.correlationId,
    createdAt: event.createdAt.toISOString(),
  });
}

export function computeAuditEventHash(event: AuditHashInput): string {
  return crypto.createHash('sha256').update(canonicalAuditEvent(event)).digest('hex');
}

let auditWriteQueue: Promise<void> = Promise.resolve();

function enqueueAuditWrite<T>(operation: () => Promise<T>): Promise<T> {
  const run = auditWriteQueue.then(operation, operation);
  auditWriteQueue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function writeAuditEvent(client: AuditClient, event: AuditEvent): Promise<void> {
  const latest = await client.auditLog.findFirst({
    where: { organizationId: event.organizationId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    select: { eventHash: true, createdAt: true },
  });
  const now = Date.now();
  const createdAt = latest
    ? new Date(Math.max(now, latest.createdAt.getTime() + 1))
    : new Date(now);
  const previous = latest?.eventHash ?? null;
  const details = event.details ? JSON.stringify(event.details) : null;
  const eventHash = computeAuditEventHash({
    organizationId: event.organizationId,
    branchId: event.branchId ?? null,
    actorType: event.actorType ?? 'system',
    actorId: event.actorId ?? null,
    action: event.action,
    entityType: event.entityType,
    entityId: event.entityId ?? null,
    details,
    severity: event.severity ?? 'INFO',
    category: event.category ?? null,
    outcome: event.outcome ?? 'SUCCESS',
    correlationId: event.correlationId ?? null,
    createdAt,
  });
  await client.auditLog.create({
    data: {
      organizationId: event.organizationId,
      branchId: event.branchId ?? null,
      actorType: event.actorType ?? 'system',
      actorId: event.actorId ?? null,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId ?? null,
      details,
      severity: event.severity ?? 'INFO',
      category: event.category ?? null,
      outcome: event.outcome ?? 'SUCCESS',
      correlationId: event.correlationId ?? null,
      previousHash: previous,
      eventHash,
      createdAt,
    },
  });
}

export async function recordAuditEvent(client: AuditClient, event: AuditEvent): Promise<void> {
  const transactionClient = client as AuditClient & {
    $transaction?: <T>(callback: (tx: Prisma.TransactionClient) => Promise<T>) => Promise<T>;
  };
  const runTransaction = transactionClient.$transaction;
  if (typeof runTransaction === 'function') {
    await enqueueAuditWrite(() =>
      withSqliteRetry(() =>
        runTransaction.call(transactionClient, (tx) => writeAuditEvent(tx, event)),
      ),
    );
    return;
  }
  await writeAuditEvent(client, event);
}
