import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import { hasPermission } from '../security/authorization';
import {
  ADMISSION_REVIEW_TARGET,
  canTransitionApplication,
  type AdmissionReviewAction,
  type ApplicationStatus,
} from './constants';
import {
  accessibleBranchIds,
  badRequest,
  conflict,
  findPotentialStudentDuplicates,
  formatNumber,
  handleWriteError,
  nextSequence,
  normalizePage,
  notFound,
  recordAdmissionAudit,
  requirePermissionForService,
  toPage,
  type AdmissionListQuery,
  type Page,
} from './shared';
import {
  createStudentRecordInTransaction,
  findOrCreateGuardianInTransaction,
  linkGuardianInTransaction,
} from './people';
import { createEnrollmentInTransaction } from './enrollments';

export interface ApplicationDocumentView {
  id: string;
  categoryId: string;
  categoryCode: string;
  categoryNameEn: string;
  categoryNameAr: string;
  version: number;
  isCurrent: boolean;
  reviewStatus: string;
  rejectionReason: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  uploadedBy: string;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface ApplicationEventView {
  id: string;
  eventType: string;
  fromStatus: string | null;
  toStatus: string | null;
  comment: string | null;
  actorId: string;
  actorNameEn: string;
  actorNameAr: string | null;
  createdAt: string;
}

export interface ApplicationDecisionView {
  id: string;
  decision: string;
  reason: string | null;
  fromStatus: string;
  toStatus: string;
  decidedBy: string;
  decidedByNameEn: string;
  decidedAt: string;
}

export interface ApplicationView {
  id: string;
  organizationId: string;
  applicationNumber: string;
  applicationDate: string;
  status: string;
  branchId: string;
  branchCode: string;
  branchNameEn: string;
  branchNameAr: string;
  academicYearId: string;
  academicYearName: string;
  stageId: string;
  stageNameEn: string;
  stageNameAr: string;
  gradeId: string;
  gradeNameEn: string;
  gradeNameAr: string;
  studentNameEn: string;
  studentNameAr: string;
  dateOfBirth: string;
  placeOfBirth: string | null;
  gender: string;
  nationality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  previousSchool: string | null;
  guardianNameEn: string;
  guardianNameAr: string | null;
  guardianPhone: string;
  guardianEmail: string | null;
  guardianRelationship: string | null;
  notes: string | null;
  submittedAt: string | null;
  decidedAt: string | null;
  decidedBy: string | null;
  decisionReason: string | null;
  studentId: string | null;
  studentNumber: string | null;
  enrollmentPending: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  documents: ApplicationDocumentView[];
  events: ApplicationEventView[];
  decisions: ApplicationDecisionView[];
}

function applicationInclude() {
  return {
    branch: true,
    academicYear: true,
    stage: true,
    grade: true,
    student: { include: { personProfile: true } },
    documents: {
      include: {
        category: true,
        attachment: {
          select: {
            originalName: true,
            mimeType: true,
            sizeBytes: true,
            sha256: true,
          },
        },
      },
      orderBy: [{ categoryId: 'asc' as const }, { version: 'desc' as const }],
    },
    events: {
      include: { actor: { select: { nameEn: true, nameAr: true } } },
      orderBy: { createdAt: 'asc' as const },
    },
    decisions: {
      include: { decidedByUser: { select: { nameEn: true } } },
      orderBy: { decidedAt: 'asc' as const },
    },
  } satisfies Prisma.AdmissionApplicationInclude;
}

type ApplicationRecord = Prisma.AdmissionApplicationGetPayload<{
  include: ReturnType<typeof applicationInclude>;
}>;

function applicationView(record: ApplicationRecord): ApplicationView {
  return {
    id: record.id,
    organizationId: record.organizationId,
    applicationNumber: record.applicationNumber,
    applicationDate: record.applicationDate.toISOString(),
    status: record.status,
    branchId: record.branchId,
    branchCode: record.branch.code,
    branchNameEn: record.branch.nameEn,
    branchNameAr: record.branch.nameAr,
    academicYearId: record.academicYearId,
    academicYearName: record.academicYear.name,
    stageId: record.stageId,
    stageNameEn: record.stage.nameEn,
    stageNameAr: record.stage.nameAr,
    gradeId: record.gradeId,
    gradeNameEn: record.grade.nameEn,
    gradeNameAr: record.grade.nameAr,
    studentNameEn: record.studentNameEn,
    studentNameAr: record.studentNameAr,
    dateOfBirth: record.dateOfBirth.toISOString(),
    placeOfBirth: record.placeOfBirth,
    gender: record.gender,
    nationality: record.nationality,
    address: record.address,
    phone: record.phone,
    email: record.email,
    previousSchool: record.previousSchool,
    guardianNameEn: record.guardianNameEn,
    guardianNameAr: record.guardianNameAr,
    guardianPhone: record.guardianPhone,
    guardianEmail: record.guardianEmail,
    guardianRelationship: record.guardianRelationship,
    notes: record.notes,
    submittedAt: record.submittedAt?.toISOString() ?? null,
    decidedAt: record.decidedAt?.toISOString() ?? null,
    decidedBy: record.decidedBy,
    decisionReason: record.decisionReason,
    studentId: record.studentId,
    studentNumber: record.student?.studentNumber ?? null,
    enrollmentPending: record.enrollmentPending,
    createdBy: record.createdBy,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
    documents: record.documents.map((document) => ({
      id: document.id,
      categoryId: document.categoryId,
      categoryCode: document.category.code,
      categoryNameEn: document.category.nameEn,
      categoryNameAr: document.category.nameAr,
      version: document.version,
      isCurrent: document.isCurrent,
      reviewStatus: document.reviewStatus,
      rejectionReason: document.rejectionReason,
      originalName: document.attachment.originalName,
      mimeType: document.attachment.mimeType,
      sizeBytes: document.attachment.sizeBytes,
      sha256: document.attachment.sha256,
      uploadedBy: document.uploadedBy,
      reviewedBy: document.reviewedBy,
      reviewedAt: document.reviewedAt?.toISOString() ?? null,
      createdAt: document.createdAt.toISOString(),
    })),
    events: record.events.map((event) => ({
      id: event.id,
      eventType: event.eventType,
      fromStatus: event.fromStatus,
      toStatus: event.toStatus,
      comment: event.comment,
      actorId: event.actorId,
      actorNameEn: event.actor.nameEn,
      actorNameAr: event.actor.nameAr,
      createdAt: event.createdAt.toISOString(),
    })),
    decisions: record.decisions.map((decision) => ({
      id: decision.id,
      decision: decision.decision,
      reason: decision.reason,
      fromStatus: decision.fromStatus,
      toStatus: decision.toStatus,
      decidedBy: decision.decidedBy,
      decidedByNameEn: decision.decidedByUser.nameEn,
      decidedAt: decision.decidedAt.toISOString(),
    })),
  };
}

async function loadApplicationRecord(
  context: AuthContext,
  applicationId: string,
): Promise<ApplicationRecord> {
  const record = await withSqliteRetry(() =>
    prisma.admissionApplication.findFirst({
      where: { id: applicationId, organizationId: context.user.organizationId },
      include: applicationInclude(),
    }),
  );
  if (!record) throw notFound('Admission application was not found');
  if (!context.allBranches && !context.branchIds.has(record.branchId)) {
    throw notFound('Admission application was not found');
  }
  return record;
}

export async function getApplication(
  context: AuthContext,
  applicationId: string,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.view');
  return applicationView(await loadApplicationRecord(context, applicationId));
}

export async function listApplications(
  context: AuthContext,
  query: AdmissionListQuery = {},
): Promise<Page<ApplicationView>> {
  requirePermissionForService(context, 'admission.application.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.AdmissionApplicationWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
    ...(query.gradeId ? { gradeId: query.gradeId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.studentId ? { studentId: query.studentId } : {}),
    ...(query.search
      ? {
          OR: [
            { applicationNumber: { contains: query.search } },
            { studentNameEn: { contains: query.search } },
            { studentNameAr: { contains: query.search } },
          ],
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.admissionApplication.count({ where }),
      prisma.admissionApplication.findMany({
        where,
        include: applicationInclude(),
        orderBy: [{ applicationDate: 'desc' }, { createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(applicationView), total, page, pageSize);
}

type ValidationClient = Prisma.TransactionClient | typeof prisma;

async function validateTarget(
  client: ValidationClient,
  context: AuthContext,
  input: { branchId: string; academicYearId: string; stageId: string; gradeId: string },
) {
  const branch = await client.branch.findFirst({
    where: { id: input.branchId, organizationId: context.user.organizationId },
    include: { stages: true },
  });
  if (!branch) throw notFound('Branch was not found');
  if (!context.allBranches && !context.branchIds.has(branch.id)) {
    throw notFound('Branch was not found');
  }
  if (!branch.isActive) throw badRequest('The selected branch is not active');
  const academicYear = await client.academicYear.findFirst({
    where: { id: input.academicYearId, organizationId: context.user.organizationId },
  });
  if (!academicYear) throw notFound('Academic year was not found');
  const stage = await client.educationalStage.findFirst({
    where: { id: input.stageId, organizationId: context.user.organizationId },
  });
  if (!stage) throw notFound('Educational stage was not found');
  if (!stage.isActive) throw badRequest('The selected educational stage is not active');
  const grade = await client.grade.findFirst({
    where: { id: input.gradeId, organizationId: context.user.organizationId },
    include: { stage: true },
  });
  if (!grade) throw notFound('Grade was not found');
  if (!grade.isActive) throw badRequest('The selected grade is not active');
  if (grade.stageId !== stage.id) {
    throw badRequest('The selected grade does not belong to the selected stage');
  }
  if (!branch.stages.some((entry) => entry.stageId === stage.id)) {
    throw badRequest('The selected stage is not offered by the selected branch');
  }
  return { branch, academicYear, stage, grade };
}

export async function createApplication(
  context: AuthContext,
  input: {
    branchId: string;
    academicYearId: string;
    stageId: string;
    gradeId: string;
    applicationDate?: Date;
    studentNameEn: string;
    studentNameAr: string;
    dateOfBirth: Date;
    placeOfBirth?: string | null;
    gender: string;
    nationality?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    previousSchool?: string | null;
    guardianNameEn: string;
    guardianNameAr?: string | null;
    guardianPhone: string;
    guardianEmail?: string | null;
    guardianRelationship?: string | null;
    notes?: string | null;
  },
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.create');
  const target = await validateTarget(prisma, context, input);
  const applicationDate = input.applicationDate ?? new Date();
  try {
    const created = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const settings = await tx.admissionSetting.findUnique({
          where: { organizationId: context.user.organizationId },
        });
        const prefix = settings?.applicationPrefix ?? 'APP';
        const sequence = await nextSequence(tx, context.user.organizationId, 'APPLICATION');
        const applicationNumber = formatNumber(
          prefix,
          sequence,
          target.academicYear.startsOn.getUTCFullYear(),
        );
        const application = await tx.admissionApplication.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: target.branch.id,
            academicYearId: target.academicYear.id,
            stageId: target.stage.id,
            gradeId: target.grade.id,
            applicationNumber,
            applicationDate,
            status: 'DRAFT',
            studentNameEn: input.studentNameEn.trim(),
            studentNameAr: input.studentNameAr.trim(),
            dateOfBirth: input.dateOfBirth,
            placeOfBirth: input.placeOfBirth?.trim() || null,
            gender: input.gender,
            nationality: input.nationality?.trim() || null,
            address: input.address?.trim() || null,
            phone: input.phone?.trim() || null,
            email: input.email?.trim().toLowerCase() || null,
            previousSchool: input.previousSchool?.trim() || null,
            guardianNameEn: input.guardianNameEn.trim(),
            guardianNameAr: input.guardianNameAr?.trim() || null,
            guardianPhone: input.guardianPhone.trim(),
            guardianEmail: input.guardianEmail?.trim().toLowerCase() || null,
            guardianRelationship: input.guardianRelationship?.trim() || null,
            notes: input.notes?.trim() || null,
            createdBy: context.user.id,
          },
        });
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: application.id,
            eventType: 'CREATED',
            toStatus: 'DRAFT',
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: application.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionApplicationCreated,
          entityType: 'AdmissionApplication',
          entityId: application.id,
          details: { applicationNumber, gradeId: application.gradeId },
        });
        return application;
      }),
    );
    return getApplication(context, created.id);
  } catch (error) {
    handleWriteError(error, 'The admission application could not be created');
  }
}

export async function updateApplication(
  context: AuthContext,
  applicationId: string,
  input: Partial<{
    academicYearId: string;
    stageId: string;
    gradeId: string;
    applicationDate: Date;
    studentNameEn: string;
    studentNameAr: string;
    dateOfBirth: Date;
    placeOfBirth: string | null;
    gender: string;
    nationality: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    previousSchool: string | null;
    guardianNameEn: string;
    guardianNameAr: string | null;
    guardianPhone: string;
    guardianEmail: string | null;
    guardianRelationship: string | null;
    notes: string | null;
  }>,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.update');
  const existing = await loadApplicationRecord(context, applicationId);
  if (!['DRAFT', 'DOCUMENTS_PENDING'].includes(existing.status)) {
    throw conflict('Only draft or returned applications can be edited');
  }
  if (input.academicYearId || input.stageId || input.gradeId) {
    await validateTarget(prisma, context, {
      branchId: existing.branchId,
      academicYearId: input.academicYearId ?? existing.academicYearId,
      stageId: input.stageId ?? existing.stageId,
      gradeId: input.gradeId ?? existing.gradeId,
    });
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.admissionApplication.update({
          where: { id: existing.id },
          data: {
            ...(input.academicYearId !== undefined ? { academicYearId: input.academicYearId } : {}),
            ...(input.stageId !== undefined ? { stageId: input.stageId } : {}),
            ...(input.gradeId !== undefined ? { gradeId: input.gradeId } : {}),
            ...(input.applicationDate !== undefined
              ? { applicationDate: input.applicationDate }
              : {}),
            ...(input.studentNameEn !== undefined
              ? { studentNameEn: input.studentNameEn.trim() }
              : {}),
            ...(input.studentNameAr !== undefined
              ? { studentNameAr: input.studentNameAr.trim() }
              : {}),
            ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
            ...(input.placeOfBirth !== undefined
              ? { placeOfBirth: input.placeOfBirth?.trim() || null }
              : {}),
            ...(input.gender !== undefined ? { gender: input.gender } : {}),
            ...(input.nationality !== undefined
              ? { nationality: input.nationality?.trim() || null }
              : {}),
            ...(input.address !== undefined ? { address: input.address?.trim() || null } : {}),
            ...(input.phone !== undefined ? { phone: input.phone?.trim() || null } : {}),
            ...(input.email !== undefined
              ? { email: input.email?.trim().toLowerCase() || null }
              : {}),
            ...(input.previousSchool !== undefined
              ? { previousSchool: input.previousSchool?.trim() || null }
              : {}),
            ...(input.guardianNameEn !== undefined
              ? { guardianNameEn: input.guardianNameEn.trim() }
              : {}),
            ...(input.guardianNameAr !== undefined
              ? { guardianNameAr: input.guardianNameAr?.trim() || null }
              : {}),
            ...(input.guardianPhone !== undefined
              ? { guardianPhone: input.guardianPhone.trim() }
              : {}),
            ...(input.guardianEmail !== undefined
              ? { guardianEmail: input.guardianEmail?.trim().toLowerCase() || null }
              : {}),
            ...(input.guardianRelationship !== undefined
              ? { guardianRelationship: input.guardianRelationship?.trim() || null }
              : {}),
            ...(input.notes !== undefined ? { notes: input.notes?.trim() || null } : {}),
            updatedBy: context.user.id,
          },
        });
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            eventType: 'UPDATED',
            actorId: context.user.id,
            comment: 'Application details updated',
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionApplicationUpdated,
          entityType: 'AdmissionApplication',
          entityId: existing.id,
          details: { fields: Object.keys(input).sort() },
        });
      }),
    );
    return getApplication(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The admission application could not be updated');
  }
}

async function transition(
  context: AuthContext,
  applicationId: string,
  target: ApplicationStatus,
  input: { eventType: string; comment?: string; reason?: string; action: string },
): Promise<ApplicationView> {
  const existing = await loadApplicationRecord(context, applicationId);
  if (!canTransitionApplication(existing.status as ApplicationStatus, target)) {
    throw conflict(`Application cannot move from ${existing.status} to ${target}`);
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const claimed = await tx.admissionApplication.updateMany({
          where: {
            id: existing.id,
            organizationId: context.user.organizationId,
            status: existing.status,
          },
          data: {
            status: target,
            updatedBy: context.user.id,
            ...(target === 'SUBMITTED' ? { submittedAt: new Date() } : {}),
          },
        });
        if (claimed.count !== 1) {
          throw conflict('The application changed concurrently; reload and retry');
        }
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            eventType: input.eventType,
            fromStatus: existing.status,
            toStatus: target,
            comment: input.comment?.trim() || input.reason?.trim() || null,
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: input.action,
          entityType: 'AdmissionApplication',
          entityId: existing.id,
          details: { fromStatus: existing.status, toStatus: target },
        });
      }),
    );
    return getApplication(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The application status could not be changed');
  }
}

export async function submitApplication(
  context: AuthContext,
  applicationId: string,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.submit');
  return transition(context, applicationId, 'SUBMITTED', {
    eventType: 'SUBMITTED',
    action: SECURITY_AUDIT_ACTIONS.admissionApplicationSubmitted,
  });
}

export async function reviewApplication(
  context: AuthContext,
  applicationId: string,
  input: { action: AdmissionReviewAction; comment?: string; reason?: string },
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.review');
  const target = ADMISSION_REVIEW_TARGET[input.action];
  if (input.action === 'RETURN_FOR_CORRECTION' && !input.comment?.trim()) {
    throw badRequest('A comment is required when returning an application for correction');
  }
  if (input.action === 'WAITLIST') {
    return waitlistApplication(context, applicationId, input.reason ?? input.comment);
  }
  return transition(context, applicationId, target, {
    eventType: input.action === 'REQUEST_DOCUMENTS' ? 'DOCUMENT_REQUESTED' : 'STATUS_CHANGED',
    comment: input.comment,
    reason: input.reason,
    action: SECURITY_AUDIT_ACTIONS.admissionApplicationStatusChanged,
  });
}

export async function waitlistApplication(
  context: AuthContext,
  applicationId: string,
  reason?: string,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.review');
  const existing = await loadApplicationRecord(context, applicationId);
  if (!canTransitionApplication(existing.status as ApplicationStatus, 'WAITLISTED')) {
    throw conflict(`Application cannot be waitlisted from ${existing.status}`);
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const claimed = await tx.admissionApplication.updateMany({
          where: { id: existing.id, status: existing.status },
          data: { status: 'WAITLISTED', updatedBy: context.user.id },
        });
        if (claimed.count !== 1) throw conflict('The application changed concurrently');
        await tx.admissionDecision.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            decision: 'WAITLISTED',
            reason: reason?.trim() || null,
            fromStatus: existing.status,
            toStatus: 'WAITLISTED',
            decidedBy: context.user.id,
            decidedAt: new Date(),
          },
        });
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            eventType: 'STATUS_CHANGED',
            fromStatus: existing.status,
            toStatus: 'WAITLISTED',
            comment: reason?.trim() || null,
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionApplicationStatusChanged,
          entityType: 'AdmissionApplication',
          entityId: existing.id,
          details: { fromStatus: existing.status, toStatus: 'WAITLISTED' },
        });
      }),
    );
    return getApplication(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The application could not be waitlisted');
  }
}

export async function rejectApplication(
  context: AuthContext,
  applicationId: string,
  reason: string,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.reject');
  const existing = await loadApplicationRecord(context, applicationId);
  if (!canTransitionApplication(existing.status as ApplicationStatus, 'REJECTED')) {
    throw conflict(`Application cannot be rejected from ${existing.status}`);
  }
  if (!reason.trim()) throw badRequest('A rejection reason is required');
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const claimed = await tx.admissionApplication.updateMany({
          where: { id: existing.id, status: existing.status },
          data: {
            status: 'REJECTED',
            decidedAt: new Date(),
            decidedBy: context.user.id,
            decisionReason: reason.trim(),
            updatedBy: context.user.id,
          },
        });
        if (claimed.count !== 1) throw conflict('The application changed concurrently');
        await tx.admissionDecision.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            decision: 'REJECTED',
            reason: reason.trim(),
            fromStatus: existing.status,
            toStatus: 'REJECTED',
            decidedBy: context.user.id,
            decidedAt: new Date(),
          },
        });
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            eventType: 'DECISION',
            fromStatus: existing.status,
            toStatus: 'REJECTED',
            comment: reason.trim(),
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionDecisionRecorded,
          entityType: 'AdmissionApplication',
          entityId: existing.id,
          details: { decision: 'REJECTED' },
        });
      }),
    );
    return getApplication(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The application could not be rejected');
  }
}

export async function withdrawApplication(
  context: AuthContext,
  applicationId: string,
  reason?: string,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.withdraw');
  const existing = await loadApplicationRecord(context, applicationId);
  if (!canTransitionApplication(existing.status as ApplicationStatus, 'WITHDRAWN')) {
    throw conflict(`Application cannot be withdrawn from ${existing.status}`);
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const claimed = await tx.admissionApplication.updateMany({
          where: { id: existing.id, status: existing.status },
          data: {
            status: 'WITHDRAWN',
            enrollmentPending: false,
            updatedBy: context.user.id,
          },
        });
        if (claimed.count !== 1) throw conflict('The application changed concurrently');
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            eventType: 'STATUS_CHANGED',
            fromStatus: existing.status,
            toStatus: 'WITHDRAWN',
            comment: reason?.trim() || null,
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionApplicationStatusChanged,
          entityType: 'AdmissionApplication',
          entityId: existing.id,
          details: { toStatus: 'WITHDRAWN' },
        });
      }),
    );
    return getApplication(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The application could not be withdrawn');
  }
}

export async function addApplicationNote(
  context: AuthContext,
  applicationId: string,
  note: string,
): Promise<ApplicationView> {
  if (
    !hasPermission(context, 'admission.application.review') &&
    !hasPermission(context, 'admission.application.update')
  ) {
    throw new SecurityError(403, 'forbidden', 'You are not authorized to add notes');
  }
  const existing = await loadApplicationRecord(context, applicationId);
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: existing.id,
            eventType: 'NOTE',
            comment: note.trim(),
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionApplicationNoteAdded,
          entityType: 'AdmissionApplication',
          entityId: existing.id,
        });
      }),
    );
    return getApplication(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The note could not be added');
  }
}

export interface ApproveApplicationInput {
  sectionId?: string;
  existingStudentId?: string;
  existingGuardianId?: string;
  duplicateAcknowledged?: boolean;
  notes?: string;
}

export async function approveApplication(
  context: AuthContext,
  applicationId: string,
  input: ApproveApplicationInput,
): Promise<ApplicationView> {
  requirePermissionForService(context, 'admission.application.approve');
  const initial = await loadApplicationRecord(context, applicationId);
  if (!['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WAITLISTED'].includes(initial.status)) {
    throw conflict('The application is not in a reviewable state');
  }
  if (!input.existingStudentId) {
    const duplicates = await findPotentialStudentDuplicates(context, {
      nameEn: initial.studentNameEn,
      nameAr: initial.studentNameAr,
      dateOfBirth: initial.dateOfBirth,
    });
    if (duplicates.length > 0 && !input.duplicateAcknowledged) {
      throw new SecurityError(
        409,
        'duplicate_warning',
        'Potential duplicate student profiles were found. Review and acknowledge before approval.',
        duplicates,
      );
    }
  }

  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        // Claiming must change status, otherwise two concurrent approvals both match the same
        // unchanged row under SQLite's serialized writes.
        const claimed = await tx.admissionApplication.updateMany({
          where: {
            id: initial.id,
            organizationId: context.user.organizationId,
            status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WAITLISTED'] },
          },
          data: { status: 'APPROVED', updatedBy: context.user.id },
        });
        if (claimed.count !== 1) {
          throw conflict('The application was already approved or changed by another user');
        }
        const application = await tx.admissionApplication.findUnique({
          where: { id: initial.id },
          include: applicationInclude(),
        });
        if (!application) throw notFound('Admission application was not found');
        if (!application.academicYear.isActive) {
          throw conflict('The academic year is not open for enrollment');
        }
        if (!application.branch.isActive) throw conflict('The branch is not active');

        const settings = await tx.admissionSetting.upsert({
          where: { organizationId: context.user.organizationId },
          create: { organizationId: context.user.organizationId },
          update: {},
        });
        if (settings.requireDocumentsForApproval) {
          const required = await tx.admissionDocumentCategory.findMany({
            where: {
              organizationId: context.user.organizationId,
              isActive: true,
              isRequired: true,
            },
            select: { id: true, code: true, nameEn: true, nameAr: true },
          });
          const currentDocuments = await tx.admissionApplicationDocument.findMany({
            where: {
              organizationId: context.user.organizationId,
              applicationId: application.id,
              isCurrent: true,
            },
            select: { categoryId: true, reviewStatus: true },
          });
          const missing = required.filter(
            (category) =>
              !currentDocuments.some(
                (document) =>
                  document.categoryId === category.id &&
                  !['REJECTED', 'REPLACEMENT_REQUIRED'].includes(document.reviewStatus),
              ),
          );
          if (missing.length > 0) {
            throw new SecurityError(
              409,
              'required_documents_missing',
              'Required admission documents are missing or rejected',
              missing,
            );
          }
        }

        let student;
        if (input.existingStudentId) {
          student = await tx.student.findFirst({
            where: {
              id: input.existingStudentId,
              organizationId: context.user.organizationId,
            },
            include: { personProfile: true, branch: true },
          });
          if (!student) throw notFound('Student was not found');
          if (!context.allBranches && !context.branchIds.has(student.branchId)) {
            throw notFound('Student was not found');
          }
          if (student.branchId !== application.branchId) {
            throw conflict('The existing student belongs to another branch; use a transfer');
          }
          if (student.status === 'ARCHIVED') {
            throw conflict('An archived student cannot be linked to a new admission');
          }
        } else {
          const studentNumber = formatNumber(
            settings.studentPrefix,
            await nextSequence(tx, context.user.organizationId, 'STUDENT'),
            application.academicYear.startsOn.getUTCFullYear(),
          );
          student = await createStudentRecordInTransaction(tx, context, {
            branchId: application.branchId,
            studentNumber,
            nameEn: application.studentNameEn,
            nameAr: application.studentNameAr,
            dateOfBirth: application.dateOfBirth,
            placeOfBirth: application.placeOfBirth,
            gender: application.gender,
            nationality: application.nationality,
            address: application.address,
            phone: application.phone,
            email: application.email,
            previousSchool: application.previousSchool,
          });
        }

        const guardian = await findOrCreateGuardianInTransaction(tx, context, {
          existingGuardianId: input.existingGuardianId,
          branchId: application.branchId,
          nameEn: application.guardianNameEn,
          nameAr: application.guardianNameAr,
          phone: application.guardianPhone,
          email: application.guardianEmail,
          address: application.address,
          relationship: application.guardianRelationship,
        });
        const hasPrimary = await tx.guardianStudentLink.findFirst({
          where: {
            organizationId: context.user.organizationId,
            studentProfileId: student.personProfileId,
            isPrimary: true,
          },
          select: { guardianProfileId: true },
        });
        await linkGuardianInTransaction(tx, context, student, guardian, {
          relationship: application.guardianRelationship,
          isPrimary: !hasPrimary,
          isEmergency: true,
          isAuthorizedPickup: true,
          canReceiveCommunications: true,
        });

        let status: ApplicationStatus = 'APPROVED';
        let enrollmentPending = true;
        if (input.sectionId) {
          await createEnrollmentInTransaction(
            tx,
            context,
            {
              studentId: student.id,
              sectionId: input.sectionId,
              enrollmentDate: new Date(),
              enrollmentType: input.existingStudentId ? 'RETURNING' : 'NEW',
              notes: input.notes ?? null,
            },
            { skipPermission: true, applicationId: application.id },
          );
          status = 'ENROLLED';
          enrollmentPending = false;
        }

        const decidedAt = new Date();
        await tx.admissionApplication.update({
          where: { id: application.id },
          data: {
            status,
            studentId: student.id,
            decidedAt,
            decidedBy: context.user.id,
            decisionReason: input.notes?.trim() || null,
            enrollmentPending,
            updatedBy: context.user.id,
          },
        });
        await tx.admissionDecision.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: application.id,
            decision: 'APPROVED',
            reason: input.notes?.trim() || null,
            fromStatus: initial.status,
            toStatus: status,
            decidedBy: context.user.id,
            decidedAt,
          },
        });
        await tx.admissionApplicationEvent.create({
          data: {
            organizationId: context.user.organizationId,
            applicationId: application.id,
            eventType: 'DECISION',
            fromStatus: initial.status,
            toStatus: status,
            comment: input.notes?.trim() || null,
            actorId: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: application.branchId,
          action: SECURITY_AUDIT_ACTIONS.admissionDecisionRecorded,
          entityType: 'AdmissionApplication',
          entityId: application.id,
          details: {
            decision: 'APPROVED',
            studentId: student.id,
            enrollmentPending,
          },
        });
      }),
    );
    return getApplication(context, initial.id);
  } catch (error) {
    handleWriteError(error, 'The application could not be approved');
  }
}
