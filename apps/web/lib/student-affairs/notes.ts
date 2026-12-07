import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  accessibleBranchIds,
  assertContextBranch,
  badRequest,
  conflict,
  handleWriteError,
  loadStudent,
  normalizePage,
  notFound,
  recordAffairsAudit,
  requirePermissionForService,
  toPage,
  type AffairsListQuery,
  type Page,
  type TransactionClient,
} from './shared';

export interface NoteView {
  id: string;
  branchId: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  category: string;
  title: string;
  content: string;
  confidentiality: string;
  authorId: string;
  updatedBy: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
  attachments: Array<{
    id: string;
    attachmentId: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  }>;
}

function noteInclude() {
  return {
    student: { include: { personProfile: true } },
    attachments: { include: { attachment: true }, orderBy: { createdAt: 'asc' as const } },
  } satisfies Prisma.StudentAdministrativeNoteInclude;
}

type NoteRecord = Prisma.StudentAdministrativeNoteGetPayload<{
  include: ReturnType<typeof noteInclude>;
}>;

function noteView(record: NoteRecord): NoteView {
  return {
    id: record.id,
    branchId: record.branchId,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    studentNameEn: record.student.personProfile.nameEn,
    studentNameAr: record.student.personProfile.nameAr,
    category: record.category,
    title: record.title,
    content: record.content,
    confidentiality: record.confidentiality,
    authorId: record.authorId,
    updatedBy: record.updatedBy,
    isArchived: record.isArchived,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    attachments: record.attachments.map((attachment) => ({
      id: attachment.id,
      attachmentId: attachment.attachmentId,
      originalName: attachment.attachment.originalName,
      mimeType: attachment.attachment.mimeType,
      sizeBytes: attachment.attachment.sizeBytes,
    })),
  };
}

export async function listNotes(
  context: AuthContext,
  query: AffairsListQuery & { includeArchived?: boolean } = {},
): Promise<Page<NoteView>> {
  requirePermissionForService(context, 'student-affairs.note.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const canViewConfidential = hasPermission(context, 'student-affairs.confidential.view');
  const where: Prisma.StudentAdministrativeNoteWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.includeArchived ? {} : { isArchived: false }),
    ...(canViewConfidential ? {} : { confidentiality: 'NORMAL' }),
    ...(query.search
      ? {
          OR: [
            { title: { contains: query.search } },
            { student: { studentNumber: { contains: query.search } } },
            { student: { personProfile: { nameEn: { contains: query.search } } } },
            { student: { personProfile: { nameAr: { contains: query.search } } } },
          ],
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.studentAdministrativeNote.count({ where }),
      prisma.studentAdministrativeNote.findMany({
        where,
        include: noteInclude(),
        orderBy: { createdAt: 'desc' },
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(noteView), total, page, pageSize);
}

export async function getNote(context: AuthContext, noteId: string): Promise<NoteView> {
  requirePermissionForService(context, 'student-affairs.note.view');
  const record = await withSqliteRetry(() =>
    prisma.studentAdministrativeNote.findFirst({
      where: { id: noteId, organizationId: context.user.organizationId },
      include: noteInclude(),
    }),
  );
  if (!record) throw notFound('Administrative note was not found');
  assertContextBranch(context, record.branchId);
  if (
    record.confidentiality !== 'NORMAL' &&
    !hasPermission(context, 'student-affairs.confidential.view')
  ) {
    throw notFound('Administrative note was not found');
  }
  return noteView(record);
}

export async function createNote(
  context: AuthContext,
  input: {
    studentId: string;
    category: string;
    title: string;
    content: string;
    confidentiality?: string;
    attachmentIds?: string[];
  },
): Promise<NoteView> {
  requirePermissionForService(context, 'student-affairs.note.manage');
  const confidentiality = input.confidentiality ?? 'NORMAL';
  if (
    confidentiality !== 'NORMAL' &&
    !hasPermission(context, 'student-affairs.confidential.view')
  ) {
    throw badRequest('You cannot create a confidential note without confidential access');
  }
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await loadStudent(context, input.studentId);
        const created = await tx.studentAdministrativeNote.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: student.branchId,
            studentId: student.id,
            category: input.category,
            title: input.title.trim(),
            content: input.content.trim(),
            confidentiality,
            authorId: context.user.id,
          },
        });
        if (input.attachmentIds?.length) {
          await linkNoteAttachments(tx, context, created.id, input.attachmentIds);
        }
        await recordAffairsAudit(tx, context, {
          branchId: student.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsNoteCreated,
          entityType: 'StudentAdministrativeNote',
          entityId: created.id,
          details: { category: input.category, confidentiality },
        });
        const full = await tx.studentAdministrativeNote.findUniqueOrThrow({
          where: { id: created.id },
          include: noteInclude(),
        });
        return noteView(full);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The administrative note could not be created');
  }
}

export async function updateNote(
  context: AuthContext,
  noteId: string,
  input: {
    category?: string;
    title?: string;
    content?: string;
    confidentiality?: string;
    isArchived?: boolean;
  },
): Promise<NoteView> {
  requirePermissionForService(context, 'student-affairs.note.manage');
  const existing = await getNote(context, noteId);
  if (existing.isArchived && input.isArchived !== false) {
    throw conflict('Archived notes cannot be edited');
  }
  if (
    input.confidentiality &&
    input.confidentiality !== 'NORMAL' &&
    !hasPermission(context, 'student-affairs.confidential.view')
  ) {
    throw badRequest('You cannot set a confidential level without confidential access');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.studentAdministrativeNote.update({
          where: { id: existing.id },
          data: {
            ...(input.category === undefined ? {} : { category: input.category }),
            ...(input.title === undefined ? {} : { title: input.title.trim() }),
            ...(input.content === undefined ? {} : { content: input.content.trim() }),
            ...(input.confidentiality === undefined
              ? {}
              : { confidentiality: input.confidentiality }),
            ...(input.isArchived === undefined ? {} : { isArchived: input.isArchived }),
            updatedBy: context.user.id,
          },
        });
        await recordAffairsAudit(tx, context, {
          branchId: existing.branchId,
          action:
            input.isArchived === true
              ? SECURITY_AUDIT_ACTIONS.studentAffairsNoteArchived
              : SECURITY_AUDIT_ACTIONS.studentAffairsNoteUpdated,
          entityType: 'StudentAdministrativeNote',
          entityId: existing.id,
          details: {
            changedFields: Object.keys(input).filter(
              (key) => input[key as keyof typeof input] !== undefined,
            ),
          },
        });
      }),
    );
    return getNote(context, noteId);
  } catch (error) {
    handleWriteError(error, 'The administrative note could not be updated');
  }
}

async function linkNoteAttachments(
  tx: TransactionClient,
  context: AuthContext,
  noteId: string,
  attachmentIds: string[],
): Promise<void> {
  for (const attachmentId of attachmentIds) {
    const attachment = await tx.attachment.findFirst({
      where: { id: attachmentId, organizationId: context.user.organizationId },
    });
    if (!attachment) throw notFound('Attachment was not found');
    await tx.studentAdministrativeNoteAttachment.create({
      data: {
        organizationId: context.user.organizationId,
        noteId,
        attachmentId,
        uploadedBy: context.user.id,
      },
    });
  }
}
