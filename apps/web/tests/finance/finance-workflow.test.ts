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
let branchId: string;
let academicYearId: string;
let stageId: string;
let gradeId: string;
let sectionId: string;
let studentId: string;
let adminId: string;
let context: AuthContext;
let feeItemId: string;
let paymentMethodId: string;

async function contextFor(email: string): Promise<AuthContext> {
  const session = await loginUser(email);
  const { getSessionFromRequest } = await import('@/lib/security/session');
  const auth = await getSessionFromRequest(
    new Request(`${TEST_ORIGIN}/admin`, {
      headers: authHeaders(session.session.token, session.session.csrfToken),
    }),
  );
  if (!auth) throw new Error('Session context was not created');
  return auth;
}

beforeAll(async () => {
  database = await createTestDatabase('finance-workflow');
  prisma = database.prisma;
  const organization = await createOrganization(prisma, 'finance-workflow', 'MAIN');
  organizationId = organization.organizationId;
  branchId = organization.branchId;
  await ensureSecurityPermissions(prisma);
  const allPermissions = await prisma.permission.findMany({ select: { code: true } });
  const adminRole = await createRole(
    prisma,
    organizationId,
    'administrator',
    allPermissions.map((permission) => permission.code),
  );
  const admin = await createTestUser(prisma, {
    organizationId,
    branchId,
    email: 'finance-admin@example.test',
    roleId: adminRole.id,
    allBranches: true,
  });
  adminId = admin.id;
  context = await contextFor('finance-admin@example.test');

  const year = await prisma.academicYear.create({
    data: {
      organizationId,
      name: '2026-2027',
      startsOn: new Date('2026-08-20T00:00:00.000Z'),
      endsOn: new Date('2027-06-20T00:00:00.000Z'),
      isActive: true,
    },
  });
  academicYearId = year.id;
  const stage = await prisma.educationalStage.create({
    data: { organizationId, code: 'primary', nameEn: 'Primary', nameAr: 'الابتدائي' },
  });
  stageId = stage.id;
  await prisma.branchStage.create({ data: { organizationId, branchId, stageId } });
  const grade = await prisma.grade.create({
    data: { organizationId, stageId, code: 'G1', nameEn: 'Grade 1', nameAr: 'الصف الأول' },
  });
  gradeId = grade.id;
  const section = await prisma.section.create({
    data: {
      organizationId,
      branchId,
      academicYearId,
      gradeId,
      code: 'G1-A',
      nameEn: 'Grade 1 A',
      nameAr: 'الصف الأول أ',
      capacity: 30,
    },
  });
  sectionId = section.id;
  const profile = await prisma.personProfile.create({
    data: {
      organizationId,
      branchId,
      profileType: 'STUDENT',
      referenceCode: 'STUDENT-FIN-1',
      nameEn: 'Finance Student',
      nameAr: 'طالب المالية',
    },
  });
  const student = await prisma.student.create({
    data: {
      organizationId,
      branchId,
      personProfileId: profile.id,
      studentNumber: 'FIN-001',
      dateOfBirth: new Date('2016-04-12T00:00:00.000Z'),
      gender: 'MALE',
      createdBy: adminId,
    },
  });
  studentId = student.id;
  await prisma.studentEnrollment.create({
    data: {
      organizationId,
      branchId,
      studentId,
      academicYearId,
      stageId,
      gradeId,
      sectionId,
      enrollmentDate: new Date('2026-09-01T00:00:00.000Z'),
      enrollmentType: 'NEW',
      status: 'ACTIVE',
      createdBy: adminId,
    },
  });
  const category = await prisma.feeCategory.create({
    data: {
      organizationId,
      code: 'TUITION',
      nameEn: 'Tuition',
      nameAr: 'الرسوم الدراسية',
      createdBy: adminId,
    },
  });
  const item = await prisma.feeItem.create({
    data: {
      organizationId,
      categoryId: category.id,
      code: 'TUITION-ANNUAL',
      nameEn: 'Annual tuition',
      nameAr: 'الرسوم السنوية',
      createdBy: adminId,
    },
  });
  feeItemId = item.id;
  const method = await prisma.paymentMethod.create({
    data: {
      organizationId,
      code: 'CASH',
      nameEn: 'Cash',
      nameAr: 'نقداً',
      kind: 'CASH',
      isCash: true,
      createdBy: adminId,
    },
  });
  paymentMethodId = method.id;
});

afterAll(async () => {
  await database.close();
});

describe('finance workflow', () => {
  it('creates a fee structure, issues an invoice, registers a payment, and reverses it', async () => {
    const { createFeeStructure } = await import('@/lib/finance/fee-structures');
    const { generateInvoices, issueInvoice } = await import('@/lib/finance/invoices');
    const { registerPayment, reversePayment } = await import('@/lib/finance/payments');

    const structure = await createFeeStructure(context, {
      branchId,
      academicYearId,
      stageId,
      gradeId,
      sectionId,
      studentCategory: null,
      feeItemId,
      currencyCode: 'USD',
      amountMinor: 100_000,
      firstDueDate: new Date('2026-09-01T00:00:00.000Z'),
      installmentCount: 2,
      installmentIntervalDays: 30,
      notes: null,
      isActive: true,
    });
    expect(structure.amountMinor).toBe(100_000);

    const generated = await generateInvoices(context, {
      branchId,
      academicYearId,
      studentId,
      billingPeriodKey: '2026-ANNUAL',
      autoIssue: false,
      notes: null,
    });
    expect(generated.created).toHaveLength(1);
    const invoiceId = generated.created[0]!.id;

    await issueInvoice(context, invoiceId);
    const issued = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(issued.status).toBe('ISSUED');
    expect(issued.balanceMinor).toBe(100_000);
    expect(issued.exchangeRate).toBe('1');

    const first = await registerPayment(context, {
      branchId,
      studentId,
      paymentDate: new Date('2026-09-02T00:00:00.000Z'),
      paymentMethodId,
      currencyCode: 'USD',
      amountMinor: 50_000,
      idempotencyKey: 'finance-test-payment-1',
      allocations: [{ invoiceId, amountMinor: 50_000 }],
    });
    expect(first.idempotent).toBe(false);
    const partial = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(partial.paidMinor).toBe(50_000);
    expect(partial.balanceMinor).toBe(50_000);
    expect(partial.status).toBe('PARTIALLY_PAID');

    const duplicate = await registerPayment(context, {
      branchId,
      studentId,
      paymentDate: new Date('2026-09-02T00:00:00.000Z'),
      paymentMethodId,
      currencyCode: 'USD',
      amountMinor: 50_000,
      idempotencyKey: 'finance-test-payment-1',
      allocations: [{ invoiceId, amountMinor: 50_000 }],
    });
    expect(duplicate.idempotent).toBe(true);
    expect(duplicate.payment.id).toBe(first.payment.id);

    await reversePayment(context, first.payment.id, 'Automated test reversal');
    const reversed = await prisma.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
    expect(reversed.paidMinor).toBe(0);
    expect(reversed.balanceMinor).toBe(100_000);
    expect(reversed.status).toBe('ISSUED');
    const payment = await prisma.payment.findUniqueOrThrow({ where: { id: first.payment.id } });
    expect(payment.status).toBe('REVERSED');
  });

  it('does not physically delete financial records', async () => {
    const invoice = await prisma.invoice.findFirstOrThrow({
      where: { organizationId, studentId },
    });
    await expect(prisma.invoice.delete({ where: { id: invoice.id } })).rejects.toThrow();
  });

  it('prevents a second invoice for the same student, year, and billing period', async () => {
    const { generateInvoices } = await import('@/lib/finance/invoices');
    const generated = await generateInvoices(context, {
      branchId,
      academicYearId,
      studentId,
      billingPeriodKey: '2026-ANNUAL',
      autoIssue: false,
      notes: null,
    });
    expect(generated.created).toHaveLength(0);
    expect(generated.skipped[0]?.reason).toBe('duplicate_invoice');
  });
});
