import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  badRequest,
  conflict,
  ensureAdmissionSettings,
  formatNumber,
  handleWriteError,
  nextSequence,
  notFound,
  requirePermissionForService,
  type TransactionClient,
} from './shared';
import {
  createStudentRecordInTransaction,
  findOrCreateGuardianInTransaction,
  getStudent,
  linkGuardianInTransaction,
  type StudentDetail,
} from './people';
import { createEnrollmentInTransaction } from './enrollments';
import type { registerStudentSchema } from './schemas';

export type RegisterStudentInput = z.infer<typeof registerStudentSchema>;

function present(value: string | null | undefined): boolean {
  return Boolean(value?.trim());
}

function guardianName(
  nameEn: string | null | undefined,
  nameAr: string | null | undefined,
): string | null {
  return nameEn?.trim() || nameAr?.trim() || null;
}

function hasFatherData(input: RegisterStudentInput): boolean {
  return [
    input.fatherNameEn,
    input.fatherNameAr,
    input.fatherNationalId,
    input.fatherQualification,
    input.fatherOccupation,
    input.fatherPhone,
    input.fatherAddress,
  ].some(present);
}

function hasMotherData(input: RegisterStudentInput): boolean {
  return [
    input.motherNameEn,
    input.motherNameAr,
    input.motherNationalId,
    input.motherQualification,
    input.motherOccupation,
    input.motherPhone,
    input.motherAddress,
  ].some(present);
}

export async function registerStudentInTransaction(
  tx: TransactionClient,
  context: AuthContext,
  input: RegisterStudentInput,
): Promise<Awaited<ReturnType<typeof createStudentRecordInTransaction>>> {
  if (!['NEW', 'TRANSFER'].includes(input.enrollmentType)) {
    throw badRequest('Direct registration supports NEW or TRANSFER enrollment only');
  }
  const section = await tx.section.findFirst({
    where: { id: input.sectionId, organizationId: context.user.organizationId },
    include: { academicYear: true, branch: true, grade: true },
  });
  if (!section) throw notFound('Section was not found');
  if (!context.allBranches && !context.branchIds.has(section.branchId)) {
    throw notFound('Section was not found');
  }
  if (!section.branch.isActive) throw conflict('The branch is not active');
  if (!section.academicYear.isActive) {
    throw conflict('The academic year is not open for enrollment');
  }
  if (input.gradeId && input.gradeId !== section.gradeId) {
    throw badRequest('The selected section does not match the selected grade');
  }

  const duplicate = await tx.student.findFirst({
    where: {
      organizationId: context.user.organizationId,
      OR: [
        ...(input.nationalId ? [{ nationalId: input.nationalId }] : []),
        ...(input.schoolStudentCode ? [{ schoolStudentCode: input.schoolStudentCode }] : []),
        ...(input.studentCode ? [{ studentCode: input.studentCode }] : []),
        ...(input.registrationNumber ? [{ registrationNumber: input.registrationNumber }] : []),
      ],
    },
    select: { id: true },
  });
  if (duplicate) {
    throw conflict(
      'A student with the same national ID, school code, student code, or registration number already exists',
      'duplicate_student',
    );
  }
  const settings = await ensureAdmissionSettings(tx, context.user.organizationId);
  const studentNumber = formatNumber(
    settings.studentPrefix,
    await nextSequence(tx, context.user.organizationId, 'STUDENT'),
    section.academicYear.startsOn.getUTCFullYear(),
  );
  const created = await createStudentRecordInTransaction(tx, context, {
    branchId: section.branchId,
    studentNumber,
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    dateOfBirth: input.dateOfBirth,
    placeOfBirth: input.placeOfBirth,
    gender: input.gender,
    nationality: input.originalNationality ?? input.nationality,
    address: input.address,
    phone: input.phone,
    email: input.email,
    previousSchool: input.previousSchool,
    schoolStudentCode: input.schoolStudentCode,
    nationalId: input.nationalId,
    studentCode: input.studentCode,
    registrationNumber: input.registrationNumber,
    nonEgyptianBirthDate: input.nonEgyptianBirthDate ?? null,
    originalNationality: input.originalNationality ?? input.nationality,
    countryComingFrom: input.countryComingFrom,
    otherNationality: input.otherNationality,
    religion: input.religion,
    registrationType: input.registrationType,
    inclusionStatus: input.inclusionStatus,
    educationalGovernorate: input.educationalGovernorate,
    guardianshipReason: input.guardianshipReason,
    chronicDiseases: input.chronicDiseases,
    source: 'DIRECT_REGISTRATION',
  });

  let fatherGuardian: Awaited<ReturnType<typeof findOrCreateGuardianInTransaction>> | null = null;
  let motherGuardian: Awaited<ReturnType<typeof findOrCreateGuardianInTransaction>> | null = null;
  if (hasFatherData(input)) {
    const name = guardianName(input.fatherNameEn, input.fatherNameAr);
    if (!name) throw badRequest('A father name is required when father information is provided');
    const father = await findOrCreateGuardianInTransaction(tx, context, {
      branchId: section.branchId,
      nameEn: name,
      nameAr: input.fatherNameAr,
      nationalId: input.fatherNationalId,
      qualification: input.fatherQualification,
      occupation: input.fatherOccupation,
      phone: input.fatherPhone,
      address: input.fatherAddress,
      relationship: 'FATHER',
    });
    fatherGuardian = father;
    await linkGuardianInTransaction(tx, context, created, father, {
      relationship: 'FATHER',
      isPrimary: false,
      isEmergency: true,
      isAuthorizedPickup: true,
      canReceiveCommunications: true,
    });
  }

  if (hasMotherData(input)) {
    const name = guardianName(input.motherNameEn, input.motherNameAr);
    if (!name) throw badRequest('A mother name is required when mother information is provided');
    const mother = await findOrCreateGuardianInTransaction(tx, context, {
      branchId: section.branchId,
      nameEn: name,
      nameAr: input.motherNameAr,
      nationalId: input.motherNationalId,
      qualification: input.motherQualification,
      occupation: input.motherOccupation,
      phone: input.motherPhone,
      address: input.motherAddress,
      relationship: 'MOTHER',
    });
    motherGuardian = mother;
    await linkGuardianInTransaction(tx, context, created, mother, {
      relationship: 'MOTHER',
      isPrimary: false,
      isEmergency: true,
      isAuthorizedPickup: true,
      canReceiveCommunications: true,
    });
  }

  const legalGuardianName = guardianName(input.guardianNameEn, input.guardianNameAr);
  if (!legalGuardianName) throw badRequest('A legal guardian name is required');
  const guardian = await findOrCreateGuardianInTransaction(tx, context, {
    branchId: section.branchId,
    nameEn: legalGuardianName,
    nameAr: input.guardianNameAr,
    nationalId: input.guardianNationalId,
    qualification: input.guardianQualification,
    occupation: input.guardianOccupation,
    phone: input.guardianPhone,
    email: input.guardianEmail,
    address: input.guardianAddress,
    relationship: input.guardianRelationship,
  });
  const existingFamilyLink = [fatherGuardian, motherGuardian].find(
    (candidate) => candidate?.personProfileId === guardian.personProfileId,
  );
  if (existingFamilyLink) {
    await tx.guardianStudentLink.updateMany({
      where: {
        organizationId: context.user.organizationId,
        guardianProfileId: guardian.personProfileId,
        studentProfileId: created.personProfileId,
      },
      data: {
        isPrimary: true,
        isEmergency: true,
        isAuthorizedPickup: true,
        canReceiveCommunications: true,
        ...(input.guardianRelationship?.trim()
          ? { relationship: input.guardianRelationship.trim() }
          : {}),
      },
    });
  } else {
    await linkGuardianInTransaction(tx, context, created, guardian, {
      relationship: input.guardianRelationship?.trim() || 'LEGAL_GUARDIAN',
      isPrimary: true,
      isEmergency: true,
      isAuthorizedPickup: true,
      canReceiveCommunications: true,
    });
  }

  await createEnrollmentInTransaction(
    tx,
    context,
    {
      studentId: created.id,
      sectionId: input.sectionId,
      enrollmentDate: input.enrollmentDate,
      enrollmentType: input.enrollmentType,
      notes: input.notes ?? null,
      enrollmentRegistrationType: input.enrollmentRegistrationType,
      enrollmentNote: input.enrollmentNote,
      foreignLanguage: input.foreignLanguage,
      secondLanguage: input.secondLanguage,
      exemptions: input.exemptions,
      specialization: input.specialization,
    },
    { skipPermission: true },
  );
  return created;
}

export async function registerStudent(
  context: AuthContext,
  input: RegisterStudentInput,
): Promise<StudentDetail> {
  requirePermissionForService(context, 'student.profile.create');
  requirePermissionForService(context, 'student.profile.view');
  requirePermissionForService(context, 'guardian.manage');
  requirePermissionForService(context, 'enrollment.create');

  try {
    const student = await withSqliteRetry(() =>
      prisma.$transaction((tx) => registerStudentInTransaction(tx, context, input)),
    );
    return getStudent(context, student.id);
  } catch (error) {
    handleWriteError(error, 'The student could not be registered');
  }
}
