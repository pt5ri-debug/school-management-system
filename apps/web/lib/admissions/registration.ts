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

export async function registerStudent(
  context: AuthContext,
  input: RegisterStudentInput,
): Promise<StudentDetail> {
  requirePermissionForService(context, 'student.profile.create');
  requirePermissionForService(context, 'student.profile.view');
  requirePermissionForService(context, 'guardian.manage');
  requirePermissionForService(context, 'enrollment.create');
  if (!['NEW', 'TRANSFER'].includes(input.enrollmentType)) {
    throw badRequest('Direct registration supports NEW or TRANSFER enrollment only');
  }

  try {
    const student = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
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
          nationality: input.nationality,
          address: input.address,
          phone: input.phone,
          email: input.email,
          previousSchool: input.previousSchool,
          source: 'DIRECT_REGISTRATION',
        });

        const guardian = await findOrCreateGuardianInTransaction(tx, context, {
          branchId: section.branchId,
          nameEn: input.guardianNameEn,
          nameAr: input.guardianNameAr,
          phone: input.guardianPhone,
          email: input.guardianEmail,
          address: input.address,
          relationship: input.guardianRelationship,
        });
        const hasPrimary = await tx.guardianStudentLink.findFirst({
          where: {
            organizationId: context.user.organizationId,
            studentProfileId: created.personProfileId,
            isPrimary: true,
          },
          select: { guardianProfileId: true },
        });
        await linkGuardianInTransaction(tx, context, created, guardian, {
          relationship: input.guardianRelationship,
          isPrimary: !hasPrimary,
          isEmergency: true,
          isAuthorizedPickup: true,
          canReceiveCommunications: true,
        });

        await createEnrollmentInTransaction(
          tx,
          context,
          {
            studentId: created.id,
            sectionId: input.sectionId,
            enrollmentDate: input.enrollmentDate,
            enrollmentType: input.enrollmentType,
            notes: input.notes ?? null,
          },
          { skipPermission: true },
        );
        return created;
      }),
    );
    return getStudent(context, student.id);
  } catch (error) {
    handleWriteError(error, 'The student could not be registered');
  }
}
