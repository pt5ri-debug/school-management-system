import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  MANDATORY_NOTIFICATION_CATEGORIES,
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
} from './constants';
import { communicationError, pageParams, requireBranch, type CommunicationClient } from './shared';

const ACTIVE_NOTIFICATION_STATUSES = ['UNREAD', 'READ'] as const;

export interface InAppNotificationInput {
  organizationId: string;
  branchId?: string | null;
  userId: string;
  studentId?: string | null;
  category: NotificationCategory | string;
  priority?: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  entityType?: string | null;
  entityId?: string | null;
  actionUrl?: string | null;
  sourceModule?: string | null;
  dedupeKey: string;
  expiresAt?: Date | null;
  bypassPreferences?: boolean;
}

function normalizeCategory(category: string): string {
  return NOTIFICATION_CATEGORIES.includes(category as NotificationCategory) ? category : 'GENERAL';
}

export async function createInAppNotification(
  client: CommunicationClient,
  input: InAppNotificationInput,
): Promise<string | null> {
  if (!input.bypassPreferences) {
    const category = normalizeCategory(input.category);
    const mandatory = MANDATORY_NOTIFICATION_CATEGORIES.includes(category as NotificationCategory);
    if (!mandatory) {
      const preference = await client.communicationNotificationPreference.findUnique({
        where: {
          organizationId_userId_category: {
            organizationId: input.organizationId,
            userId: input.userId,
            category,
          },
        },
        select: { enabled: true },
      });
      if (preference && !preference.enabled) return null;
    }
  }
  const existing = await client.attendanceNotification.findFirst({
    where: {
      organizationId: input.organizationId,
      userId: input.userId,
      dedupeKey: input.dedupeKey,
    },
    select: { id: true },
  });
  if (existing) return existing.id;
  const notification = await client.attendanceNotification.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId ?? null,
      userId: input.userId,
      studentId: input.studentId ?? null,
      type: input.sourceModule ? `${input.sourceModule}:${input.category}` : input.category,
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      bodyEn: input.bodyEn,
      bodyAr: input.bodyAr,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      dedupeKey: input.dedupeKey,
      category: normalizeCategory(input.category),
      priority: input.priority ?? 'NORMAL',
      sourceModule: input.sourceModule ?? null,
      actionUrl: input.actionUrl ?? null,
      expiresAt: input.expiresAt ?? null,
    },
  });
  return notification.id;
}

export async function notifyWorkflow(
  client: CommunicationClient,
  input: InAppNotificationInput,
): Promise<string | null> {
  try {
    return await createInAppNotification(client, input);
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error.code === 'P2002' || error.code === 'P2003')
    ) {
      return null;
    }
    throw error;
  }
}

export async function linkedStudentUserIds(
  client: CommunicationClient,
  organizationId: string,
  studentId: string,
): Promise<Array<{ userId: string; studentId: string }>> {
  const student = await client.student.findFirst({
    where: { organizationId, id: studentId },
    select: { id: true, personProfileId: true, personProfile: { select: { user: true } } },
  });
  if (!student) return [];
  const recipients = new Map<string, string>();
  if (student.personProfile?.user?.isActive) {
    recipients.set(student.personProfile.user.id, student.id);
  }
  const links = await client.guardianStudentLink.findMany({
    where: {
      organizationId,
      studentProfileId: student.personProfileId,
      canReceiveCommunications: true,
    },
    select: { guardianProfileId: true },
  });
  if (links.length > 0) {
    const guardians = await client.personProfile.findMany({
      where: {
        organizationId,
        id: { in: links.map((link) => link.guardianProfileId) },
        profileType: 'GUARDIAN',
      },
      select: { user: { select: { id: true, isActive: true } } },
    });
    for (const guardian of guardians) {
      if (guardian.user?.isActive) recipients.set(guardian.user.id, student.id);
    }
  }
  return [...recipients.entries()].map(([userId, linkedStudentId]) => ({
    userId,
    studentId: linkedStudentId,
  }));
}

export async function listMyNotifications(
  context: AuthContext,
  query: {
    page?: number;
    pageSize?: number;
    category?: string;
    status?: string;
    search?: string;
  } = {},
) {
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where: Prisma.AttendanceNotificationWhereInput = {
    organizationId: context.user.organizationId,
    userId: context.user.id,
    status:
      query.status && query.status !== 'ALL'
        ? query.status
        : { in: [...ACTIVE_NOTIFICATION_STATUSES] },
    ...(query.category && query.category !== 'ALL' ? { category: query.category } : {}),
    ...(query.search
      ? {
          OR: [
            { titleEn: { contains: query.search } },
            { titleAr: { contains: query.search } },
            { bodyEn: { contains: query.search } },
            { bodyAr: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [items, total, unread] = await Promise.all([
    withSqliteRetry(() =>
      prisma.attendanceNotification.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
      }),
    ),
    withSqliteRetry(() => prisma.attendanceNotification.count({ where })),
    withSqliteRetry(() =>
      prisma.attendanceNotification.count({
        where: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
          status: 'UNREAD',
        },
      }),
    ),
  ]);
  return { items, total, page, pageSize, unread };
}

export async function unreadNotificationCount(context: AuthContext): Promise<number> {
  return withSqliteRetry(() =>
    prisma.attendanceNotification.count({
      where: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
        status: 'UNREAD',
      },
    }),
  );
}

async function ownNotification(context: AuthContext, notificationId: string) {
  const notification = await withSqliteRetry(() =>
    prisma.attendanceNotification.findFirst({
      where: {
        id: notificationId,
        organizationId: context.user.organizationId,
        userId: context.user.id,
      },
    }),
  );
  if (!notification) {
    throw communicationError(404, 'notification_not_found', 'Notification was not found');
  }
  return notification;
}

export async function markNotificationRead(context: AuthContext, notificationId: string) {
  const notification = await ownNotification(context, notificationId);
  if (notification.status === 'UNREAD') {
    await withSqliteRetry(() =>
      prisma.attendanceNotification.update({
        where: { id: notification.id },
        data: { status: 'READ', readAt: new Date() },
      }),
    );
    await withSqliteRetry(() =>
      prisma.announcementRecipient.updateMany({
        where: {
          organizationId: context.user.organizationId,
          notificationId: notification.id,
          readAt: null,
        },
        data: { readAt: new Date() },
      }),
    );
  }
  return { id: notification.id, status: 'READ' };
}

export async function archiveNotification(context: AuthContext, notificationId: string) {
  const notification = await ownNotification(context, notificationId);
  await withSqliteRetry(() =>
    prisma.attendanceNotification.update({
      where: { id: notification.id },
      data: { status: 'ARCHIVED', archivedAt: new Date() },
    }),
  );
  return { id: notification.id, status: 'ARCHIVED' };
}

export async function markAllNotificationsRead(context: AuthContext) {
  const result = await withSqliteRetry(() =>
    prisma.attendanceNotification.updateMany({
      where: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
        status: 'UNREAD',
      },
      data: { status: 'READ', readAt: new Date() },
    }),
  );
  return { updated: result.count };
}

export async function sendInternalNotification(
  context: AuthContext,
  input: {
    branchId: string;
    userIds: string[];
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    category?: string;
    priority?: string;
    entityType?: string | null;
    entityId?: string | null;
    actionUrl?: string | null;
  },
) {
  await requireBranch(context, input.branchId);
  if (input.userIds.length === 0) {
    throw communicationError(400, 'recipient_required', 'At least one recipient is required');
  }
  const users = await withSqliteRetry(() =>
    prisma.user.findMany({
      where: {
        organizationId: context.user.organizationId,
        id: { in: [...new Set(input.userIds)] },
        isActive: true,
        OR: [{ allBranches: true }, { branchAccess: { some: { branchId: input.branchId } } }],
      },
      select: { id: true },
    }),
  );
  if (users.length !== new Set(input.userIds).size) {
    throw communicationError(400, 'invalid_recipient', 'One or more recipients are not accessible');
  }
  const created: string[] = [];
  for (const user of users) {
    const id = await createInAppNotification(prisma, {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      userId: user.id,
      category: input.category ?? 'GENERAL',
      priority: input.priority ?? 'NORMAL',
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      bodyEn: input.bodyEn,
      bodyAr: input.bodyAr,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      actionUrl: input.actionUrl ?? null,
      sourceModule: 'communications',
      dedupeKey: `manual:${input.entityId ?? Date.now()}:${user.id}`,
    });
    if (id) created.push(id);
  }
  return { created: created.length };
}

export async function getNotificationPreferences(context: AuthContext) {
  const preferences = await withSqliteRetry(() =>
    prisma.communicationNotificationPreference.findMany({
      where: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
      },
      select: { category: true, enabled: true },
    }),
  );
  const map = new Map(preferences.map((preference) => [preference.category, preference.enabled]));
  return NOTIFICATION_CATEGORIES.filter(
    (category) => !MANDATORY_NOTIFICATION_CATEGORIES.includes(category),
  ).map((category) => ({ category, enabled: map.get(category) ?? true }));
}

export async function updateNotificationPreferences(
  context: AuthContext,
  preferences: Array<{ category: string; enabled: boolean }>,
) {
  const allowed = new Set<string>(
    NOTIFICATION_CATEGORIES.filter(
      (category) => !MANDATORY_NOTIFICATION_CATEGORIES.includes(category),
    ),
  );
  for (const preference of preferences) {
    if (!allowed.has(preference.category)) {
      throw communicationError(
        400,
        'invalid_preference',
        'This notification category cannot be disabled',
      );
    }
  }
  await withSqliteRetry(() =>
    prisma.$transaction(
      preferences.map((preference) =>
        prisma.communicationNotificationPreference.upsert({
          where: {
            organizationId_userId_category: {
              organizationId: context.user.organizationId,
              userId: context.user.id,
              category: preference.category,
            },
          },
          create: {
            organizationId: context.user.organizationId,
            userId: context.user.id,
            category: preference.category,
            enabled: preference.enabled,
          },
          update: { enabled: preference.enabled },
        }),
      ),
    ),
  );
  return getNotificationPreferences(context);
}
