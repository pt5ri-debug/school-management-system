// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import {
  TEST_ORIGIN,
  authHeaders,
  createOrganization,
  createRole,
  createTestDatabase,
  createTestUser,
  loginUser,
  type TestDatabase,
} from '../security/helpers';

let database: TestDatabase;
let prisma: PrismaClient;
let organizationId: string;
let branchAId: string;
let branchBId: string;
let stageId: string;
let gradeId: string;
let yearId: string;
let sectionId: string;
let secondSectionId: string;
let allContext: AuthContext;
let branchAContext: AuthContext;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const context = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!context) throw new Error('Session context was not created');
  return context;
}

function applicationInput(overrides: Record<string, unknown> = {}) {
  return {
    branchId: branchAId,
    academicYearId: yearId,
    stageId,
    gradeId,
    studentNameEn: 'Omar Test Student',
    studentNameAr: 'عمر طالب اختبار',
    dateOfBirth: new Date('2018-04-12T00:00:00.000Z'),
    gender: 'MALE',
    guardianNameEn: 'Hassan Test Guardian',
    guardianNameAr: 'حسن ولي أمر اختبار',
    guardianPhone: '+201000000001',
    guardianEmail: 'guardian@example.test',
    ...overrides,
  };
}

beforeAll(async () => {
  database = await createTestDatabase('admission-enrollment');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'admission-test', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const role = await createRole(
    prisma,
    organizationId,
    'admission-administrator',
    permissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'admission-admin@example.test',
    roleId: role.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'admission-branch@example.test',
    roleId: role.id,
    allBranches: false,
  });
  allContext = await contextFor('admission-admin@example.test');
  branchAContext = await contextFor('admission-branch@example.test');

  const academic = await import('@/lib/academic/service');
  const stage = await academic.createEducationalStage(allContext, {
    code: 'primary',
    nameEn: 'Primary',
    nameAr: 'الابتدائي',
    displayOrder: 1,
  });
  stageId = stage.id;
  const grade = await academic.createGrade(allContext, {
    stageId,
    code: 'G1',
    nameEn: 'Grade 1',
    nameAr: 'الصف الأول',
    displayOrder: 1,
  });
  gradeId = grade.id;
  const branchB = await academic.createBranch(allContext, {
    code: 'B2',
    nameEn: 'Branch B',
    nameAr: 'الفرع ب',
    stageIds: [stageId],
  });
  branchBId = branchB.id;
  await prisma.branchStage.upsert({
    where: { branchId_stageId: { branchId: branchAId, stageId } },
    create: { organizationId, branchId: branchAId, stageId },
    update: {},
  });
  const year = await academic.createAcademicYear(allContext, {
    name: '2026-2027',
    startsOn: new Date('2026-08-20T00:00:00.000Z'),
    endsOn: new Date('2027-06-20T00:00:00.000Z'),
    isActive: true,
  });
  yearId = year.id;
  const section = await academic.createSection(allContext, {
    branchId: branchAId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-A',
    nameEn: 'Grade 1 A',
    nameAr: 'الصف الأول أ',
    capacity: 5,
  });
  sectionId = section.id;
  const secondSection = await academic.createSection(allContext, {
    branchId: branchAId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-B',
    nameEn: 'Grade 1 B',
    nameAr: 'الصف الأول ب',
    capacity: 5,
  });
  secondSectionId = secondSection.id;

  const settings = await import('@/lib/admissions/settings');
  await settings.updateAdmissionSettings(allContext, { requireDocumentsForApproval: false });
  const shared = await import('@/lib/admissions/shared');
  await shared.ensureDocumentCategories(prisma, organizationId);
});

afterAll(async () => {
  await database.close();
});

describe('admission and enrollment lifecycle', () => {
  it('creates, submits, approves, enrolls, transfers, withdraws, and re-admits a student', async () => {
    const applications = await import('@/lib/admissions/applications');
    const enrollments = await import('@/lib/admissions/enrollments');
    const people = await import('@/lib/admissions/people');

    const created = await applications.createApplication(
      branchAContext,
      applicationInput({ studentNameEn: 'Lifecycle Student', studentNameAr: 'طالب دورة الحياة' }),
    );
    expect(created.status).toBe('DRAFT');
    expect(created.applicationNumber).toMatch(/^APP-\d{4}-\d{6}$/);

    const submitted = await applications.submitApplication(branchAContext, created.id);
    expect(submitted.status).toBe('SUBMITTED');
    const approved = await applications.approveApplication(branchAContext, created.id, {});
    expect(approved.status).toBe('APPROVED');
    expect(approved.enrollmentPending).toBe(true);
    expect(approved.studentId).toBeTruthy();

    const student = await people.getStudent(branchAContext, approved.studentId!);
    expect(student.status).toBe('ACTIVE');
    expect(student.guardians).toHaveLength(1);
    expect(student.guardians[0]?.isPrimary).toBe(true);

    const enrollment = await enrollments.createEnrollment(branchAContext, {
      studentId: student.id,
      sectionId,
      enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
      enrollmentType: 'NEW',
    });
    expect(enrollment.status).toBe('ACTIVE');
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: sectionId } })).enrolledCount,
    ).toBe(1);
    const enrolledApplication = await applications.getApplication(allContext, created.id);
    expect(enrolledApplication.status).toBe('ENROLLED');
    expect(enrolledApplication.enrollmentPending).toBe(false);

    const transferred = await enrollments.transferEnrollment(branchAContext, enrollment.id, {
      targetSectionId: secondSectionId,
      effectiveDate: new Date('2026-10-01T00:00:00.000Z'),
      reason: 'Section balance',
    });
    expect(transferred.sectionId).toBe(secondSectionId);
    expect(
      (await prisma.studentEnrollment.findUniqueOrThrow({ where: { id: enrollment.id } })).status,
    ).toBe('TRANSFERRED');
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: sectionId } })).enrolledCount,
    ).toBe(0);
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: secondSectionId } })).enrolledCount,
    ).toBe(1);

    await enrollments.withdrawEnrollment(branchAContext, transferred.id, 'Family request');
    expect(
      (await prisma.studentEnrollment.findUniqueOrThrow({ where: { id: transferred.id } })).status,
    ).toBe('WITHDRAWN');
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: secondSectionId } })).enrolledCount,
    ).toBe(0);
    expect((await prisma.student.findUniqueOrThrow({ where: { id: student.id } })).status).toBe(
      'WITHDRAWN',
    );

    const readmitted = await enrollments.createEnrollment(branchAContext, {
      studentId: student.id,
      sectionId,
      enrollmentDate: new Date('2027-02-01T00:00:00.000Z'),
      enrollmentType: 'RE_ADMISSION',
    });
    expect(readmitted.status).toBe('ACTIVE');
    expect((await prisma.student.findUniqueOrThrow({ where: { id: student.id } })).status).toBe(
      'ACTIVE',
    );
  });

  it('registers a student, guardian link, and enrollment in one transaction', async () => {
    const academic = await import('@/lib/academic/service');
    const registration = await import('@/lib/admissions/registration');
    const people = await import('@/lib/admissions/people');

    const section = await academic.createSection(allContext, {
      branchId: branchAId,
      academicYearId: yearId,
      gradeId,
      code: 'G1-C',
      nameEn: 'Grade 1 C',
      nameAr: 'الصف الأول ج',
      capacity: 3,
    });
    const student = await registration.registerStudent(allContext, {
      sectionId: section.id,
      enrollmentDate: new Date('2026-09-05T00:00:00.000Z'),
      enrollmentType: 'NEW',
      nameEn: 'Registered Student',
      nameAr: 'طالب مسجل',
      dateOfBirth: new Date('2018-01-01T00:00:00.000Z'),
      gender: 'FEMALE',
      guardianNameEn: 'Registered Guardian',
      guardianNameAr: 'ولي أمر مسجل',
      guardianPhone: '+201000000099',
      guardianEmail: 'registered.guardian@example.test',
      guardianRelationship: 'Mother',
    });

    expect(student.studentNumber).toMatch(/^STU-\d{4}-\d{6}$/);
    expect(student.guardians).toHaveLength(1);
    expect(student.guardians[0]?.isPrimary).toBe(true);
    expect(student.enrollments).toHaveLength(1);
    expect(student.enrollments[0]?.sectionNameEn).toBe('Grade 1 C');
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: section.id } })).enrolledCount,
    ).toBe(1);

    const guardian = await people.getGuardian(allContext, student.guardians[0]!.guardianId);
    expect(guardian.linkedStudents.some((linked) => linked.studentId === student.id)).toBe(true);

    const secondGuardian = await people.createGuardian(allContext, {
      branchId: branchAId,
      nameEn: 'Second Guardian',
      phone: '+201000000098',
    });
    const linked = await people.linkGuardianToStudent(allContext, student.id, {
      guardianId: secondGuardian.id,
      relationship: 'Father',
      isPrimary: false,
    });
    expect(linked.guardians).toHaveLength(2);

    const unlinked = await people.unlinkGuardianFromStudent(
      allContext,
      student.id,
      secondGuardian.id,
    );
    expect(unlinked.guardians).toHaveLength(1);
  });

  it('requires configured documents before approval and enforces document review reasons', async () => {
    const settings = await import('@/lib/admissions/settings');
    const applications = await import('@/lib/admissions/applications');
    const documents = await import('@/lib/admissions/documents');
    await settings.updateAdmissionSettings(allContext, { requireDocumentsForApproval: true });

    const created = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Document Student',
        studentNameAr: 'طالب المستندات',
        guardianPhone: '+201000000002',
        guardianEmail: 'documents@example.test',
      }),
    );
    await applications.submitApplication(allContext, created.id);
    await expect(applications.approveApplication(allContext, created.id, {})).rejects.toMatchObject(
      { status: 409, code: 'required_documents_missing' },
    );

    const required = await prisma.admissionDocumentCategory.findMany({
      where: { organizationId, isRequired: true, isActive: true },
    });
    for (const category of required) {
      const document = await documents.uploadApplicationDocument(allContext, created.id, {
        categoryId: category.id,
        file: new File(['document body'], `${category.code}.txt`, { type: 'text/plain' }),
      });
      await expect(
        documents.reviewApplicationDocument(allContext, created.id, document.id, {
          reviewStatus: 'REJECTED',
        }),
      ).rejects.toMatchObject({ status: 409 });
      await documents.reviewApplicationDocument(allContext, created.id, document.id, {
        reviewStatus: 'ACCEPTED',
      });
    }
    const approved = await applications.approveApplication(allContext, created.id, {});
    expect(approved.status).toBe('APPROVED');
    expect(approved.documents.length).toBeGreaterThanOrEqual(required.length);
    await settings.updateAdmissionSettings(allContext, { requireDocumentsForApproval: false });
  });

  it('warns on duplicate student name and date of birth before approval', async () => {
    const applications = await import('@/lib/admissions/applications');
    const input = applicationInput({
      studentNameEn: 'Duplicate Student',
      studentNameAr: 'طالب مكرر',
      dateOfBirth: new Date('2019-01-01T00:00:00.000Z'),
      guardianPhone: '+201000000003',
      guardianEmail: 'duplicate-one@example.test',
    });
    const first = await applications.createApplication(allContext, input);
    await applications.submitApplication(allContext, first.id);
    await applications.approveApplication(allContext, first.id, {});

    const second = await applications.createApplication(
      allContext,
      applicationInput({
        ...input,
        guardianPhone: '+201000000004',
        guardianEmail: 'duplicate-two@example.test',
      }),
    );
    await applications.submitApplication(allContext, second.id);
    await expect(applications.approveApplication(allContext, second.id, {})).rejects.toMatchObject({
      status: 409,
      code: 'duplicate_warning',
    });
    const approved = await applications.approveApplication(allContext, second.id, {
      duplicateAcknowledged: true,
    });
    expect(approved.status).toBe('APPROVED');
    expect(approved.studentId).not.toBe(first.studentId);
  });

  it('enforces capacity atomically and rolls back the approval when enrollment fails', async () => {
    const applications = await import('@/lib/admissions/applications');
    const academic = await import('@/lib/academic/service');
    const smallSection = await academic.createSection(allContext, {
      branchId: branchAId,
      academicYearId: yearId,
      gradeId,
      code: 'G1-SMALL',
      nameEn: 'Small section',
      nameAr: 'شعبة صغيرة',
      capacity: 1,
    });
    const first = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Capacity One',
        studentNameAr: 'سعة واحد',
        guardianPhone: '+201000000005',
        guardianEmail: 'capacity-one@example.test',
      }),
    );
    await applications.submitApplication(allContext, first.id);
    await applications.approveApplication(allContext, first.id, { sectionId: smallSection.id });
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: smallSection.id } })).enrolledCount,
    ).toBe(1);

    const second = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Capacity Two',
        studentNameAr: 'سعة اثنان',
        guardianPhone: '+201000000006',
        guardianEmail: 'capacity-two@example.test',
      }),
    );
    await applications.submitApplication(allContext, second.id);
    const studentsBefore = await prisma.student.count({ where: { organizationId } });
    await expect(
      applications.approveApplication(allContext, second.id, { sectionId: smallSection.id }),
    ).rejects.toMatchObject({ status: 409 });
    expect(await prisma.student.count({ where: { organizationId } })).toBe(studentsBefore);
    const unchanged = await prisma.admissionApplication.findUniqueOrThrow({
      where: { id: second.id },
    });
    expect(unchanged.status).toBe('SUBMITTED');
    expect(unchanged.studentId).toBeNull();
  });

  it('serializes concurrent approvals for the last section seat', async () => {
    const applications = await import('@/lib/admissions/applications');
    const academic = await import('@/lib/academic/service');
    const lastSeatSection = await academic.createSection(allContext, {
      branchId: branchAId,
      academicYearId: yearId,
      gradeId,
      code: 'G1-LAST',
      nameEn: 'Last seat section',
      nameAr: 'شعبة المقعد الأخير',
      capacity: 1,
    });
    const one = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Concurrent One',
        studentNameAr: 'متزامن واحد',
        guardianPhone: '+201000000008',
        guardianEmail: 'concurrent-one@example.test',
      }),
    );
    const two = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Concurrent Two',
        studentNameAr: 'متزامن اثنان',
        guardianPhone: '+201000000009',
        guardianEmail: 'concurrent-two@example.test',
      }),
    );
    await applications.submitApplication(allContext, one.id);
    await applications.submitApplication(allContext, two.id);
    const results = await Promise.allSettled([
      applications.approveApplication(allContext, one.id, { sectionId: lastSeatSection.id }),
      applications.approveApplication(allContext, two.id, { sectionId: lastSeatSection.id }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(
      (await prisma.section.findUniqueOrThrow({ where: { id: lastSeatSection.id } })).enrolledCount,
    ).toBe(1);
    expect(
      await prisma.studentEnrollment.count({
        where: { sectionId: lastSeatSection.id, status: 'ACTIVE' },
      }),
    ).toBe(1);
  });

  it('allows only one concurrent approval of the same application', async () => {
    const applications = await import('@/lib/admissions/applications');
    const created = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Single Approval Student',
        studentNameAr: 'طالب اعتماد واحد',
        guardianPhone: '+201000000010',
        guardianEmail: 'single-approval@example.test',
      }),
    );
    await applications.submitApplication(allContext, created.id);
    const studentsBefore = await prisma.student.count({ where: { organizationId } });
    const results = await Promise.allSettled([
      applications.approveApplication(allContext, created.id, {}),
      applications.approveApplication(allContext, created.id, {}),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected')).toHaveLength(1);
    expect(await prisma.student.count({ where: { organizationId } })).toBe(studentsBefore + 1);
    const stored = await prisma.admissionApplication.findUniqueOrThrow({
      where: { id: created.id },
    });
    expect(stored.status).toBe('APPROVED');
    expect(stored.studentId).toBeTruthy();
  });

  it('links and unlinks a second guardian with relationship flags', async () => {
    const applications = await import('@/lib/admissions/applications');
    const people = await import('@/lib/admissions/people');
    const created = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Guardian Link Student',
        studentNameAr: 'طالب ربط ولي الأمر',
        guardianPhone: '+201000000011',
        guardianEmail: 'guardian-link@example.test',
      }),
    );
    await applications.submitApplication(allContext, created.id);
    const approved = await applications.approveApplication(allContext, created.id, {});
    const student = await people.getStudent(allContext, approved.studentId!);
    expect(student.guardians).toHaveLength(1);

    const second = await people.createGuardian(allContext, {
      branchId: branchAId,
      nameEn: 'Second Test Guardian',
      nameAr: 'ولي الأمر الثاني',
      phone: '+201000000012',
      email: 'second-guardian@example.test',
    });
    const linked = await people.linkGuardianToStudent(allContext, student.id, {
      guardianId: second.id,
      relationship: 'UNCLE',
      isEmergency: true,
      isAuthorizedPickup: true,
    });
    expect(linked.guardians).toHaveLength(2);
    const link = linked.guardians.find((guardian) => guardian.guardianId === second.id);
    expect(link).toMatchObject({
      relationship: 'UNCLE',
      isEmergency: true,
      isAuthorizedPickup: true,
      isPrimary: false,
    });

    const unlinked = await people.unlinkGuardianFromStudent(allContext, student.id, second.id);
    expect(unlinked.guardians).toHaveLength(1);
    const guardian = await people.getGuardian(allContext, second.id);
    expect(guardian.linkedStudents.some((entry) => entry.studentId === student.id)).toBe(false);
    await expect(
      people.unlinkGuardianFromStudent(allContext, student.id, second.id),
    ).rejects.toMatchObject({ status: 404 });
  });

  it('rejects linking an existing student from another branch to an application', async () => {
    const applications = await import('@/lib/admissions/applications');
    const first = await applications.createApplication(
      allContext,
      applicationInput({
        studentNameEn: 'Cross Branch Existing Student',
        studentNameAr: 'طالب موجود في فرع آخر',
        guardianPhone: '+201000000013',
        guardianEmail: 'cross-branch-existing@example.test',
      }),
    );
    await applications.submitApplication(allContext, first.id);
    const approved = await applications.approveApplication(allContext, first.id, {});
    const other = await applications.createApplication(
      allContext,
      applicationInput({
        branchId: branchBId,
        studentNameEn: 'Cross Branch Application',
        studentNameAr: 'طلب فرع آخر',
        guardianPhone: '+201000000014',
        guardianEmail: 'cross-branch-application@example.test',
      }),
    );
    await applications.submitApplication(allContext, other.id);
    await expect(
      applications.approveApplication(allContext, other.id, {
        existingStudentId: approved.studentId!,
      }),
    ).rejects.toMatchObject({ status: 409 });
    const stored = await prisma.admissionApplication.findUniqueOrThrow({ where: { id: other.id } });
    expect(stored.status).toBe('SUBMITTED');
    expect(stored.studentId).toBeNull();
  });

  it('isolates branches and rejects cross-branch application and guardian access', async () => {
    const applications = await import('@/lib/admissions/applications');
    const people = await import('@/lib/admissions/people');
    const created = await applications.createApplication(
      allContext,
      applicationInput({
        branchId: branchBId,
        studentNameEn: 'Branch B Student',
        studentNameAr: 'طالب الفرع ب',
        guardianPhone: '+201000000007',
        guardianEmail: 'branch-b@example.test',
      }),
    );
    await expect(applications.getApplication(branchAContext, created.id)).rejects.toMatchObject({
      status: 404,
    });
    const listed = await applications.listApplications(branchAContext, { pageSize: 100 });
    expect(listed.items.some((application) => application.id === created.id)).toBe(false);
    await expect(
      applications.createApplication(branchAContext, applicationInput({ branchId: branchBId })),
    ).rejects.toMatchObject({ status: 404 });

    await applications.submitApplication(allContext, created.id);
    const approvedB = await applications.approveApplication(allContext, created.id, {});
    const studentB = await people.getStudent(allContext, approvedB.studentId!);
    expect(studentB.guardians).toHaveLength(1);
    await expect(people.getStudent(branchAContext, studentB.id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      people.getGuardian(branchAContext, studentB.guardians[0]!.guardianId),
    ).rejects.toMatchObject({ status: 404 });
  });
});
