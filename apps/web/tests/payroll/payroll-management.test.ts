// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PrismaClient } from '@/src/generated/prisma/client';
import type { AuthContext } from '@/lib/security/session';
import { ensureSecurityPermissions } from '@/lib/security/permissions';
import { PAYROLL_ADMIN_PERMISSIONS, PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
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
let approverContext: AuthContext;
let limitedContext: AuthContext;
let employeeContext: AuthContext;
let adminUserId: string;
let employeeId: string;
let otherEmployeeId: string;
let employmentStatusId: string;
let leaveTypeId: string;
let salaryStructureId: string;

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

async function createEmployee(input: {
  branchId: string;
  employeeNumber: string;
  nameEn: string;
  userId?: string;
}) {
  return prisma.hrEmployee.create({
    data: {
      organizationId,
      branchId: input.branchId,
      employeeNumber: input.employeeNumber,
      nameEn: input.nameEn,
      nameAr: input.nameEn,
      employmentStatusId,
      hireDate: new Date('2025-01-01T00:00:00.000Z'),
      userId: input.userId ?? null,
      createdBy: adminUserId,
    },
  });
}

async function createSalary(input: {
  employeeId: string;
  basicSalary: string;
  effectiveFrom: string;
  closePrevious?: boolean;
}) {
  const { assignEmployeeSalary } = await import('@/lib/payroll/salaries');
  return assignEmployeeSalary(adminContext, {
    employeeId: input.employeeId,
    structureId: salaryStructureId,
    currencyCode: 'USD',
    basicSalary: input.basicSalary,
    effectiveFrom: new Date(input.effectiveFrom),
    reason: 'Initial salary assignment',
    closePrevious: input.closePrevious ?? true,
  });
}

async function createPeriod(periodKey = '2026-01') {
  const { createPayrollPeriod } = await import('@/lib/payroll/periods');
  return createPayrollPeriod(adminContext, {
    branchId: branchAId,
    periodKey,
    paymentDate: new Date(`${periodKey}-28T00:00:00.000Z`),
  });
}

async function prepareApprovedPeriod(periodKey = '2026-02') {
  const period = await createPeriod(periodKey);
  const { generatePayroll, transitionPayrollPeriod } = await import('@/lib/payroll/periods');
  await generatePayroll(adminContext, period.id);
  await transitionPayrollPeriod(adminContext, period.id, { action: 'SUBMIT' });
  await transitionPayrollPeriod(approverContext, period.id, { action: 'APPROVE' });
  return period;
}

beforeAll(async () => {
  database = await createTestDatabase('payroll-management');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'payroll-management', 'MAIN');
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
  const approverRole = await createRole(
    prisma,
    organizationId,
    'payroll-approver',
    PAYROLL_ADMIN_PERMISSIONS,
  );
  const limitedRole = await createRole(prisma, organizationId, 'payroll-limited', [
    PAYROLL_PERMISSIONS.dashboardView,
    PAYROLL_PERMISSIONS.salaryView,
    PAYROLL_PERMISSIONS.reportView,
    PAYROLL_PERMISSIONS.selfView,
  ]);
  const selfRole = await createRole(prisma, organizationId, 'payroll-self', [
    PAYROLL_PERMISSIONS.selfView,
  ]);
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'payroll-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminUserId = admin.id;
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'payroll-approver@example.test',
    roleId: approverRole.id,
    allBranches: true,
  });
  await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'payroll-limited@example.test',
    roleId: limitedRole.id,
  });
  const employeeUser = await createTestUser(prisma, {
    organizationId,
    branchId: branchAId,
    email: 'payroll-employee@example.test',
    roleId: selfRole.id,
  });
  await prisma.paymentMethod.create({
    data: {
      organizationId,
      code: 'CASH',
      nameEn: 'Cash',
      nameAr: 'نقداً',
      kind: 'CASH',
      isCash: true,
      createdBy: adminUserId,
    },
  });
  adminContext = await contextFor('payroll-admin@example.test');
  approverContext = await contextFor('payroll-approver@example.test');
  limitedContext = await contextFor('payroll-limited@example.test');
  employeeContext = await contextFor('payroll-employee@example.test');

  const employmentStatus = await prisma.hrEmploymentStatus.create({
    data: {
      organizationId,
      code: 'ACTIVE',
      nameEn: 'Active',
      nameAr: 'نشط',
      category: 'ACTIVE',
      createdBy: adminUserId,
    },
  });
  employmentStatusId = employmentStatus.id;
  const leaveType = await prisma.hrLeaveType.create({
    data: {
      organizationId,
      branchId: branchAId,
      code: 'UNPAID',
      nameEn: 'Unpaid leave',
      nameAr: 'إجازة غير مدفوعة',
      isPaid: false,
      createdBy: adminUserId,
    },
  });
  leaveTypeId = leaveType.id;
  employeeId = (
    await createEmployee({
      branchId: branchAId,
      employeeNumber: 'EMP-001',
      nameEn: 'Employee One',
      userId: employeeUser.id,
    })
  ).id;
  otherEmployeeId = (
    await createEmployee({
      branchId: branchAId,
      employeeNumber: 'EMP-002',
      nameEn: 'Employee Two',
    })
  ).id;

  const { getPayrollSettings, updatePayrollSettings } = await import('@/lib/payroll/settings');
  await getPayrollSettings(adminContext, branchAId);
  await updatePayrollSettings(adminContext, {
    branchId: branchAId,
    defaultCurrencyCode: 'USD',
    requireSeparateApprover: true,
    allowReopen: true,
    workingDaysPerMonth: 22,
    workingHoursPerDay: 8,
  });
  const housing = await prisma.payrollComponent.findFirstOrThrow({
    where: { organizationId, code: 'HOUSING' },
  });
  const { createSalaryStructure } = await import('@/lib/payroll/settings');
  const structure = await createSalaryStructure(adminContext, {
    code: 'STANDARD',
    nameEn: 'Standard salary',
    nameAr: 'راتب قياسي',
    currencyCode: 'USD',
    effectiveFrom: new Date('2025-01-01T00:00:00.000Z'),
    status: 'ACTIVE',
    components: [
      {
        componentId: housing.id,
        calculationMethod: 'FIXED',
        amount: '500.00',
      },
    ],
  });
  salaryStructureId = structure.id;
  await createSalary({ employeeId, basicSalary: '5000.00', effectiveFrom: '2025-01-01' });
  await createSalary({
    employeeId: otherEmployeeId,
    basicSalary: '3000.00',
    effectiveFrom: '2025-01-01',
  });
});

afterAll(async () => {
  await database.close();
});

describe('payroll management', () => {
  it('calculates payroll from salary, attendance, approved leave, and adjustments', async () => {
    const period = await createPeriod('2026-01');
    await prisma.hrStaffAttendance.create({
      data: {
        organizationId,
        branchId: branchAId,
        employeeId,
        attendanceDate: new Date('2026-01-05T00:00:00.000Z'),
        status: 'ABSENT',
        recordedBy: adminUserId,
      },
    });
    await prisma.hrLeaveRequest.create({
      data: {
        organizationId,
        branchId: branchAId,
        employeeId,
        leaveTypeId,
        startDate: new Date('2026-01-12T00:00:00.000Z'),
        endDate: new Date('2026-01-13T00:00:00.000Z'),
        days: 2,
        reason: 'Approved unpaid leave',
        status: 'APPROVED',
        createdBy: adminUserId,
        reviewedBy: adminUserId,
        reviewedAt: new Date('2026-01-01T00:00:00.000Z'),
      },
    });
    const { createPayrollAdjustment, transitionPayrollAdjustment } =
      await import('@/lib/payroll/adjustments');
    const adjustment = await createPayrollAdjustment(adminContext, {
      periodId: period.id,
      employeeId,
      adjustmentType: 'BONUS',
      amount: '250.00',
      reason: 'Approved performance bonus',
      idempotencyKey: 'bonus-2026-01',
      submit: true,
    });
    await transitionPayrollAdjustment(adminContext, adjustment.adjustment.id, {
      action: 'APPROVE',
      reason: 'Approved by payroll administrator',
    });
    const { generatePayroll } = await import('@/lib/payroll/periods');
    const result = await generatePayroll(adminContext, period.id);
    expect(result.employeeCount).toBe(2);
    const entry = await prisma.payrollEntry.findFirstOrThrow({
      where: { periodId: period.id, employeeId, status: 'CALCULATED' },
      include: { components: true, inputs: true },
    });
    expect(entry.basicMinor).toBe(500000);
    expect(entry.allowancesMinor).toBe(50000);
    expect(entry.bonusMinor).toBe(25000);
    expect(entry.grossMinor).toBe(575000);
    expect(entry.absenceMinor).toBe(22727);
    expect(entry.unpaidLeaveMinor).toBe(45454);
    expect(entry.deductionsMinor).toBe(68181);
    expect(entry.netMinor).toBe(506819);
    expect(entry.inputs).toHaveLength(2);
    const applied = await prisma.payrollAdjustment.findUniqueOrThrow({
      where: { id: adjustment.adjustment.id },
    });
    expect(applied.status).toBe('APPLIED');
    expect(applied.appliedEntryId).toBe(entry.id);
    expect(entry.calculationSnapshot).toContain('attendance');
    expect(entry.components.some((component) => component.code === 'HOUSING')).toBe(true);
  });

  it('enforces separation of duties and finalizes transactionally with payslips', async () => {
    const { transitionPayrollPeriod } = await import('@/lib/payroll/periods');
    const period = await prisma.payrollPeriod.findFirstOrThrow({
      where: { organizationId, branchId: branchAId, periodKey: '2026-01' },
    });
    await transitionPayrollPeriod(adminContext, period.id, { action: 'SUBMIT' });
    await expect(
      transitionPayrollPeriod(adminContext, period.id, { action: 'APPROVE' }),
    ).rejects.toMatchObject({ status: 409 });
    await transitionPayrollPeriod(approverContext, period.id, { action: 'APPROVE' });
    const finalized = await transitionPayrollPeriod(approverContext, period.id, {
      action: 'FINALIZE',
    });
    expect((finalized as { status: string }).status).toBe('FINALIZED');
    const entry = await prisma.payrollEntry.findFirstOrThrow({
      where: { periodId: period.id, employeeId },
      include: { payslip: true },
    });
    expect(entry.status).toBe('FINALIZED');
    expect(entry.payslip).not.toBeNull();
    expect(entry.payslip?.netMinor).toBe(entry.netMinor);
    const current = await prisma.payrollPeriod.findUniqueOrThrow({ where: { id: period.id } });
    expect(current.paidAt).toBeNull();
    const payments = await prisma.payrollPayment.count({ where: { organizationId } });
    expect(payments).toBe(0);
    const { generatePayroll } = await import('@/lib/payroll/periods');
    await expect(generatePayroll(adminContext, period.id)).rejects.toMatchObject({ status: 409 });
  });

  it('initiates a payment batch without claiming payment confirmation', async () => {
    const { transitionPayrollPeriod } = await import('@/lib/payroll/periods');
    const period = await prisma.payrollPeriod.findFirstOrThrow({
      where: { organizationId, branchId: branchAId, periodKey: '2026-01' },
    });
    const method = await prisma.paymentMethod.findFirstOrThrow({
      where: { organizationId, code: 'CASH' },
    });
    const { initiatePayrollPaymentBatch } = await import('@/lib/payroll/payments');
    const batch = await initiatePayrollPaymentBatch(adminContext, {
      periodId: period.id,
      paymentDate: new Date('2026-01-28T00:00:00.000Z'),
      paymentMethodId: method.id,
      idempotencyKey: 'payment-2026-01',
    });
    expect(batch.batch.status).toBe('INITIATED');
    expect(batch.batch.payments.length).toBe(2);
    expect(batch.batch.payments.every((payment) => payment.status === 'INITIATED')).toBe(true);
    const updated = await prisma.payrollPeriod.findUniqueOrThrow({ where: { id: period.id } });
    expect(updated.status).toBe('PAYMENT_IN_PROGRESS');
    expect(updated.paidAt).toBeNull();
    await expect(
      initiatePayrollPaymentBatch(adminContext, {
        periodId: period.id,
        paymentDate: new Date('2026-01-28T00:00:00.000Z'),
        paymentMethodId: method.id,
        idempotencyKey: 'payment-2026-01-second',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const { cancelPayrollPaymentBatch } = await import('@/lib/payroll/payments');
    await cancelPayrollPaymentBatch(adminContext, batch.batch.id, {
      action: 'CANCEL',
      reason: 'Payment preparation cancelled',
    });
    const reopened = await transitionPayrollPeriod(approverContext, period.id, {
      action: 'REOPEN',
      reason: 'Correct the approved bonus',
    });
    expect((reopened as { status: string }).status).toBe('RETURNED');
    const superseded = await prisma.payrollEntry.findFirstOrThrow({
      where: { periodId: period.id, employeeId },
    });
    expect(superseded.status).toBe('SUPERSEDED');
    const payslip = await prisma.payslip.findFirstOrThrow({
      where: { periodId: period.id, employeeId },
    });
    expect(payslip.status).toBe('SUPERSEDED');
  });

  it('prevents concurrent finalization of the same approved period', async () => {
    const period = await prepareApprovedPeriod('2026-02');
    const { transitionPayrollPeriod } = await import('@/lib/payroll/periods');
    const results = await Promise.allSettled([
      transitionPayrollPeriod(approverContext, period.id, { action: 'FINALIZE' }),
      transitionPayrollPeriod(approverContext, period.id, { action: 'FINALIZE' }),
    ]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.filter((result) => result.status === 'rejected');
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({ reason: { status: 409 } });
    const payslips = await prisma.payslip.count({
      where: { organizationId, periodId: period.id },
    });
    expect(payslips).toBe(2);
  });

  it('preserves salary history and rejects invalid overlaps and precision', async () => {
    const { assignEmployeeSalary } = await import('@/lib/payroll/salaries');
    const revision = await assignEmployeeSalary(adminContext, {
      employeeId: otherEmployeeId,
      structureId: salaryStructureId,
      currencyCode: 'USD',
      basicSalary: '3200.00',
      effectiveFrom: new Date('2026-03-01T00:00:00.000Z'),
      reason: 'Annual salary revision',
    });
    expect(revision.basicSalaryMinor).toBe(320000);
    const previous = await prisma.employeeSalary.findFirstOrThrow({
      where: { employeeId: otherEmployeeId, effectiveFrom: new Date('2025-01-01T00:00:00.000Z') },
    });
    expect(previous.status).toBe('ENDED');
    expect(previous.effectiveTo?.toISOString().slice(0, 10)).toBe('2026-02-28');
    await expect(
      assignEmployeeSalary(adminContext, {
        employeeId: otherEmployeeId,
        currencyCode: 'USD',
        basicSalary: '3300.00',
        effectiveFrom: new Date('2026-03-01T00:00:00.000Z'),
        reason: 'Invalid duplicate start',
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      assignEmployeeSalary(adminContext, {
        employeeId: otherEmployeeId,
        currencyCode: 'USD',
        basicSalary: '3300.001',
        effectiveFrom: new Date('2026-04-01T00:00:00.000Z'),
        reason: 'Invalid precision',
      }),
    ).rejects.toMatchObject({ status: 400 });
    const history = await prisma.employeeSalary.findMany({
      where: { employeeId: otherEmployeeId },
      orderBy: { effectiveFrom: 'asc' },
    });
    expect(history).toHaveLength(2);
  });

  it('enforces cross-branch, salary, payslip, approval, and export boundaries', async () => {
    const otherEmployee = await createEmployee({
      branchId: branchBId,
      employeeNumber: 'EMP-B01',
      nameEn: 'Branch B Employee',
    });
    const { assignEmployeeSalary, getEmployeeSalary } = await import('@/lib/payroll/salaries');
    const branchBSalary = await assignEmployeeSalary(adminContext, {
      employeeId: otherEmployee.id,
      currencyCode: 'USD',
      basicSalary: '2800.00',
      effectiveFrom: new Date('2025-01-01T00:00:00.000Z'),
      reason: 'Branch B salary',
    });
    await expect(getEmployeeSalary(limitedContext, branchBSalary.id)).rejects.toMatchObject({
      status: 403,
    });
    await expect(getEmployeeSalary(employeeContext, branchBSalary.id)).rejects.toMatchObject({
      status: 403,
    });
    const period = await prisma.payrollPeriod.findFirstOrThrow({
      where: { organizationId, periodKey: '2026-02' },
    });
    const { transitionPayrollPeriod } = await import('@/lib/payroll/periods');
    await expect(
      transitionPayrollPeriod(limitedContext, period.id, { action: 'APPROVE' }),
    ).rejects.toMatchObject({ status: 403 });
    const payslip = await prisma.payslip.findFirstOrThrow({
      where: { organizationId, periodId: period.id, employeeId },
    });
    const { getPayslip, getMyPayslip } = await import('@/lib/payroll/payslips');
    await expect(getPayslip(limitedContext, payslip.id)).rejects.toMatchObject({ status: 403 });
    await expect(getMyPayslip(employeeContext, payslip.id)).resolves.toBeTruthy();
    const otherPayslip = await prisma.payslip.findFirstOrThrow({
      where: { organizationId, periodId: period.id, employeeId: otherEmployeeId },
    });
    await expect(getMyPayslip(employeeContext, otherPayslip.id)).rejects.toMatchObject({
      status: 404,
    });
    const route = await import('@/app/api/v1/admin/payroll/[...path]/route');
    const session = await loginUser('payroll-limited@example.test');
    const response = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/payroll/reports?report=PAYROLL_SUMMARY&format=csv`, {
        headers: authHeaders(session.session.token, session.session.csrfToken),
      }),
      { params: Promise.resolve({ path: ['reports'] }) },
    );
    expect(response.status).toBe(403);
  });

  it('validates duplicate configuration and rolls back invalid assignments', async () => {
    const { createPayrollComponent, createSalaryStructure } =
      await import('@/lib/payroll/settings');
    await expect(
      createPayrollComponent(adminContext, {
        code: 'HOUSING',
        nameEn: 'Duplicate housing',
        nameAr: 'بدل سكن مكرر',
        componentType: 'FIXED_ALLOWANCE',
        calculationMethod: 'FIXED',
      }),
    ).rejects.toMatchObject({ status: 409 });
    await expect(
      createSalaryStructure(adminContext, {
        code: 'STANDARD',
        nameEn: 'Duplicate standard',
        nameAr: 'راتب قياسي مكرر',
        currencyCode: 'USD',
        effectiveFrom: new Date('2025-01-01T00:00:00.000Z'),
      }),
    ).rejects.toMatchObject({ status: 409 });
    const structureCount = await prisma.salaryStructure.count({ where: { organizationId } });
    await expect(
      createSalaryStructure(adminContext, {
        code: 'INVALID',
        nameEn: 'Invalid structure',
        nameAr: 'هيكل غير صالح',
        currencyCode: 'USD',
        effectiveFrom: new Date('2025-01-01T00:00:00.000Z'),
        components: [
          {
            componentId: '00000000-0000-4000-8000-000000000000',
            calculationMethod: 'FIXED',
            amount: '100.00',
          },
        ],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await prisma.salaryStructure.count({ where: { organizationId } })).toBe(structureCount);
    const salaryCount = await prisma.employeeSalary.count({ where: { organizationId } });
    const { assignEmployeeSalary } = await import('@/lib/payroll/salaries');
    await expect(
      assignEmployeeSalary(adminContext, {
        employeeId,
        currencyCode: 'USD',
        basicSalary: '5100.00',
        effectiveFrom: new Date('2026-06-01T00:00:00.000Z'),
        reason: 'Invalid component rollback',
        components: [
          {
            componentId: '00000000-0000-4000-8000-000000000000',
            code: 'INVALID',
            nameEn: 'Invalid',
            nameAr: 'غير صالح',
            componentType: 'FIXED_ALLOWANCE',
            calculationMethod: 'FIXED',
            amount: '100.00',
          },
        ],
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await prisma.employeeSalary.count({ where: { organizationId } })).toBe(salaryCount);
  });

  it('calculates overtime and lateness from recorded attendance and preserves payslip history', async () => {
    const { updatePayrollSettings } = await import('@/lib/payroll/settings');
    await updatePayrollSettings(adminContext, {
      branchId: branchAId,
      defaultCurrencyCode: 'USD',
      deductLateMinutes: true,
      lateDeductionPerMinuteMinor: 100,
      overtimeEnabled: true,
      overtimeRateBasisPoints: 12500,
    });
    const period = await createPeriod('2026-05');
    await prisma.hrStaffAttendance.create({
      data: {
        organizationId,
        branchId: branchAId,
        employeeId,
        attendanceDate: new Date('2026-05-06T00:00:00.000Z'),
        status: 'PRESENT',
        checkInAt: new Date('2026-05-06T08:30:00.000Z'),
        checkOutAt: new Date('2026-05-06T17:00:00.000Z'),
        lateMinutes: 30,
        overtimeMinutes: 120,
        recordedBy: adminUserId,
      },
    });
    const { generatePayroll, transitionPayrollPeriod } = await import('@/lib/payroll/periods');
    await generatePayroll(adminContext, period.id);
    const entry = await prisma.payrollEntry.findFirstOrThrow({
      where: { periodId: period.id, employeeId, status: 'CALCULATED' },
    });
    expect(entry.overtimeMinor).toBe(7102);
    expect(entry.lateMinor).toBe(3000);
    expect(entry.grossMinor).toBe(557102);
    expect(entry.deductionsMinor).toBe(3000);
    expect(entry.netMinor).toBe(554102);
    await transitionPayrollPeriod(adminContext, period.id, { action: 'SUBMIT' });
    await transitionPayrollPeriod(approverContext, period.id, { action: 'APPROVE' });
    await transitionPayrollPeriod(approverContext, period.id, { action: 'FINALIZE' });
    const payslip = await prisma.payslip.findFirstOrThrow({
      where: { periodId: period.id, employeeId },
    });
    const { getMyPayroll } = await import('@/lib/payroll/portal');
    const mine = await getMyPayroll(employeeContext);
    expect(mine.payslips.some((item) => item.id === payslip.id)).toBe(true);
    const { payslipAction } = await import('@/lib/payroll/payslips');
    const reprinted = await payslipAction(adminContext, payslip.id, {
      action: 'REPRINT',
      reason: 'Employee requested a copy',
    });
    expect(reprinted.status).toBe('REPRINTED');
    expect(reprinted.reprintCount).toBe(1);
    const cancelled = await payslipAction(adminContext, payslip.id, {
      action: 'CANCEL',
      reason: 'Superseded by an administrative correction',
    });
    expect(cancelled.status).toBe('CANCELLED');
    const events = await prisma.payslipEvent.findMany({ where: { payslipId: payslip.id } });
    expect(events.map((event) => event.action)).toEqual(
      expect.arrayContaining(['GENERATED', 'REPRINTED', 'CANCELLED']),
    );
  });

  it('generates every payroll report and protects CSV export', async () => {
    const { generatePayrollReport } = await import('@/lib/payroll/reports');
    const reports = [
      'PAYROLL_SUMMARY',
      'PAYROLL_BY_BRANCH',
      'PAYROLL_BY_DEPARTMENT',
      'PAYROLL_BY_EMPLOYEE',
      'GROSS_SALARY',
      'NET_SALARY',
      'ALLOWANCES',
      'DEDUCTIONS',
      'OVERTIME',
      'ADJUSTMENTS',
      'UNPAID_PAYROLL',
      'PAYMENT_STATUS',
      'PAYROLL_HISTORY',
      'SALARY_CHANGE_HISTORY',
    ] as const;
    for (const report of reports) {
      const result = await generatePayrollReport(adminContext, { report });
      expect(result.columns.length).toBeGreaterThan(0);
      expect(Array.isArray(result.rows)).toBe(true);
    }
    const route = await import('@/app/api/v1/admin/payroll/[...path]/route');
    const adminSession = await loginUser('payroll-admin@example.test');
    const csv = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/admin/payroll/reports?report=PAYROLL_SUMMARY&format=csv`, {
        headers: authHeaders(adminSession.session.token, adminSession.session.csrfToken),
      }),
      { params: Promise.resolve({ path: ['reports'] }) },
    );
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-type')).toContain('text/csv');
    expect(await csv.text()).toContain('periodCode');
  });

  it('suspends, resumes, and ends a salary assignment with append-only events', async () => {
    const employee = await createEmployee({
      branchId: branchAId,
      employeeNumber: 'EMP-003',
      nameEn: 'Employee Three',
    });
    const salary = await createSalary({
      employeeId: employee.id,
      basicSalary: '4000.00',
      effectiveFrom: '2025-01-01',
    });
    const { employeeSalaryAction } = await import('@/lib/payroll/salaries');
    const suspended = await employeeSalaryAction(adminContext, salary.id, {
      action: 'SUSPEND',
      reason: 'Unpaid administrative suspension',
    });
    expect(suspended.status).toBe('SUSPENDED');
    const resumed = await employeeSalaryAction(adminContext, salary.id, {
      action: 'RESUME',
      reason: 'Suspension ended',
    });
    expect(resumed.status).toBe('ACTIVE');
    const ended = await employeeSalaryAction(adminContext, salary.id, {
      action: 'END',
      reason: 'Employment ended',
      effectiveDate: new Date('2026-06-01T00:00:00.000Z'),
    });
    expect(ended.status).toBe('ENDED');
    expect(ended.effectiveTo?.toISOString().slice(0, 10)).toBe('2026-06-01');
    const eventCount = await prisma.employeeSalaryEvent.count({ where: { salaryId: salary.id } });
    expect(eventCount).toBeGreaterThanOrEqual(4);
    await expect(
      employeeSalaryAction(adminContext, salary.id, {
        action: 'RESUME',
        reason: 'Invalid resume after end',
      }),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('rejects adjustments and recalculation on a finalized period', async () => {
    const period = await prisma.payrollPeriod.findFirstOrThrow({
      where: { organizationId, periodKey: '2026-05' },
    });
    const { createPayrollAdjustment } = await import('@/lib/payroll/adjustments');
    await expect(
      createPayrollAdjustment(adminContext, {
        periodId: period.id,
        employeeId,
        adjustmentType: 'BONUS',
        amount: '50.00',
        reason: 'Late bonus after finalization',
        idempotencyKey: 'late-bonus-2026-05',
      }),
    ).rejects.toMatchObject({ status: 409 });
    const { generatePayroll } = await import('@/lib/payroll/periods');
    await expect(generatePayroll(adminContext, period.id)).rejects.toMatchObject({ status: 409 });
  });

  it('serves self-service payroll and rejects anonymous access', async () => {
    const route = await import('@/app/api/v1/payroll/me/route');
    const session = await loginUser('payroll-employee@example.test');
    const response = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/payroll/me`, {
        headers: authHeaders(session.session.token, session.session.csrfToken),
      }),
    );
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      employee: { id: string };
      payslips: Array<{ employeeId: string }>;
      currencyPrecisions: Record<string, number>;
    };
    expect(payload.employee.id).toBe(employeeId);
    expect(payload.payslips.every((payslip) => payslip.employeeId === employeeId)).toBe(true);
    expect(payload.currencyPrecisions['USD']).toBeGreaterThan(0);
    const anonymous = await route.GET(
      new Request(`${TEST_ORIGIN}/api/v1/payroll/me`, { headers: { origin: TEST_ORIGIN } }),
    );
    expect(anonymous.status).toBe(401);
  });

  it('prevents duplicate periods and duplicate adjustments', async () => {
    await expect(createPeriod('2026-02')).rejects.toMatchObject({ status: 409 });
    const adjustmentPeriod = await createPeriod('2026-04');
    const { createPayrollAdjustment } = await import('@/lib/payroll/adjustments');
    const first = await createPayrollAdjustment(adminContext, {
      periodId: adjustmentPeriod.id,
      employeeId,
      adjustmentType: 'INCENTIVE',
      amount: '100.00',
      reason: 'Idempotent incentive',
      idempotencyKey: 'incentive-2026-04',
    });
    const second = await createPayrollAdjustment(adminContext, {
      periodId: adjustmentPeriod.id,
      employeeId,
      adjustmentType: 'INCENTIVE',
      amount: '100.00',
      reason: 'Idempotent incentive',
      idempotencyKey: 'incentive-2026-04',
    });
    expect(second.idempotent).toBe(true);
    expect(second.adjustment.id).toBe(first.adjustment.id);
    const count = await prisma.payrollAdjustment.count({
      where: { organizationId, idempotencyKey: 'incentive-2026-04' },
    });
    expect(count).toBe(1);
  });
});
