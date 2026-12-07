import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';

type NotificationClient =
  | Pick<
      PrismaClient,
      'user' | 'personProfile' | 'guardianStudentLink' | 'attendanceNotification' | 'student'
    >
  | Prisma.TransactionClient;

export interface TransportationNotificationInput {
  organizationId: string;
  branchId: string;
  userId: string;
  studentId?: string | null;
  type: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  entityType: string;
  entityId: string;
  dedupeKey: string;
}

export async function createTransportationNotification(
  client: NotificationClient,
  input: TransportationNotificationInput,
): Promise<void> {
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
      entityType: input.entityType,
      entityId: input.entityId,
      dedupeKey: input.dedupeKey,
    },
    update: {},
  });
}

export async function transportationGuardianRecipients(
  client: NotificationClient,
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

export async function notifyTransportationGuardians(
  client: NotificationClient,
  input: {
    organizationId: string;
    branchId: string;
    studentId: string;
    studentNameEn: string;
    studentNameAr?: string | null;
    type: string;
    titleEn: string;
    titleAr: string;
    bodyEn: string;
    bodyAr: string;
    entityType: string;
    entityId: string;
    dedupeKey: string;
  },
): Promise<void> {
  const recipients = await transportationGuardianRecipients(
    client,
    input.organizationId,
    input.studentId,
  );
  for (const userId of recipients) {
    await createTransportationNotification(client, {
      organizationId: input.organizationId,
      branchId: input.branchId,
      userId,
      studentId: input.studentId,
      type: input.type,
      titleEn: input.titleEn,
      titleAr: input.titleAr,
      bodyEn: input.bodyEn,
      bodyAr: input.bodyAr,
      entityType: input.entityType,
      entityId: input.entityId,
      dedupeKey: `${input.dedupeKey}:${userId}`,
    });
  }
}
