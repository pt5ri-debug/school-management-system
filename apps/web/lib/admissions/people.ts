import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import {
  SIGNIFICANT_STUDENT_STATUSES,
  STUDENT_STATUS_TRANSITIONS,
} from '../student-affairs/constants';
import {
  accessibleBranchIds,
  badRequest,
  conflict,
  forbidden,
  handleWriteError,
  nextSequence,
  normalizeName,
  normalizePage,
  notFound,
  recordAdmissionAudit,
  requirePermissionForService,
  textOrNull,
  toPage,
  type AdmissionListQuery,
  type Page,
  type TransactionClient,
} from './shared';

export interface StudentSummary {
  id: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  branchId: string;
  branchCode: string;
  branchNameEn: string;
  branchNameAr: string;
  status: string;
  gender: string;
  dateOfBirth: string;
  currentEnrollment: {
    id: string;
    branchId: string;
    academicYearId: string;
    academicYearName: string;
    gradeId: string;
    gradeNameEn: string;
    gradeNameAr: string;
    sectionId: string;
    sectionNameEn: string;
    sectionNameAr: string;
    status: string;
    enrollmentDate: string;
    enrollmentType: string;
    enrollmentRegistrationType: string | null;
    enrollmentNote: string | null;
    foreignLanguage: string | null;
    secondLanguage: string | null;
    exemptions: string | null;
    specialization: string | null;
  } | null;
}

export interface StudentGuardianView {
  guardianId: string;
  guardianNumber: string;
  nameEn: string;
  nameAr: string | null;
  relationship: string | null;
  nationalId: string | null;
  qualification: string | null;
  occupation: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  isPrimary: boolean;
  isEmergency: boolean;
  isAuthorizedPickup: boolean;
  canReceiveCommunications: boolean;
}

export interface StudentDetail extends StudentSummary {
  placeOfBirth: string | null;
  nationality: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  previousSchool: string | null;
  schoolStudentCode: string | null;
  nationalId: string | null;
  studentCode: string | null;
  registrationNumber: string | null;
  nonEgyptianBirthDate: string | null;
  originalNationality: string | null;
  countryComingFrom: string | null;
  otherNationality: string | null;
  religion: string | null;
  registrationType: string | null;
  inclusionStatus: string | null;
  educationalGovernorate: string | null;
  guardianshipReason: string | null;
  chronicDiseases: string | null;
  photoAttachment: { id: string; originalName: string; mimeType: string } | null;
  guardians: StudentGuardianView[];
  applications: Array<{
    id: string;
    applicationNumber: string;
    status: string;
    applicationDate: string;
    academicYearName: string;
    gradeNameEn: string;
    gradeNameAr: string;
    branchNameEn: string;
  }>;
  enrollments: Array<{
    id: string;
    branchId: string;
    academicYearName: string;
    gradeNameEn: string;
    gradeNameAr: string;
    sectionNameEn: string;
    sectionNameAr: string;
    enrollmentType: string;
    status: string;
    enrollmentDate: string;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    changedBy: string;
    createdAt: string;
  }>;
  activity: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    createdAt: string;
  }>;
  documents: Array<{
    id: string;
    applicationId: string;
    applicationNumber: string;
    categoryNameEn: string;
    categoryNameAr: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    version: number;
    isCurrent: boolean;
    reviewStatus: string;
    createdAt: string;
  }>;
}

function studentInclude() {
  return {
    branch: true,
    personProfile: {
      include: {
        studentLinks: {
          include: {
            guardian: { include: { guardianRecord: true } },
          },
          orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
        },
      },
    },
    photoAttachment: { select: { id: true, originalName: true, mimeType: true } },
    statusHistory: { orderBy: { createdAt: 'desc' as const }, take: 50 },
    enrollments: {
      include: { academicYear: true, grade: true, section: true, branch: true },
      orderBy: { enrollmentDate: 'desc' as const },
    },
    applications: {
      include: { academicYear: true, grade: true, branch: true },
      orderBy: { applicationDate: 'desc' as const },
    },
  } satisfies Prisma.StudentInclude;
}

type StudentRecord = Prisma.StudentGetPayload<{ include: ReturnType<typeof studentInclude> }>;

function currentEnrollment(record: StudentRecord) {
  const active = record.enrollments.find((enrollment) => enrollment.status === 'ACTIVE');
  if (!active) return null;
  return {
    id: active.id,
    branchId: active.branchId,
    academicYearId: active.academicYearId,
    academicYearName: active.academicYear.name,
    gradeId: active.gradeId,
    gradeNameEn: active.grade.nameEn,
    gradeNameAr: active.grade.nameAr,
    sectionId: active.sectionId,
    sectionNameEn: active.section.nameEn,
    sectionNameAr: active.section.nameAr,
    status: active.status,
    enrollmentDate: active.enrollmentDate.toISOString(),
    enrollmentType: active.enrollmentType,
    enrollmentRegistrationType: active.enrollmentRegistrationType,
    enrollmentNote: active.enrollmentNote,
    foreignLanguage: active.foreignLanguage,
    secondLanguage: active.secondLanguage,
    exemptions: active.exemptions,
    specialization: active.specialization,
  };
}

function studentSummary(record: StudentRecord): StudentSummary {
  return {
    id: record.id,
    studentNumber: record.studentNumber,
    nameEn: record.personProfile.nameEn,
    nameAr: record.personProfile.nameAr,
    branchId: record.branchId,
    branchCode: record.branch.code,
    branchNameEn: record.branch.nameEn,
    branchNameAr: record.branch.nameAr,
    status: record.status,
    gender: record.gender,
    dateOfBirth: record.dateOfBirth.toISOString(),
    currentEnrollment: currentEnrollment(record),
  };
}

function guardianViews(record: StudentRecord): StudentGuardianView[] {
  return record.personProfile.studentLinks
    .filter((link) => link.guardian.guardianRecord)
    .map((link) => {
      const guardian = link.guardian.guardianRecord;
      if (!guardian) throw new Error('Guardian record missing');
      return {
        guardianId: guardian.id,
        guardianNumber: guardian.guardianNumber,
        nameEn: link.guardian.nameEn,
        nameAr: link.guardian.nameAr,
        relationship: link.relationship,
        nationalId: guardian.nationalId,
        qualification: guardian.qualification,
        occupation: guardian.occupation,
        phone: guardian.phone,
        email: guardian.email,
        address: guardian.address,
        isPrimary: link.isPrimary,
        isEmergency: link.isEmergency,
        isAuthorizedPickup: link.isAuthorizedPickup,
        canReceiveCommunications: link.canReceiveCommunications,
      };
    });
}

export async function listStudents(
  context: AuthContext,
  query: AdmissionListQuery = {},
): Promise<Page<StudentSummary>> {
  requirePermissionForService(context, 'student.profile.view');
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
        include: studentInclude(),
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(records.map(studentSummary), total, page, pageSize);
}

export async function getStudent(context: AuthContext, studentId: string): Promise<StudentDetail> {
  requirePermissionForService(context, 'student.profile.view');
  const record = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: studentInclude(),
    }),
  );
  if (!record) throw notFound('Student was not found');
  if (!context.allBranches && !context.branchIds.has(record.branchId)) {
    throw notFound('Student was not found');
  }

  const [documents, activity] = await withSqliteRetry(() =>
    Promise.all([
      prisma.admissionApplicationDocument.findMany({
        where: {
          organizationId: context.user.organizationId,
          application: { studentId: record.id },
        },
        include: {
          category: true,
          attachment: { select: { originalName: true, mimeType: true, sizeBytes: true } },
          application: { select: { applicationNumber: true } },
        },
        orderBy: [{ createdAt: 'desc' }],
        take: 100,
      }),
      prisma.auditLog.findMany({
        where: {
          organizationId: context.user.organizationId,
          OR: [
            { entityId: record.id },
            { entityType: 'StudentEnrollment', details: { contains: record.id } },
          ],
        },
        orderBy: { createdAt: 'desc' },
        take: 25,
        select: {
          id: true,
          action: true,
          entityType: true,
          entityId: true,
          createdAt: true,
        },
      }),
    ]),
  );

  return {
    ...studentSummary(record),
    placeOfBirth: record.placeOfBirth,
    nationality: record.nationality,
    address: record.address,
    phone: record.phone,
    email: record.email,
    previousSchool: record.previousSchool,
    schoolStudentCode: record.schoolStudentCode,
    nationalId: record.nationalId,
    studentCode: record.studentCode,
    registrationNumber: record.registrationNumber,
    nonEgyptianBirthDate: record.nonEgyptianBirthDate?.toISOString() ?? null,
    originalNationality: record.originalNationality,
    countryComingFrom: record.countryComingFrom,
    otherNationality: record.otherNationality,
    religion: record.religion,
    registrationType: record.registrationType,
    inclusionStatus: record.inclusionStatus,
    educationalGovernorate: record.educationalGovernorate,
    guardianshipReason: record.guardianshipReason,
    chronicDiseases: record.chronicDiseases,
    photoAttachment: record.photoAttachment,
    guardians: guardianViews(record),
    applications: record.applications.map((application) => ({
      id: application.id,
      applicationNumber: application.applicationNumber,
      status: application.status,
      applicationDate: application.applicationDate.toISOString(),
      academicYearName: application.academicYear.name,
      gradeNameEn: application.grade.nameEn,
      gradeNameAr: application.grade.nameAr,
      branchNameEn: application.branch.nameEn,
    })),
    enrollments: record.enrollments.map((enrollment) => ({
      id: enrollment.id,
      branchId: enrollment.branchId,
      academicYearName: enrollment.academicYear.name,
      gradeNameEn: enrollment.grade.nameEn,
      gradeNameAr: enrollment.grade.nameAr,
      sectionNameEn: enrollment.section.nameEn,
      sectionNameAr: enrollment.section.nameAr,
      enrollmentType: enrollment.enrollmentType,
      status: enrollment.status,
      enrollmentDate: enrollment.enrollmentDate.toISOString(),
    })),
    statusHistory: record.statusHistory.map((history) => ({
      id: history.id,
      fromStatus: history.fromStatus,
      toStatus: history.toStatus,
      reason: history.reason,
      changedBy: history.changedBy,
      createdAt: history.createdAt.toISOString(),
    })),
    activity: activity.map((event) => ({
      id: event.id,
      action: event.action,
      entityType: event.entityType,
      entityId: event.entityId,
      createdAt: event.createdAt.toISOString(),
    })),
    documents: documents.map((document) => ({
      id: document.id,
      applicationId: document.applicationId,
      applicationNumber: document.application.applicationNumber,
      categoryNameEn: document.category.nameEn,
      categoryNameAr: document.category.nameAr,
      originalName: document.attachment.originalName,
      mimeType: document.attachment.mimeType,
      sizeBytes: document.attachment.sizeBytes,
      version: document.version,
      isCurrent: document.isCurrent,
      reviewStatus: document.reviewStatus,
      createdAt: document.createdAt.toISOString(),
    })),
  };
}

type GuardianGroupInput = {
  nameEn?: string | null;
  nameAr?: string | null;
  nationalId?: string | null;
  qualification?: string | null;
  occupation?: string | null;
  phone?: string | null;
  address?: string | null;
  relationship?: string | null;
};

function normalizeRelationship(value: string | null | undefined): string {
  const normalized = (value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '_');
  if (['الأب', 'الاب', 'FATHER'].includes(normalized)) return 'FATHER';
  if (['الأم', 'الام', 'MOTHER'].includes(normalized)) return 'MOTHER';
  if (['ولي الأمر', 'ولي الامر', 'LEGAL_GUARDIAN', 'GUARDIAN'].includes(normalized)) {
    return 'LEGAL_GUARDIAN';
  }
  return normalized;
}

function hasGuardianGroupData(input: GuardianGroupInput): boolean {
  return Object.values(input).some((value) => typeof value === 'string' && value.trim().length > 0);
}

async function loadSectionForWrite(tx: TransactionClient, context: AuthContext, sectionId: string) {
  const section = await tx.section.findFirst({
    where: { id: sectionId, organizationId: context.user.organizationId },
    include: { academicYear: true, branch: true, grade: true },
  });
  if (!section) throw notFound('Section was not found');
  if (!context.allBranches && !context.branchIds.has(section.branchId)) {
    throw notFound('Section was not found');
  }
  if (!section.branch.isActive) throw conflict('The branch is not active');
  if (!section.academicYear.isActive)
    throw conflict('The academic year is not open for enrollment');
  return section;
}

async function updateGuardianGroup(
  tx: TransactionClient,
  context: AuthContext,
  student: { id: string; branchId: string; personProfileId: string },
  relationship: 'FATHER' | 'MOTHER' | 'LEGAL_GUARDIAN',
  input: GuardianGroupInput,
): Promise<void> {
  if (!hasGuardianGroupData(input)) return;
  const links = await tx.guardianStudentLink.findMany({
    where: {
      organizationId: context.user.organizationId,
      studentProfileId: student.personProfileId,
    },
    include: { guardian: { include: { guardianRecord: true } } },
  });
  const existingLink =
    relationship === 'LEGAL_GUARDIAN'
      ? (links.find((link) => link.isPrimary) ??
        links.find((link) => normalizeRelationship(link.relationship) === 'LEGAL_GUARDIAN'))
      : links.find((link) => normalizeRelationship(link.relationship) === relationship);

  if (existingLink) {
    const guardian = existingLink.guardian.guardianRecord;
    if (!guardian) throw notFound('Guardian was not found');
    await tx.personProfile.update({
      where: { id: guardian.personProfileId },
      data: {
        ...(input.nameEn?.trim() ? { nameEn: input.nameEn.trim() } : {}),
        ...(input.nameAr !== undefined ? { nameAr: textOrNull(input.nameAr) } : {}),
      },
    });
    await tx.guardian.update({
      where: { id: guardian.id },
      data: {
        ...(input.nationalId !== undefined ? { nationalId: textOrNull(input.nationalId) } : {}),
        ...(input.qualification !== undefined
          ? { qualification: textOrNull(input.qualification) }
          : {}),
        ...(input.occupation !== undefined ? { occupation: textOrNull(input.occupation) } : {}),
        ...(input.phone !== undefined ? { phone: textOrNull(input.phone) } : {}),
        ...(input.address !== undefined ? { address: textOrNull(input.address) } : {}),
      },
    });
    if (relationship === 'LEGAL_GUARDIAN') {
      await tx.guardianStudentLink.updateMany({
        where: {
          organizationId: context.user.organizationId,
          guardianProfileId: guardian.personProfileId,
          studentProfileId: student.personProfileId,
        },
        data: {
          isPrimary: true,
          ...(input.relationship?.trim() ? { relationship: input.relationship.trim() } : {}),
        },
      });
    }
    return;
  }

  const nameEn = input.nameEn?.trim() || input.nameAr?.trim();
  if (!nameEn) throw badRequest('A guardian name is required');
  const guardian = await findOrCreateGuardianInTransaction(tx, context, {
    branchId: student.branchId,
    nameEn,
    nameAr: input.nameAr,
    nationalId: input.nationalId,
    qualification: input.qualification,
    occupation: input.occupation,
    phone: input.phone,
    address: input.address,
    relationship: input.relationship,
  });
  await linkGuardianInTransaction(tx, context, student, guardian, {
    relationship: input.relationship?.trim() || relationship,
    isPrimary: relationship === 'LEGAL_GUARDIAN',
    isEmergency: relationship === 'LEGAL_GUARDIAN',
    isAuthorizedPickup: relationship === 'LEGAL_GUARDIAN',
    canReceiveCommunications: true,
  });
}

export async function updateStudent(
  context: AuthContext,
  studentId: string,
  input: {
    nameEn?: string;
    nameAr?: string | null;
    dateOfBirth?: Date;
    placeOfBirth?: string | null;
    gender?: string;
    nationality?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    previousSchool?: string | null;
    photoAttachmentId?: string | null;
    schoolStudentCode?: string | null;
    nationalId?: string | null;
    studentCode?: string | null;
    registrationNumber?: string | null;
    nonEgyptianBirthDate?: Date | null;
    originalNationality?: string | null;
    countryComingFrom?: string | null;
    otherNationality?: string | null;
    religion?: string | null;
    registrationType?: string | null;
    inclusionStatus?: string | null;
    educationalGovernorate?: string | null;
    guardianshipReason?: string | null;
    chronicDiseases?: string | null;
    sectionId?: string;
    gradeId?: string;
    enrollmentDate?: Date;
    enrollmentRegistrationType?: string | null;
    enrollmentNote?: string | null;
    foreignLanguage?: string | null;
    secondLanguage?: string | null;
    exemptions?: string | null;
    specialization?: string | null;
    fatherNameEn?: string | null;
    fatherNameAr?: string | null;
    fatherNationalId?: string | null;
    fatherQualification?: string | null;
    fatherOccupation?: string | null;
    fatherPhone?: string | null;
    fatherAddress?: string | null;
    motherNameEn?: string | null;
    motherNameAr?: string | null;
    motherNationalId?: string | null;
    motherQualification?: string | null;
    motherOccupation?: string | null;
    motherPhone?: string | null;
    motherAddress?: string | null;
    guardianNameEn?: string | null;
    guardianNameAr?: string | null;
    guardianPhone?: string | null;
    guardianRelationship?: string | null;
    guardianNationalId?: string | null;
    guardianQualification?: string | null;
    guardianOccupation?: string | null;
    guardianAddress?: string | null;
  },
): Promise<StudentDetail> {
  requirePermissionForService(context, 'student.profile.update');
  const existing = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: {
        personProfile: true,
        enrollments: { where: { status: 'ACTIVE' }, take: 1 },
      },
    }),
  );
  if (!existing) throw notFound('Student was not found');
  if (!context.allBranches && !context.branchIds.has(existing.branchId)) {
    throw notFound('Student was not found');
  }
  if (input.photoAttachmentId) {
    const photoAttachmentId = input.photoAttachmentId;
    const attachment = await withSqliteRetry(() =>
      prisma.attachment.findFirst({
        where: {
          id: photoAttachmentId,
          organizationId: context.user.organizationId,
          branchId: existing.branchId,
        },
        select: { id: true },
      }),
    );
    if (!attachment) throw notFound('Photo attachment was not found');
  }
  const activeEnrollment = existing.enrollments[0];
  if (input.sectionId && !activeEnrollment) {
    throw badRequest('The student has no active enrollment to update');
  }
  const duplicate = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: {
        organizationId: context.user.organizationId,
        id: { not: existing.id },
        OR: [
          ...(input.nationalId ? [{ nationalId: input.nationalId }] : []),
          ...(input.schoolStudentCode ? [{ schoolStudentCode: input.schoolStudentCode }] : []),
          ...(input.studentCode ? [{ studentCode: input.studentCode }] : []),
          ...(input.registrationNumber ? [{ registrationNumber: input.registrationNumber }] : []),
        ],
      },
      select: { id: true },
    }),
  );
  if (duplicate) {
    throw conflict(
      'A student with the same national ID, school code, student code, or registration number already exists',
      'duplicate_student',
    );
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.personProfile.update({
          where: { id: existing.personProfileId },
          data: {
            ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
            ...(input.nameAr !== undefined ? { nameAr: textOrNull(input.nameAr) } : {}),
          },
        });
        await tx.student.update({
          where: { id: existing.id },
          data: {
            ...(input.dateOfBirth !== undefined ? { dateOfBirth: input.dateOfBirth } : {}),
            ...(input.placeOfBirth !== undefined
              ? { placeOfBirth: textOrNull(input.placeOfBirth) }
              : {}),
            ...(input.gender !== undefined ? { gender: input.gender } : {}),
            ...(input.nationality !== undefined
              ? { nationality: textOrNull(input.nationality) }
              : {}),
            ...(input.address !== undefined ? { address: textOrNull(input.address) } : {}),
            ...(input.phone !== undefined ? { phone: textOrNull(input.phone) } : {}),
            ...(input.email !== undefined ? { email: textOrNull(input.email) } : {}),
            ...(input.previousSchool !== undefined
              ? { previousSchool: textOrNull(input.previousSchool) }
              : {}),
            ...(input.schoolStudentCode !== undefined
              ? { schoolStudentCode: textOrNull(input.schoolStudentCode) }
              : {}),
            ...(input.nationalId !== undefined ? { nationalId: textOrNull(input.nationalId) } : {}),
            ...(input.studentCode !== undefined
              ? { studentCode: textOrNull(input.studentCode) }
              : {}),
            ...(input.registrationNumber !== undefined
              ? { registrationNumber: textOrNull(input.registrationNumber) }
              : {}),
            ...(input.nonEgyptianBirthDate !== undefined
              ? { nonEgyptianBirthDate: input.nonEgyptianBirthDate }
              : {}),
            ...(input.originalNationality !== undefined
              ? { originalNationality: textOrNull(input.originalNationality) }
              : {}),
            ...(input.countryComingFrom !== undefined
              ? { countryComingFrom: textOrNull(input.countryComingFrom) }
              : {}),
            ...(input.otherNationality !== undefined
              ? { otherNationality: textOrNull(input.otherNationality) }
              : {}),
            ...(input.religion !== undefined ? { religion: textOrNull(input.religion) } : {}),
            ...(input.registrationType !== undefined
              ? { registrationType: textOrNull(input.registrationType) }
              : {}),
            ...(input.inclusionStatus !== undefined
              ? { inclusionStatus: textOrNull(input.inclusionStatus) }
              : {}),
            ...(input.educationalGovernorate !== undefined
              ? { educationalGovernorate: textOrNull(input.educationalGovernorate) }
              : {}),
            ...(input.guardianshipReason !== undefined
              ? { guardianshipReason: textOrNull(input.guardianshipReason) }
              : {}),
            ...(input.chronicDiseases !== undefined
              ? { chronicDiseases: textOrNull(input.chronicDiseases) }
              : {}),
            ...(input.photoAttachmentId !== undefined
              ? { photoAttachmentId: input.photoAttachmentId }
              : {}),
          },
        });

        if (activeEnrollment) {
          const section = input.sectionId
            ? await loadSectionForWrite(tx, context, input.sectionId)
            : null;
          if (section && section.branchId !== existing.branchId) {
            throw badRequest(
              'Use the enrollment transfer workflow to move a student to another branch',
            );
          }
          if (section && input.gradeId && section.gradeId !== input.gradeId) {
            throw badRequest('The selected section does not match the selected grade');
          }
          if (section && section.id !== activeEnrollment.sectionId) {
            const previousSection = await tx.section.findFirst({
              where: {
                id: activeEnrollment.sectionId,
                organizationId: context.user.organizationId,
              },
            });
            if (!previousSection) throw notFound('Current section was not found');
            if (section.enrolledCount >= section.capacity) {
              throw conflict('The target section is full');
            }
            await tx.section.update({
              where: { id: previousSection.id },
              data: { enrolledCount: { decrement: 1 } },
            });
            await tx.section.update({
              where: { id: section.id },
              data: { enrolledCount: { increment: 1 } },
            });
          }
          await tx.studentEnrollment.update({
            where: { id: activeEnrollment.id },
            data: {
              ...(section
                ? {
                    sectionId: section.id,
                    gradeId: section.gradeId,
                    stageId: section.grade.stageId,
                    academicYearId: section.academicYearId,
                  }
                : {}),
              ...(input.enrollmentDate !== undefined
                ? { enrollmentDate: input.enrollmentDate }
                : {}),
              ...(input.enrollmentRegistrationType !== undefined
                ? { enrollmentRegistrationType: textOrNull(input.enrollmentRegistrationType) }
                : {}),
              ...(input.enrollmentNote !== undefined
                ? { enrollmentNote: textOrNull(input.enrollmentNote) }
                : {}),
              ...(input.foreignLanguage !== undefined
                ? { foreignLanguage: textOrNull(input.foreignLanguage) }
                : {}),
              ...(input.secondLanguage !== undefined
                ? { secondLanguage: textOrNull(input.secondLanguage) }
                : {}),
              ...(input.exemptions !== undefined
                ? { exemptions: textOrNull(input.exemptions) }
                : {}),
              ...(input.specialization !== undefined
                ? { specialization: textOrNull(input.specialization) }
                : {}),
            },
          });
        }

        await updateGuardianGroup(tx, context, existing, 'FATHER', {
          nameEn: input.fatherNameEn,
          nameAr: input.fatherNameAr,
          nationalId: input.fatherNationalId,
          qualification: input.fatherQualification,
          occupation: input.fatherOccupation,
          phone: input.fatherPhone,
          address: input.fatherAddress,
        });
        await updateGuardianGroup(tx, context, existing, 'MOTHER', {
          nameEn: input.motherNameEn,
          nameAr: input.motherNameAr,
          nationalId: input.motherNationalId,
          qualification: input.motherQualification,
          occupation: input.motherOccupation,
          phone: input.motherPhone,
          address: input.motherAddress,
        });
        await updateGuardianGroup(tx, context, existing, 'LEGAL_GUARDIAN', {
          nameEn: input.guardianNameEn,
          nameAr: input.guardianNameAr,
          nationalId: input.guardianNationalId,
          qualification: input.guardianQualification,
          occupation: input.guardianOccupation,
          phone: input.guardianPhone,
          address: input.guardianAddress,
          relationship: input.guardianRelationship,
        });

        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentUpdated,
          entityType: 'Student',
          entityId: existing.id,
          details: { fields: Object.keys(input).sort() },
        });
      }),
    );
    return getStudent(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The student profile could not be updated');
  }
}

export async function changeStudentStatus(
  context: AuthContext,
  studentId: string,
  status: string,
  reason?: string,
  effectiveDate?: Date,
): Promise<StudentDetail> {
  requirePermissionForService(context, 'student.profile.archive');
  const existing = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: { personProfile: true },
    }),
  );
  if (!existing) throw notFound('Student was not found');
  if (!context.allBranches && !context.branchIds.has(existing.branchId)) {
    throw notFound('Student was not found');
  }
  if (status === existing.status) return getStudent(context, existing.id);
  const allowed = STUDENT_STATUS_TRANSITIONS[existing.status] ?? [];
  if (!allowed.includes(status)) {
    throw conflict(
      `Student status cannot transition from ${existing.status} to ${status}`,
      'invalid_transition',
    );
  }
  if (SIGNIFICANT_STUDENT_STATUSES.has(status) && !reason?.trim()) {
    throw conflict('A reason is required for this student status change');
  }
  if (['WITHDRAWN', 'TRANSFERRED'].includes(status)) {
    throw conflict('Use the student affairs withdrawal or transfer workflow for this status');
  }
  if (['GRADUATED', 'ARCHIVED'].includes(status)) {
    const active = await withSqliteRetry(() =>
      prisma.studentEnrollment.findFirst({
        where: {
          organizationId: context.user.organizationId,
          studentId: existing.id,
          status: 'ACTIVE',
        },
        select: { id: true },
      }),
    );
    if (active) {
      throw conflict('Withdraw or transfer the active enrollment before changing student status');
    }
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.student.update({ where: { id: existing.id }, data: { status } });
        await tx.studentStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            studentId: existing.id,
            fromStatus: existing.status,
            toStatus: status,
            reason: reason?.trim() || null,
            effectiveDate: effectiveDate ?? new Date(),
            changedBy: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.studentStatusChanged,
          entityType: 'Student',
          entityId: existing.id,
          details: {
            fromStatus: existing.status,
            toStatus: status,
            effectiveDate: (effectiveDate ?? new Date()).toISOString(),
          },
        });
      }),
    );
    return getStudent(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The student status could not be changed');
  }
}

export async function createStudentRecordInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  input: {
    branchId: string;
    studentNumber: string;
    nameEn: string;
    nameAr: string;
    dateOfBirth: Date;
    placeOfBirth?: string | null;
    gender: string;
    nationality?: string | null;
    address?: string | null;
    phone?: string | null;
    email?: string | null;
    previousSchool?: string | null;
    schoolStudentCode?: string | null;
    nationalId?: string | null;
    studentCode?: string | null;
    registrationNumber?: string | null;
    nonEgyptianBirthDate?: Date | null;
    originalNationality?: string | null;
    countryComingFrom?: string | null;
    otherNationality?: string | null;
    religion?: string | null;
    registrationType?: string | null;
    inclusionStatus?: string | null;
    educationalGovernorate?: string | null;
    guardianshipReason?: string | null;
    chronicDiseases?: string | null;
    source?: 'ADMISSION_APPROVAL' | 'DIRECT_REGISTRATION' | 'EXCEL_IMPORT';
    status?: string;
    statusReason?: string;
  },
) {
  const source = input.source ?? 'ADMISSION_APPROVAL';
  const status = input.status ?? 'ACTIVE';
  const profile = await tx.personProfile.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      profileType: 'STUDENT',
      referenceCode: input.studentNumber,
      nameEn: input.nameEn,
      nameAr: input.nameAr,
    },
  });
  const student = await tx.student.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      personProfileId: profile.id,
      studentNumber: input.studentNumber,
      dateOfBirth: input.dateOfBirth,
      placeOfBirth: textOrNull(input.placeOfBirth),
      gender: input.gender,
      nationality: textOrNull(input.nationality),
      address: textOrNull(input.address),
      phone: textOrNull(input.phone),
      email: textOrNull(input.email),
      previousSchool: textOrNull(input.previousSchool),
      schoolStudentCode: textOrNull(input.schoolStudentCode),
      nationalId: textOrNull(input.nationalId),
      studentCode: textOrNull(input.studentCode),
      registrationNumber: textOrNull(input.registrationNumber),
      nonEgyptianBirthDate: input.nonEgyptianBirthDate ?? null,
      originalNationality: textOrNull(input.originalNationality),
      countryComingFrom: textOrNull(input.countryComingFrom),
      otherNationality: textOrNull(input.otherNationality),
      religion: textOrNull(input.religion),
      registrationType: textOrNull(input.registrationType),
      inclusionStatus: textOrNull(input.inclusionStatus),
      educationalGovernorate: textOrNull(input.educationalGovernorate),
      guardianshipReason: textOrNull(input.guardianshipReason),
      chronicDiseases: textOrNull(input.chronicDiseases),
      status,
      createdBy: context.user.id,
    },
    include: studentInclude(),
  });
  await tx.studentStatusHistory.create({
    data: {
      organizationId: context.user.organizationId,
      studentId: student.id,
      fromStatus: null,
      toStatus: status,
      reason:
        input.statusReason ??
        (source === 'DIRECT_REGISTRATION'
          ? 'Student profile created through direct registration'
          : source === 'EXCEL_IMPORT'
            ? 'Student profile created through Excel registration import'
            : 'Student profile created through admission approval'),
      changedBy: context.user.id,
    },
  });
  await recordAdmissionAudit(tx, context, {
    branchId: student.branchId,
    action: SECURITY_AUDIT_ACTIONS.studentCreated,
    entityType: 'Student',
    entityId: student.id,
    details: { studentNumber: student.studentNumber, profileId: profile.id, source },
  });
  return student;
}

export async function findOrCreateGuardianInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  input: {
    existingGuardianId?: string;
    branchId: string;
    nameEn: string;
    nameAr?: string | null;
    nationalId?: string | null;
    qualification?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    occupation?: string | null;
    relationship?: string | null;
  },
) {
  if (input.existingGuardianId) {
    const guardian = await tx.guardian.findFirst({
      where: { id: input.existingGuardianId, organizationId: context.user.organizationId },
      include: { personProfile: true },
    });
    if (!guardian) throw notFound('Guardian was not found');
    if (guardian.branchId && !context.allBranches && !context.branchIds.has(guardian.branchId)) {
      throw notFound('Guardian was not found');
    }
    return guardian;
  }

  const phone = textOrNull(input.phone);
  const email = textOrNull(input.email)?.toLowerCase() ?? null;
  const nationalId = textOrNull(input.nationalId);
  const candidates = await tx.guardian.findMany({
    where: {
      organizationId: context.user.organizationId,
      isActive: true,
      ...(phone || email || nationalId
        ? {
            OR: [
              ...(phone ? [{ phone }] : []),
              ...(email ? [{ email }] : []),
              ...(nationalId ? [{ nationalId }] : []),
            ],
          }
        : { id: '__no_match__' }),
    },
    include: { personProfile: true },
    take: 20,
  });
  const wantedEn = normalizeName(input.nameEn);
  const wantedAr = normalizeName(input.nameAr);
  const existing = candidates.find((candidate) => {
    const candidateEn = normalizeName(candidate.personProfile.nameEn);
    const candidateAr = normalizeName(candidate.personProfile.nameAr);
    return (
      (wantedEn.length > 0 && candidateEn === wantedEn) ||
      (wantedAr.length > 0 && candidateAr === wantedAr)
    );
  });
  if (existing) {
    const updates: {
      nationalId?: string;
      qualification?: string;
      phone?: string;
      email?: string;
      address?: string;
      occupation?: string;
    } = {};
    if (!existing.nationalId && nationalId) updates.nationalId = nationalId;
    if (!existing.qualification && input.qualification?.trim()) {
      updates.qualification = input.qualification.trim();
    }
    if (!existing.phone && phone) updates.phone = phone;
    if (!existing.email && email) updates.email = email;
    if (!existing.address && input.address?.trim()) updates.address = input.address.trim();
    if (!existing.occupation && input.occupation?.trim()) {
      updates.occupation = input.occupation.trim();
    }
    let enriched = existing;
    if (Object.keys(updates).length > 0) {
      enriched = await tx.guardian.update({
        where: { id: existing.id },
        data: updates,
        include: { personProfile: true },
      });
      await recordAdmissionAudit(tx, context, {
        branchId: enriched.branchId ?? input.branchId,
        action: SECURITY_AUDIT_ACTIONS.guardianUpdated,
        entityType: 'Guardian',
        entityId: enriched.id,
        details: { fields: Object.keys(updates), source: 'guardian_match_enrichment' },
      });
    }
    if (!existing.personProfile.nameAr && input.nameAr?.trim()) {
      const profile = await tx.personProfile.update({
        where: { id: existing.personProfileId },
        data: { nameAr: input.nameAr.trim() },
      });
      enriched = { ...enriched, personProfile: profile };
    }
    return enriched;
  }

  const guardianNumber = `GRD-${String(
    await nextSequence(tx, context.user.organizationId, 'GUARDIAN'),
  ).padStart(6, '0')}`;
  const profile = await tx.personProfile.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      profileType: 'GUARDIAN',
      referenceCode: guardianNumber,
      nameEn: input.nameEn,
      nameAr: textOrNull(input.nameAr),
    },
  });
  const guardian = await tx.guardian.create({
    data: {
      organizationId: context.user.organizationId,
      branchId: input.branchId,
      personProfileId: profile.id,
      guardianNumber,
      nationalId,
      qualification: textOrNull(input.qualification),
      phone,
      email,
      address: textOrNull(input.address),
      occupation: textOrNull(input.occupation),
      createdBy: context.user.id,
    },
    include: { personProfile: true },
  });
  await recordAdmissionAudit(tx, context, {
    branchId: input.branchId,
    action: SECURITY_AUDIT_ACTIONS.guardianCreated,
    entityType: 'Guardian',
    entityId: guardian.id,
    details: { guardianNumber },
  });
  return guardian;
}

export async function linkGuardianInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  student: { id: string; branchId: string; personProfileId: string },
  guardian: { id: string; branchId: string | null; personProfileId: string },
  input: {
    relationship?: string | null;
    isPrimary?: boolean;
    isEmergency?: boolean;
    isAuthorizedPickup?: boolean;
    canReceiveCommunications?: boolean;
  },
) {
  if (guardian.branchId && !context.allBranches && !context.branchIds.has(guardian.branchId)) {
    throw notFound('Guardian was not found');
  }
  if (input.isPrimary) {
    await tx.guardianStudentLink.updateMany({
      where: {
        organizationId: context.user.organizationId,
        studentProfileId: student.personProfileId,
        isPrimary: true,
      },
      data: { isPrimary: false },
    });
  }
  const link = await tx.guardianStudentLink.upsert({
    where: {
      organizationId_guardianProfileId_studentProfileId: {
        organizationId: context.user.organizationId,
        guardianProfileId: guardian.personProfileId,
        studentProfileId: student.personProfileId,
      },
    },
    create: {
      organizationId: context.user.organizationId,
      guardianProfileId: guardian.personProfileId,
      studentProfileId: student.personProfileId,
      relationship: textOrNull(input.relationship),
      isPrimary: input.isPrimary ?? false,
      isEmergency: input.isEmergency ?? false,
      isAuthorizedPickup: input.isAuthorizedPickup ?? false,
      canReceiveCommunications: input.canReceiveCommunications ?? true,
    },
    update: {
      ...(input.relationship !== undefined ? { relationship: textOrNull(input.relationship) } : {}),
      ...(input.isPrimary !== undefined ? { isPrimary: input.isPrimary } : {}),
      ...(input.isEmergency !== undefined ? { isEmergency: input.isEmergency } : {}),
      ...(input.isAuthorizedPickup !== undefined
        ? { isAuthorizedPickup: input.isAuthorizedPickup }
        : {}),
      ...(input.canReceiveCommunications !== undefined
        ? { canReceiveCommunications: input.canReceiveCommunications }
        : {}),
    },
  });
  await recordAdmissionAudit(tx, context, {
    branchId: student.branchId,
    action: SECURITY_AUDIT_ACTIONS.guardianLinked,
    entityType: 'Student',
    entityId: student.id,
    details: { guardianId: guardian.id, isPrimary: link.isPrimary },
  });
  return link;
}

export async function linkGuardianToStudent(
  context: AuthContext,
  studentId: string,
  input: {
    guardianId: string;
    relationship?: string;
    isPrimary?: boolean;
    isEmergency?: boolean;
    isAuthorizedPickup?: boolean;
    canReceiveCommunications?: boolean;
  },
): Promise<StudentDetail> {
  requirePermissionForService(context, 'guardian.manage');
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const student = await tx.student.findFirst({
          where: { id: studentId, organizationId: context.user.organizationId },
        });
        if (!student) throw notFound('Student was not found');
        if (!context.allBranches && !context.branchIds.has(student.branchId)) {
          throw notFound('Student was not found');
        }
        const guardian = await tx.guardian.findFirst({
          where: { id: input.guardianId, organizationId: context.user.organizationId },
        });
        if (!guardian) throw notFound('Guardian was not found');
        await linkGuardianInTransaction(tx, context, student, guardian, input);
      }),
    );
    return getStudent(context, studentId);
  } catch (error) {
    handleWriteError(error, 'The guardian could not be linked');
  }
}

export async function unlinkGuardianFromStudent(
  context: AuthContext,
  studentId: string,
  guardianId: string,
): Promise<StudentDetail> {
  requirePermissionForService(context, 'guardian.manage');
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
    }),
  );
  if (!student) throw notFound('Student was not found');
  if (!context.allBranches && !context.branchIds.has(student.branchId)) {
    throw notFound('Student was not found');
  }
  const guardian = await withSqliteRetry(() =>
    prisma.guardian.findFirst({
      where: { id: guardianId, organizationId: context.user.organizationId },
    }),
  );
  if (!guardian) throw notFound('Guardian was not found');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const deleted = await tx.guardianStudentLink.deleteMany({
        where: {
          organizationId: context.user.organizationId,
          guardianProfileId: guardian.personProfileId,
          studentProfileId: student.personProfileId,
        },
      });
      if (deleted.count === 0) throw notFound('Guardian link was not found');
      await recordAdmissionAudit(tx, context, {
        branchId: student.branchId,
        action: SECURITY_AUDIT_ACTIONS.guardianUnlinked,
        entityType: 'Student',
        entityId: student.id,
        details: { guardianId },
      });
    }),
  );
  return getStudent(context, studentId);
}

export interface GuardianSummary {
  id: string;
  guardianNumber: string;
  nameEn: string;
  nameAr: string | null;
  branchId: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  occupation: string | null;
  isActive: boolean;
  linkedStudents: Array<{
    studentId: string;
    studentNumber: string;
    nameEn: string;
    nameAr: string | null;
    relationship: string | null;
    isPrimary: boolean;
    isEmergency: boolean;
    isAuthorizedPickup: boolean;
  }>;
}

function guardianInclude() {
  return {
    branch: true,
    personProfile: {
      include: {
        guardianLinks: {
          include: {
            student: { include: { studentRecord: true } },
          },
          orderBy: [{ isPrimary: 'desc' as const }, { createdAt: 'asc' as const }],
        },
      },
    },
  } satisfies Prisma.GuardianInclude;
}

type GuardianRecord = Prisma.GuardianGetPayload<{ include: ReturnType<typeof guardianInclude> }>;

function guardianSummary(record: GuardianRecord, context: AuthContext): GuardianSummary {
  return {
    id: record.id,
    guardianNumber: record.guardianNumber,
    nameEn: record.personProfile.nameEn,
    nameAr: record.personProfile.nameAr,
    branchId: record.branchId,
    phone: record.phone,
    email: record.email,
    address: record.address,
    occupation: record.occupation,
    isActive: record.isActive,
    linkedStudents: record.personProfile.guardianLinks
      .filter((link) => link.student.studentRecord)
      .filter(
        (link) =>
          context.allBranches || context.branchIds.has(link.student.studentRecord!.branchId),
      )
      .map((link) => {
        const student = link.student.studentRecord;
        if (!student) throw new Error('Student record missing');
        return {
          studentId: student.id,
          studentNumber: student.studentNumber,
          nameEn: link.student.nameEn,
          nameAr: link.student.nameAr,
          relationship: link.relationship,
          isPrimary: link.isPrimary,
          isEmergency: link.isEmergency,
          isAuthorizedPickup: link.isAuthorizedPickup,
        };
      }),
  };
}

export async function listGuardians(
  context: AuthContext,
  query: AdmissionListQuery = {},
): Promise<Page<GuardianSummary>> {
  requirePermissionForService(context, 'guardian.view');
  const { page, pageSize, skip } = normalizePage(query);
  const branchIds = accessibleBranchIds(context);
  const where: Prisma.GuardianWhereInput = {
    organizationId: context.user.organizationId,
    ...(query.search
      ? {
          OR: [
            { guardianNumber: { contains: query.search } },
            { phone: { contains: query.search } },
            { email: { contains: query.search } },
            { personProfile: { nameEn: { contains: query.search } } },
            { personProfile: { nameAr: { contains: query.search } } },
          ],
        }
      : {}),
    ...(query.branchId
      ? {
          AND: [
            {
              OR: [
                { branchId: query.branchId },
                {
                  personProfile: {
                    guardianLinks: {
                      some: { student: { studentRecord: { branchId: query.branchId } } },
                    },
                  },
                },
              ],
            },
          ],
        }
      : branchIds
        ? {
            AND: [
              {
                OR: [
                  { branchId: { in: branchIds } },
                  {
                    personProfile: {
                      guardianLinks: {
                        some: { student: { studentRecord: { branchId: { in: branchIds } } } },
                      },
                    },
                  },
                ],
              },
            ],
          }
        : {}),
  };
  const [total, records] = await withSqliteRetry(() =>
    Promise.all([
      prisma.guardian.count({ where }),
      prisma.guardian.findMany({
        where,
        include: guardianInclude(),
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take: pageSize,
      }),
    ]),
  );
  return toPage(
    records.map((record) => guardianSummary(record, context)),
    total,
    page,
    pageSize,
  );
}

export async function getGuardian(
  context: AuthContext,
  guardianId: string,
): Promise<GuardianSummary> {
  requirePermissionForService(context, 'guardian.view');
  const record = await withSqliteRetry(() =>
    prisma.guardian.findFirst({
      where: { id: guardianId, organizationId: context.user.organizationId },
      include: guardianInclude(),
    }),
  );
  if (!record) throw notFound('Guardian was not found');
  if (
    !context.allBranches &&
    !(record.branchId && context.branchIds.has(record.branchId)) &&
    !record.personProfile.guardianLinks.some(
      (link) =>
        link.student.studentRecord && context.branchIds.has(link.student.studentRecord.branchId),
    )
  ) {
    throw notFound('Guardian was not found');
  }
  return guardianSummary(record, context);
}

export async function createGuardian(
  context: AuthContext,
  input: {
    branchId?: string | null;
    nameEn: string;
    nameAr?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    occupation?: string | null;
  },
): Promise<GuardianSummary> {
  requirePermissionForService(context, 'guardian.manage');
  if (!input.branchId && !context.allBranches) {
    throw badRequest('A branch is required for this guardian');
  }
  if (input.branchId && !context.allBranches && !context.branchIds.has(input.branchId)) {
    throw forbidden('You do not have access to this branch');
  }
  try {
    const guardian = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const guardianNumber = `GRD-${String(
          await nextSequence(tx, context.user.organizationId, 'GUARDIAN'),
        ).padStart(6, '0')}`;
        const profile = await tx.personProfile.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId ?? null,
            profileType: 'GUARDIAN',
            referenceCode: guardianNumber,
            nameEn: input.nameEn,
            nameAr: textOrNull(input.nameAr),
          },
        });
        const created = await tx.guardian.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId ?? null,
            personProfileId: profile.id,
            guardianNumber,
            phone: textOrNull(input.phone),
            email: textOrNull(input.email),
            address: textOrNull(input.address),
            occupation: textOrNull(input.occupation),
            createdBy: context.user.id,
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: input.branchId ?? null,
          action: SECURITY_AUDIT_ACTIONS.guardianCreated,
          entityType: 'Guardian',
          entityId: created.id,
          details: { guardianNumber },
        });
        return created;
      }),
    );
    return getGuardian(context, guardian.id);
  } catch (error) {
    handleWriteError(error, 'The guardian could not be created');
  }
}

export async function updateGuardian(
  context: AuthContext,
  guardianId: string,
  input: {
    nameEn?: string;
    nameAr?: string | null;
    phone?: string | null;
    email?: string | null;
    address?: string | null;
    occupation?: string | null;
    isActive?: boolean;
  },
): Promise<GuardianSummary> {
  requirePermissionForService(context, 'guardian.manage');
  const existing = await withSqliteRetry(() =>
    prisma.guardian.findFirst({
      where: { id: guardianId, organizationId: context.user.organizationId },
      include: { personProfile: true },
    }),
  );
  if (!existing) throw notFound('Guardian was not found');
  if (existing.branchId && !context.allBranches && !context.branchIds.has(existing.branchId)) {
    throw notFound('Guardian was not found');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.personProfile.update({
          where: { id: existing.personProfileId },
          data: {
            ...(input.nameEn !== undefined ? { nameEn: input.nameEn } : {}),
            ...(input.nameAr !== undefined ? { nameAr: textOrNull(input.nameAr) } : {}),
          },
        });
        await tx.guardian.update({
          where: { id: existing.id },
          data: {
            ...(input.phone !== undefined ? { phone: textOrNull(input.phone) } : {}),
            ...(input.email !== undefined ? { email: textOrNull(input.email) } : {}),
            ...(input.address !== undefined ? { address: textOrNull(input.address) } : {}),
            ...(input.occupation !== undefined ? { occupation: textOrNull(input.occupation) } : {}),
            ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
          },
        });
        await recordAdmissionAudit(tx, context, {
          branchId: existing.branchId,
          action: SECURITY_AUDIT_ACTIONS.guardianUpdated,
          entityType: 'Guardian',
          entityId: existing.id,
          details: { fields: Object.keys(input).sort() },
        });
      }),
    );
    return getGuardian(context, existing.id);
  } catch (error) {
    handleWriteError(error, 'The guardian could not be updated');
  }
}
