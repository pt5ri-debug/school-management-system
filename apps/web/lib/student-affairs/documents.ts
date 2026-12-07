import 'server-only';
import crypto from 'node:crypto';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { DOCUMENT_TYPE_SOURCE_REQUIREMENTS, STUDENT_STATUS_LABELS_AR } from './constants';
import { renderOfficialDocumentPdf } from './document-pdf';
import type { OfficialDocumentSnapshot } from './document-types';
import {
  accessibleBranchIds,
  assertContextBranch,
  conflict,
  formatNumber,
  handleWriteError,
  loadStudent,
  nextNumber,
  normalizePage,
  notFound,
  recordAffairsAudit,
  requirePermissionForService,
  toPage,
  type AffairsListQuery,
  type Page,
} from './shared';

export interface DocumentView {
  id: string;
  branchId: string;
  studentId: string;
  studentNumber: string;
  studentNameEn: string;
  studentNameAr: string | null;
  templateId: string;
  templateCode: string;
  documentNumber: string;
  documentType: string;
  status: string;
  issueDate: string;
  issuedBy: string;
  recipient: string | null;
  destination: string | null;
  verificationCode: string;
  revokedAt: string | null;
  revocationReason: string | null;
  reprintCount: number;
  createdAt: string;
}

function documentInclude() {
  return {
    student: { include: { personProfile: true } },
    template: true,
  } satisfies Prisma.OfficialDocumentInclude;
}

type DocumentRecord = Prisma.OfficialDocumentGetPayload<{
  include: ReturnType<typeof documentInclude>;
}>;

function documentView(record: DocumentRecord): DocumentView {
  return {
    id: record.id,
    branchId: record.branchId,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    studentNameEn: record.student.personProfile.nameEn,
    studentNameAr: record.student.personProfile.nameAr,
    templateId: record.templateId,
    templateCode: record.template.code,
    documentNumber: record.documentNumber,
    documentType: record.documentType,
    status: record.status,
    issueDate: record.issueDate.toISOString(),
    issuedBy: record.issuedBy,
    recipient: record.recipient,
    destination: record.destination,
    verificationCode: record.verificationCode,
    revokedAt: record.revokedAt?.toISOString() ?? null,
    revocationReason: record.revocationReason,
    reprintCount: record.reprintCount,
    createdAt: record.createdAt.toISOString(),
  };
}

export async function listDocumentTemplates(context: AuthContext) {
  requirePermissionForService(context, 'student-affairs.document.issue');
  const templates = await withSqliteRetry(() =>
    prisma.officialDocumentTemplate.findMany({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { nameEn: 'asc' }],
    }),
  );
  return templates.map((template) => ({
    id: template.id,
    code: template.code,
    nameEn: template.nameEn,
    nameAr: template.nameAr,
    documentType: template.documentType,
    requiresApproval: template.requiresApproval,
  }));
}

export async function listDocuments(
  context: AuthContext,
  query: AffairsListQuery = {},
): Promise<Page<DocumentView>> {
  requirePermissionForService(context, 'student-affairs.document.issue');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.OfficialDocumentWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { documentNumber: { contains: query.search } },
            { student: { studentNumber: { contains: query.search } } },
            { student: { personProfile: { nameEn: { contains: query.search } } } },
            { student: { personProfile: { nameAr: { contains: query.search } } } },
          ],
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.officialDocument.count({ where }),
      prisma.officialDocument.findMany({
        where,
        include: documentInclude(),
        orderBy: { issueDate: 'desc' },
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(documentView), total, page, pageSize);
}

export async function getDocument(context: AuthContext, documentId: string): Promise<DocumentView> {
  requirePermissionForService(context, 'student-affairs.document.issue');
  const record = await withSqliteRetry(() =>
    prisma.officialDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      include: documentInclude(),
    }),
  );
  if (!record) throw notFound('Official document was not found');
  assertContextBranch(context, record.branchId);
  return documentView(record);
}

export async function issueDocument(
  context: AuthContext,
  input: {
    studentId: string;
    templateId: string;
    recipient?: string;
    destination?: string;
    transferId?: string;
    withdrawalId?: string;
  },
): Promise<DocumentView> {
  requirePermissionForService(context, 'student-affairs.document.issue');
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await loadStudent(context, input.studentId);
        const template = await tx.officialDocumentTemplate.findFirst({
          where: {
            id: input.templateId,
            organizationId: context.user.organizationId,
            isActive: true,
          },
        });
        if (!template) throw notFound('Document template was not found');
        const snapshot = await buildSnapshot(tx, context, {
          student,
          template,
          recipient: input.recipient,
          destination: input.destination,
          transferId: input.transferId,
          withdrawalId: input.withdrawalId,
        });
        const year = new Date().getUTCFullYear();
        const sequence = await nextNumber(tx, context.user.organizationId, 'OFFICIAL_DOCUMENT');
        const documentNumber = formatNumber('DOC', sequence, year);
        const verificationCode = crypto.randomBytes(12).toString('hex').toUpperCase();
        const completeSnapshot: OfficialDocumentSnapshot = {
          ...snapshot,
          documentNumber,
          verificationCode,
        };
        const created = await tx.officialDocument.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: student.branchId,
            studentId: student.id,
            templateId: template.id,
            documentNumber,
            documentType: template.documentType,
            status: 'ISSUED',
            issueDate: new Date(),
            issuedBy: context.user.id,
            recipient: input.recipient?.trim() || null,
            destination: input.destination?.trim() || null,
            snapshot: JSON.stringify(completeSnapshot),
            verificationCode,
            createdBy: context.user.id,
          },
          include: documentInclude(),
        });
        await tx.officialDocumentEvent.create({
          data: {
            organizationId: context.user.organizationId,
            documentId: created.id,
            action: 'ISSUED',
            actorId: context.user.id,
          },
        });
        await recordAffairsAudit(tx, context, {
          branchId: student.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsDocumentIssued,
          entityType: 'OfficialDocument',
          entityId: created.id,
          details: { documentNumber, documentType: template.documentType, studentId: student.id },
        });
        return documentView(created);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The official document could not be issued');
  }
}

async function buildSnapshot(
  tx: Prisma.TransactionClient,
  context: AuthContext,
  input: {
    student: Awaited<ReturnType<typeof loadStudent>>;
    template: {
      documentType: string;
      titleEn: string;
      titleAr: string;
      bodyEn: string;
      bodyAr: string;
    };
    recipient?: string;
    destination?: string;
    transferId?: string;
    withdrawalId?: string;
  },
): Promise<Omit<OfficialDocumentSnapshot, 'documentNumber' | 'verificationCode'>> {
  const student = input.student;
  const activeEnrollment = await tx.studentEnrollment.findFirst({
    where: {
      organizationId: context.user.organizationId,
      studentId: student.id,
      status: 'ACTIVE',
    },
    include: { academicYear: true, stage: true, grade: true, section: true },
    orderBy: { enrollmentDate: 'desc' },
  });
  const requirements = DOCUMENT_TYPE_SOURCE_REQUIREMENTS[input.template.documentType] ?? [];
  if (requirements.includes('ACTIVE_ENROLLMENT') && !activeEnrollment) {
    throw conflict('An active enrollment is required before issuing this certificate');
  }

  let effectiveDate: string | null = null;
  let clearanceSummaryEn: string | undefined;
  let clearanceSummaryAr: string | undefined;
  if (requirements.includes('COMPLETED_TRANSFER')) {
    const transfer = await tx.studentTransfer.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId: student.id,
        status: 'COMPLETED',
        ...(input.transferId ? { id: input.transferId } : {}),
      },
      orderBy: { completedAt: 'desc' },
    });
    if (!transfer)
      throw conflict('A completed transfer is required before issuing this certificate');
    effectiveDate = transfer.effectiveDate.toISOString().slice(0, 10);
  }
  if (requirements.includes('COMPLETED_WITHDRAWAL')) {
    const withdrawal = await tx.studentWithdrawal.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId: student.id,
        status: 'COMPLETED',
        ...(input.withdrawalId ? { id: input.withdrawalId } : {}),
      },
      include: { clearance: { include: { items: true } } },
      orderBy: { completedAt: 'desc' },
    });
    if (!withdrawal) {
      throw conflict('A completed withdrawal is required before issuing this certificate');
    }
    effectiveDate = (withdrawal.finalWithdrawalDate ?? withdrawal.requestedEffectiveDate)
      .toISOString()
      .slice(0, 10);
    if (requirements.includes('APPROVED_CLEARANCE')) {
      if (!withdrawal.clearance || withdrawal.clearance.status !== 'APPROVED') {
        throw conflict('An approved clearance is required before issuing this document');
      }
      clearanceSummaryEn = withdrawal.clearance.items
        .map((item) => `${item.nameEn}: ${item.status}`)
        .join('; ');
      clearanceSummaryAr = withdrawal.clearance.items
        .map((item) => `${item.nameAr}: ${item.status}`)
        .join('؛ ');
    }
  }

  const issueDate = new Date().toISOString().slice(0, 10);
  const replacements: Record<string, string> = {
    studentNameEn: student.personProfile.nameEn,
    studentNameAr: student.personProfile.nameAr ?? student.personProfile.nameEn,
    studentNumber: student.studentNumber,
    branchNameEn: student.branch.nameEn,
    branchNameAr: student.branch.nameAr,
    studentStatus: student.status,
    studentStatusAr: STUDENT_STATUS_LABELS_AR[student.status] ?? student.status,
    academicYearName: activeEnrollment?.academicYear.name ?? '',
    gradeNameEn: activeEnrollment?.grade.nameEn ?? '',
    gradeNameAr: activeEnrollment?.grade.nameAr ?? '',
    sectionNameEn: activeEnrollment?.section.nameEn ?? '',
    sectionNameAr: activeEnrollment?.section.nameAr ?? '',
    effectiveDate: effectiveDate ?? issueDate,
    issueDate,
    clearanceSummaryEn: clearanceSummaryEn ?? '',
    clearanceSummaryAr: clearanceSummaryAr ?? '',
  };
  const fill = (template: string) =>
    template.replace(/\{\{([A-Za-z0-9_]+)\}\}/g, (_match, key: string) => replacements[key] ?? '');

  return {
    documentType: input.template.documentType,
    titleEn: input.template.titleEn,
    titleAr: input.template.titleAr,
    bodyEn: fill(input.template.bodyEn),
    bodyAr: fill(input.template.bodyAr),
    studentNumber: student.studentNumber,
    studentNameEn: student.personProfile.nameEn,
    studentNameAr: student.personProfile.nameAr ?? student.personProfile.nameEn,
    branchNameEn: student.branch.nameEn,
    branchNameAr: student.branch.nameAr,
    issueDate,
    effectiveDate,
    recipient: input.recipient?.trim() || null,
    destination: input.destination?.trim() || null,
    status: 'ISSUED',
    clearanceSummaryEn,
    clearanceSummaryAr,
  };
}

export async function getDocumentPdf(
  context: AuthContext,
  documentId: string,
  reprint: boolean,
): Promise<{ bytes: Buffer; filename: string }> {
  requirePermissionForService(context, 'student-affairs.document.issue');
  const record = await withSqliteRetry(() =>
    prisma.officialDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      include: documentInclude(),
    }),
  );
  if (!record) throw notFound('Official document was not found');
  assertContextBranch(context, record.branchId);
  const snapshot = JSON.parse(record.snapshot) as OfficialDocumentSnapshot;
  const bytes = await renderOfficialDocumentPdf({ ...snapshot, status: record.status });
  if (reprint) {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.officialDocument.update({
          where: { id: record.id },
          data: { reprintCount: { increment: 1 }, updatedBy: context.user.id },
        });
        await tx.officialDocumentEvent.create({
          data: {
            organizationId: context.user.organizationId,
            documentId: record.id,
            action: 'REPRINTED',
            actorId: context.user.id,
          },
        });
        await recordAffairsAudit(tx, context, {
          branchId: record.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsDocumentReprinted,
          entityType: 'OfficialDocument',
          entityId: record.id,
        });
      }),
    );
  }
  const safeNumber = record.documentNumber.replace(/[^A-Za-z0-9_-]/g, '_');
  return { bytes, filename: `${safeNumber}.pdf` };
}

export async function revokeDocument(
  context: AuthContext,
  documentId: string,
  reason: string,
): Promise<DocumentView> {
  requirePermissionForService(context, 'student-affairs.document.revoke');
  const record = await withSqliteRetry(() =>
    prisma.officialDocument.findFirst({
      where: { id: documentId, organizationId: context.user.organizationId },
      include: documentInclude(),
    }),
  );
  if (!record) throw notFound('Official document was not found');
  assertContextBranch(context, record.branchId);
  if (record.status === 'REVOKED') throw conflict('The document is already revoked');
  if (!reason.trim()) throw conflict('A revocation reason is required');
  try {
    return await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.officialDocument.updateMany({
          where: { id: record.id, status: 'ISSUED' },
          data: {
            status: 'REVOKED',
            revokedAt: new Date(),
            revokedBy: context.user.id,
            revocationReason: reason.trim(),
            updatedBy: context.user.id,
          },
        });
        if (updated.count !== 1) throw conflict('The document changed concurrently; retry');
        await tx.officialDocumentEvent.create({
          data: {
            organizationId: context.user.organizationId,
            documentId: record.id,
            action: 'REVOKED',
            actorId: context.user.id,
            note: reason.trim(),
          },
        });
        await recordAffairsAudit(tx, context, {
          branchId: record.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentAffairsDocumentRevoked,
          entityType: 'OfficialDocument',
          entityId: record.id,
          details: { reason: reason.trim() },
        });
        const refreshed = await tx.officialDocument.findUniqueOrThrow({
          where: { id: record.id },
          include: documentInclude(),
        });
        return documentView(refreshed);
      }),
    );
  } catch (error) {
    handleWriteError(error, 'The official document could not be revoked');
  }
}
