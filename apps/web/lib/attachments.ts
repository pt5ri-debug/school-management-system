import 'server-only';
import { prisma } from './db';
import { recordAuditEvent } from './audit';
import { deleteUpload, readUpload, saveUpload, StorageError } from './storage';
import { withSqliteRetry } from './sqlite-retry';

export class AttachmentError extends Error {
  constructor(
    readonly code: 'invalid-scope' | 'not-found' | 'storage',
    message: string,
    readonly status = code === 'not-found' ? 404 : 400,
  ) {
    super(message);
    this.name = 'AttachmentError';
  }
}

export interface CreateAttachmentInput {
  organizationId: string;
  branchId?: string;
  file: File;
}

export interface AttachmentView {
  id: string;
  organizationId: string;
  branchId: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export async function createAttachment(input: CreateAttachmentInput): Promise<AttachmentView> {
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUnique({
      where: { id: input.organizationId },
      select: { id: true },
    }),
  );
  if (!organization) {
    throw new AttachmentError('invalid-scope', 'Organization was not found');
  }

  if (input.branchId) {
    const branch = await withSqliteRetry(() =>
      prisma.branch.findFirst({
        where: { id: input.branchId, organizationId: input.organizationId },
        select: { id: true },
      }),
    );
    if (!branch) {
      throw new AttachmentError('invalid-scope', 'Branch does not belong to the organization');
    }
  }

  let stored: Awaited<ReturnType<typeof saveUpload>>;
  try {
    stored = await saveUpload(input.file, {
      organizationId: input.organizationId,
      branchId: input.branchId,
    });
  } catch (error) {
    if (error instanceof StorageError) {
      const status =
        error.code === 'too-large' ? 413 : error.code === 'unsupported-type' ? 415 : 400;
      throw new AttachmentError('storage', error.message, status);
    }
    throw error;
  }

  try {
    const attachment = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.attachment.create({
          data: {
            organizationId: input.organizationId,
            branchId: input.branchId ?? null,
            originalName: stored.originalName,
            storedName: stored.storedName,
            mimeType: stored.mimeType,
            sizeBytes: stored.sizeBytes,
            sha256: stored.sha256,
            storagePath: stored.storagePath,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: input.organizationId,
          branchId: input.branchId ?? null,
          action: 'attachment.created',
          entityType: 'attachment',
          entityId: created.id,
          details: { mimeType: created.mimeType, sizeBytes: created.sizeBytes },
        });
        return created;
      }),
    );

    return {
      id: attachment.id,
      organizationId: attachment.organizationId,
      branchId: attachment.branchId,
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      sha256: attachment.sha256,
      createdAt: attachment.createdAt.toISOString(),
    };
  } catch (error) {
    await deleteUpload(stored.storagePath).catch(() => undefined);
    throw error;
  }
}

export async function getAttachment(
  id: string,
  scope: { organizationId: string; branchId?: string },
): Promise<{ view: AttachmentView; bytes: Buffer }> {
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: { id, organizationId: scope.organizationId },
    }),
  );

  if (!attachment) {
    throw new AttachmentError('not-found', 'Attachment was not found');
  }
  if (attachment.branchId && attachment.branchId !== scope.branchId) {
    throw new AttachmentError('not-found', 'Attachment was not found');
  }

  const bytes = await readUpload(attachment.storagePath).catch((error: unknown) => {
    if (error instanceof StorageError) {
      throw new AttachmentError('not-found', 'Attachment was not found');
    }
    throw error;
  });
  return {
    view: {
      id: attachment.id,
      organizationId: attachment.organizationId,
      branchId: attachment.branchId,
      originalName: attachment.originalName,
      mimeType: attachment.mimeType,
      sizeBytes: attachment.sizeBytes,
      sha256: attachment.sha256,
      createdAt: attachment.createdAt.toISOString(),
    },
    bytes,
  };
}
