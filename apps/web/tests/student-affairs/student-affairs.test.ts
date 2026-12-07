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
let yearId: string;
let gradeId: string;
let stageId: string;
let sectionAId: string;
let sectionA2Id: string;
let sectionBId: string;
let adminContext: AuthContext;
let branchAContext: AuthContext;
let limitedContext: AuthContext;
let noteViewerContext: AuthContext;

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

function applicationInput(
  nameEn: string,
  nameAr: string,
  phone: string,
  email: string,
  branchId = branchAId,
) {
  return {
    branchId,
    academicYearId: yearId,
    stageId,
    gradeId,
    studentNameEn: nameEn,
    studentNameAr: nameAr,
    dateOfBirth: new Date('2018-04-12T00:00:00.000Z'),
    gender: 'MALE',
    guardianNameEn: `${nameEn} Guardian`,
    guardianNameAr: `${nameAr} ولي أمر`,
    guardianPhone: phone,
    guardianEmail: email,
  };
}

async function createStudent(
  context: AuthContext,
  nameEn: string,
  nameAr: string,
  phone: string,
  email: string,
  sectionId = sectionAId,
  branchId = branchAId,
): Promise<{ studentId: string; enrollmentId: string }> {
  const applications = await import('@/lib/admissions/applications');
  const enrollments = await import('@/lib/admissions/enrollments');
  const application = await applications.createApplication(
    context,
    applicationInput(nameEn, nameAr, phone, email, branchId),
  );
  await applications.submitApplication(context, application.id);
  const approved = await applications.approveApplication(context, application.id, {});
  if (!approved.studentId) throw new Error('Student was not created');
  const enrollment = await enrollments.createEnrollment(context, {
    studentId: approved.studentId,
    sectionId,
    enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
    enrollmentType: 'NEW',
  });
  return { studentId: approved.studentId, enrollmentId: enrollment.id };
}

beforeAll(async () => {
  database = await createTestDatabase('student-affairs');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'affairs-test', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'affairs-administrator',
    permissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'affairs-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'affairs-branch@example.test',
    roleId: adminRole.id,
    allBranches: false,
  });
  const limitedRole = await createRole(prisma, organizationId, 'affairs-viewer', [
    'student-affairs.record.view',
    'student-affairs.request.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'affairs-viewer@example.test',
    roleId: limitedRole.id,
    allBranches: false,
  });
  const noteViewerRole = await createRole(prisma, organizationId, 'affairs-note-viewer', [
    'student-affairs.record.view',
    'student-affairs.request.view',
    'student-affairs.note.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'affairs-note-viewer@example.test',
    roleId: noteViewerRole.id,
    allBranches: false,
  });
  adminContext = await contextFor('affairs-admin@example.test');
  branchAContext = await contextFor('affairs-branch@example.test');
  limitedContext = await contextFor('affairs-viewer@example.test');
  noteViewerContext = await contextFor('affairs-note-viewer@example.test');

  const academic = await import('@/lib/academic/service');
  const stage = await academic.createEducationalStage(adminContext, {
    code: 'primary',
    nameEn: 'Primary',
    nameAr: 'الابتدائي',
    displayOrder: 1,
  });
  stageId = stage.id;
  const grade = await academic.createGrade(adminContext, {
    stageId,
    code: 'G1',
    nameEn: 'Grade 1',
    nameAr: 'الصف الأول',
    displayOrder: 1,
  });
  gradeId = grade.id;
  const branchB = await academic.createBranch(adminContext, {
    code: 'B2',
    nameEn: 'Branch B',
    nameAr: 'الفرع ب',
    stageIds: [stageId],
  });
  branchBId = branchB.id;
  for (const branchId of [branchAId, branchBId]) {
    await prisma.branchStage.upsert({
      where: { branchId_stageId: { branchId, stageId } },
      create: { organizationId, branchId, stageId },
      update: {},
    });
  }
  const year = await academic.createAcademicYear(adminContext, {
    name: '2026-2027',
    startsOn: new Date('2026-08-20T00:00:00.000Z'),
    endsOn: new Date('2027-06-20T00:00:00.000Z'),
    isActive: true,
  });
  yearId = year.id;
  const sectionA = await academic.createSection(adminContext, {
    branchId: branchAId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-A',
    nameEn: 'Grade 1 A',
    nameAr: 'الصف الأول أ',
    capacity: 10,
  });
  sectionAId = sectionA.id;
  const sectionA2 = await academic.createSection(adminContext, {
    branchId: branchAId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-B',
    nameEn: 'Grade 1 B',
    nameAr: 'الصف الأول ب',
    capacity: 10,
  });
  sectionA2Id = sectionA2.id;
  const sectionB = await academic.createSection(adminContext, {
    branchId: branchBId,
    academicYearId: yearId,
    gradeId,
    code: 'G1-B2',
    nameEn: 'Grade 1 B2',
    nameAr: 'الصف الأول ب2',
    capacity: 10,
  });
  sectionBId = sectionB.id;

  const settings = await import('@/lib/admissions/settings');
  await settings.updateAdmissionSettings(adminContext, { requireDocumentsForApproval: false });
  const shared = await import('@/lib/admissions/shared');
  await shared.ensureDocumentCategories(prisma, organizationId);
});

afterAll(async () => {
  await database.close();
});

describe('student affairs and records', () => {
  it('runs request, transfer, withdrawal, re-admission, document, note, and report workflows', async () => {
    const { studentId, enrollmentId } = await createStudent(
      adminContext,
      'Affairs Student',
      'طالب شؤون الطلاب',
      '+201000001001',
      'affairs-student@example.test',
    );
    const records = await import('@/lib/student-affairs/records');
    const requests = await import('@/lib/student-affairs/requests');
    const transfers = await import('@/lib/student-affairs/transfers');
    const withdrawals = await import('@/lib/student-affairs/withdrawals');
    const readmissions = await import('@/lib/student-affairs/readmissions');
    const documents = await import('@/lib/student-affairs/documents');
    const notes = await import('@/lib/student-affairs/notes');
    const reports = await import('@/lib/student-affairs/reports');
    const settings = await import('@/lib/student-affairs/settings');

    const record = await records.getStudentAffairsRecord(adminContext, studentId);
    expect(record.student.studentNumber).toBeTruthy();
    expect(record.enrollments).toHaveLength(1);

    const requestTypes = await requests.listRequestTypes(adminContext);
    const requestType = requestTypes.find((type) => type.code === 'ENROLLMENT_CERTIFICATE');
    if (!requestType) throw new Error('Request type missing');
    const request = await requests.createRequest(adminContext, {
      studentId,
      requestTypeId: requestType.id,
      description: 'Enrollment certificate for a parent.',
    });
    expect(request.status).toBe('DRAFT');
    await requests.transitionRequest(adminContext, request.id, { status: 'SUBMITTED' });
    await requests.transitionRequest(adminContext, request.id, { status: 'UNDER_REVIEW' });
    await requests.transitionRequest(adminContext, request.id, { status: 'APPROVED' });
    const completedRequest = await requests.transitionRequest(adminContext, request.id, {
      status: 'COMPLETED',
    });
    expect(completedRequest.status).toBe('COMPLETED');
    expect(completedRequest.history.length).toBe(5);

    const transfer = await transfers.createTransfer(adminContext, {
      studentId,
      transferType: 'SECTION',
      toSectionId: sectionA2Id,
      effectiveDate: new Date('2026-10-01T00:00:00.000Z'),
      reason: 'Balance sections',
    });
    await transfers.actOnTransfer(adminContext, transfer.id, 'SUBMIT');
    await transfers.actOnTransfer(adminContext, transfer.id, 'APPROVE');
    await transfers.actOnTransfer(adminContext, transfer.id, 'COMPLETE');
    const oldEnrollment = await prisma.studentEnrollment.findUniqueOrThrow({
      where: { id: enrollmentId },
    });
    expect(oldEnrollment.status).toBe('TRANSFERRED');
    const activeAfterTransfer = await prisma.studentEnrollment.findFirstOrThrow({
      where: { studentId, status: 'ACTIVE' },
    });
    expect(activeAfterTransfer.sectionId).toBe(sectionA2Id);

    await settings.saveClearanceRequirement(adminContext, {
      code: 'FINANCE',
      nameEn: 'Finance clearance',
      nameAr: 'براءة المالية',
      source: 'FINANCE',
      isRequired: true,
    });
    const withdrawal = await withdrawals.createWithdrawal(adminContext, {
      studentId,
      reason: 'Family relocation',
      requestedEffectiveDate: new Date('2026-11-01T00:00:00.000Z'),
    });
    expect(withdrawal.clearance?.items).toHaveLength(1);
    const clearanceItem = withdrawal.clearance?.items[0];
    if (!clearanceItem) throw new Error('Clearance item missing');
    await withdrawals.updateClearanceItem(adminContext, withdrawal.id, {
      itemId: clearanceItem.id,
      status: 'APPROVED',
      notes: 'Confirmed manually',
    });
    await withdrawals.actOnWithdrawal(adminContext, withdrawal.id, 'SUBMIT');
    await withdrawals.actOnWithdrawal(adminContext, withdrawal.id, 'APPROVE');
    await withdrawals.actOnWithdrawal(adminContext, withdrawal.id, 'COMPLETE');
    const withdrawnStudent = await prisma.student.findUniqueOrThrow({ where: { id: studentId } });
    expect(withdrawnStudent.status).toBe('WITHDRAWN');

    const cancelledReAdmission = await readmissions.createReAdmission(adminContext, {
      studentId,
      withdrawalId: withdrawal.id,
      sectionId: sectionAId,
      effectiveDate: new Date('2027-02-01T00:00:00.000Z'),
      reason: 'Cancelled attempt',
    });
    await expect(
      readmissions.createReAdmission(adminContext, {
        studentId,
        withdrawalId: withdrawal.id,
        sectionId: sectionAId,
        effectiveDate: new Date('2027-02-01T00:00:00.000Z'),
        reason: 'Duplicate open attempt',
      }),
    ).rejects.toMatchObject({ status: 409 });
    await readmissions.actOnReAdmission(adminContext, cancelledReAdmission.id, 'CANCEL');
    const reAdmission = await readmissions.createReAdmission(adminContext, {
      studentId,
      withdrawalId: withdrawal.id,
      sectionId: sectionAId,
      effectiveDate: new Date('2027-02-01T00:00:00.000Z'),
      reason: 'Family returned',
    });
    await readmissions.actOnReAdmission(adminContext, reAdmission.id, 'SUBMIT');
    await readmissions.actOnReAdmission(adminContext, reAdmission.id, 'APPROVE');
    const completedReAdmission = await readmissions.actOnReAdmission(
      adminContext,
      reAdmission.id,
      'COMPLETE',
    );
    expect(completedReAdmission.status).toBe('COMPLETED');
    expect((await prisma.student.findUniqueOrThrow({ where: { id: studentId } })).status).toBe(
      'ACTIVE',
    );

    const templates = await documents.listDocumentTemplates(adminContext);
    const template = templates.find((entry) => entry.code === 'ENROLLMENT_CERTIFICATE');
    if (!template) throw new Error('Document template missing');
    const document = await documents.issueDocument(adminContext, {
      studentId,
      templateId: template.id,
      recipient: 'Parent',
    });
    expect(document.status).toBe('ISSUED');
    expect(document.verificationCode).toMatch(/^[A-F0-9]{24}$/);
    const snapshot = JSON.parse(
      (await prisma.officialDocument.findUniqueOrThrow({ where: { id: document.id } })).snapshot,
    ) as { studentNumber: string };
    expect(snapshot.studentNumber).toBe(record.student.studentNumber);
    await documents.revokeDocument(adminContext, document.id, 'Issued with a typo');
    expect(
      (await prisma.officialDocument.findUniqueOrThrow({ where: { id: document.id } })).status,
    ).toBe('REVOKED');

    const note = await notes.createNote(adminContext, {
      studentId,
      category: 'GENERAL',
      title: 'Record review',
      content: 'Administrative review completed.',
    });
    expect(note.isArchived).toBe(false);
    const archived = await notes.updateNote(adminContext, note.id, { isArchived: true });
    expect(archived.isArchived).toBe(true);
    const confidential = await notes.createNote(adminContext, {
      studentId,
      category: 'DISCIPLINE',
      title: 'Restricted review',
      content: 'Restricted content for authorized staff only.',
      confidentiality: 'CONFIDENTIAL',
    });
    const visibleNotes = await notes.listNotes(noteViewerContext, {});
    expect(visibleNotes.items.some((entry) => entry.id === confidential.id)).toBe(false);
    expect(visibleNotes.items.every((entry) => entry.confidentiality === 'NORMAL')).toBe(true);
    await expect(notes.getNote(noteViewerContext, confidential.id)).rejects.toMatchObject({
      status: 404,
    });

    const report = await reports.getReportOverview(adminContext, {});
    expect(report.students.total).toBeGreaterThanOrEqual(1);
    expect(report.activity.documentsIssued).toBeGreaterThanOrEqual(1);
  });

  it('keeps branch records isolated and rejects writes without permission', async () => {
    const { studentId } = await createStudent(
      adminContext,
      'Branch B Student',
      'طالب الفرع ب',
      '+201000001002',
      'branch-b-student@example.test',
      sectionBId,
      branchBId,
    );
    const records = await import('@/lib/student-affairs/records');
    await expect(records.getStudentAffairsRecord(branchAContext, studentId)).rejects.toMatchObject({
      status: 404,
    });
    const requests = await import('@/lib/student-affairs/requests');
    const requestTypes = await requests.listRequestTypes(limitedContext);
    const requestType = requestTypes[0];
    if (!requestType) throw new Error('Request type missing');
    await expect(
      requests.createRequest(limitedContext, {
        studentId,
        requestTypeId: requestType.id,
        description: 'Should be rejected',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});
