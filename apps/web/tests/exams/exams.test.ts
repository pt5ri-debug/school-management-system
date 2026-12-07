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
let termId: string;
let stageId: string;
let gradeId: string;
let sectionAId: string;
let adminId: string;
let adminContext: AuthContext;
let branchAContext: AuthContext;
let branchBContext: AuthContext;
let studentAId: string;
let studentBId: string;
let subjectId: string;
let scaleId: string;
let examId: string;
let examSubjectId: string;
let firstMarkVersion: number;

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

async function createStudent(nameEn: string, studentNumber: string, sectionId: string) {
  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId: branchAId,
      profileType: 'STUDENT',
      referenceCode: `PROFILE-${studentNumber}`,
      nameEn,
      nameAr: nameEn,
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId: branchAId,
      personProfileId: profile.id,
      studentNumber,
      dateOfBirth: new Date('2016-04-12T00:00:00.000Z'),
      gender: 'MALE',
      createdBy: adminId,
    },
  });
  const enrollment = await prisma.studentEnrollment.create({
    data: {
      organizationId,
      branchId: branchAId,
      studentId: student.id,
      academicYearId: yearId,
      stageId,
      gradeId,
      sectionId,
      enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
      enrollmentType: 'NEW',
      status: 'ACTIVE',
      createdBy: adminId,
    },
  });
  return { studentId: student.id, enrollmentId: enrollment.id };
}

beforeAll(async () => {
  database = await createTestDatabase('exams');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'exams-test', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'B1', nameEn: 'Branch B1', nameAr: 'الفرع B1' },
  });
  branchBId = branchB.id;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'exam-administrator',
    permissions.map((permission) => permission.code),
  );
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'exam-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminId = admin.id;
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'exam-branch-a@example.test',
    roleId: adminRole.id,
    allBranches: false,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: 'exam-branch-b@example.test',
    roleId: adminRole.id,
    allBranches: false,
  });
  adminContext = await contextFor('exam-admin@example.test');
  branchAContext = await contextFor('exam-branch-a@example.test');
  branchBContext = await contextFor('exam-branch-b@example.test');

  const stage = await prisma.educationalStage.create({
    data: { organizationId, code: 'primary', nameEn: 'Primary', nameAr: 'الابتدائي' },
  });
  stageId = stage.id;
  const grade = await prisma.grade.create({
    data: {
      organizationId,
      stageId,
      code: 'G1',
      nameEn: 'Grade 1',
      nameAr: 'الصف الأول',
    },
  });
  gradeId = grade.id;
  const year = await prisma.academicYear.create({
    data: {
      organizationId,
      name: '2026-2027',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2027-06-20T00:00:00.000Z'),
      isActive: true,
    },
  });
  yearId = year.id;
  const term = await prisma.academicTerm.create({
    data: {
      organizationId,
      academicYearId: yearId,
      code: 'T1',
      nameEn: 'Term 1',
      nameAr: 'الفصل الأول',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2026-12-20T00:00:00.000Z'),
    },
  });
  termId = term.id;
  await prisma.branchStage.createMany({
    data: [
      { organizationId, branchId: branchAId, stageId },
      { organizationId, branchId: branchBId, stageId },
    ],
  });
  const sectionA = await prisma.section.create({
    data: {
      organizationId,
      branchId: branchAId,
      academicYearId: yearId,
      gradeId,
      code: 'A-1',
      nameEn: 'Section A1',
      nameAr: 'شعبة أ1',
      capacity: 30,
    },
  });
  sectionAId = sectionA.id;
  const studentA = await createStudent('Student A', 'S-001', sectionAId);
  const studentB = await createStudent('Student B', 'S-002', sectionAId);
  studentAId = studentA.studentId;
  studentBId = studentB.studentId;
});

afterAll(async () => {
  await database.close();
});

describe('exam settings', () => {
  it('creates a subject, grading scale, and non-overlapping bands', async () => {
    const exams = await import('@/lib/exams/service');
    const subject = await exams.createSubject(adminContext, {
      code: 'math',
      nameEn: 'Mathematics',
      nameAr: 'الرياضيات',
    });
    subjectId = subject.id;
    const scale = await exams.createGradingScale(adminContext, {
      code: 'default',
      nameEn: 'Default scale',
      nameAr: 'النطاق الافتراضي',
    });
    scaleId = scale.id;
    await exams.createGradingBand(adminContext, {
      gradingScaleId: scaleId,
      labelEn: 'Needs support',
      labelAr: 'يحتاج دعماً',
      minBasisPoints: 0,
      maxBasisPoints: 4999,
    });
    await exams.createGradingBand(adminContext, {
      gradingScaleId: scaleId,
      labelEn: 'Good',
      labelAr: 'جيد',
      minBasisPoints: 5000,
      maxBasisPoints: 8499,
    });
    const band = await exams.createGradingBand(adminContext, {
      gradingScaleId: scaleId,
      labelEn: 'Very good',
      labelAr: 'جيد جداً',
      minBasisPoints: 8500,
      maxBasisPoints: 10000,
    });
    expect(band.minBasisPoints).toBe(8500);
    const scales = await exams.listGradingScales(adminContext);
    expect(scales[0]?.bands).toHaveLength(3);
  });

  it('rejects overlapping grading bands', async () => {
    const exams = await import('@/lib/exams/service');
    await expect(
      exams.createGradingBand(adminContext, {
        gradingScaleId: scaleId,
        labelEn: 'Overlap',
        labelAr: 'تداخل',
        minBasisPoints: 4000,
        maxBasisPoints: 9000,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('requires all-branch access for organization-wide settings', async () => {
    const exams = await import('@/lib/exams/service');
    await expect(
      exams.createSubject(branchAContext, {
        code: 'science',
        nameEn: 'Science',
        nameAr: 'العلوم',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('exam lifecycle and marks', () => {
  it('creates a draft exam for a section', async () => {
    const exams = await import('@/lib/exams/service');
    const exam = await exams.createExam(adminContext, {
      sectionId: sectionAId,
      termId,
      gradingScaleId: scaleId,
      code: 'midterm-1',
      nameEn: 'Midterm 1',
      nameAr: 'اختبار منتصف الفصل الأول',
      assessmentType: 'Midterm',
      examDate: new Date('2026-10-15T00:00:00.000Z'),
    });
    examId = exam.id;
    expect(exam.status).toBe('DRAFT');
    expect(exam.students).toHaveLength(2);
    expect(exam.statusHistory[0]?.toStatus).toBe('DRAFT');
  });

  it('adds a subject and saves exact marks', async () => {
    const exams = await import('@/lib/exams/service');
    const exam = await exams.addExamSubject(adminContext, examId, {
      subjectId,
      maxMark: 10000,
      passMark: 5000,
    });
    examSubjectId = exam.subjects[0]!.id;
    const saved = await exams.saveExamMarks(adminContext, examId, {
      marks: [
        { examSubjectId, studentId: studentAId, score: 8500, isAbsent: false },
        { examSubjectId, studentId: studentBId, score: null, isAbsent: true },
      ],
    });
    expect(saved.marks).toHaveLength(2);
    expect(saved.marks.find((mark) => mark.studentId === studentAId)?.scoreCenti).toBe(8500);
    expect(saved.marks.find((mark) => mark.studentId === studentBId)?.isAbsent).toBe(true);
    firstMarkVersion = saved.marks.find((mark) => mark.studentId === studentAId)!.version;
  });

  it('computes grades from configured bands without inventing pass/fail rules', async () => {
    const exams = await import('@/lib/exams/service');
    const { results } = await exams.getExamResults(adminContext, examId);
    const studentA = results.find((result) => result.studentId === studentAId)!;
    expect(studentA.percentageBasisPoints).toBe(8500);
    expect(studentA.gradeLabelEn).toBe('Very good');
    expect(studentA.subjects[0]?.belowConfiguredPassMark).toBe(false);
    const studentB = results.find((result) => result.studentId === studentBId)!;
    expect(studentB.subjects[0]?.isAbsent).toBe(true);
    expect(studentB.percentageBasisPoints).toBeNull();
  });

  it('isolates exams by branch', async () => {
    const exams = await import('@/lib/exams/service');
    await expect(exams.getExam(branchBContext, examId)).rejects.toMatchObject({ status: 403 });
    const list = await exams.listExams(branchBContext);
    expect(list).toHaveLength(0);
  });

  it('publishes, locks marks, and reopens with a correction history', async () => {
    const exams = await import('@/lib/exams/service');
    await exams.publishExam(adminContext, examId);
    await expect(
      exams.saveExamMarks(adminContext, examId, {
        marks: [{ examSubjectId, studentId: studentAId, score: 9000 }],
      }),
    ).rejects.toMatchObject({ status: 409 });
    const reopened = await exams.reopenExam(adminContext, examId, 'Corrected score sheet');
    expect(reopened.status).toBe('DRAFT');
    const corrected = await exams.saveExamMarks(adminContext, examId, {
      marks: [{ examSubjectId, studentId: studentAId, score: 9000, version: firstMarkVersion }],
    });
    expect(corrected.marks.find((mark) => mark.studentId === studentAId)?.scoreCenti).toBe(9000);
    const history = await prisma.examMarkHistory.findMany({
      where: {
        organizationId,
        examMarkId: corrected.marks.find((mark) => mark.studentId === studentAId)!.id,
      },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.map((entry) => entry.changeType)).toEqual(['ENTERED', 'UPDATED']);
    const statusHistory = await prisma.examStatusHistory.findMany({
      where: { organizationId, examId },
      orderBy: { createdAt: 'asc' },
    });
    expect(statusHistory.map((entry) => entry.toStatus)).toEqual(['DRAFT', 'PUBLISHED', 'DRAFT']);
    const audit = await prisma.auditLog.findFirst({
      where: { organizationId, action: 'exam.reopened' },
    });
    expect(audit).not.toBeNull();
  });

  it('rejects stale mark versions', async () => {
    const exams = await import('@/lib/exams/service');
    await expect(
      exams.saveExamMarks(adminContext, examId, {
        marks: [{ examSubjectId, studentId: studentAId, score: 9500, version: firstMarkVersion }],
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('allows only one of two concurrent updates at the same version', async () => {
    const exams = await import('@/lib/exams/service');
    const current = await prisma.examMark.findFirstOrThrow({
      where: { organizationId, examId, examSubjectId, studentId: studentAId },
    });
    const results = await Promise.allSettled([
      exams.saveExamMarks(adminContext, examId, {
        marks: [
          {
            examSubjectId,
            studentId: studentAId,
            score: 9100,
            version: current.version,
          },
        ],
      }),
      exams.saveExamMarks(adminContext, examId, {
        marks: [
          {
            examSubjectId,
            studentId: studentAId,
            score: 9200,
            version: current.version,
          },
        ],
      }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({ status: 409 });
  });
});
