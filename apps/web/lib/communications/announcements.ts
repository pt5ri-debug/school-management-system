import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { resolveAudienceRecipients, validateAudiences, type AudienceInput } from './audiences';
import {
  ANNOUNCEMENT_TRANSITIONS,
  COMMUNICATIONS_PERMISSIONS,
  type AnnouncementStatus,
} from './constants';
import { createInAppNotification } from './notifications';
import {
  accessibleBranchIds,
  assertPermission,
  communicationError,
  dateRangeFilter,
  nextCommunicationNumber,
  normalizeOptionalText,
  pageParams,
  parseDate,
  recordCommunicationAudit,
  requireBranch,
  type CommunicationClient,
} from './shared';
import { getCommunicationSetting } from './settings';

export interface AnnouncementInput {
  branchId?: string | null;
  titleEn: string;
  titleAr: string;
  contentEn: string;
  contentAr: string;
  category?: string;
  priority?: string;
  publishAt?: string | null;
  expiresAt?: string | null;
  audiences: AudienceInput[];
  attachmentIds?: string[];
}

function assertDates(input: { publishAt?: string | null; expiresAt?: string | null }) {
  const publishAt = input.publishAt ? parseDate(input.publishAt, 'publish date') : null;
  const expiresAt = input.expiresAt ? parseDate(input.expiresAt, 'expiry date') : null;
  if (publishAt && expiresAt && expiresAt <= publishAt) {
    throw communicationError(400, 'invalid_expiry', 'Expiry must be after the publish date');
  }
  return { publishAt, expiresAt };
}

async function assertAttachments(
  client: CommunicationClient,
  context: AuthContext,
  branchId: string | null,
  attachmentIds: string[],
) {
  if (attachmentIds.length === 0) return;
  const attachments = await client.attachment.findMany({
    where: {
      organizationId: context.user.organizationId,
      id: { in: [...new Set(attachmentIds)] },
      ...(branchId ? { branchId } : {}),
    },
    select: { id: true },
  });
  if (attachments.length !== new Set(attachmentIds).size) {
    throw communicationError(
      400,
      'invalid_attachment',
      'One or more attachments are not accessible',
    );
  }
}

export async function createAnnouncement(context: AuthContext, input: AnnouncementInput) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementCreate);
  const branchId = input.branchId ?? null;
  if (branchId) {
    await requireBranch(context, branchId);
  } else if (!context.allBranches) {
    throw communicationError(
      403,
      'organization_announcement_forbidden',
      'Only all-branch administrators can publish organization-wide announcements',
    );
  }
  const { publishAt, expiresAt } = assertDates(input);
  await validateAudiences(context, branchId, input.audiences);
  const setting = branchId ? await getCommunicationSetting(context, branchId) : null;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const referenceBranch = branchId ?? (await accessibleBranchIds(context))[0];
      if (!referenceBranch) {
        throw communicationError(400, 'branch_required', 'An accessible branch is required');
      }
      const reference = await nextCommunicationNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: referenceBranch,
        key: 'announcement',
        prefix: setting?.announcementPrefix ?? 'ANN',
      });
      const announcement = await tx.announcement.create({
        data: {
          organizationId: context.user.organizationId,
          branchId,
          reference,
          titleEn: input.titleEn.trim(),
          titleAr: input.titleAr.trim(),
          contentEn: input.contentEn.trim(),
          contentAr: input.contentAr.trim(),
          category: input.category ?? setting?.defaultCategory ?? 'GENERAL',
          priority: input.priority ?? 'NORMAL',
          publishAt,
          expiresAt,
          authorId: context.user.id,
        },
      });
      await tx.announcementAudience.createMany({
        data: input.audiences.map((audience) => ({
          organizationId: context.user.organizationId,
          announcementId: announcement.id,
          targetType: audience.targetType,
          targetId: audience.targetId ?? null,
          createdBy: context.user.id,
        })),
      });
      await tx.announcementRevision.create({
        data: {
          organizationId: context.user.organizationId,
          announcementId: announcement.id,
          version: 1,
          titleEn: announcement.titleEn,
          titleAr: announcement.titleAr,
          contentEn: announcement.contentEn,
          contentAr: announcement.contentAr,
          category: announcement.category,
          priority: announcement.priority,
          status: announcement.status,
          editedBy: context.user.id,
          reason: 'Initial draft',
        },
      });
      await assertAttachments(tx, context, branchId, input.attachmentIds ?? []);
      if (input.attachmentIds?.length) {
        await tx.announcementAttachment.createMany({
          data: input.attachmentIds.map((attachmentId) => ({
            organizationId: context.user.organizationId,
            announcementId: announcement.id,
            attachmentId,
          })),
        });
      }
      await recordCommunicationAudit(tx, {
        context,
        branchId,
        action: 'communications.announcement.created',
        entityType: 'Announcement',
        entityId: announcement.id,
        details: { reference, audienceCount: input.audiences.length },
      });
      return announcement;
    }),
  );
}

export async function updateAnnouncement(
  context: AuthContext,
  announcementId: string,
  input: Partial<AnnouncementInput> & { reason?: string | null },
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementEdit);
  const announcement = await withSqliteRetry(() =>
    prisma.announcement.findFirst({
      where: { id: announcementId, organizationId: context.user.organizationId },
      include: { audiences: true },
    }),
  );
  if (!announcement) {
    throw communicationError(404, 'announcement_not_found', 'Announcement was not found');
  }
  if (announcement.branchId) await requireBranch(context, announcement.branchId);
  if (announcement.status === 'PUBLISHED' || announcement.status === 'EXPIRED') {
    throw communicationError(
      409,
      'published_announcement_immutable',
      'Published announcements cannot be edited; cancel and reissue with a documented reason',
    );
  }
  if (!['DRAFT', 'SUBMITTED', 'APPROVED'].includes(announcement.status)) {
    throw communicationError(409, 'invalid_announcement_state', 'Announcement cannot be edited');
  }
  const { publishAt, expiresAt } = assertDates({
    publishAt: input.publishAt ?? announcement.publishAt?.toISOString() ?? null,
    expiresAt: input.expiresAt ?? announcement.expiresAt?.toISOString() ?? null,
  });
  if (input.audiences) {
    await validateAudiences(context, announcement.branchId, input.audiences);
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.announcement.update({
        where: { id: announcement.id },
        data: {
          titleEn: input.titleEn?.trim(),
          titleAr: input.titleAr?.trim(),
          contentEn: input.contentEn?.trim(),
          contentAr: input.contentAr?.trim(),
          category: input.category,
          priority: input.priority,
          publishAt,
          expiresAt,
          currentVersion: { increment: 1 },
        },
      });
      if (input.audiences) {
        await tx.announcementAudience.deleteMany({
          where: { organizationId: context.user.organizationId, announcementId: announcement.id },
        });
        await tx.announcementAudience.createMany({
          data: input.audiences.map((audience) => ({
            organizationId: context.user.organizationId,
            announcementId: announcement.id,
            targetType: audience.targetType,
            targetId: audience.targetId ?? null,
            createdBy: context.user.id,
          })),
        });
      }
      if (input.attachmentIds) {
        await assertAttachments(tx, context, announcement.branchId, input.attachmentIds);
        await tx.announcementAttachment.deleteMany({
          where: { organizationId: context.user.organizationId, announcementId: announcement.id },
        });
        if (input.attachmentIds.length > 0) {
          await tx.announcementAttachment.createMany({
            data: input.attachmentIds.map((attachmentId) => ({
              organizationId: context.user.organizationId,
              announcementId: announcement.id,
              attachmentId,
            })),
          });
        }
      }
      await tx.announcementRevision.create({
        data: {
          organizationId: context.user.organizationId,
          announcementId: announcement.id,
          version: updated.currentVersion,
          titleEn: updated.titleEn,
          titleAr: updated.titleAr,
          contentEn: updated.contentEn,
          contentAr: updated.contentAr,
          category: updated.category,
          priority: updated.priority,
          status: updated.status,
          editedBy: context.user.id,
          reason: normalizeOptionalText(input.reason) ?? 'Updated before publication',
        },
      });
      await recordCommunicationAudit(tx, {
        context,
        branchId: announcement.branchId,
        action: 'communications.announcement.updated',
        entityType: 'Announcement',
        entityId: announcement.id,
        details: {
          fromStatus: announcement.status,
          version: updated.currentVersion,
          reason: normalizeOptionalText(input.reason),
        },
      });
      return updated;
    }),
  );
}

async function createRecipientNotifications(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  announcement: {
    id: string;
    organizationId: string;
    branchId: string | null;
    titleEn: string;
    titleAr: string;
    contentEn: string;
    contentAr: string;
    category: string;
    priority: string;
    expiresAt: Date | null;
  },
) {
  const audiences = await tx.announcementAudience.findMany({
    where: { organizationId: context.user.organizationId, announcementId: announcement.id },
    select: { targetType: true, targetId: true },
  });
  const recipients = await resolveAudienceRecipients(
    tx,
    context.user.organizationId,
    announcement.branchId,
    audiences,
  );
  if (recipients.length === 0) {
    throw communicationError(
      409,
      'announcement_has_no_recipients',
      'No active recipients match the selected audience',
    );
  }
  let delivered = 0;
  for (const recipient of recipients) {
    const notificationId = await createInAppNotification(tx, {
      organizationId: context.user.organizationId,
      branchId: announcement.branchId,
      userId: recipient.userId,
      studentId: recipient.studentId,
      category: 'ANNOUNCEMENT',
      priority: announcement.priority,
      titleEn: announcement.titleEn,
      titleAr: announcement.titleAr,
      bodyEn: announcement.contentEn,
      bodyAr: announcement.contentAr,
      entityType: 'Announcement',
      entityId: announcement.id,
      actionUrl: `/notifications?announcement=${announcement.id}`,
      sourceModule: 'communications',
      dedupeKey: `announcement:${announcement.id}:${recipient.userId}`,
      expiresAt: announcement.expiresAt,
    });
    if (!notificationId) continue;
    await tx.announcementRecipient.upsert({
      where: {
        organizationId_announcementId_userId: {
          organizationId: context.user.organizationId,
          announcementId: announcement.id,
          userId: recipient.userId,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        announcementId: announcement.id,
        userId: recipient.userId,
        notificationId,
        deliveredAt: new Date(),
      },
      update: { notificationId },
    });
    delivered += 1;
  }
  return delivered;
}

async function setAnnouncementStatus(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  announcement: { id: string; branchId: string | null; status: string },
  toStatus: AnnouncementStatus,
  reason: string | null,
  details: Record<string, unknown> = {},
) {
  await tx.announcementStatusHistory.create({
    data: {
      organizationId: context.user.organizationId,
      announcementId: announcement.id,
      fromStatus: announcement.status,
      toStatus,
      reason,
      actorId: context.user.id,
    },
  });
  await recordCommunicationAudit(tx, {
    context,
    branchId: announcement.branchId,
    action: `communications.announcement.${toStatus.toLowerCase()}`,
    entityType: 'Announcement',
    entityId: announcement.id,
    details: { fromStatus: announcement.status, toStatus, reason, ...details },
  });
}

export async function transitionAnnouncement(
  context: AuthContext,
  announcementId: string,
  input: { action: string; reason?: string | null; publishAt?: string | null },
) {
  const announcement = await withSqliteRetry(() =>
    prisma.announcement.findFirst({
      where: { id: announcementId, organizationId: context.user.organizationId },
    }),
  );
  if (!announcement) {
    throw communicationError(404, 'announcement_not_found', 'Announcement was not found');
  }
  if (announcement.branchId) await requireBranch(context, announcement.branchId);
  const reason = normalizeOptionalText(input.reason);
  if (input.action === 'submit') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementSubmit);
    const setting = announcement.branchId
      ? await getCommunicationSetting(context, announcement.branchId)
      : null;
    const toStatus: AnnouncementStatus =
      setting?.requireAnnouncementApproval === false ? 'APPROVED' : 'SUBMITTED';
    if (!ANNOUNCEMENT_TRANSITIONS[announcement.status as AnnouncementStatus]?.includes(toStatus)) {
      throw communicationError(409, 'invalid_transition', 'Announcement cannot be submitted');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.announcement.updateMany({
          where: { id: announcement.id, status: announcement.status },
          data: {
            status: toStatus,
            submittedAt: new Date(),
            ...(toStatus === 'APPROVED'
              ? { approvedBy: context.user.id, approvedAt: new Date() }
              : {}),
          },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The announcement changed; reload and try again',
          );
        }
        const updated = await tx.announcement.findUniqueOrThrow({ where: { id: announcement.id } });
        await setAnnouncementStatus(tx, context, announcement, toStatus, reason, {
          autoApproved: toStatus === 'APPROVED',
        });
        return updated;
      }),
    );
  }
  if (input.action === 'approve') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementApprove);
    if (announcement.status !== 'SUBMITTED') {
      throw communicationError(
        409,
        'invalid_transition',
        'Only submitted announcements can be approved',
      );
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.announcement.updateMany({
          where: { id: announcement.id, status: announcement.status },
          data: { status: 'APPROVED', approvedBy: context.user.id, approvedAt: new Date() },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The announcement changed; reload and try again',
          );
        }
        const updated = await tx.announcement.findUniqueOrThrow({ where: { id: announcement.id } });
        await setAnnouncementStatus(tx, context, announcement, 'APPROVED', reason);
        return updated;
      }),
    );
  }
  if (input.action === 'reject') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementApprove);
    if (announcement.status !== 'SUBMITTED') {
      throw communicationError(
        409,
        'invalid_transition',
        'Only submitted announcements can be rejected',
      );
    }
    if (!reason) throw communicationError(400, 'reason_required', 'A rejection reason is required');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.announcement.updateMany({
          where: { id: announcement.id, status: announcement.status },
          data: { status: 'DRAFT', rejectionReason: reason },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The announcement changed; reload and try again',
          );
        }
        const updated = await tx.announcement.findUniqueOrThrow({ where: { id: announcement.id } });
        await setAnnouncementStatus(tx, context, announcement, 'DRAFT', reason);
        return updated;
      }),
    );
  }
  if (input.action === 'schedule' || input.action === 'publish') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementPublish);
    if (!['APPROVED', 'SCHEDULED'].includes(announcement.status)) {
      throw communicationError(
        409,
        'invalid_transition',
        'Announcement is not ready for publication',
      );
    }
    const publishAt = input.publishAt
      ? parseDate(input.publishAt, 'publish date')
      : announcement.publishAt;
    if (publishAt && publishAt.getTime() > Date.now() + 1000) {
      return withSqliteRetry(() =>
        prisma.$transaction(async (tx) => {
          const updated = await tx.announcement.update({
            where: { id: announcement.id },
            data: {
              status: 'SCHEDULED',
              publishAt,
              approvedBy: context.user.id,
              approvedAt: new Date(),
            },
          });
          await setAnnouncementStatus(tx, context, announcement, 'SCHEDULED', reason, {
            publishAt,
          });
          return updated;
        }),
      );
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const now = new Date();
        const changed = await tx.announcement.updateMany({
          where: { id: announcement.id, status: announcement.status },
          data: {
            status: 'PUBLISHED',
            publishAt: announcement.publishAt ?? now,
            publishedAt: now,
            approvedBy: announcement.approvedBy ?? context.user.id,
            approvedAt: announcement.approvedAt ?? now,
          },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The announcement changed; reload and try again',
          );
        }
        const updated = await tx.announcement.findUniqueOrThrow({ where: { id: announcement.id } });
        const delivered = await createRecipientNotifications(tx, context, updated);
        await setAnnouncementStatus(tx, context, announcement, 'PUBLISHED', reason, {
          recipients: delivered,
        });
        return { ...updated, recipientsDelivered: delivered };
      }),
    );
  }
  if (input.action === 'cancel') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementCancel);
    if (
      !['DRAFT', 'SUBMITTED', 'APPROVED', 'SCHEDULED', 'PUBLISHED'].includes(announcement.status)
    ) {
      throw communicationError(409, 'invalid_transition', 'Announcement cannot be cancelled');
    }
    if (!reason)
      throw communicationError(400, 'reason_required', 'A cancellation reason is required');
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.announcement.updateMany({
          where: { id: announcement.id, status: announcement.status },
          data: { status: 'CANCELLED', cancelledAt: new Date() },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The announcement changed; reload and try again',
          );
        }
        const updated = await tx.announcement.findUniqueOrThrow({ where: { id: announcement.id } });
        await tx.attendanceNotification.updateMany({
          where: {
            organizationId: context.user.organizationId,
            entityType: 'Announcement',
            entityId: announcement.id,
            status: { in: ['UNREAD', 'READ'] },
          },
          data: { status: 'EXPIRED', expiresAt: new Date() },
        });
        await setAnnouncementStatus(tx, context, announcement, 'CANCELLED', reason);
        return updated;
      }),
    );
  }
  if (input.action === 'archive') {
    assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementEdit);
    if (!['EXPIRED', 'CANCELLED'].includes(announcement.status)) {
      throw communicationError(
        409,
        'invalid_transition',
        'Only expired or cancelled announcements can be archived',
      );
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.announcement.updateMany({
          where: { id: announcement.id, status: announcement.status },
          data: { status: 'ARCHIVED', archivedAt: new Date() },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The announcement changed; reload and try again',
          );
        }
        const updated = await tx.announcement.findUniqueOrThrow({ where: { id: announcement.id } });
        await setAnnouncementStatus(tx, context, announcement, 'ARCHIVED', reason);
        return updated;
      }),
    );
  }
  throw communicationError(400, 'invalid_action', 'Announcement action is not supported');
}

export async function dispatchDueAnnouncements(context: AuthContext) {
  if (
    !context.permissions.has(COMMUNICATIONS_PERMISSIONS.announcementPublish) &&
    !context.permissions.has(COMMUNICATIONS_PERMISSIONS.dashboardView)
  ) {
    throw communicationError(403, 'forbidden', 'You cannot dispatch announcements');
  }
  const branchIds = await accessibleBranchIds(context);
  const now = new Date();
  const due = await withSqliteRetry(() =>
    prisma.announcement.findMany({
      where: {
        organizationId: context.user.organizationId,
        status: { in: ['APPROVED', 'SCHEDULED'] },
        publishAt: { lte: now },
        OR: [{ branchId: null }, { branchId: { in: branchIds } }],
      },
      select: { id: true, branchId: true },
      take: 50,
    }),
  );
  const expired = await withSqliteRetry(() =>
    prisma.announcement.findMany({
      where: {
        organizationId: context.user.organizationId,
        status: 'PUBLISHED',
        expiresAt: { lte: now },
        OR: [{ branchId: null }, { branchId: { in: branchIds } }],
      },
      select: { id: true, branchId: true, status: true },
      take: 100,
    }),
  );
  let published = 0;
  for (const item of due) {
    try {
      await transitionAnnouncement(context, item.id, { action: 'publish' });
      published += 1;
    } catch {
      // A single invalid audience must not stop the rest of the local scheduler.
    }
  }
  let expiredCount = 0;
  for (const item of expired) {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.announcement.update({
          where: { id: item.id },
          data: { status: 'EXPIRED' },
        });
        await tx.attendanceNotification.updateMany({
          where: {
            organizationId: context.user.organizationId,
            entityType: 'Announcement',
            entityId: item.id,
            status: { in: ['UNREAD', 'READ'] },
          },
          data: { status: 'EXPIRED', expiresAt: now },
        });
        await setAnnouncementStatus(tx, context, item, 'EXPIRED', 'Expired automatically');
      }),
    );
    expiredCount += 1;
  }
  return { published, expired: expiredCount };
}

export async function listAnnouncements(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    category?: string;
    search?: string;
    page?: number;
    pageSize?: number;
    from?: string;
    to?: string;
  } = {},
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where: Prisma.AnnouncementWhereInput = {
    organizationId: context.user.organizationId,
    OR: [{ branchId: null }, { branchId: { in: branchIds } }],
    ...(query.status ? { status: query.status } : {}),
    ...(query.category ? { category: query.category } : {}),
    ...(query.search
      ? {
          OR: [
            { reference: { contains: query.search } },
            { titleEn: { contains: query.search } },
            { titleAr: { contains: query.search } },
          ],
        }
      : {}),
  };
  const range = dateRangeFilter(query.from, query.to);
  if (range) where.createdAt = range;
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.announcement.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          author: { select: { id: true, nameEn: true, nameAr: true } },
          _count: { select: { recipients: true, attachments: true } },
        },
      }),
    ),
    withSqliteRetry(() => prisma.announcement.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function getAnnouncement(context: AuthContext, announcementId: string) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementView);
  const announcement = await withSqliteRetry(() =>
    prisma.announcement.findFirst({
      where: { id: announcementId, organizationId: context.user.organizationId },
      include: {
        author: { select: { id: true, nameEn: true, nameAr: true } },
        approver: { select: { id: true, nameEn: true, nameAr: true } },
        audiences: true,
        revisions: { orderBy: { version: 'desc' } },
        statusHistory: { orderBy: { createdAt: 'desc' } },
        attachments: {
          include: {
            attachment: {
              select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
            },
          },
        },
        _count: { select: { recipients: true } },
      },
    }),
  );
  if (!announcement) {
    throw communicationError(404, 'announcement_not_found', 'Announcement was not found');
  }
  if (announcement.branchId) await requireBranch(context, announcement.branchId);
  return announcement;
}

export async function linkAnnouncementAttachment(
  context: AuthContext,
  announcementId: string,
  attachmentId: string,
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.announcementEdit);
  const announcement = await getAnnouncement(context, announcementId);
  if (['PUBLISHED', 'EXPIRED', 'ARCHIVED'].includes(announcement.status)) {
    throw communicationError(
      409,
      'attachment_locked',
      'Published announcement attachments are locked',
    );
  }
  await assertAttachments(prisma, context, announcement.branchId, [attachmentId]);
  const link = await withSqliteRetry(() =>
    prisma.announcementAttachment.upsert({
      where: {
        organizationId_announcementId_attachmentId: {
          organizationId: context.user.organizationId,
          announcementId,
          attachmentId,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        announcementId,
        attachmentId,
      },
      update: {},
    }),
  );
  await withSqliteRetry(() =>
    recordCommunicationAudit(prisma, {
      context,
      branchId: announcement.branchId,
      action: 'communications.announcement.attachment.linked',
      entityType: 'Announcement',
      entityId: announcementId,
      details: { attachmentId },
    }),
  );
  return link;
}
