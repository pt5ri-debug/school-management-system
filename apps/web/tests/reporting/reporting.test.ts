// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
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
let adminContext: AuthContext;
let limitedContext: AuthContext;
let branchBContext: AuthContext;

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
  studentNumber: string,
  sectionId: string,
  branchId: string,
) {
  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId,
      profileType: 'STUDENT',
      referenceCode: `PROFILE-${studentNumber}`,
      nameEn,
      nameAr: nameEn,
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId,
      personProfileId: profile.id,
      studentNumber,
      dateOfBirth: new Date('2015-04-12T00:00:00.000Z'),
      gender: 'MALE',
      createdBy: adminId,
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
      createdBy: adminId,
    },
  });
  return { studentId: student.id, enrollmentId: enrollment.id };
}

beforeAll(async () => {
  database = await createTestDatabase('reporting');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'reporting-test', 'R1');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: { organizationId, code: 'R2', nameEn: 'Reporting branch B', nameAr: 'فرع التقارير ب' },
  });
  branchBId = branchB.id;
  const year = await prisma.academicYear.create({
    data: {
      organizationId,
      name: '2026-2027',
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
      nameAr: 'الابتدائية',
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
      nameAr: 'شعبة أ',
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
      nameAr: 'شعبة ب',
      capacity: 30,
    },
  });
  sectionBId = sectionB.id;
  const permissions = await prisma.permission.findMany({ select: { code: true } });
  const allCodes = permissions.map((permission) => permission.code);
  const adminRole = await createRole(prisma, organizationId, 'reporting-administrator', allCodes);
  const limitedRole = await createRole(prisma, organizationId, 'reporting-academic', [
    'reporting.dashboard.view',
    'reporting.academic.view',
    'reporting.custom.create',
    'reporting.definitions.save',
    'reporting.export',
    'reporting.data-quality.view',
    'reporting.audit.view',
    'reporting.schedule.manage',
  ]);
  const branchBRole = await createRole(prisma, organizationId, 'reporting-branch-b', allCodes);
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'reporting-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminId = admin.id;
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'reporting-limited@example.test',
    roleId: limitedRole.id,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchBId,
    email: 'reporting-branch-b@example.test',
    roleId: branchBRole.id,
  });
  await createStudent('Student A1', 'R-001', sectionAId, branchAId);
  await createStudent('Student A2', 'R-002', sectionAId, branchAId);
  await createStudent('Student A3', 'R-003', sectionAId, branchAId);
  await createStudent('Student B1', 'R-004', sectionBId, branchBId);
  adminContext = await contextFor('reporting-admin@example.test');
  limitedContext = await contextFor('reporting-limited@example.test');
  branchBContext = await contextFor('reporting-branch-b@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('reporting catalog and permissions', () => {
  it('seeds reporting permissions and filters the catalog by category permission', async () => {
    const permissions = await prisma.permission.findMany({
      where: { code: { startsWith: 'reporting.' } },
    });
    expect(permissions.length).toBeGreaterThanOrEqual(20);
    const { listCatalog } = await import('@/lib/reporting/reports');
    const adminCatalog = listCatalog(adminContext);
    const limitedCatalog = listCatalog(limitedContext);
    expect(adminCatalog.some((item) => item.category === 'FINANCE')).toBe(true);
    expect(limitedCatalog.some((item) => item.category === 'FINANCE')).toBe(false);
    expect(
      limitedCatalog.every((item) => ['ACADEMIC', 'ATTENDANCE', 'EXAMS'].includes(item.category)),
    ).toBe(true);
  });

  it('returns 401 for an unauthenticated reporting route', async () => {
    const { GET } = await import('@/app/api/v1/admin/reporting/[...path]/route');
    const response = await GET(new Request(`${TEST_ORIGIN}/api/v1/admin/reporting/catalog`), {
      params: Promise.resolve({ path: ['catalog'] }),
    });
    expect(response.status).toBe(401);
  });
});

describe('executive dashboard', () => {
  it('scopes students to accessible branches and redacts unauthorized categories', async () => {
    const { getExecutiveDashboard } = await import('@/lib/reporting/executive');
    const { resolveScope } = await import('@/lib/reporting/shared');
    const adminScope = await resolveScope(adminContext, { from: '2026-01-01', to: '2026-12-31' });
    const adminDashboard = await getExecutiveDashboard(adminContext, adminScope);
    expect(
      adminDashboard.cards.find((card) => card.key === 'students.active')?.value,
    ).toBeGreaterThanOrEqual(4);
    expect(adminDashboard.cards.some((card) => card.category === 'FINANCE')).toBe(true);

    const limitedScope = await resolveScope(limitedContext, {
      from: '2026-01-01',
      to: '2026-12-31',
    });
    const limitedDashboard = await getExecutiveDashboard(limitedContext, limitedScope);
    expect(limitedDashboard.cards.some((card) => card.category === 'FINANCE')).toBe(false);
    expect(limitedDashboard.cards.some((card) => card.category === 'HR')).toBe(false);

    const branchBScope = await resolveScope(branchBContext, {
      from: '2026-01-01',
      to: '2026-12-31',
    });
    const branchBDashboard = await getExecutiveDashboard(branchBContext, branchBScope);
    expect(branchBDashboard.cards.find((card) => card.key === 'students.active')?.value).toBe(1);
  });

  it('supports concurrent dashboard reads for 20 simulated users', async () => {
    const { getExecutiveDashboard } = await import('@/lib/reporting/executive');
    const { resolveScope } = await import('@/lib/reporting/shared');
    const scope = await resolveScope(adminContext, { from: '2026-01-01', to: '2026-12-31' });
    const results = await Promise.all(
      Array.from({ length: 20 }, () => getExecutiveDashboard(adminContext, scope)),
    );
    expect(results).toHaveLength(20);
    expect(results.every((item) => item.cards.length > 0)).toBe(true);
  });
});

describe('reports and custom builder', () => {
  it('runs an academic report with branch scope', async () => {
    const { runReport } = await import('@/lib/reporting/reports');
    const all = await runReport(adminContext, {
      reportKey: 'ACADEMIC_ENROLLMENT',
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(
      all.rows.reduce((sum, row) => sum + Number(row.students ?? 0), 0),
    ).toBeGreaterThanOrEqual(4);
    const branchA = await runReport(adminContext, {
      reportKey: 'ACADEMIC_ENROLLMENT',
      branchId: branchAId,
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(branchA.rows.reduce((sum, row) => sum + Number(row.students ?? 0), 0)).toBe(3);
  });

  it('rejects an unauthorized category and cross-branch scope', async () => {
    const { runReport } = await import('@/lib/reporting/reports');
    await expect(
      runReport(limitedContext, {
        reportKey: 'FINANCE_COLLECTIONS',
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      runReport(branchBContext, { reportKey: 'ACADEMIC_ENROLLMENT', branchId: branchAId }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('builds a custom report from an allow-listed source and rejects unknown columns', async () => {
    const { runCustom } = await import('@/lib/reporting/reports');
    const result = await runCustom(limitedContext, {
      dataSource: 'STUDENTS',
      columns: ['studentNumber', 'nameEn', 'branchName'],
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(result.total).toBeGreaterThanOrEqual(3);
    expect(result.columns.map((column) => column.key)).toEqual([
      'studentNumber',
      'nameEn',
      'branchName',
    ]);
    await expect(
      runCustom(limitedContext, {
        dataSource: 'STUDENTS',
        columns: ['studentNumber', 'passwordHash'],
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      runCustom(limitedContext, {
        dataSource: 'PAYMENTS',
        columns: ['amountMinor'],
        from: '2026-01-01',
        to: '2026-12-31',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });
});

describe('saved definitions, exports, and schedules', () => {
  let savedId = '';

  it('creates and shares a saved definition', async () => {
    const { createSavedReport, listSavedReports } = await import('@/lib/reporting/reports');
    const saved = await createSavedReport(limitedContext, {
      nameEn: 'Student contact list',
      nameAr: 'قائمة اتصال الطلاب',
      category: 'ACADEMIC',
      dataSource: 'STUDENTS',
      columns: ['studentNumber', 'nameEn', 'phone'],
      isShared: true,
      sharedRoleCodes: ['reporting-branch-b'],
    });
    savedId = saved.id;
    expect(saved.nameEn).toBe('Student contact list');
    const own = await listSavedReports(limitedContext);
    expect(own.some((item) => item.id === savedId)).toBe(true);
    const branchB = await listSavedReports(branchBContext);
    expect(branchB.some((item) => item.id === savedId)).toBe(true);
  });

  it('exports CSV and enforces branch access on download', async () => {
    const { createReportExport, downloadReportRun } = await import('@/lib/reporting/export');
    const exported = await createReportExport(adminContext, {
      reportKey: 'ACADEMIC_ENROLLMENT',
      format: 'CSV',
      branchId: branchAId,
      from: '2026-01-01',
      to: '2026-12-31',
    });
    expect(exported.rowCount).toBeGreaterThanOrEqual(1);
    const file = await downloadReportRun(adminContext, exported.id);
    expect(file.bytes.toString('utf8').startsWith('\uFEFF')).toBe(true);
    expect(file.bytes.toString('utf8')).toContain('Section A');
    await expect(downloadReportRun(branchBContext, exported.id)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('creates and dispatches a due schedule exactly once under concurrent dispatch', async () => {
    const { createSchedule, dispatchDueSchedules } = await import('@/lib/reporting/schedules');
    const schedule = await createSchedule(adminContext, {
      nameEn: 'Monthly enrollment',
      nameAr: 'التسجيل الشهري',
      reportKey: 'ACADEMIC_ENROLLMENT',
      branchId: branchAId,
      frequency: 'MONTHLY',
      format: 'CSV',
      nextRunAt: new Date(Date.now() - 60_000).toISOString(),
    });
    await Promise.all([dispatchDueSchedules(adminContext), dispatchDueSchedules(adminContext)]);
    const runs = await prisma.reportingRun.findMany({ where: { scheduleId: schedule.id } });
    expect(runs).toHaveLength(1);
    expect(runs[0]?.status).toBe('SUCCESS');
  });
});

describe('data quality and audit', () => {
  it('reports active students without an enrollment', async () => {
    const profile = await prisma.personProfile.create({
      data: {
        organizationId,
        branchId: branchAId,
        profileType: 'STUDENT',
        referenceCode: 'PROFILE-R-005',
        nameEn: 'Student Without Enrollment',
        nameAr: 'طالب دون تسجيل',
      },
    });
    await prisma.student.create({
      data: {
        organizationId,
        branchId: branchAId,
        personProfileId: profile.id,
        studentNumber: 'R-005',
        dateOfBirth: new Date('2015-05-01T00:00:00.000Z'),
        gender: 'FEMALE',
        createdBy: adminId,
        status: 'ACTIVE',
      },
    });
    const { getDataQualityReport } = await import('@/lib/reporting/quality');
    const { resolveScope } = await import('@/lib/reporting/shared');
    const scope = await resolveScope(adminContext, { branchId: branchAId });
    const report = await getDataQualityReport(adminContext, scope);
    const check = report.checks.find((item) => item.key === 'students.noActiveEnrollment');
    expect(check?.count).toBeGreaterThanOrEqual(1);
  });

  it('writes reporting audit events for views and exports', async () => {
    const rows = await prisma.auditLog.findMany({
      where: { organizationId, action: { startsWith: 'reporting.' } },
    });
    expect(rows.some((row) => row.action === 'reporting.report.viewed')).toBe(true);
    expect(rows.some((row) => row.action === 'reporting.report.exported')).toBe(true);
    expect(rows.some((row) => row.action === 'reporting.definition.created')).toBe(true);
  });
});
