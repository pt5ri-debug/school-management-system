import 'server-only';
import { prisma } from '../db';
import { getAttachment } from '../attachments';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { COMMUNICATIONS_PERMISSIONS } from './constants';
import { communicationError, requireBranch } from './shared';

export async function downloadCommunicationAttachment(
  context: AuthContext,
  input: { kind: 'announcement' | 'event' | 'request'; entityId: string; attachmentId: string },
) {
  const organizationId = context.user.organizationId;
  if (input.kind === 'announcement') {
    const announcement = await withSqliteRetry(() =>
      prisma.announcement.findFirst({
        where: { id: input.entityId, organizationId },
        select: { id: true, branchId: true },
      }),
    );
    if (!announcement)
      throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
    if (announcement.branchId) await requireBranch(context, announcement.branchId);
    const link = await withSqliteRetry(() =>
      prisma.announcementAttachment.findFirst({
        where: {
          organizationId,
          announcementId: announcement.id,
          attachmentId: input.attachmentId,
        },
        select: { id: true },
      }),
    );
    const recipient = await withSqliteRetry(() =>
      prisma.announcementRecipient.findFirst({
        where: { organizationId, announcementId: announcement.id, userId: context.user.id },
        select: { id: true },
      }),
    );
    if (
      !link ||
      (!context.permissions.has(COMMUNICATIONS_PERMISSIONS.attachmentView) && !recipient)
    ) {
      throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
    }
  } else if (input.kind === 'event') {
    const event = await withSqliteRetry(() =>
      prisma.communicationEvent.findFirst({
        where: { id: input.entityId, organizationId },
        select: { id: true, branchId: true },
      }),
    );
    if (!event) throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
    await requireBranch(context, event.branchId);
    if (!context.permissions.has(COMMUNICATIONS_PERMISSIONS.attachmentView)) {
      throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
    }
    const link = await withSqliteRetry(() =>
      prisma.communicationEventAttachment.findFirst({
        where: { organizationId, eventId: event.id, attachmentId: input.attachmentId },
        select: { id: true },
      }),
    );
    if (!link) throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
  } else {
    const request = await withSqliteRetry(() =>
      prisma.communicationRequest.findFirst({
        where: { id: input.entityId, organizationId },
        select: { id: true, branchId: true, requesterId: true, assignedUserId: true },
      }),
    );
    if (!request) throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
    await requireBranch(context, request.branchId);
    const allowed =
      request.requesterId === context.user.id ||
      request.assignedUserId === context.user.id ||
      context.permissions.has(COMMUNICATIONS_PERMISSIONS.attachmentView);
    if (!allowed) throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
    const link = await withSqliteRetry(() =>
      prisma.communicationRequestAttachment.findFirst({
        where: { organizationId, requestId: request.id, attachmentId: input.attachmentId },
        select: { id: true },
      }),
    );
    if (!link) throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
  }
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: { id: input.attachmentId, organizationId },
      select: { id: true, branchId: true },
    }),
  );
  if (!attachment)
    throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
  const download = await getAttachment(input.attachmentId, {
    organizationId,
    branchId: attachment.branchId ?? undefined,
  });
  return download;
}
