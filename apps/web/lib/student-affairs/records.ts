import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  accessibleBranchIds,
  assertContextBranch,
  normalizePage,
  notFound,
  requirePermissionForService,
  toPage,
  type AffairsListQuery,
  type Page,
} from './shared';

export interface StudentAffairsRecordListItem {
  id: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  status: string;
  dateOfBirth: string;
  currentEnrollment: {
    id: string;
    academicYearName: string;
    stageNameEn: string;
    stageNameAr: string;
    gradeNameEn: string;
    gradeNameAr: string;
    sectionNameEn: string;
    sectionNameAr: string;
  } | null;
  openRequests: number;
  updatedAt: string;
}

export interface StudentAffairsRecordDetail {
  student: {
    id: string;
    studentNumber: string;
    nameEn: string;
    nameAr: string | null;
    dateOfBirth: string;
    placeOfBirth: string | null;
    gender: string;
    nationality: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    previousSchool: string | null;
    status: string;
    branchId: string;
    branchNameEn: string;
    branchNameAr: string;
    createdAt: string;
  };
  currentEnrollment: StudentAffairsRecordListItem['currentEnrollment'];
  enrollments: Array<{
    id: string;
    academicYearName: string;
    stageNameEn: string;
    stageNameAr: string;
    gradeNameEn: string;
    gradeNameAr: string;
    sectionNameEn: string;
    sectionNameAr: string;
    branchNameEn: string;
    branchNameAr: string;
    enrollmentDate: string;
    enrollmentType: string;
    status: string;
  }>;
  guardians: Array<{
    guardianId: string;
    nameEn: string;
    nameAr: string | null;
    phone: string | null;
    email: string | null;
    relationship: string | null;
    isPrimary: boolean;
    isEmergency: boolean;
    isAuthorizedPickup: boolean;
    canReceiveCommunications: boolean;
  }>;
  applications: Array<{
    id: string;
    applicationNumber: string;
    status: string;
    academicYearName: string;
    gradeNameEn: string;
    createdAt: string;
  }>;
  documents: Array<{
    id: string;
    applicationId: string;
    applicationNumber: string;
    categoryNameEn: string;
    categoryNameAr: string;
    originalName: string;
    reviewStatus: string;
    version: number;
    createdAt: string;
  }>;
  requests: Array<{
    id: string;
    requestNumber: string;
    typeNameEn: string;
    typeNameAr: string;
    status: string;
    priority: string;
    submittedAt: string | null;
    dueDate: string | null;
    createdAt: string;
  }>;
  transfers: Array<{
    id: string;
    transferType: string;
    status: string;
    effectiveDate: string;
    reason: string;
    destinationSchool: string | null;
    completedAt: string | null;
  }>;
  withdrawals: Array<{
    id: string;
    status: string;
    reason: string;
    requestedEffectiveDate: string;
    finalWithdrawalDate: string | null;
    clearanceStatus: string | null;
    clearance: {
      id: string;
      status: string;
      completedAt: string | null;
      items: Array<{
        id: string;
        nameEn: string;
        nameAr: string;
        isRequired: boolean;
        status: string;
        notes: string | null;
      }>;
    } | null;
    completedAt: string | null;
  }>;
  reAdmissions: Array<{
    id: string;
    status: string;
    effectiveDate: string;
    reason: string;
    newEnrollmentId: string | null;
    completedAt: string | null;
  }>;
  officialDocuments: Array<{
    id: string;
    documentNumber: string;
    documentType: string;
    status: string;
    issueDate: string;
    verificationCode: string;
    revokedAt: string | null;
  }>;
  notes: Array<{
    id: string;
    category: string;
    title: string;
    content: string;
    confidentiality: string;
    authorId: string;
    createdAt: string;
    updatedAt: string;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    changedBy: string;
    effectiveDate: string | null;
    createdAt: string;
  }>;
  activity: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
  }>;
  permissions: {
    canViewConfidential: boolean;
    canViewRequests: boolean;
    canManageRequests: boolean;
    canManageTransfers: boolean;
    canManageWithdrawals: boolean;
    canApproveReadmissions: boolean;
    canIssueDocuments: boolean;
    canManageNotes: boolean;
    canViewReports: boolean;
  };
}

const currentEnrollmentInclude = {
  academicYear: true,
  stage: true,
  grade: true,
  section: true,
} satisfies Prisma.StudentEnrollmentInclude;

type CurrentEnrollment = Prisma.StudentEnrollmentGetPayload<{
  include: typeof currentEnrollmentInclude;
}>;

function enrollmentSummary(enrollment: CurrentEnrollment | undefined) {
  if (!enrollment) return null;
  return {
    id: enrollment.id,
    academicYearName: enrollment.academicYear.name,
    stageNameEn: enrollment.stage.nameEn,
    stageNameAr: enrollment.stage.nameAr,
    gradeNameEn: enrollment.grade.nameEn,
    gradeNameAr: enrollment.grade.nameAr,
    sectionNameEn: enrollment.section.nameEn,
    sectionNameAr: enrollment.section.nameAr,
  };
}

export async function listStudentAffairsRecords(
  context: AuthContext,
  query: AffairsListQuery = {},
): Promise<Page<StudentAffairsRecordListItem>> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  if (query.branchId && branchIds && !branchIds.includes(query.branchId)) {
    throw notFound('Branch was not found');
  }
  const where: Prisma.StudentWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.branchId
      ? { branchId: query.branchId }
      : branchIds
        ? { branchId: { in: branchIds } }
        : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.search
      ? {
          OR: [
            { studentNumber: { contains: query.search } },
            { personProfile: { nameEn: { contains: query.search } } },
            { personProfile: { nameAr: { contains: query.search } } },
          ],
        }
      : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.student.count({ where }),
      prisma.student.findMany({
        where,
        include: {
          personProfile: true,
          branch: true,
          enrollments: {
            where: { status: 'ACTIVE' },
            include: currentEnrollmentInclude,
            orderBy: { enrollmentDate: 'desc' },
            take: 1,
          },
          affairsRequests: {
            where: {
              status: {
                in: [
                  'SUBMITTED',
                  'UNDER_REVIEW',
                  'RETURNED_FOR_CORRECTION',
                  'APPROVED',
                  'IN_PROGRESS',
                ],
              },
            },
            select: { id: true },
          },
        },
        orderBy: [{ updatedAt: 'desc' }, { studentNumber: 'asc' }],
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(
    records.map((record) => ({
      id: record.id,
      studentNumber: record.studentNumber,
      nameEn: record.personProfile.nameEn,
      nameAr: record.personProfile.nameAr,
      branchId: record.branchId,
      branchNameEn: record.branch.nameEn,
      branchNameAr: record.branch.nameAr,
      status: record.status,
      dateOfBirth: record.dateOfBirth.toISOString(),
      currentEnrollment: enrollmentSummary(record.enrollments[0]),
      openRequests: record.affairsRequests.length,
      updatedAt: record.updatedAt.toISOString(),
    })),
    total,
    page,
    pageSize,
  );
}

export async function getStudentAffairsRecord(
  context: AuthContext,
  studentId: string,
): Promise<StudentAffairsRecordDetail> {
  requirePermissionForService(context, 'student-affairs.record.view');
  const canViewConfidential = hasPermission(context, 'student-affairs.confidential.view');
  const canViewRequests = hasPermission(context, 'student-affairs.request.view');
  const canManageRequests = hasPermission(context, 'student-affairs.request.create');
  const canManageTransfers = hasPermission(context, 'student-affairs.transfer.manage');
  const canManageWithdrawals = hasPermission(context, 'student-affairs.withdrawal.manage');
  const canApproveReadmissions = hasPermission(context, 'student-affairs.readmission.approve');
  const canIssueDocuments = hasPermission(context, 'student-affairs.document.issue');
  const canManageNotes = hasPermission(context, 'student-affairs.note.manage');
  const canViewReports = hasPermission(context, 'student-affairs.report.view');
  const canViewDocuments = hasPermission(context, 'student.document.view');
  const canViewNotes = hasPermission(context, 'student-affairs.note.view');

  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: {
        personProfile: {
          include: {
            guardianLinks: {
              include: { guardian: { include: { guardianRecord: true } } },
            },
          },
        },
        branch: true,
        enrollments: {
          include: {
            ...currentEnrollmentInclude,
            branch: true,
          },
          orderBy: { enrollmentDate: 'desc' },
        },
        applications: {
          include: { academicYear: true, grade: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 100 },
        affairsRequests: {
          include: { requestType: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        affairsTransfers: { orderBy: { createdAt: 'desc' }, take: 50 },
        affairsWithdrawals: {
          include: { clearance: { include: { items: true } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        affairsReAdmissions: { orderBy: { createdAt: 'desc' }, take: 50 },
        officialDocuments: { orderBy: { issueDate: 'desc' }, take: 50 },
        administrativeNotes: {
          where: {
            ...(canViewNotes
              ? canViewConfidential
                ? {}
                : { confidentiality: 'NORMAL' }
              : { id: '__no_note_permission__' }),
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        },
      },
    }),
  );
  if (!student) throw notFound('Student was not found');
  assertContextBranch(context, student.branchId);

  const applicationIds = student.applications.map((application) => application.id);
  const [documents, audit] = await withSqliteRetry(() =>
    Promise.all([
      canViewDocuments && applicationIds.length > 0
        ? prisma.admissionApplicationDocument.findMany({
            where: {
              organizationId: context.user.organizationId,
              applicationId: { in: applicationIds },
            },
            include: { category: true, attachment: true, application: true },
            orderBy: { createdAt: 'desc' },
            take: 100,
          })
        : Promise.resolve([]),
      prisma.auditLog.findMany({
        where: {
          organizationId: context.user.organizationId,
          OR: [
            { entityType: 'Student', entityId: student.id },
            {
              entityType: 'StudentEnrollment',
              entityId: { in: student.enrollments.map((entry) => entry.id) },
            },
            ...(canViewRequests
              ? [
                  {
                    entityType: 'StudentAffairsRequest',
                    entityId: { in: student.affairsRequests.map((entry) => entry.id) },
                  },
                ]
              : []),
            {
              entityType: 'StudentTransfer',
              entityId: { in: student.affairsTransfers.map((entry) => entry.id) },
            },
            {
              entityType: 'StudentWithdrawal',
              entityId: { in: student.affairsWithdrawals.map((entry) => entry.id) },
            },
            {
              entityType: 'StudentReAdmission',
              entityId: { in: student.affairsReAdmissions.map((entry) => entry.id) },
            },
            {
              entityType: 'OfficialDocument',
              entityId: { in: student.officialDocuments.map((entry) => entry.id) },
            },
            ...(canViewNotes
              ? [
                  {
                    entityType: 'StudentAdministrativeNote',
                    entityId: { in: student.administrativeNotes.map((entry) => entry.id) },
                  },
                ]
              : []),
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]),
  );

  const active = student.enrollments.find((enrollment) => enrollment.status === 'ACTIVE');
  return {
    student: {
      id: student.id,
      studentNumber: student.studentNumber,
      nameEn: student.personProfile.nameEn,
      nameAr: student.personProfile.nameAr,
      dateOfBirth: student.dateOfBirth.toISOString(),
      placeOfBirth: student.placeOfBirth,
      gender: student.gender,
      nationality: student.nationality,
      address: student.address,
      phone: student.phone,
      email: student.email,
      previousSchool: student.previousSchool,
      status: student.status,
      branchId: student.branchId,
      branchNameEn: student.branch.nameEn,
      branchNameAr: student.branch.nameAr,
      createdAt: student.createdAt.toISOString(),
    },
    currentEnrollment: active ? enrollmentSummary(active) : null,
    enrollments: student.enrollments.map((enrollment) => ({
      id: enrollment.id,
      academicYearName: enrollment.academicYear.name,
      stageNameEn: enrollment.stage.nameEn,
      stageNameAr: enrollment.stage.nameAr,
      gradeNameEn: enrollment.grade.nameEn,
      gradeNameAr: enrollment.grade.nameAr,
      sectionNameEn: enrollment.section.nameEn,
      sectionNameAr: enrollment.section.nameAr,
      branchNameEn: enrollment.branch.nameEn,
      branchNameAr: enrollment.branch.nameAr,
      enrollmentDate: enrollment.enrollmentDate.toISOString(),
      enrollmentType: enrollment.enrollmentType,
      status: enrollment.status,
    })),
    guardians: student.personProfile.guardianLinks.map((link) => ({
      guardianId: link.guardian.guardianRecord?.id ?? link.guardian.id,
      nameEn: link.guardian.nameEn,
      nameAr: link.guardian.nameAr,
      phone: link.guardian.guardianRecord?.phone ?? null,
      email: link.guardian.guardianRecord?.email ?? null,
      relationship: link.relationship,
      isPrimary: link.isPrimary,
      isEmergency: link.isEmergency,
      isAuthorizedPickup: link.isAuthorizedPickup,
      canReceiveCommunications: link.canReceiveCommunications,
    })),
    applications: student.applications.map((application) => ({
      id: application.id,
      applicationNumber: application.applicationNumber,
      status: application.status,
      academicYearName: application.academicYear.name,
      gradeNameEn: application.grade.nameEn,
      createdAt: application.createdAt.toISOString(),
    })),
    documents: documents.map((document) => ({
      id: document.id,
      applicationId: document.applicationId,
      applicationNumber: document.application.applicationNumber,
      categoryNameEn: document.category.nameEn,
      categoryNameAr: document.category.nameAr,
      originalName: document.attachment.originalName,
      reviewStatus: document.reviewStatus,
      version: document.version,
      createdAt: document.createdAt.toISOString(),
    })),
    requests: canViewRequests
      ? student.affairsRequests.map((request) => ({
          id: request.id,
          requestNumber: request.requestNumber,
          typeNameEn: request.requestType.nameEn,
          typeNameAr: request.requestType.nameAr,
          status: request.status,
          priority: request.priority,
          submittedAt: request.submittedAt?.toISOString() ?? null,
          dueDate: request.dueDate?.toISOString() ?? null,
          createdAt: request.createdAt.toISOString(),
        }))
      : [],
    transfers: student.affairsTransfers.map((transfer) => ({
      id: transfer.id,
      transferType: transfer.transferType,
      status: transfer.status,
      effectiveDate: transfer.effectiveDate.toISOString(),
      reason: transfer.reason,
      destinationSchool: transfer.destinationSchool,
      completedAt: transfer.completedAt?.toISOString() ?? null,
    })),
    withdrawals: student.affairsWithdrawals.map((withdrawal) => ({
      id: withdrawal.id,
      status: withdrawal.status,
      reason: withdrawal.reason,
      requestedEffectiveDate: withdrawal.requestedEffectiveDate.toISOString(),
      finalWithdrawalDate: withdrawal.finalWithdrawalDate?.toISOString() ?? null,
      clearanceStatus: withdrawal.clearance?.status ?? null,
      clearance: withdrawal.clearance
        ? {
            id: withdrawal.clearance.id,
            status: withdrawal.clearance.status,
            completedAt: withdrawal.clearance.completedAt?.toISOString() ?? null,
            items: withdrawal.clearance.items.map((item) => ({
              id: item.id,
              nameEn: item.nameEn,
              nameAr: item.nameAr,
              isRequired: item.isRequired,
              status: item.status,
              notes: item.notes,
            })),
          }
        : null,
      completedAt: withdrawal.completedAt?.toISOString() ?? null,
    })),
    reAdmissions: student.affairsReAdmissions.map((reAdmission) => ({
      id: reAdmission.id,
      status: reAdmission.status,
      effectiveDate: reAdmission.effectiveDate.toISOString(),
      reason: reAdmission.reason,
      newEnrollmentId: reAdmission.newEnrollmentId,
      completedAt: reAdmission.completedAt?.toISOString() ?? null,
    })),
    officialDocuments: student.officialDocuments.map((document) => ({
      id: document.id,
      documentNumber: document.documentNumber,
      documentType: document.documentType,
      status: document.status,
      issueDate: document.issueDate.toISOString(),
      verificationCode: document.verificationCode,
      revokedAt: document.revokedAt?.toISOString() ?? null,
    })),
    notes: student.administrativeNotes.map((note) => ({
      id: note.id,
      category: note.category,
      title: note.title,
      content: note.content,
      confidentiality: note.confidentiality,
      authorId: note.authorId,
      createdAt: note.createdAt.toISOString(),
      updatedAt: note.updatedAt.toISOString(),
    })),
    statusHistory: student.statusHistory.map((history) => ({
      id: history.id,
      fromStatus: history.fromStatus,
      toStatus: history.toStatus,
      reason: history.reason,
      changedBy: history.changedBy,
      effectiveDate: history.effectiveDate?.toISOString() ?? null,
      createdAt: history.createdAt.toISOString(),
    })),
    activity: audit.map((event) => ({
      id: event.id,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      createdAt: event.createdAt.toISOString(),
    })),
    permissions: {
      canViewConfidential,
      canViewRequests,
      canManageRequests,
      canManageTransfers,
      canManageWithdrawals,
      canApproveReadmissions,
      canIssueDocuments,
      canManageNotes,
      canViewReports,
    },
  };
}
