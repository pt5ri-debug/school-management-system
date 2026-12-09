import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { resolveAudienceRecipients, validateAudiences, type AudienceInput } from './audiences';
import { COMMUNICATIONS_PERMISSIONS } from './constants';
import { createInAppNotification } from './notifications';
import {
  accessibleBranchIds,
  assertPermission,
  communicationError,
  normalizeOptionalText,
  pageParams,
  parseDate,
  recordCommunicationAudit,
  requireBranch,
} from './shared';

export interface EventInput {
  branchId: string;
  academicYearId?: string | null;
  titleEn: string;
  titleAr: string;
  descriptionEn?: string | null;
  descriptionAr?: string | null;
  category?: string;
  location?: string | null;
  startsAt: string;
  endsAt: string;
  reminderAt?: string | null;
  audiences: AudienceInput[];
  attachmentIds?: string[];
}

function assertEventDates(input: { startsAt: string; endsAt: string; reminderAt?: string | null }) {
  const startsAt = parseDate(input.startsAt, 'start date');
  const endsAt = parseDate(input.endsAt, 'end date');
  if (endsAt <= startsAt) {
    throw communicationError(400, 'invalid_event_dates', 'Event end must be after the start');
  }
  const reminderAt = input.reminderAt ? parseDate(input.reminderAt, 'reminder date') : null;
  if (reminderAt && reminderAt > startsAt) {
    throw communicationError(400, 'invalid_reminder', 'Reminder must be before the event starts');
  }
  return { startsAt, endsAt, reminderAt };
}

async function assertAttachments(context: AuthContext, branchId: string, attachmentIds: string[]) {
  if (attachmentIds.length === 0) return;
  const attachments = await withSqliteRetry(() =>
    prisma.attachment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId,
        id: { in: [...new Set(attachmentIds)] },
      },
      select: { id: true },
    }),
  );
  if (attachments.length !== new Set(attachmentIds).size) {
    throw communicationError(
      400,
      'invalid_attachment',
      'One or more attachments are not accessible',
    );
  }
}

export async function createEvent(context: AuthContext, input: EventInput) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.eventManage);
  await requireBranch(context, input.branchId);
  const { startsAt, endsAt, reminderAt } = assertEventDates(input);
  await validateAudiences(context, input.branchId, input.audiences);
  if (input.academicYearId) {
    const year = await withSqliteRetry(() =>
      prisma.academicYear.findFirst({
        where: {
          organizationId: context.user.organizationId,
          id: input.academicYearId ?? undefined,
        },
        select: { id: true },
      }),
    );
    if (!year)
      throw communicationError(404, 'academic_year_not_found', 'Academic year was not found');
  }
  await assertAttachments(context, input.branchId, input.attachmentIds ?? []);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const calendarEvent = await tx.academicCalendarEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicYearId: input.academicYearId ?? null,
          titleEn: input.titleEn.trim(),
          titleAr: input.titleAr.trim(),
          descriptionEn: normalizeOptionalText(input.descriptionEn),
          descriptionAr: normalizeOptionalText(input.descriptionAr),
          eventType: 'EVENT',
          startsOn: new Date(
            Date.UTC(startsAt.getUTCFullYear(), startsAt.getUTCMonth(), startsAt.getUTCDate()),
          ),
          endsOn: new Date(
            Date.UTC(endsAt.getUTCFullYear(), endsAt.getUTCMonth(), endsAt.getUTCDate()),
          ),
        },
      });
      const event = await tx.communicationEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          academicCalendarEventId: calendarEvent.id,
          category: input.category ?? 'EVENT',
          location: normalizeOptionalText(input.location),
          organizerUserId: context.user.id,
          reminderAt,
          createdBy: context.user.id,
        },
      });
      await tx.communicationEventAudience.createMany({
        data: input.audiences.map((audience) => ({
          organizationId: context.user.organizationId,
          eventId: event.id,
          targetType: audience.targetType,
          targetId: audience.targetId ?? null,
          createdBy: context.user.id,
        })),
      });
      if (input.attachmentIds?.length) {
        await tx.communicationEventAttachment.createMany({
          data: input.attachmentIds.map((attachmentId) => ({
            organizationId: context.user.organizationId,
            eventId: event.id,
            attachmentId,
          })),
        });
      }
      await recordCommunicationAudit(tx, {
        context,
        branchId: input.branchId,
        action: 'communications.event.created',
        entityType: 'CommunicationEvent',
        entityId: event.id,
        details: { calendarEventId: calendarEvent.id, startsAt, endsAt, reminderAt },
      });
      return { ...event, calendarEvent };
    }),
  );
}

export async function updateEvent(
  context: AuthContext,
  eventId: string,
  input: Partial<EventInput>,
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.eventManage);
  const event = await withSqliteRetry(() =>
    prisma.communicationEvent.findFirst({
      where: { id: eventId, organizationId: context.user.organizationId },
      include: { calendarEvent: true },
    }),
  );
  if (!event) throw communicationError(404, 'event_not_found', 'Event was not found');
  await requireBranch(context, event.branchId);
  if (event.publicationStatus !== 'DRAFT') {
    throw communicationError(409, 'published_event_immutable', 'Published events cannot be edited');
  }
  if (input.branchId && input.branchId !== event.branchId) {
    throw communicationError(400, 'branch_change_forbidden', 'Event branch cannot be changed');
  }
  const dates = assertEventDates({
    startsAt: input.startsAt ?? event.calendarEvent.startsOn.toISOString(),
    endsAt: input.endsAt ?? event.calendarEvent.endsOn.toISOString(),
    reminderAt: input.reminderAt ?? event.reminderAt?.toISOString() ?? null,
  });
  if (input.audiences) await validateAudiences(context, event.branchId, input.audiences);
  if (input.attachmentIds) await assertAttachments(context, event.branchId, input.attachmentIds);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const calendarEvent = await tx.academicCalendarEvent.update({
        where: { id: event.academicCalendarEventId },
        data: {
          titleEn: input.titleEn?.trim(),
          titleAr: input.titleAr?.trim(),
          descriptionEn:
            input.descriptionEn === undefined
              ? undefined
              : normalizeOptionalText(input.descriptionEn),
          descriptionAr:
            input.descriptionAr === undefined
              ? undefined
              : normalizeOptionalText(input.descriptionAr),
          startsOn: dates.startsAt,
          endsOn: dates.endsAt,
        },
      });
      const updated = await tx.communicationEvent.update({
        where: { id: event.id },
        data: {
          category: input.category,
          location:
            input.location === undefined ? undefined : normalizeOptionalText(input.location),
          reminderAt: dates.reminderAt,
          updatedBy: context.user.id,
        },
      });
      if (input.audiences) {
        await tx.communicationEventAudience.deleteMany({
          where: { organizationId: context.user.organizationId, eventId: event.id },
        });
        await tx.communicationEventAudience.createMany({
          data: input.audiences.map((audience) => ({
            organizationId: context.user.organizationId,
            eventId: event.id,
            targetType: audience.targetType,
            targetId: audience.targetId ?? null,
            createdBy: context.user.id,
          })),
        });
      }
      if (input.attachmentIds) {
        await tx.communicationEventAttachment.deleteMany({
          where: { organizationId: context.user.organizationId, eventId: event.id },
        });
        if (input.attachmentIds.length > 0) {
          await tx.communicationEventAttachment.createMany({
            data: input.attachmentIds.map((attachmentId) => ({
              organizationId: context.user.organizationId,
              eventId: event.id,
              attachmentId,
            })),
          });
        }
      }
      await recordCommunicationAudit(tx, {
        context,
        branchId: event.branchId,
        action: 'communications.event.updated',
        entityType: 'CommunicationEvent',
        entityId: event.id,
        details: { category: input.category },
      });
      return { ...updated, calendarEvent };
    }),
  );
}

async function eventRecipients(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  event: { id: string; branchId: string },
) {
  const audiences = await tx.communicationEventAudience.findMany({
    where: { organizationId: context.user.organizationId, eventId: event.id },
    select: { targetType: true, targetId: true },
  });
  return resolveAudienceRecipients(tx, context.user.organizationId, event.branchId, audiences);
}

async function createEventNotifications(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  event: {
    id: string;
    branchId: string;
    calendarEvent: {
      titleEn: string;
      titleAr: string;
      descriptionEn: string | null;
      descriptionAr: string | null;
      startsOn: Date;
    };
  },
  reminder: boolean,
) {
  const recipients = await eventRecipients(tx, context, event);
  if (recipients.length === 0) {
    throw communicationError(
      409,
      'event_has_no_recipients',
      'No active recipients match the audience',
    );
  }
  const startsOn = event.calendarEvent.startsOn.toISOString().slice(0, 10);
  let delivered = 0;
  for (const recipient of recipients) {
    const notificationId = await createInAppNotification(tx, {
      organizationId: context.user.organizationId,
      branchId: event.branchId,
      userId: recipient.userId,
      studentId: recipient.studentId,
      category: 'EVENT',
      priority: reminder ? 'HIGH' : 'NORMAL',
      titleEn: reminder ? `Reminder: ${event.calendarEvent.titleEn}` : event.calendarEvent.titleEn,
      titleAr: reminder ? `تذكير: ${event.calendarEvent.titleAr}` : event.calendarEvent.titleAr,
      bodyEn: `${event.calendarEvent.descriptionEn ?? event.calendarEvent.titleEn} — ${startsOn}`,
      bodyAr: `${event.calendarEvent.descriptionAr ?? event.calendarEvent.titleAr} — ${startsOn}`,
      entityType: 'CommunicationEvent',
      entityId: event.id,
      actionUrl: `/notifications?event=${event.id}`,
      sourceModule: 'communications',
      dedupeKey: `event:${event.id}:${recipient.userId}:${reminder ? 'reminder' : 'published'}`,
    });
    if (notificationId) delivered += 1;
  }
  return delivered;
}

export async function transitionEvent(
  context: AuthContext,
  eventId: string,
  input: { action: string; reason?: string | null },
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.eventManage);
  const event = await withSqliteRetry(() =>
    prisma.communicationEvent.findFirst({
      where: { id: eventId, organizationId: context.user.organizationId },
      include: { calendarEvent: true },
    }),
  );
  if (!event) throw communicationError(404, 'event_not_found', 'Event was not found');
  await requireBranch(context, event.branchId);
  if (input.action === 'publish') {
    if (event.publicationStatus !== 'DRAFT') {
      throw communicationError(409, 'invalid_transition', 'Only draft events can be published');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const delivered = await createEventNotifications(tx, context, event, false);
        const changed = await tx.communicationEvent.updateMany({
          where: { id: event.id, publicationStatus: 'DRAFT' },
          data: { publicationStatus: 'PUBLISHED', publishedAt: new Date() },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The event changed; reload and try again',
          );
        }
        const updated = await tx.communicationEvent.findUniqueOrThrow({ where: { id: event.id } });
        await recordCommunicationAudit(tx, {
          context,
          branchId: event.branchId,
          action: 'communications.event.published',
          entityType: 'CommunicationEvent',
          entityId: event.id,
          details: { recipients: delivered },
        });
        return { ...updated, recipientsDelivered: delivered };
      }),
    );
  }
  if (input.action === 'cancel') {
    if (!['DRAFT', 'PUBLISHED'].includes(event.publicationStatus)) {
      throw communicationError(409, 'invalid_transition', 'Event cannot be cancelled');
    }
    if (!normalizeOptionalText(input.reason)) {
      throw communicationError(400, 'reason_required', 'A cancellation reason is required');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.communicationEvent.updateMany({
          where: { id: event.id, publicationStatus: event.publicationStatus },
          data: { publicationStatus: 'CANCELLED' },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The event changed; reload and try again',
          );
        }
        const updated = await tx.communicationEvent.findUniqueOrThrow({ where: { id: event.id } });
        await tx.academicCalendarEvent.update({
          where: { id: event.academicCalendarEventId },
          data: { isActive: false },
        });
        await recordCommunicationAudit(tx, {
          context,
          branchId: event.branchId,
          action: 'communications.event.cancelled',
          entityType: 'CommunicationEvent',
          entityId: event.id,
          details: { reason: normalizeOptionalText(input.reason) },
        });
        return updated;
      }),
    );
  }
  if (input.action === 'complete') {
    if (event.publicationStatus !== 'PUBLISHED') {
      throw communicationError(409, 'invalid_transition', 'Only published events can be completed');
    }
    return withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const changed = await tx.communicationEvent.updateMany({
          where: { id: event.id, publicationStatus: 'PUBLISHED' },
          data: { publicationStatus: 'COMPLETED' },
        });
        if (changed.count !== 1) {
          throw communicationError(
            409,
            'concurrent_update',
            'The event changed; reload and try again',
          );
        }
        const updated = await tx.communicationEvent.findUniqueOrThrow({ where: { id: event.id } });
        await recordCommunicationAudit(tx, {
          context,
          branchId: event.branchId,
          action: 'communications.event.completed',
          entityType: 'CommunicationEvent',
          entityId: event.id,
        });
        return updated;
      }),
    );
  }
  throw communicationError(400, 'invalid_action', 'Event action is not supported');
}

export async function dispatchEventReminders(context: AuthContext) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.eventManage);
  const branchIds = await accessibleBranchIds(context);
  const events = await withSqliteRetry(() =>
    prisma.communicationEvent.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        publicationStatus: 'PUBLISHED',
        reminderAt: { lte: new Date() },
        reminderSentAt: null,
      },
      include: { calendarEvent: true },
      take: 50,
    }),
  );
  let sent = 0;
  for (const event of events) {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const delivered = await createEventNotifications(tx, context, event, true);
        await tx.communicationEvent.update({
          where: { id: event.id },
          data: { reminderSentAt: new Date() },
        });
        await recordCommunicationAudit(tx, {
          context,
          branchId: event.branchId,
          action: 'communications.event.reminder_sent',
          entityType: 'CommunicationEvent',
          entityId: event.id,
          details: { recipients: delivered },
        });
      }),
    );
    sent += 1;
  }
  return { remindersSent: sent };
}

export async function listEvents(
  context: AuthContext,
  query: {
    branchId?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.eventManage);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where: Prisma.CommunicationEventWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.status ? { publicationStatus: query.status } : {}),
    ...(query.search
      ? {
          calendarEvent: {
            OR: [{ titleEn: { contains: query.search } }, { titleAr: { contains: query.search } }],
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.communicationEvent.findMany({
        where,
        skip,
        take,
        orderBy: { createdAt: 'desc' },
        include: {
          calendarEvent: true,
          organizer: { select: { id: true, nameEn: true, nameAr: true } },
          _count: { select: { attachments: true } },
        },
      }),
    ),
    withSqliteRetry(() => prisma.communicationEvent.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function getEvent(context: AuthContext, eventId: string) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.eventManage);
  const event = await withSqliteRetry(() =>
    prisma.communicationEvent.findFirst({
      where: { id: eventId, organizationId: context.user.organizationId },
      include: {
        calendarEvent: true,
        organizer: { select: { id: true, nameEn: true, nameAr: true } },
        audiences: true,
        attachments: {
          include: {
            attachment: {
              select: { id: true, originalName: true, mimeType: true, sizeBytes: true },
            },
          },
        },
      },
    }),
  );
  if (!event) throw communicationError(404, 'event_not_found', 'Event was not found');
  await requireBranch(context, event.branchId);
  return event;
}
