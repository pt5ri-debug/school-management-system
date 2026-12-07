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
let stageId: string;
let gradeId: string;
let sectionAId: string;
let sectionBId: string;
let adminId: string;
let guardianUserId: string;
let studentAId: string;
let studentBId: string;
let adminContext: AuthContext;
let branchAContext: AuthContext;
let parentContext: AuthContext;
let reviewerContext: AuthContext;
let settingsContext: AuthContext;

const WORKING_DATE = new Date('2026-09-06T00:00:00.000Z');
const FRIDAY_DATE = new Date('2026-09-11T00:00:00.000Z');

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

async function createStudent(
  nameEn: string,
  nameAr: string,
  studentNumber: string,
  sectionId: string,
  branchId: string,
  createdBy: string,
): Promise<{ studentId: string; enrollmentId: string; personProfileId: string }> {
  const personProfile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId,
      profileType: 'STUDENT',
      referenceCode: `PROFILE-${studentNumber}`,
      nameEn,
      nameAr,
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId,
      personProfileId: personProfile.id,
      studentNumber,
      dateOfBirth: new Date('2018-04-12T00:00:00.000Z'),
      gender: 'MALE',
      createdBy,
    },
  });
  const enrollment = await prisma.studentEnrollment.create({
    data: {
      organizationId,
      branchId,
      studentId: student.id,
      academicYearId: yearId,
      stageId,
      gradeId,
      sectionId,
      enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
      enrollmentType: 'NEW',
      status: 'ACTIVE',
      createdBy,
    },
  });
  return { studentId: student.id, enrollmentId: enrollment.id, personProfileId: personProfile.id };
}

beforeAll(async () => {
  database = await createTestDatabase('attendance');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'attendance-test', 'A1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: {
      organizationId,
      code: 'B1',
      nameEn: 'Branch B1',
      nameAr: 'الفرع B1',
    },
  });
  branchBId = branchB.id;
  await ensureSecurityPermissions(prisma);
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'attendance-administrator',
    permissions.map((permission) => permission.code),
  );
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'attendance-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminId = admin.id;
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'attendance-branch@example.test',
    roleId: adminRole.id,
    allBranches: false,
  });
  const guardian = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'attendance-parent@example.test',
  });
  guardianUserId = guardian.id;
  const reviewerRole = await createRole(prisma, organizationId, 'attendance-reviewer', [
    'attendance.excuse.review',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'attendance-reviewer@example.test',
    roleId: reviewerRole.id,
  });
  const settingsRole = await createRole(prisma, organizationId, 'attendance-settings-manager', [
    'attendance.settings.manage',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'attendance-settings@example.test',
    roleId: settingsRole.id,
  });

  const year = await prisma.academicYear.create({
    data: {
      organizationId,
      name: '2026/2027',
      startsOn: new Date('2026-09-01T00:00:00.000Z'),
      endsOn: new Date('2027-06-30T00:00:00.000Z'),
      isActive: true,
    },
  });
  yearId = year.id;
  const stage = await prisma.educationalStage.create({
    data: {
      organizationId,
      code: 'PRIMARY',
      nameEn: 'Primary',
      nameAr: 'ابتدائي',
      displayOrder: 1,
    },
  });
  stageId = stage.id;
  const grade = await prisma.grade.create({
    data: {
      organizationId,
      stageId,
      code: 'G1',
      nameEn: 'Grade 1',
      nameAr: 'الصف الأول',
      displayOrder: 1,
    },
  });
  gradeId = grade.id;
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
      code: 'A',
      nameEn: 'Section A',
      nameAr: 'الشعبة أ',
      capacity: 30,
    },
  });
  sectionAId = sectionA.id;
  const sectionB = await prisma.section.create({
    data: {
      organizationId,
      branchId: branchBId,
      academicYearId: yearId,
      gradeId,
      code: 'B',
      nameEn: 'Section B',
      nameAr: 'الشعبة ب',
      capacity: 30,
    },
  });
  sectionBId = sectionB.id;

  const calendar = await prisma.schoolCalendar.create({
    data: {
      organizationId,
      branchId: branchAId,
      nameEn: 'Branch A calendar',
      nameAr: 'تقويم الفرع أ',
    },
  });
  await prisma.schoolCalendarDay.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      organizationId,
      calendarId: calendar.id,
      weekday,
      isWorking: weekday <= 4,
    })),
  });
  const calendarB = await prisma.schoolCalendar.create({
    data: {
      organizationId,
      branchId: branchBId,
      nameEn: 'Branch B calendar',
      nameAr: 'تقويم الفرع ب',
    },
  });
  await prisma.schoolCalendarDay.createMany({
    data: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      organizationId,
      calendarId: calendarB.id,
      weekday,
      isWorking: weekday <= 4,
    })),
  });

  const studentA = await createStudent(
    'Ahmed Ali',
    'أحمد علي',
    'S-001',
    sectionAId,
    branchAId,
    adminId,
  );
  studentAId = studentA.studentId;
  const studentB = await createStudent(
    'Mona Hassan',
    'منى حسن',
    'S-002',
    sectionAId,
    branchAId,
    adminId,
  );
  studentBId = studentB.studentId;

  const guardianProfile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId: branchAId,
      profileType: 'GUARDIAN',
      referenceCode: 'GUARDIAN-001',
      nameEn: 'Ahmed Guardian',
      nameAr: 'ولي أمر أحمد',
    },
  });
  await prisma.guardianStudentLink.create({
    data: {
      organizationId,
      guardianProfileId: guardianProfile.id,
      studentProfileId: studentA.personProfileId,
      relationship: 'FATHER',
      isPrimary: true,
      canReceiveCommunications: true,
    },
  });
  await prisma.user.update({
    where: { id: guardianUserId },
    data: { category: 'GUARDIAN', personProfileId: guardianProfile.id },
  });

  adminContext = await contextFor('attendance-admin@example.test');
  branchAContext = await contextFor('attendance-branch@example.test');
  parentContext = await contextFor('attendance-parent@example.test');
  reviewerContext = await contextFor('attendance-reviewer@example.test');
  settingsContext = await contextFor('attendance-settings@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('attendance register lifecycle', () => {
  it('opens a daily register with only enrolled students and is idempotent', async () => {
    const registers = await import('@/lib/attendance/registers');
    const register = await registers.openRegister(adminContext, {
      branchId: branchAId,
      academicYearId: yearId,
      sectionId: sectionAId,
      date: WORKING_DATE,
    });
    expect(register.status).toBe('OPEN');
    expect(register.expectedCount).toBe(2);
    expect(register.records).toHaveLength(2);
    expect(register.records.every((record) => record.status === 'NOT_RECORDED')).toBe(true);
    const duplicate = await registers.openRegister(adminContext, {
      branchId: branchAId,
      academicYearId: yearId,
      sectionId: sectionAId,
      date: WORKING_DATE,
    });
    expect(duplicate.id).toBe(register.id);
    expect(duplicate.records).toHaveLength(2);
  });

  it('requires an authorized exception reason on a non-working day', async () => {
    const registers = await import('@/lib/attendance/registers');
    await expect(
      registers.openRegister(adminContext, {
        branchId: branchAId,
        academicYearId: yearId,
        sectionId: sectionAId,
        date: FRIDAY_DATE,
      }),
    ).rejects.toMatchObject({ code: 'exception_reason_required' });
    const exception = await registers.openRegister(adminContext, {
      branchId: branchAId,
      academicYearId: yearId,
      sectionId: sectionAId,
      date: FRIDAY_DATE,
      exceptionReason: 'Approved make-up school day',
    });
    expect(exception.isException).toBe(true);
    expect(exception.status).toBe('OPEN');
  });

  it('records status, preserves history, notifies guardians, and enforces finalization', async () => {
    const registers = await import('@/lib/attendance/registers');
    const register = await registers.listRegisters(adminContext, {
      branchId: branchAId,
      from: '2026-09-06',
      to: '2026-09-06',
    });
    const open = register.items[0]!;
    expect(open).toBeDefined();
    const first = open.records.find((record) => record.studentId === studentAId);
    const second = open.records.find((record) => record.studentId === studentBId);
    if (!first || !second) throw new Error('Expected register records');
    const absent = await registers.updateAttendanceRecord(adminContext, open.id, first.id, {
      status: 'ABSENT',
      version: first.version,
      remarks: 'No arrival',
    });
    expect(absent.records.find((record) => record.id === first.id)?.status).toBe('ABSENT');
    const notification = await prisma.attendanceNotification.findFirst({
      where: { userId: guardianUserId, studentId: studentAId, type: 'ATTENDANCE_ABSENT' },
    });
    expect(notification).not.toBeNull();

    await registers.updateAttendanceRecord(adminContext, open.id, second.id, {
      status: 'PRESENT',
      version: second.version,
    });
    const submitted = await registers.submitRegister(adminContext, open.id, {});
    expect(submitted.status).toBe('SUBMITTED');
    const finalized = await registers.finalizeRegister(adminContext, open.id, {});
    expect(finalized.status).toBe('FINALIZED');
    const current = finalized.records.find((record) => record.id === first.id);
    if (!current) throw new Error('Expected finalized record');
    await expect(
      registers.updateAttendanceRecord(adminContext, open.id, first.id, {
        status: 'PRESENT',
        version: current.version,
      }),
    ).rejects.toMatchObject({ code: 'conflict' });
    await expect(prisma.attendanceRecord.delete({ where: { id: first.id } })).rejects.toThrow();

    const reopened = await registers.reopenRegister(adminContext, open.id, {
      reason: 'Correct an arrival time',
    });
    expect(reopened.status).toBe('REOPENED');
    const reopenedRecord = reopened.records.find((record) => record.id === first.id);
    if (!reopenedRecord) throw new Error('Expected reopened record');
    const corrected = await registers.updateAttendanceRecord(adminContext, open.id, first.id, {
      status: 'PRESENT',
      version: reopenedRecord.version,
      reason: 'Corrected after guardian call',
    });
    expect(corrected.records.find((record) => record.id === first.id)?.status).toBe('PRESENT');
    const history = await prisma.attendanceRecordHistory.findMany({
      where: { recordId: first.id },
      orderBy: { createdAt: 'asc' },
    });
    expect(history.some((item) => item.changeType === 'CORRECTION')).toBe(true);
  });

  it('bulk marks unrecorded students, updates settings, and marks notifications read', async () => {
    const registers = await import('@/lib/attendance/registers');
    const settings = await import('@/lib/attendance/settings');
    const notifications = await import('@/lib/attendance/notifications');
    const updated = await settings.updateAttendanceSettings(adminContext, {
      branchId: branchAId,
      lateThresholdMinutes: 10,
    });
    expect(updated.lateThresholdMinutes).toBe(10);
    const register = await registers.openRegister(adminContext, {
      branchId: branchAId,
      academicYearId: yearId,
      sectionId: sectionAId,
      date: new Date('2026-09-07T00:00:00.000Z'),
    });
    const bulk = await registers.bulkMarkPresent(adminContext, register.id, {
      status: 'PRESENT',
    });
    expect(bulk.updated).toBe(2);
    expect(bulk.register.recordedCount).toBe(2);
    expect(bulk.register.status).toBe('IN_PROGRESS');
    const inbox = await notifications.listMyNotifications(parentContext, { pageSize: 10 });
    const unread = inbox.items.find((item) => item.status === 'UNREAD');
    if (!unread) throw new Error('Expected an unread attendance notification');
    await notifications.markNotificationRead(parentContext, unread.id);
    const after = await notifications.listMyNotifications(parentContext, { pageSize: 10 });
    expect(after.items.find((item) => item.id === unread.id)?.status).toBe('READ');
  });

  it('lets a settings-only manager read attendance settings', async () => {
    const settings = await import('@/lib/attendance/settings');
    const value = await settings.getAttendanceSettings(settingsContext, branchAId);
    expect(value.branchId).toBe(branchAId);
  });

  it('isolates branch access', async () => {
    const registers = await import('@/lib/attendance/registers');
    await expect(
      registers.openRegister(branchAContext, {
        branchId: branchBId,
        academicYearId: yearId,
        sectionId: sectionBId,
        date: WORKING_DATE,
      }),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('absence excuses and reports', () => {
  it('keeps the absence after excuse approval and reports it as excused', async () => {
    const registers = await import('@/lib/attendance/registers');
    const excuses = await import('@/lib/attendance/excuses');
    const reports = await import('@/lib/attendance/reports');
    const list = await registers.listRegisters(adminContext, {
      branchId: branchAId,
      from: '2026-09-06',
      to: '2026-09-06',
    });
    const register = list.items[0]!;
    const record = register.records.find((item) => item.studentId === studentAId);
    if (!record) throw new Error('Expected student record');
    await registers.updateAttendanceRecord(adminContext, register.id, record.id, {
      status: 'ABSENT',
      version: record.version,
      reason: 'Guardian reported illness',
    });
    const current = await registers.getRegister(adminContext, register.id);
    const currentRecord = current.records.find((item) => item.id === record.id);
    if (!currentRecord) throw new Error('Expected current record');
    const excuse = await excuses.createExcuse(adminContext, {
      studentId: studentAId,
      academicYearId: yearId,
      attendanceRecordId: record.id,
      dateFrom: WORKING_DATE,
      dateTo: WORKING_DATE,
      category: 'MEDICAL',
      source: 'PHONE',
      reason: 'Medical appointment confirmed by guardian',
    });
    expect(excuse.status).toBe('SUBMITTED');
    const reviewerList = await excuses.listExcuses(reviewerContext, { pageSize: 10 });
    expect(reviewerList.items.map((item) => item.id)).toContain(excuse.id);
    const underReview = await excuses.transitionExcuse(reviewerContext, excuse.id, {
      action: 'START_REVIEW',
    });
    expect(underReview.status).toBe('UNDER_REVIEW');
    await expect(
      excuses.transitionExcuse(reviewerContext, excuse.id, { action: 'APPROVE' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
    await expect(
      excuses.createExcuse(adminContext, {
        studentId: studentAId,
        academicYearId: yearId,
        attendanceRecordId: record.id,
        dateFrom: WORKING_DATE,
        dateTo: WORKING_DATE,
        category: 'MEDICAL',
        source: 'PHONE',
        reason: 'Duplicate excuse',
      }),
    ).rejects.toMatchObject({ code: 'duplicate_excuse' });
    const approved = await excuses.transitionExcuse(adminContext, excuse.id, {
      action: 'APPROVE',
      comment: 'Medical note verified',
    });
    expect(approved.status).toBe('APPROVED');
    const after = await registers.getRegister(adminContext, register.id);
    expect(after.records.find((item) => item.id === record.id)?.status).toBe('ABSENT');

    const report = await reports.getAttendanceReport(adminContext, {
      type: 'STUDENT_HISTORY',
      branchId: branchAId,
      academicYearId: yearId,
      studentId: studentAId,
      from: new Date('2026-09-01T00:00:00.000Z'),
      to: new Date('2026-09-30T00:00:00.000Z'),
    });
    expect(report.rows).toHaveLength(1);
    const row = report.rows[0]!;
    expect(row.excusedAbsenceDays).toBeGreaterThanOrEqual(1);
    expect(row.unexcusedAbsenceDays).toBe(0);
    expect(row.attendanceRate).not.toBeNull();

    const grouped = await reports.getAttendanceReport(adminContext, {
      type: 'BY_SECTION',
      branchId: branchAId,
      academicYearId: yearId,
      from: new Date('2026-09-01T00:00:00.000Z'),
      to: new Date('2026-09-30T00:00:00.000Z'),
    });
    expect(grouped.groups.length).toBeGreaterThan(0);
  });
});

describe('guardian and student visibility', () => {
  it('shows only linked students and rejects unlinked access', async () => {
    const visibility = await import('@/lib/attendance/visibility');
    const linked = await visibility.listLinkedStudents(parentContext);
    expect(linked.map((student) => student.studentId)).toEqual([studentAId]);
    const attendance = await visibility.getLinkedStudentAttendance(
      parentContext,
      studentAId,
      '2026-09-01',
      '2026-09-30',
    );
    expect(attendance.summary).not.toBeNull();
    await expect(
      visibility.getLinkedStudentAttendance(parentContext, studentBId),
    ).rejects.toMatchObject({ code: 'not_found' });
  });
});
