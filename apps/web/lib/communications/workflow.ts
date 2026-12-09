import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { createInAppNotification, linkedStudentUserIds } from './notifications';
import type { NotificationCategory } from './constants';

export async function notifyEmployeeWorkflow(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    branchId: string;
    employeeId: string;
    category: NotificationCategory;
    priority?: string;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    entityType: string;
    entityId: string;
    actionUrl?: string | null;
    dedupeKey: string;
  },
): Promise<number> {
  const employee = await tx.hrEmployee.findFirst({
    where: { id: input.employeeId, organizationId: input.organizationId },
    select: { userId: true },
  });
  if (!employee?.userId) return 0;
  const notificationId = await createInAppNotification(tx, {
    organizationId: input.organizationId,
    branchId: input.branchId,
    userId: employee.userId,
    category: input.category,
    priority: input.priority ?? 'NORMAL',
    titleEn: input.titleEn,
    titleAr: input.titleAr,
    bodyEn: input.bodyEn,
    bodyAr: input.bodyAr,
    entityType: input.entityType,
    entityId: input.entityId,
    actionUrl: input.actionUrl ?? null,
    sourceModule: 'communications',
    dedupeKey: input.dedupeKey,
  });
  return notificationId ? 1 : 0;
}

export async function notifyStudentWorkflow(
  tx: Prisma.TransactionClient,
  input: {
    organizationId: string;
    branchId: string;
    studentId: string;
    category: NotificationCategory;
    priority?: string;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    entityType: string;
    entityId: string;
    actionUrl?: string | null;
    dedupeKeyPrefix: string;
    excludeUserIds?: string[];
  },
): Promise<number> {
  const recipients = await linkedStudentUserIds(tx, input.organizationId, input.studentId);
  const excluded = new Set(input.excludeUserIds ?? []);
  let created = 0;
  for (const recipient of recipients) {
    if (excluded.has(recipient.userId)) continue;
    const notificationId = await createInAppNotification(tx, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      userId: recipient.userId,
      studentId: input.studentId,
      category: input.category,
      priority: input.priority ?? 'NORMAL',
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      bodyEn: input.bodyEn,
      bodyAr: input.bodyAr,
      entityType: input.entityType,
      entityId: input.entityId,
      actionUrl: input.actionUrl ?? null,
      sourceModule: 'communications',
      dedupeKey: `${input.dedupeKeyPrefix}:${recipient.userId}`,
    });
    if (notificationId) created += 1;
  }
  return created;
}
