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
let classroomId: string;
let classroom2Id: string;
let adminId: string;
let parentId: string;
let adminContext: AuthContext;
let teacherContext: AuthContext;
let reviewerContext: AuthContext;
let approverContext: AuthContext;
let resultOperatorContext: AuthContext;
let parentContext: AuthContext;
let branchBContext: AuthContext;
let subjectId: string;
let scaleId: string;
let examId: string;
let examSubjectId: string;
let secondExamId: string;
let secondExamSubjectId: string;
let categoryId: string;
let periodId: string;
let studentAId: string;
let studentBId: string;
let studentCId: string;
let excuseId: string;
let makeupExamId: string;
let makeupSubjectId: string;
let makeupMarkId: string;
let batchId: string;
let publishedBatchId: string;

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
  return { studentId: student.id, enrollmentId: enrollment.id, profileId: profile.id };
}

beforeAll(async () => {
  database = await createTestDatabase('exam-management');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'exam-management', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'B1', nameEn: 'Branch B1', nameAr: 'الفرع B1' },
  });
  branchBId = branchB.id;
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const allCodes = allPermissions.map((permission) => permission.code);
  const adminRole = await createRole(prisma, organizationId, 'administrator', allCodes);
  const teacherRole = await createRole(prisma, organizationId, 'exam-teacher', [
    'exam.view',
    'exam.mark.create',
    'exam.mark.update',
    'exam.mark.submit',
  ]);
  const reviewerRole = await createRole(prisma, organizationId, 'exam-reviewer', [
    'exam.view',
    'exam.mark.review',
    'exam.mark.approve',
  ]);
  const approverRole = await createRole(prisma, organizationId, 'exam-approver', [
    'exam.view',
    'exam.mark.submit',
    'exam.mark.review',
    'exam.mark.approve',
  ]);
  const resultOperatorRole = await createRole(prisma, organizationId, 'exam-result-operator', [
    'exam.view',
    'exam.result.view',
    'exam.result.calculate',
    'exam.result.approve',
    'exam.result.publish',
    'exam.report.view',
  ]);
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
    email: 'exam-teacher@example.test',
    roleId: teacherRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'exam-reviewer@example.test',
    roleId: reviewerRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'exam-approver@example.test',
    roleId: approverRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'exam-operator@example.test',
    roleId: resultOperatorRole.id,
  });
  const branchBUser = await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: 'exam-branch-b@example.test',
    roleId: adminRole.id,
  });
  expect(branchBUser.id).toBeTruthy();
  adminContext = await contextFor('exam-admin@example.test');
  teacherContext = await contextFor('exam-teacher@example.test');
  reviewerContext = await contextFor('exam-reviewer@example.test');
  approverContext = await contextFor('exam-approver@example.test');
  resultOperatorContext = await contextFor('exam-operator@example.test');
  branchBContext = await contextFor('exam-branch-b@example.test');

  const stage = await prisma.educationalStage.create({
    data: { organizationId, code: 'primary', nameEn: 'Primary', nameAr: 'الابتدائي' },
  });
  stageId = stage.id;
  const grade = await prisma.grade.create({
    data: { organizationId, stageId, code: 'G1', nameEn: 'Grade 1', nameAr: 'الصف الأول' },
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
  const classroom = await prisma.classroom.create({
    data: {
      organizationId,
      branchId: branchAId,
      code: 'R-1',
      nameEn: 'Room 1',
      nameAr: 'غرفة 1',
      capacity: 30,
    },
  });
  classroomId = classroom.id;
  const classroom2 = await prisma.classroom.create({
    data: {
      organizationId,
      branchId: branchAId,
      code: 'R-2',
      nameEn: 'Room 2',
      nameAr: 'غرفة 2',
      capacity: 30,
    },
  });
  classroom2Id = classroom2.id;
  const studentA = await createStudent('Student A', 'S-001', sectionAId);
  const studentB = await createStudent('Student B', 'S-002', sectionAId);
  const studentC = await createStudent('Student C', 'S-003', sectionAId);
  studentAId = studentA.studentId;
  studentBId = studentB.studentId;
  studentCId = studentC.studentId;
  const parent = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'exam-parent@example.test',
    roleId: teacherRole.id,
  });
  parentId = parent.id;
  await prisma.user.update({
    where: { id: parentId },
    data: { personProfileId: studentA.profileId, category: 'STUDENT' },
  });
  parentContext = await contextFor('exam-parent@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('examination periods, categories, and scheduling', () => {
  it('creates assessment categories and periods and schedules an exam without conflicts', async () => {
    const management = await import('@/lib/exams/management');
    const category = await management.createAssessmentCategory(adminContext, {
      code: 'midterm',
      nameEn: 'Midterm',
      nameAr: 'منتصف الفصل',
    });
    categoryId = category.id;
    const period = await management.createExamPeriod(adminContext, {
      branchId: branchAId,
      academicYearId: yearId,
      termId,
      code: 'fall-midterms',
      nameEn: 'Fall midterms',
      nameAr: 'اختبارات منتصف الخريف',
      startsOn: new Date('2026-10-01T00:00:00.000Z'),
      endsOn: new Date('2026-10-31T00:00:00.000Z'),
    });
    periodId = period.id;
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
      labelEn: 'Fail',
      labelAr: 'راسب',
      minBasisPoints: 0,
      maxBasisPoints: 4999,
    });
    await exams.createGradingBand(adminContext, {
      gradingScaleId: scaleId,
      labelEn: 'Pass',
      labelAr: 'ناجح',
      minBasisPoints: 5000,
      maxBasisPoints: 10000,
    });
    const exam = await exams.createExam(adminContext, {
      sectionId: sectionAId,
      termId,
      gradingScaleId: scaleId,
      code: 'midterm-math',
      nameEn: 'Midterm Mathematics',
      nameAr: 'رياضيات منتصف الفصل',
      assessmentType: 'Midterm',
      examDate: new Date('2026-10-15T00:00:00.000Z'),
    });
    examId = exam.id;
    const withSubject = await exams.addExamSubject(adminContext, examId, {
      subjectId,
      maxMark: 10000,
      passMark: 5000,
    });
    examSubjectId = withSubject.subjects[0]!.id;
    await prisma.examSubject.update({
      where: { id: examSubjectId },
      data: { weightBasisPoints: 10000 },
    });
    const scheduled = await management.updateExamSchedule(adminContext, examId, {
      periodId,
      assessmentCategoryId: categoryId,
      startTime: '09:00',
      durationMinutes: 60,
      roomId: classroomId,
    });
    expect(scheduled.startTime).toBe('09:00');
    expect(scheduled.roomNameEn).toBe('Room 1');

    const second = await exams.createExam(adminContext, {
      sectionId: sectionAId,
      termId,
      gradingScaleId: scaleId,
      code: 'midterm-science',
      nameEn: 'Midterm Science',
      nameAr: 'علوم منتصف الفصل',
      assessmentType: 'Midterm',
      examDate: new Date('2026-10-15T00:00:00.000Z'),
    });
    secondExamId = second.id;
    const secondWithSubject = await exams.addExamSubject(adminContext, secondExamId, {
      subjectId,
      maxMark: 10000,
      passMark: 5000,
    });
    secondExamSubjectId = secondWithSubject.subjects[0]!.id;
    await expect(
      management.updateExamSchedule(adminContext, secondExamId, {
        startTime: '09:30',
        durationMinutes: 60,
        roomId: classroomId,
      }),
    ).rejects.toMatchObject({ status: 409 });
    const secondScheduled = await management.updateExamSchedule(adminContext, secondExamId, {
      startTime: '10:30',
      durationMinutes: 60,
      roomId: classroom2Id,
    });
    expect(secondScheduled.startTime).toBe('10:30');
  });

  it('requires an exception reason for an examination outside its term', async () => {
    const exams = await import('@/lib/exams/service');
    const management = await import('@/lib/exams/management');
    const outside = await exams.createExam(adminContext, {
      sectionId: sectionAId,
      termId,
      gradingScaleId: scaleId,
      code: 'outside-term',
      nameEn: 'Outside term examination',
      nameAr: 'اختبار خارج الفصل',
      assessmentType: 'Quiz',
      examDate: new Date('2027-01-15T00:00:00.000Z'),
    });
    await expect(
      management.updateExamSchedule(adminContext, outside.id, {
        startTime: '09:00',
        durationMinutes: 30,
        roomId: classroomId,
      }),
    ).rejects.toMatchObject({ status: 409 });
    const scheduled = await management.updateExamSchedule(adminContext, outside.id, {
      startTime: '09:00',
      durationMinutes: 30,
      roomId: classroomId,
      termExceptionReason: 'Approved by the principal for a transfer student',
    });
    expect(scheduled.startTime).toBe('09:00');
  });

  it('publishes the period and isolates schedules by branch', async () => {
    const management = await import('@/lib/exams/management');
    await management.publishExamPeriod(adminContext, periodId);
    const periods = await management.listExamPeriods(adminContext, { branchId: branchAId });
    expect(periods[0]?.status).toBe('PUBLISHED');
    const branchBSchedules = await management.listExamSchedules(branchBContext);
    expect(branchBSchedules).toHaveLength(0);
  });
});

describe('marks entry, review, approval, and self-approval policy', () => {
  it('requires an approved excuse for an excused mark and tracks missing versus zero', async () => {
    const excuse = await prisma.attendanceExcuse.create({
      data: {
        organizationId,
        branchId: branchAId,
        studentId: studentCId,
        dateFrom: new Date('2026-10-15T00:00:00.000Z'),
        dateTo: new Date('2026-10-15T00:00:00.000Z'),
        category: 'MEDICAL',
        source: 'GUARDIAN',
        reason: 'Medical appointment',
        status: 'APPROVED',
        submittedBy: adminId,
        createdBy: adminId,
      },
    });
    excuseId = excuse.id;
    const exams = await import('@/lib/exams/service');
    await expect(
      exams.saveExamMarks(teacherContext, examId, {
        marks: [
          {
            examSubjectId,
            studentId: studentCId,
            examStatus: 'EXCUSED',
          },
        ],
      }),
    ).rejects.toMatchObject({ status: 409 });
    const saved = await exams.saveExamMarks(teacherContext, examId, {
      marks: [
        { examSubjectId, studentId: studentAId, score: 8500, examStatus: 'PRESENT' },
        { examSubjectId, studentId: studentBId, examStatus: 'ABSENT' },
        { examSubjectId, studentId: studentCId, examStatus: 'EXCUSED', excuseId },
      ],
    });
    expect(saved.marks).toHaveLength(3);
    expect(saved.marks.find((mark) => mark.studentId === studentBId)?.examStatus).toBe('ABSENT');
    expect(saved.marks.find((mark) => mark.studentId === studentCId)?.examStatus).toBe('EXCUSED');
  });

  it('runs submit, return, resubmit, approve, and lock transitions', async () => {
    const workflow = await import('@/lib/exams/workflow');
    const registers = await workflow.listMarkRegisters(adminContext, { examId });
    const register = registers[0]!;
    const submitted = await workflow.transitionMarkRegister(teacherContext, register.id, {
      action: 'SUBMIT',
      version: register.version,
    });
    expect(submitted.status).toBe('SUBMITTED');
    const returned = await workflow.transitionMarkRegister(reviewerContext, register.id, {
      action: 'RETURN',
      reason: 'Please verify the excused evidence',
      version: submitted.version,
    });
    expect(returned.status).toBe('RETURNED');
    const exams = await import('@/lib/exams/service');
    const current = returned.marks.find((mark) => mark.studentId === studentAId)!;
    await exams.saveExamMarks(teacherContext, examId, {
      marks: [
        {
          examSubjectId,
          studentId: studentAId,
          score: 9000,
          examStatus: 'PRESENT',
          version: current.version,
        },
      ],
    });
    const resubmitted = await workflow.transitionMarkRegister(teacherContext, register.id, {
      action: 'SUBMIT',
      version: returned.version,
    });
    expect(resubmitted.status).toBe('SUBMITTED');
    const approved = await workflow.transitionMarkRegister(reviewerContext, register.id, {
      action: 'APPROVE',
      version: resubmitted.version,
    });
    expect(approved.status).toBe('APPROVED');
    const locked = await workflow.transitionMarkRegister(adminContext, register.id, {
      action: 'LOCK',
      version: approved.version,
    });
    expect(locked.status).toBe('LOCKED');
  });

  it('prevents a user from approving a register they submitted', async () => {
    const exams = await import('@/lib/exams/service');
    const workflow = await import('@/lib/exams/workflow');
    await exams.saveExamMarks(adminContext, secondExamId, {
      marks: [
        { examSubjectId: secondExamSubjectId, studentId: studentAId, score: 7000 },
        { examSubjectId: secondExamSubjectId, studentId: studentBId, examStatus: 'ABSENT' },
        { examSubjectId: secondExamSubjectId, studentId: studentCId, score: 6000 },
      ],
    });
    const registers = await workflow.listMarkRegisters(adminContext, { examId: secondExamId });
    const register = registers[0]!;
    const submitted = await workflow.transitionMarkRegister(approverContext, register.id, {
      action: 'SUBMIT',
      version: register.version,
    });
    await expect(
      workflow.transitionMarkRegister(approverContext, register.id, {
        action: 'APPROVE',
        version: submitted.version,
      }),
    ).rejects.toMatchObject({ status: 403 });
    const approved = await workflow.transitionMarkRegister(reviewerContext, register.id, {
      action: 'APPROVE',
      version: submitted.version,
    });
    expect(approved.status).toBe('APPROVED');
  });
  it('does not expose another branch marks register', async () => {
    const workflow = await import('@/lib/exams/workflow');
    const registers = await workflow.listMarkRegisters(adminContext, { examId });
    await expect(workflow.getMarkRegister(branchBContext, registers[0]!.id)).rejects.toMatchObject({
      status: 403,
    });
  });
});

describe('makeup examinations and results', () => {
  it('preserves the original mark and records a completed makeup', async () => {
    const workflow = await import('@/lib/exams/workflow');
    const original = await prisma.examMark.findFirstOrThrow({
      where: { organizationId, examId, examSubjectId, studentId: studentBId },
    });
    const makeup = await workflow.requestMakeup(adminContext, {
      markId: original.id,
      reason: 'Approved medical absence',
    });
    expect(makeup.status).toBe('REQUESTED');
    const approved = await workflow.transitionMakeup(adminContext, makeup.id, {
      action: 'APPROVE',
    });
    expect(approved.status).toBe('APPROVED');
    const exams = await import('@/lib/exams/service');
    const makeupExam = await exams.createExam(adminContext, {
      sectionId: sectionAId,
      termId,
      gradingScaleId: scaleId,
      code: 'makeup-math',
      nameEn: 'Makeup Mathematics',
      nameAr: 'إعادة رياضيات',
      assessmentType: 'Makeup',
      examDate: new Date('2026-11-01T00:00:00.000Z'),
      isMakeup: true,
    });
    makeupExamId = makeupExam.id;
    const withSubject = await exams.addExamSubject(adminContext, makeupExamId, {
      subjectId,
      maxMark: 10000,
      passMark: 5000,
    });
    makeupSubjectId = withSubject.subjects[0]!.id;
    const saved = await exams.saveExamMarks(adminContext, makeupExamId, {
      marks: [
        { examSubjectId: makeupSubjectId, studentId: studentBId, score: 7000 },
        { examSubjectId: makeupSubjectId, studentId: studentAId, score: 8000 },
        { examSubjectId: makeupSubjectId, studentId: studentCId, score: 6000 },
      ],
    });
    makeupMarkId = saved.marks.find((mark) => mark.studentId === studentBId)!.id;
    const scheduled = await workflow.transitionMakeup(adminContext, makeup.id, {
      action: 'SCHEDULE',
      makeupExamId,
    });
    expect(scheduled.status).toBe('SCHEDULED');
    const completed = await workflow.transitionMakeup(adminContext, makeup.id, {
      action: 'COMPLETE',
      makeupMarkId,
      includeInResult: true,
      reason: 'Makeup completed and verified',
    });
    expect(completed.status).toBe('COMPLETED');
    expect(completed.includeInResult).toBe(true);
    const preserved = await prisma.examMark.findFirstOrThrow({ where: { id: original.id } });
    expect(preserved.examStatus).toBe('MAKEUP_COMPLETED');
    expect(preserved.scoreCenti).toBeNull();
  });

  it('calculates, approves, publishes, and supersedes result batches', async () => {
    const exams = await import('@/lib/exams/service');
    const results = await import('@/lib/exams/results');
    await exams.publishExam(adminContext, examId);
    const batch = await results.calculateResultBatch(adminContext, {
      sectionId: sectionAId,
      academicYearId: yearId,
      termId,
      gradingScaleId: scaleId,
      code: 'term-1',
      nameEn: 'Term 1 results',
      nameAr: 'نتائج الفصل الأول',
      subjectWeighting: 'EQUAL',
    });
    batchId = batch.id;
    expect(batch.status).toBe('CALCULATED');
    const studentA = batch.students.find((student) => student.studentId === studentAId)!;
    const studentB = batch.students.find((student) => student.studentId === studentBId)!;
    const studentC = batch.students.find((student) => student.studentId === studentCId)!;
    expect(studentA.percentageBasisPoints).toBe(9000);
    expect(studentB.percentageBasisPoints).toBe(7000);
    expect(studentC.percentageBasisPoints).toBeNull();
    const approved = await results.transitionResultBatch(adminContext, batchId, {
      action: 'APPROVE',
      version: batch.version,
    });
    expect(approved.status).toBe('APPROVED');
    const published = await results.transitionResultBatch(adminContext, batchId, {
      action: 'PUBLISH',
      version: approved.version,
    });
    expect(published.status).toBe('PUBLISHED');
    publishedBatchId = published.id;
    const visible = await results.getMyStudentResults(parentContext, studentAId);
    expect(visible).toHaveLength(1);
    expect(visible[0]?.status).toBe('PUBLISHED');
  });

  it('blocks self-approval of a calculated result batch without the explicit policy', async () => {
    const results = await import('@/lib/exams/results');
    const batch = await results.calculateResultBatch(resultOperatorContext, {
      sectionId: sectionAId,
      academicYearId: yearId,
      termId,
      gradingScaleId: scaleId,
      code: 'term-1-operator',
      nameEn: 'Operator results',
      nameAr: 'نتائج المشغل',
    });
    await expect(
      results.transitionResultBatch(resultOperatorContext, batch.id, {
        action: 'APPROVE',
        version: batch.version,
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('supersedes a published batch and retains the prior batch', async () => {
    const results = await import('@/lib/exams/results');
    const replacement = await results.calculateResultBatch(adminContext, {
      sectionId: sectionAId,
      academicYearId: yearId,
      termId,
      gradingScaleId: scaleId,
      code: 'term-1-v2',
      nameEn: 'Term 1 results v2',
      nameAr: 'نتائج الفصل الأول 2',
      supersedesBatchId: publishedBatchId,
      reason: 'Corrected result calculation',
    });
    expect(replacement.supersedesBatchId).toBe(publishedBatchId);
    const old = await prisma.resultBatch.findFirstOrThrow({ where: { id: publishedBatchId } });
    expect(old.status).toBe('SUPERSEDED');
    expect(old.supersededByBatchId).toBe(replacement.id);
  });

  it('produces missing-mark and subject-statistics reports', async () => {
    const results = await import('@/lib/exams/results');
    const missing = await results.getExaminationReport(adminContext, {
      type: 'MISSING_MARKS',
      branchId: branchAId,
    });
    expect(Array.isArray(missing.rows)).toBe(true);
    const statistics = await results.getExaminationReport(adminContext, {
      type: 'SUBJECT_STATISTICS',
      branchId: branchAId,
    });
    expect(statistics.rows.length).toBeGreaterThan(0);
  });
});
