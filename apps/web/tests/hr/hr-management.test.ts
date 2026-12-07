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
let adminContext: AuthContext;
let limitedContext: AuthContext;
let employeeContext: AuthContext;
let selfOnlyContext: AuthContext;
let employeeUserId: string;
let employeeId: string;
let otherEmployeeId: string;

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

beforeAll(async () => {
  database = await createTestDatabase('hr-management');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'hr-management', 'MAIN');
  organizationId = organization.organizationId;
  branchAId = organization.branchId;
  const branchB = await prisma.branch.create({
    data: {
      organizationId,
      code: 'SECOND',
      nameEn: 'Second branch',
      nameAr: 'الفرع الثاني',
    },
  });
  branchBId = branchB.id;
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'hr-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminContext = await contextFor('hr-admin@example.test');

  const limitedRole = await createRole(prisma, organizationId, 'hr-limited', [
    'hr.dashboard.view',
    'hr.employee.view',
    'hr.attendance.view',
    'hr.leave.view',
    'hr.report.view',
    'hr.self.view',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'hr-limited@example.test',
    roleId: limitedRole.id,
  });
  limitedContext = await contextFor('hr-limited@example.test');

  const employeeRole = await createRole(prisma, organizationId, 'hr-employee', [
    'hr.self.view',
    'hr.self.request',
    'hr.employee.view',
  ]);
  const employeeUser = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'hr-employee@example.test',
    roleId: employeeRole.id,
  });
  employeeUserId = employeeUser.id;
  employeeContext = await contextFor('hr-employee@example.test');

  const selfRole = await createRole(prisma, organizationId, 'hr-self-only', [
    'hr.self.view',
    'hr.self.request',
  ]);
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'hr-self-only@example.test',
    roleId: selfRole.id,
  });
  selfOnlyContext = await contextFor('hr-self-only@example.test');
});

afterAll(async () => {
  await database.close();
});

describe('HR management', () => {
  it('bootstraps editable defaults and creates employees with unique numbers', async () => {
    const { bootstrapHrDefaults } = await import('@/lib/hr/settings');
    const { createEmployee } = await import('@/lib/hr/employees');
    await bootstrapHrDefaults(adminContext, branchAId);
    const status = await prisma.hrEmploymentStatus.findFirstOrThrow({
      where: { organizationId, code: 'ACTIVE' },
    });
    const type = await prisma.hrEmploymentType.findFirstOrThrow({
      where: { organizationId, code: 'FULL_TIME' },
    });
    const employee = await createEmployee(adminContext, {
      branchId: branchAId,
      employeeNumber: 'EMP-100',
      nameEn: 'Test Employee',
      nameAr: 'موظف اختبار',
      hireDate: new Date('2026-01-01'),
      employmentStatusId: status.id,
      employmentTypeId: type.id,
      userId: employeeUserId,
      isActive: true,
    });
    employeeId = employee.id;
    expect(employee.employeeNumber).toBe('EMP-100');
    const history = await prisma.hrEmployeeStatusHistory.findMany({ where: { employeeId } });
    expect(history).toHaveLength(1);
    const assignment = await prisma.hrEmploymentAssignment.findFirst({
      where: { employeeId, assignmentType: 'HIRE' },
    });
    expect(assignment?.isPrimary).toBe(true);

    await expect(
      createEmployee(adminContext, {
        branchId: branchAId,
        employeeNumber: 'EMP-100',
        nameEn: 'Duplicate Employee',
        nameAr: 'موظف مكرر',
        hireDate: new Date('2026-01-01'),
        employmentStatusId: status.id,
        isActive: true,
      }),
    ).rejects.toMatchObject({ status: 409 });

    const second = await createEmployee(adminContext, {
      branchId: branchBId,
      nameEn: 'Second Branch Employee',
      nameAr: 'موظف الفرع الثاني',
      hireDate: new Date('2026-02-01'),
      employmentStatusId: status.id,
      isActive: true,
    });
    otherEmployeeId = second.id;
    expect(second.employeeNumber).toMatch(/^EMP-/);
  });

  it('records assignment changes without overwriting history', async () => {
    const { createDepartment } = await import('@/lib/hr/settings');
    const { createAssignment } = await import('@/lib/hr/employees');
    const department = await createDepartment(adminContext, {
      branchId: branchAId,
      code: 'ACADEMIC',
      nameEn: 'Academic affairs',
      nameAr: 'الشؤون الأكاديمية',
    });
    await createAssignment(adminContext, {
      employeeId,
      branchId: branchAId,
      departmentId: department.id,
      assignmentType: 'DEPARTMENT_CHANGE',
      effectiveFrom: new Date('2026-03-01'),
      reason: 'Department transfer approved by HR',
      isPrimary: true,
    });
    const assignments = await prisma.hrEmploymentAssignment.findMany({
      where: { employeeId },
      orderBy: { effectiveFrom: 'asc' },
    });
    expect(assignments).toHaveLength(2);
    expect(assignments[0]?.effectiveTo).not.toBeNull();
    const updated = await prisma.hrEmployee.findUniqueOrThrow({ where: { id: employeeId } });
    expect(updated.departmentId).toBe(department.id);
    await expect(
      createAssignment(adminContext, {
        employeeId,
        branchId: branchAId,
        assignmentType: 'TRANSFER',
        effectiveFrom: new Date('2026-03-01'),
        reason: 'Overlapping transfer',
        isPrimary: true,
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('manages contracts, approval, renewal, and expiry history', async () => {
    const { createContract, changeContractStatus, renewContract } =
      await import('@/lib/hr/contracts');
    const contractType = await prisma.hrContractType.findFirstOrThrow({
      where: { organizationId, code: 'FIXED_TERM' },
    });
    const contract = await createContract(adminContext, {
      employeeId,
      contractTypeId: contractType.id,
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      status: 'DRAFT',
      notes: 'Initial contract',
    });
    await changeContractStatus(adminContext, {
      contractId: contract.id,
      status: 'UNDER_REVIEW',
      reason: 'Submitted for review',
    });
    await changeContractStatus(adminContext, {
      contractId: contract.id,
      status: 'APPROVED',
      reason: 'Approved by HR',
    });
    await changeContractStatus(adminContext, {
      contractId: contract.id,
      status: 'ACTIVE',
      reason: 'Contract activated',
    });
    const renewal = await renewContract(adminContext, {
      contractId: contract.id,
      startDate: new Date('2027-01-01'),
      endDate: new Date('2027-12-31'),
      notes: 'Renewed for one year',
    });
    const previous = await prisma.hrContract.findUniqueOrThrow({ where: { id: contract.id } });
    expect(previous.status).toBe('RENEWED');
    expect(renewal.previousContractId).toBe(contract.id);
    expect(renewal.status).toBe('ACTIVE');
    const audits = await prisma.auditLog.findMany({
      where: { entityId: renewal.id, action: 'hr.contract.renewed' },
    });
    expect(audits.length).toBeGreaterThan(0);
  });

  it('records staff attendance and applies an audited correction', async () => {
    const { recordAttendance, requestAttendanceCorrection, reviewAttendanceCorrection } =
      await import('@/lib/hr/attendance');
    const attendance = await recordAttendance(adminContext, {
      employeeId,
      attendanceDate: new Date('2026-03-02'),
      checkInAt: new Date('2026-03-02T08:20:00.000Z'),
      checkOutAt: new Date('2026-03-02T15:00:00.000Z'),
      source: 'MANUAL',
    });
    expect(attendance.status).toBe('LATE');
    await expect(
      recordAttendance(adminContext, {
        employeeId,
        attendanceDate: new Date('2026-03-02'),
        status: 'PRESENT',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const correction = await requestAttendanceCorrection(adminContext, {
      attendanceId: attendance.id,
      requestedCheckInAt: new Date('2026-03-02T08:05:00.000Z'),
      reason: 'Device clock was wrong',
    });
    const reviewed = await reviewAttendanceCorrection(adminContext, {
      correctionId: correction.id,
      decision: 'APPROVED',
      reviewNotes: 'Verified with the gate log',
    });
    expect(reviewed.attendance.checkInAt?.toISOString()).toBe('2026-03-02T08:05:00.000Z');
    const audit = await prisma.auditLog.findFirst({
      where: { entityId: attendance.id, action: 'hr.attendance.corrected' },
    });
    expect(audit).not.toBeNull();
  });

  it('enforces leave balances, approval, and overlap checks', async () => {
    const { createLeavePolicy } = await import('@/lib/hr/settings');
    const { setLeaveBalance } = await import('@/lib/hr/leaves');
    const { createLeaveRequest, transitionLeaveRequest } = await import('@/lib/hr/leaves');
    const leaveType = await prisma.hrLeaveType.findFirstOrThrow({
      where: { organizationId, branchId: branchAId, code: 'ANNUAL' },
    });
    await createLeavePolicy(adminContext, {
      branchId: branchAId,
      leaveTypeId: leaveType.id,
      entitlementDays: 10,
      accrualPeriod: 'NONE',
      maxCarryOverDays: 0,
      minNoticeDays: 0,
      maxConsecutiveDays: 20,
      requiresDocument: false,
    });
    await setLeaveBalance(adminContext, {
      employeeId,
      leaveTypeId: leaveType.id,
      periodKey: '2027',
      entitledDays: 10,
      accruedDays: 0,
      carriedOverDays: 0,
      adjustmentDays: 0,
    });
    const request = await createLeaveRequest(adminContext, {
      employeeId,
      leaveTypeId: leaveType.id,
      startDate: new Date('2027-04-01'),
      endDate: new Date('2027-04-02'),
      days: 2,
      reason: 'Family travel',
      submit: true,
    });
    const balanceAfterSubmit = await prisma.hrLeaveBalance.findFirstOrThrow({
      where: { employeeId, leaveTypeId: leaveType.id, periodKey: '2027' },
    });
    expect(balanceAfterSubmit.pendingDays).toBe(2);
    await transitionLeaveRequest(adminContext, {
      leaveRequestId: request.id,
      status: 'APPROVED',
      reason: 'Approved by HR',
    });
    const balanceAfterApprove = await prisma.hrLeaveBalance.findFirstOrThrow({
      where: { employeeId, leaveTypeId: leaveType.id, periodKey: '2027' },
    });
    expect(balanceAfterApprove.pendingDays).toBe(0);
    expect(balanceAfterApprove.usedDays).toBe(2);
    await expect(
      createLeaveRequest(adminContext, {
        employeeId,
        leaveTypeId: leaveType.id,
        startDate: new Date('2027-04-02'),
        endDate: new Date('2027-04-03'),
        days: 2,
        reason: 'Overlapping request',
        submit: true,
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      transitionLeaveRequest(limitedContext, {
        leaveRequestId: request.id,
        status: 'CANCELLED',
        reason: 'Not authorized',
      }),
    ).rejects.toMatchObject({ status: 403 });
  });

  it('prevents concurrent leave requests from overbooking a balance', async () => {
    const { setLeaveBalance, createLeaveRequest } = await import('@/lib/hr/leaves');
    const leaveType = await prisma.hrLeaveType.findFirstOrThrow({
      where: { organizationId, branchId: branchAId, code: 'ANNUAL' },
    });
    await setLeaveBalance(adminContext, {
      employeeId,
      leaveTypeId: leaveType.id,
      periodKey: '2027',
      entitledDays: 5,
      accruedDays: 0,
      carriedOverDays: 0,
      adjustmentDays: 0,
    });
    const results = await Promise.allSettled([
      createLeaveRequest(adminContext, {
        employeeId,
        leaveTypeId: leaveType.id,
        startDate: new Date('2027-05-01'),
        endDate: new Date('2027-05-02'),
        days: 2,
        reason: 'Concurrent request A',
        submit: true,
      }),
      createLeaveRequest(adminContext, {
        employeeId,
        leaveTypeId: leaveType.id,
        startDate: new Date('2027-05-10'),
        endDate: new Date('2027-05-11'),
        days: 2,
        reason: 'Concurrent request B',
        submit: true,
      }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ reason: { status: 409 } });
    const balance = await prisma.hrLeaveBalance.findFirstOrThrow({
      where: { employeeId, leaveTypeId: leaveType.id, periodKey: '2027' },
    });
    expect(balance.pendingDays).toBe(2);
  });

  it('runs performance evaluation approval and blocks post-approval edits', async () => {
    const {
      createEvaluationPeriod,
      createEvaluationTemplate,
      createEvaluationCriterion,
      createEvaluation,
      saveEvaluationScores,
      transitionEvaluation,
    } = await import('@/lib/hr/performance');
    const period = await createEvaluationPeriod(adminContext, {
      branchId: branchAId,
      code: '2026-ANNUAL',
      nameEn: 'Annual evaluation',
      nameAr: 'التقييم السنوي',
      startDate: new Date('2026-01-01'),
      endDate: new Date('2026-12-31'),
      status: 'OPEN',
    });
    const template = await createEvaluationTemplate(adminContext, {
      branchId: branchAId,
      code: 'TEACHER-STANDARD',
      nameEn: 'Teacher standard',
      nameAr: 'معيار المعلم',
      appliesToTeaching: true,
    });
    const criterion = await createEvaluationCriterion(adminContext, {
      templateId: template.id,
      code: 'LESSON-PLAN',
      nameEn: 'Lesson preparation',
      nameAr: 'تحضير الدروس',
      maxScore: 5,
      weight: 2,
    });
    const evaluation = await createEvaluation(adminContext, {
      employeeId,
      periodId: period.id,
      templateId: template.id,
      status: 'DRAFT',
    });
    await saveEvaluationScores(adminContext, {
      evaluationId: evaluation.id,
      scores: [{ criterionId: criterion.id, reviewerScore: 4 }],
    });
    await transitionEvaluation(adminContext, {
      evaluationId: evaluation.id,
      status: 'UNDER_REVIEW',
      reason: 'Submitted for review',
    });
    const approved = await transitionEvaluation(adminContext, {
      evaluationId: evaluation.id,
      status: 'APPROVED',
      reason: 'Reviewed and approved',
    });
    expect(approved.overallScore).toBe(80);
    await expect(
      saveEvaluationScores(adminContext, {
        evaluationId: evaluation.id,
        scores: [{ criterionId: criterion.id, reviewerScore: 5 }],
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('records training, employee requests, and issued letters with reprint history', async () => {
    const { createTrainingCourse, saveTrainingAttendee, saveTrainingPlan } =
      await import('@/lib/hr/training');
    const { createEmployeeRequest, transitionEmployeeRequest, issueLetter, actOnLetter } =
      await import('@/lib/hr/requests');
    const course = await createTrainingCourse(adminContext, {
      branchId: branchAId,
      code: 'SAFE-01',
      titleEn: 'Child safeguarding',
      titleAr: 'حماية الطفل',
      provider: 'School',
      category: 'PROFESSIONAL',
      startDate: new Date('2026-05-01'),
      endDate: new Date('2026-05-02'),
      deliveryMethod: 'ONSITE',
      status: 'COMPLETED',
    });
    await saveTrainingAttendee(adminContext, {
      courseId: course.id,
      employeeId,
      completionStatus: 'COMPLETED',
      certificateReference: 'CERT-001',
    });
    await saveTrainingPlan(adminContext, {
      employeeId,
      titleEn: 'Leadership development',
      titleAr: 'تطوير القيادة',
      status: 'PLANNED',
    });
    const requestType = await prisma.hrRequestType.findFirstOrThrow({
      where: { organizationId, code: 'EMPLOYMENT_CERTIFICATE' },
    });
    const request = await createEmployeeRequest(adminContext, {
      employeeId,
      requestTypeId: requestType.id,
      subject: 'Employment certificate',
      details: 'Needed for a bank application',
      submit: true,
    });
    await transitionEmployeeRequest(adminContext, {
      requestId: request.id,
      status: 'APPROVED',
      reason: 'Approved by HR',
    });
    const letter = await issueLetter(adminContext, {
      employeeId,
      requestId: request.id,
      letterTypeCode: 'EMPLOYMENT_CERTIFICATE',
      language: 'en',
      content: 'This certifies that the employee is employed by the school.',
    });
    expect(letter.referenceNumber).toMatch(/^HR-LTR-/);
    const reprinted = await actOnLetter(adminContext, {
      letterId: letter.id,
      action: 'REPRINT',
      reason: 'Employee requested another copy',
    });
    expect(reprinted.reprintCount).toBe(1);
  });

  it('blocks cross-branch, confidential, and unauthorized leave access', async () => {
    const { getEmployeeDetail, addEmployeeNote } = await import('@/lib/hr/employees');
    await expect(getEmployeeDetail(limitedContext, otherEmployeeId)).rejects.toMatchObject({
      status: 403,
    });
    await addEmployeeNote(adminContext, {
      employeeId,
      note: 'Confidential HR note',
      isConfidential: true,
    });
    const limitedDetail = await getEmployeeDetail(limitedContext, employeeId);
    expect(limitedDetail.notes).toHaveLength(0);
    await expect(
      addEmployeeNote(limitedContext, {
        employeeId,
        note: 'Should fail',
        isConfidential: true,
      }),
    ).rejects.toMatchObject({ status: 403 });
    await expect(getEmployeeDetail(employeeContext, otherEmployeeId)).rejects.toMatchObject({
      status: 403,
    });
  });

  it('keeps self-service separate from administrative HR access', async () => {
    const selfSession = await loginUser('hr-employee@example.test');
    const { GET: getMe } = await import('@/app/api/v1/hr/me/route');
    const meResponse = await getMe(
      new Request(`${TEST_ORIGIN}/api/v1/hr/me`, {
        headers: authHeaders(selfSession.session.token, selfSession.session.csrfToken),
      }),
    );
    expect(meResponse.status).toBe(200);
    const body = (await meResponse.json()) as { employee: { id: string } };
    expect(body.employee.id).toBe(employeeId);

    const selfOnlySession = await loginUser('hr-self-only@example.test');
    const { GET: listEmployees } = await import('@/app/api/v1/admin/hr/employees/route');
    const denied = await listEmployees(
      new Request(`${TEST_ORIGIN}/api/v1/admin/hr/employees`, {
        headers: authHeaders(selfOnlySession.session.token, selfOnlySession.session.csrfToken),
      }),
    );
    expect(denied.status).toBe(403);
    expect(selfOnlyContext.user.email).toBe('hr-self-only@example.test');
  });

  it('enforces export and document download permissions at the route boundary', async () => {
    const session = await loginUser('hr-limited@example.test');
    const { GET: exportReport } = await import('@/app/api/v1/admin/hr/reports/route');
    const exportResponse = await exportReport(
      new Request(`${TEST_ORIGIN}/api/v1/admin/hr/reports?report=EMPLOYEE_DIRECTORY&format=csv`, {
        headers: authHeaders(session.session.token, session.session.csrfToken),
      }),
    );
    expect(exportResponse.status).toBe(403);

    const { GET: downloadDocument } =
      await import('@/app/api/v1/admin/hr/documents/[id]/download/route');
    const downloadResponse = await downloadDocument(
      new Request(`${TEST_ORIGIN}/api/v1/admin/hr/documents/${crypto.randomUUID()}/download`, {
        headers: authHeaders(session.session.token, session.session.csrfToken),
      }),
      { params: Promise.resolve({ id: crypto.randomUUID() }) },
    );
    expect(downloadResponse.status).toBe(403);
  });

  it('generates permission-aware HR reports and audits CSV exports', async () => {
    const { generateHrReport, recordReportExport } = await import('@/lib/hr/reports');
    const result = await generateHrReport(adminContext, {
      report: 'EMPLOYEE_DIRECTORY',
      format: 'json',
    });
    expect(result.rows.length).toBeGreaterThanOrEqual(2);
    await recordReportExport(adminContext, 'EMPLOYEE_DIRECTORY', 'csv');
    const audit = await prisma.auditLog.findFirst({
      where: { action: 'hr.report.exported' },
    });
    expect(audit).not.toBeNull();
  });
});
