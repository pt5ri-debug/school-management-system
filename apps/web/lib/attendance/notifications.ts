import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { dateKey } from './dates';
import { normalizePage, notFound, toPage, type Page } from './shared';

type Client =
  | Pick<
      PrismaClient,
      'user' | 'personProfile' | 'guardianStudentLink' | 'attendanceNotification' | 'student'
    >
  | Prisma.TransactionClient;

export interface NotificationInput {
  organizationId: string;
  branchId: string | null;
  userId: string;
  studentId?: string | null;
  type: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  entityType?: string | null;
  entityId?: string | null;
  dedupeKey: string;
}

export async function createNotification(client: Client, input: NotificationInput): Promise<void> {
  await client.attendanceNotification.upsert({
    where: {
      organizationId_userId_dedupeKey: {
        organizationId: input.organizationId,
        userId: input.userId,
        dedupeKey: input.dedupeKey,
      },
    },
    create: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      userId: input.userId,
      studentId: input.studentId ?? null,
      type: input.type,
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      bodyEn: input.bodyEn,
      bodyAr: input.bodyAr,
      entityType: input.entityType ?? null,
      entityId: input.entityId ?? null,
      dedupeKey: input.dedupeKey,
    },
    update: {},
  });
}

export async function guardianRecipientIds(
  client: Client,
  organizationId: string,
  studentId: string,
): Promise<string[]> {
  const student = await client.student.findFirst({
    where: { organizationId, id: studentId },
    select: { personProfileId: true },
  });
  if (!student) return [];
  const links = await client.guardianStudentLink.findMany({
    where: {
      organizationId,
      studentProfileId: student.personProfileId,
      canReceiveCommunications: true,
    },
    select: { guardianProfileId: true },
  });
  if (links.length === 0) return [];
  const profiles = await client.personProfile.findMany({
    where: {
      organizationId,
      id: { in: links.map((link) => link.guardianProfileId) },
      profileType: 'GUARDIAN',
    },
    select: { user: { select: { id: true, isActive: true } } },
  });
  return profiles
    .map((profile) => profile.user)
    .filter((user): user is { id: string; isActive: boolean } => Boolean(user?.isActive))
    .map((user) => user.id);
}

export async function attendanceReviewerIds(
  client: Client,
  organizationId: string,
  branchId: string,
): Promise<string[]> {
  const users = await client.user.findMany({
    where: {
      organizationId,
      isActive: true,
      OR: [{ allBranches: true }, { branchAccess: { some: { branchId } } }],
      roles: {
        some: {
          role: {
            isActive: true,
            rolePermissions: {
              some: { permission: { code: 'attendance.excuse.review' } },
            },
          },
        },
      },
    },
    select: { id: true },
  });
  return users.map((user) => user.id);
}

export async function notifyAttendanceStatus(
  client: Client,
  input: {
    organizationId: string;
    branchId: string;
    studentId: string;
    studentNameEn: string;
    studentNameAr: string | null;
    recordId: string;
    date: Date;
    status: 'ABSENT' | 'LATE' | 'EARLY_LEAVE';
    notifyGuardians: boolean;
  },
): Promise<void> {
  if (!input.notifyGuardians) return;
  const recipients = await guardianRecipientIds(client, input.organizationId, input.studentId);
  if (recipients.length === 0) return;
  const labels = {
    ABSENT: { en: 'Absence recorded', ar: 'تم تسجيل غياب' },
    LATE: { en: 'Late arrival recorded', ar: 'تم تسجيل تأخر' },
    EARLY_LEAVE: { en: 'Early departure recorded', ar: 'تم تسجيل انصراف مبكر' },
  }[input.status];
  const bodyEn = `${input.studentNameEn} was marked ${input.status.toLowerCase().replace('_', ' ')} on ${dateKey(input.date)}.`;
  const bodyAr = `${input.studentNameAr || input.studentNameEn} تم تسجيله ${input.status === 'ABSENT' ? 'غائباً' : input.status === 'LATE' ? 'متأخراً' : 'منصرفاً مبكراً'} بتاريخ ${dateKey(input.date)}.`;
  for (const userId of recipients) {
    await createNotification(client, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      userId,
      studentId: input.studentId,
      type: `ATTENDANCE_${input.status}`,
      titleEn: labels.en,
      titleAr: labels.ar,
      bodyEn,
      bodyAr,
      entityType: 'AttendanceRecord',
      entityId: input.recordId,
      dedupeKey: `attendance:${input.recordId}:${input.status}:${userId}`,
    });
  }
}

export async function notifyExcuseSubmitted(
  client: Client,
  input: {
    organizationId: string;
    branchId: string;
    excuseId: string;
    studentId: string;
    studentNameEn: string;
    studentNameAr: string | null;
    submittedBy: string;
  },
): Promise<void> {
  const recipients = await attendanceReviewerIds(client, input.organizationId, input.branchId);
  for (const userId of recipients) {
    if (userId === input.submittedBy) continue;
    await createNotification(client, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      userId,
      studentId: input.studentId,
      type: 'EXCUSE_SUBMITTED',
      titleEn: 'Absence excuse submitted',
      titleAr: 'تم تقديم عذر غياب',
      bodyEn: `An absence excuse was submitted for ${input.studentNameEn}.`,
      bodyAr: `تم تقديم عذر غياب للطالب ${input.studentNameAr || input.studentNameEn}.`,
      entityType: 'AttendanceExcuse',
      entityId: input.excuseId,
      dedupeKey: `excuse:${input.excuseId}:submitted:${userId}`,
    });
  }
}

export async function notifyExcuseDecision(
  client: Client,
  input: {
    organizationId: string;
    branchId: string;
    excuseId: string;
    studentId: string;
    studentNameEn: string;
    studentNameAr: string | null;
    recipientUserId: string;
    status: string;
  },
): Promise<void> {
  const approved = input.status === 'APPROVED';
  await createNotification(client, {
    organizationId: input.organizationId,
    branchId: input.branchId,
    userId: input.recipientUserId,
    studentId: input.studentId,
    type: approved ? 'EXCUSE_APPROVED' : 'EXCUSE_REJECTED',
    titleEn: approved ? 'Absence excuse approved' : 'Absence excuse decision',
    titleAr: approved ? 'تم اعتماد عذر الغياب' : 'قرار عذر الغياب',
    bodyEn: `The absence excuse for ${input.studentNameEn} is now ${input.status}.`,
    bodyAr: `أصبح عذر الغياب للطالب ${input.studentNameAr || input.studentNameEn} بحالة ${input.status}.`,
    entityType: 'AttendanceExcuse',
    entityId: input.excuseId,
    dedupeKey: `excuse:${input.excuseId}:decision:${input.status}:${input.recipientUserId}`,
  });
}

export interface NotificationView {
  id: string;
  type: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  status: string;
  readAt: string | null;
  createdAt: string;
}

export async function listMyNotifications(
  context: AuthContext,
  query: { status?: 'UNREAD' | 'READ'; page?: number; pageSize?: number },
): Promise<Page<NotificationView>> {
  const { page, pageSize, skip } = normalizePage(query);
  const where = {
    organizationId: context.user.organizationId,
    userId: context.user.id,
    ...(query.status ? { status: query.status } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.attendanceNotification.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.attendanceNotification.count({ where })),
  ]);
  return toPage(
    items.map((item) => ({
      id: item.id,
      type: item.type,
      titleEn: item.titleEn,
      titleAr: item.titleAr,
      bodyEn: item.bodyEn,
      bodyAr: item.bodyAr,
      status: item.status,
      readAt: item.readAt?.toISOString() ?? null,
      createdAt: item.createdAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  );
}

export async function markNotificationRead(
  context: AuthContext,
  notificationId: string,
): Promise<void> {
  const updated = await withSqliteRetry(() =>
    prisma.attendanceNotification.updateMany({
      where: {
        id: notificationId,
        organizationId: context.user.organizationId,
        userId: context.user.id,
        status: 'UNREAD',
      },
      data: { status: 'READ', readAt: new Date() },
    }),
  );
  if (updated.count === 0) {
    const exists = await withSqliteRetry(() =>
      prisma.attendanceNotification.findFirst({
        where: {
          id: notificationId,
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
        select: { id: true },
      }),
    );
    if (!exists) throw notFound('Notification was not found');
  }
}
