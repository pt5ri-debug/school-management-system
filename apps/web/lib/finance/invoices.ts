import 'server-only';
import type { Prisma } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import { notifyStudentWorkflow } from '../communications/workflow';
import {
  convertToBaseMinor,
  percentageOfMinor,
  splitEvenly,
  type FinanceRoundingMode,
} from './money';
import type { InvoiceGenerateInput } from './schemas';
import {
  accessibleBranchIds,
  assertInvoiceAccess,
  createExchangeRateSnapshot,
  ensureFinanceConfiguration,
  financeError,
  getCurrencyMetadata,
  getOrganization,
  nextDocumentNumber,
  recordFinanceEvent,
  requireBranch,
} from './shared';

interface GeneratedLine {
  feeItemId: string;
  feeStructureId: string;
  descriptionEn: string;
  descriptionAr: string;
  amountMinor: number;
  discountMinor: number;
  netAmountMinor: number;
  dueDates: Date[];
}

function assertView(context: AuthContext): void {
  if (
    !hasPermission(context, 'finance.invoice.view') &&
    !hasPermission(context, 'finance.dashboard.view')
  ) {
    throw financeError(403, 'forbidden', 'You cannot view invoices');
  }
}

function assertGenerate(context: AuthContext): void {
  if (!hasPermission(context, 'finance.invoice.generate')) {
    throw financeError(403, 'forbidden', 'You cannot generate invoices');
  }
}

function discountForLine(
  discounts: Array<{
    feeItemId: string | null;
    type: string;
    amountMinor: number | null;
    basisPoints: number | null;
  }>,
  feeItemId: string,
  amountMinor: number,
): number {
  let remaining = amountMinor;
  let totalDiscount = 0;
  for (const discount of discounts) {
    if (discount.feeItemId && discount.feeItemId !== feeItemId) continue;
    const requested =
      discount.type === 'FIXED'
        ? (discount.amountMinor ?? 0)
        : percentageOfMinor(amountMinor, discount.basisPoints ?? 0);
    const applied = Math.min(remaining, Math.max(0, requested));
    totalDiscount += applied;
    remaining -= applied;
    if (remaining <= 0) break;
  }
  return totalDiscount;
}

function combineInstallments(
  lineNetAmount: number,
  structureInstallments: Array<{ dueDate: Date }>,
  fallbackDueDate: Date,
): Array<{ dueDate: Date; amountMinor: number }> {
  const count = Math.max(1, structureInstallments.length);
  const amounts = splitEvenly(lineNetAmount, count);
  const combined = new Map<number, { dueDate: Date; amountMinor: number }>();
  for (let index = 0; index < count; index += 1) {
    const dueDate = structureInstallments[index]?.dueDate ?? fallbackDueDate;
    const key = dueDate.getTime();
    const current = combined.get(key);
    if (current) {
      current.amountMinor += amounts[index] ?? 0;
    } else {
      combined.set(key, { dueDate, amountMinor: amounts[index] ?? 0 });
    }
  }
  return [...combined.values()].sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime());
}

export async function generateInvoices(context: AuthContext, input: InvoiceGenerateInput) {
  assertGenerate(context);
  await requireBranch(context, input.branchId);
  const organization = await getOrganization(prisma, context.user.organizationId);
  const [year, configuration, academicConfig] = await Promise.all([
    withSqliteRetry(() =>
      prisma.academicYear.findFirst({
        where: { id: input.academicYearId, organizationId: context.user.organizationId },
      }),
    ),
    ensureFinanceConfiguration(context, input.branchId),
    withSqliteRetry(() =>
      prisma.academicYearFinanceConfiguration.findUnique({
        where: {
          organizationId_branchId_academicYearId: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
          },
        },
      }),
    ),
  ]);
  if (!year) throw financeError(404, 'academic_year_not_found', 'Academic year was not found');

  const structures = await withSqliteRetry(() =>
    prisma.feeStructure.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        academicYearId: input.academicYearId,
        isActive: true,
      },
      include: {
        feeItem: true,
        installments: { orderBy: { sequence: 'asc' } },
      },
    }),
  );
  if (structures.length === 0) {
    throw financeError(400, 'no_fee_structures', 'No active fee structures are configured');
  }

  const enrollments = await withSqliteRetry(() =>
    prisma.studentEnrollment.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        academicYearId: input.academicYearId,
        status: 'ACTIVE',
        ...(input.studentId ? { studentId: input.studentId } : {}),
        ...(input.sectionId ? { sectionId: input.sectionId } : {}),
        ...(input.gradeId ? { gradeId: input.gradeId } : {}),
      },
      include: {
        student: { include: { personProfile: true, financeProfile: true } },
      },
      orderBy: { studentId: 'asc' },
    }),
  );
  if (enrollments.length === 0) {
    throw financeError(400, 'no_eligible_students', 'No active enrollments match the request');
  }

  const studentIds = [...new Set(enrollments.map((enrollment) => enrollment.studentId))];
  const now = new Date();
  const [assignments, discounts] = await Promise.all([
    withSqliteRetry(() =>
      prisma.studentFeeAssignment.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: { in: studentIds },
          status: 'APPROVED',
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.studentDiscount.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: { in: studentIds },
          status: 'APPROVED',
          invoiceId: null,
          effectiveFrom: { lte: now },
          OR: [{ effectiveTo: null }, { effectiveTo: { gte: now } }],
        },
      }),
    ),
  ]);
  const assignmentMap = new Map(
    assignments.map((assignment) => [
      `${assignment.studentId}:${assignment.feeStructureId}`,
      assignment,
    ]),
  );
  const discountMap = new Map<string, typeof discounts>();
  for (const discount of discounts) {
    const list = discountMap.get(discount.studentId) ?? [];
    list.push(discount);
    discountMap.set(discount.studentId, list);
  }

  const created: Array<{ id: string; invoiceNumber: string; studentId: string }> = [];
  const skipped: Array<{ studentId: string; reason: string }> = [];

  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const currencyMeta = await getCurrencyMetadata(
        tx,
        context.user.organizationId,
        configuration.defaultCurrencyCode,
      );
      const baseMeta = await getCurrencyMetadata(
        tx,
        context.user.organizationId,
        organization.baseCurrencyCode,
      );
      for (const enrollment of enrollments) {
        const student = enrollment.student;
        const studentCategory = student.financeProfile?.category?.trim().toLowerCase() ?? null;
        const applicable = structures.filter((structure) => {
          if (structure.stageId && structure.stageId !== enrollment.stageId) return false;
          if (structure.gradeId && structure.gradeId !== enrollment.gradeId) return false;
          if (structure.sectionId && structure.sectionId !== enrollment.sectionId) return false;
          if (
            structure.studentCategory &&
            structure.studentCategory.trim().toLowerCase() !== studentCategory
          ) {
            return false;
          }
          return true;
        });
        if (applicable.length === 0) {
          skipped.push({ studentId: student.id, reason: 'no_applicable_fee_structure' });
          continue;
        }

        const existing = await tx.invoice.findUnique({
          where: {
            organizationId_studentId_academicYearId_billingPeriodKey: {
              organizationId: context.user.organizationId,
              studentId: student.id,
              academicYearId: input.academicYearId,
              billingPeriodKey: input.billingPeriodKey,
            },
          },
        });
        if (existing) {
          skipped.push({ studentId: student.id, reason: 'duplicate_invoice' });
          continue;
        }

        const lines: GeneratedLine[] = [];
        for (const structure of applicable) {
          const assignment = assignmentMap.get(`${student.id}:${structure.id}`);
          const amountMinor = assignment?.customAmountMinor ?? structure.amountMinor;
          const studentDiscounts = discountMap.get(student.id) ?? [];
          const discountMinor = discountForLine(studentDiscounts, structure.feeItemId, amountMinor);
          lines.push({
            feeItemId: structure.feeItemId,
            feeStructureId: structure.id,
            descriptionEn: structure.feeItem.nameEn,
            descriptionAr: structure.feeItem.nameAr,
            amountMinor,
            discountMinor,
            netAmountMinor: amountMinor - discountMinor,
            dueDates: structure.installments.map((installment) => installment.dueDate),
          });
        }

        const subtotalMinor = lines.reduce((sum, line) => sum + line.amountMinor, 0);
        const discountMinor = lines.reduce((sum, line) => sum + line.discountMinor, 0);
        const totalMinor = subtotalMinor - discountMinor;
        if (totalMinor <= 0) {
          skipped.push({ studentId: student.id, reason: 'zero_total' });
          continue;
        }

        const dueDates = lines.flatMap((line) => line.dueDates);
        const dueDate =
          dueDates.length > 0
            ? new Date(Math.min(...dueDates.map((date) => date.getTime())))
            : new Date();
        const effectiveDate = new Date();
        const snapshot = await createExchangeRateSnapshot(tx, {
          context,
          branchId: input.branchId,
          currencyCode: currencyMeta.code,
          effectiveDate,
        });
        const rate = snapshot.rate;
        const baseSubtotalMinor = convertToBaseMinor({
          amountMinor: subtotalMinor,
          rate,
          transactionPrecision: currencyMeta.precision,
          basePrecision: baseMeta.precision,
          roundingMode: organization.roundingMode as FinanceRoundingMode,
        });
        const baseDiscountMinor = convertToBaseMinor({
          amountMinor: discountMinor,
          rate,
          transactionPrecision: currencyMeta.precision,
          basePrecision: baseMeta.precision,
          roundingMode: organization.roundingMode as FinanceRoundingMode,
        });
        const baseTotalMinor = baseSubtotalMinor - baseDiscountMinor;
        const invoiceNumber = await nextDocumentNumber(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          documentType: 'INVOICE',
          prefix: configuration.invoicePrefix,
          padding: configuration.documentPadding,
        });
        const invoice = await tx.invoice.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            studentId: student.id,
            academicYearId: input.academicYearId,
            invoiceNumber,
            billingPeriodKey: input.billingPeriodKey,
            issueDate: input.autoIssue ? effectiveDate : null,
            dueDate,
            currencyCode: currencyMeta.code,
            exchangeRateSnapshotId: snapshot.id,
            exchangeRate: rate,
            baseCurrencyCode: organization.baseCurrencyCode,
            baseSubtotalMinor,
            baseDiscountMinor,
            baseTotalMinor,
            subtotalMinor,
            discountMinor,
            totalMinor,
            paidMinor: 0,
            adjustmentMinor: 0,
            baseAdjustmentMinor: 0,
            balanceMinor: totalMinor,
            status: input.autoIssue ? 'ISSUED' : 'DRAFT',
            source: input.studentId ? 'INDIVIDUAL' : 'BATCH',
            notes: input.notes ?? null,
            issuedBy: input.autoIssue ? context.user.id : null,
            issuedAt: input.autoIssue ? effectiveDate : null,
            createdBy: context.user.id,
          },
        });

        await tx.invoiceLine.createMany({
          data: lines.map((line) => ({
            organizationId: context.user.organizationId,
            invoiceId: invoice.id,
            lineKey: line.feeStructureId,
            feeItemId: line.feeItemId,
            feeStructureId: line.feeStructureId,
            descriptionEn: line.descriptionEn,
            descriptionAr: line.descriptionAr,
            amountMinor: line.amountMinor,
            discountMinor: line.discountMinor,
            netAmountMinor: line.netAmountMinor,
          })),
        });

        const installmentMap = new Map<number, { dueDate: Date; amountMinor: number }>();
        for (const line of lines) {
          const structure = applicable.find((item) => item.id === line.feeStructureId);
          const schedule = combineInstallments(
            line.netAmountMinor,
            structure?.installments.map((installment) => ({ dueDate: installment.dueDate })) ?? [],
            dueDate,
          );
          for (const installment of schedule) {
            const key = installment.dueDate.getTime();
            const current = installmentMap.get(key);
            if (current) {
              current.amountMinor += installment.amountMinor;
            } else {
              installmentMap.set(key, installment);
            }
          }
        }
        const invoiceInstallments = [...installmentMap.values()].sort(
          (a, b) => a.dueDate.getTime() - b.dueDate.getTime(),
        );
        await tx.invoiceInstallment.createMany({
          data: invoiceInstallments.map((installment, index) => ({
            organizationId: context.user.organizationId,
            invoiceId: invoice.id,
            sequence: index + 1,
            dueDate: installment.dueDate,
            amountMinor: installment.amountMinor,
          })),
        });

        await recordFinanceEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          entityType: 'Invoice',
          entityId: invoice.id,
          action: SECURITY_AUDIT_ACTIONS.financeInvoiceGenerated,
          toStatus: invoice.status,
          actorId: context.user.id,
        });
        created.push({ id: invoice.id, invoiceNumber, studentId: student.id });
      }
    }),
  );

  return { created, skipped, academicConfig };
}

export async function issueInvoice(context: AuthContext, invoiceId: string) {
  if (!hasPermission(context, 'finance.invoice.issue')) {
    throw financeError(403, 'forbidden', 'You cannot issue invoices');
  }
  const branchIds = await accessibleBranchIds(context);
  const invoice = await assertInvoiceAccess(prisma, {
    organizationId: context.user.organizationId,
    invoiceId,
    branchIds,
  });
  if (invoice.status !== 'DRAFT') {
    throw financeError(409, 'invalid_state', 'Only draft invoices can be issued');
  }
  const organization = await getOrganization(prisma, context.user.organizationId);
  const [currencyMeta, baseMeta] = await Promise.all([
    getCurrencyMetadata(prisma, context.user.organizationId, invoice.currencyCode),
    getCurrencyMetadata(prisma, context.user.organizationId, organization.baseCurrencyCode),
  ]);
  const issueDate = new Date();
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const snapshot = await createExchangeRateSnapshot(tx, {
        context,
        branchId: invoice.branchId,
        currencyCode: invoice.currencyCode,
        effectiveDate: issueDate,
      });
      const baseSubtotalMinor = convertToBaseMinor({
        amountMinor: invoice.subtotalMinor,
        rate: snapshot.rate,
        transactionPrecision: currencyMeta.precision,
        basePrecision: baseMeta.precision,
        roundingMode: organization.roundingMode as FinanceRoundingMode,
      });
      const baseDiscountMinor = convertToBaseMinor({
        amountMinor: invoice.discountMinor,
        rate: snapshot.rate,
        transactionPrecision: currencyMeta.precision,
        basePrecision: baseMeta.precision,
        roundingMode: organization.roundingMode as FinanceRoundingMode,
      });
      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: 'ISSUED',
          issueDate,
          issuedBy: context.user.id,
          issuedAt: issueDate,
          exchangeRateSnapshotId: snapshot.id,
          exchangeRate: snapshot.rate,
          baseSubtotalMinor,
          baseDiscountMinor,
          baseTotalMinor: baseSubtotalMinor - baseDiscountMinor,
          version: { increment: 1 },
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: invoice.branchId,
        entityType: 'Invoice',
        entityId: invoice.id,
        action: SECURITY_AUDIT_ACTIONS.financeInvoiceIssued,
        fromStatus: invoice.status,
        toStatus: 'ISSUED',
        actorId: context.user.id,
      });
      await notifyStudentWorkflow(tx, {
        organizationId: context.user.organizationId,
        branchId: invoice.branchId,
        studentId: invoice.studentId,
        category: 'FINANCE',
        priority: 'NORMAL',
        titleEn: 'Invoice issued',
        titleAr: 'تم إصدار فاتورة',
        bodyEn: `Invoice ${invoice.invoiceNumber} is available in the finance portal.`,
        bodyAr: `الفاتورة ${invoice.invoiceNumber} متاحة في بوابة المالية.`,
        entityType: 'Invoice',
        entityId: invoice.id,
        actionUrl: '/portal/finance',
        dedupeKeyPrefix: `finance-invoice-issued:${invoice.id}`,
      });
      return updated;
    }),
  );
}

export async function cancelInvoice(context: AuthContext, invoiceId: string, reason: string) {
  if (!hasPermission(context, 'finance.invoice.cancel')) {
    throw financeError(403, 'forbidden', 'You cannot cancel invoices');
  }
  const branchIds = await accessibleBranchIds(context);
  const invoice = await assertInvoiceAccess(prisma, {
    organizationId: context.user.organizationId,
    invoiceId,
    branchIds,
  });
  if (invoice.status === 'CANCELLED') {
    throw financeError(409, 'already_cancelled', 'The invoice is already cancelled');
  }
  if (invoice.paidMinor > 0) {
    throw financeError(409, 'invoice_has_payments', 'Invoices with payments cannot be cancelled');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.invoice.update({
        where: { id: invoice.id },
        data: {
          status: 'CANCELLED',
          cancelReason: reason,
          cancelledBy: context.user.id,
          cancelledAt: new Date(),
          version: { increment: 1 },
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: invoice.branchId,
        entityType: 'Invoice',
        entityId: invoice.id,
        action: SECURITY_AUDIT_ACTIONS.financeInvoiceCancelled,
        fromStatus: invoice.status,
        toStatus: 'CANCELLED',
        reason,
        actorId: context.user.id,
      });
      return updated;
    }),
  );
}

export async function listInvoices(
  context: AuthContext,
  filters: {
    branchId?: string;
    academicYearId?: string;
    studentId?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    pageSize?: number;
  } = {},
) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const page = filters.page ?? 1;
  const pageSize = filters.pageSize ?? 25;
  const where: Prisma.InvoiceWhereInput = {
    organizationId: context.user.organizationId,
    branchId: { in: filters.branchId ? [filters.branchId] : branchIds },
    ...(filters.academicYearId ? { academicYearId: filters.academicYearId } : {}),
    ...(filters.studentId ? { studentId: filters.studentId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.from || filters.to
      ? {
          issueDate: {
            ...(filters.from ? { gte: new Date(filters.from) } : {}),
            ...(filters.to ? { lte: new Date(filters.to) } : {}),
          },
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.invoice.findMany({
        where,
        include: {
          student: { include: { personProfile: true } },
          branch: true,
          academicYear: true,
          lines: true,
        },
        orderBy: [{ issueDate: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ),
    withSqliteRetry(() => prisma.invoice.count({ where })),
  ]);
  return {
    items: items.map((invoice) => ({
      id: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      branchId: invoice.branchId,
      branchNameEn: invoice.branch.nameEn,
      branchNameAr: invoice.branch.nameAr,
      studentId: invoice.studentId,
      studentNameEn: invoice.student.personProfile.nameEn,
      studentNameAr: invoice.student.personProfile.nameAr,
      academicYearName: invoice.academicYear.name,
      billingPeriodKey: invoice.billingPeriodKey,
      issueDate: invoice.issueDate,
      dueDate: invoice.dueDate,
      currencyCode: invoice.currencyCode,
      subtotalMinor: invoice.subtotalMinor,
      discountMinor: invoice.discountMinor,
      totalMinor: invoice.totalMinor,
      paidMinor: invoice.paidMinor,
      adjustmentMinor: invoice.adjustmentMinor,
      balanceMinor: invoice.balanceMinor,
      status: invoice.status,
      lineCount: invoice.lines.length,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

export async function getInvoice(context: AuthContext, invoiceId: string) {
  assertView(context);
  const branchIds = await accessibleBranchIds(context);
  const invoice = await withSqliteRetry(() =>
    prisma.invoice.findFirst({
      where: {
        id: invoiceId,
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      include: {
        student: { include: { personProfile: true } },
        branch: true,
        academicYear: true,
        lines: { include: { feeItem: true } },
        installments: { orderBy: { sequence: 'asc' } },
        allocations: {
          include: { payment: { include: { paymentMethod: true } } },
          orderBy: { createdAt: 'asc' },
        },
        adjustments: { orderBy: { createdAt: 'asc' } },
      },
    }),
  );
  if (!invoice) throw financeError(404, 'invoice_not_found', 'Invoice was not found');
  return invoice;
}

export async function recalculateInvoice(tx: Prisma.TransactionClient, invoiceId: string) {
  const invoice = await tx.invoice.findUniqueOrThrow({ where: { id: invoiceId } });
  const allocations = await tx.paymentAllocation.findMany({
    where: { invoiceId, payment: { status: 'CONFIRMED' } },
  });
  const paidMinor = allocations.reduce((sum, allocation) => sum + allocation.amountMinor, 0);
  const adjustments = await tx.invoiceAdjustment.findMany({
    where: { invoiceId, status: 'APPLIED' },
  });
  const adjustmentMinor = adjustments.reduce(
    (sum, adjustment) =>
      sum +
      (adjustment.type === 'DEBIT_NOTE' || adjustment.type === 'REFUND'
        ? -adjustment.amountMinor
        : adjustment.amountMinor),
    0,
  );
  const balanceMinor = invoice.totalMinor - adjustmentMinor - paidMinor;
  const status =
    invoice.status === 'CANCELLED'
      ? 'CANCELLED'
      : balanceMinor <= 0
        ? 'PAID'
        : paidMinor > 0 || adjustmentMinor > 0
          ? 'PARTIALLY_PAID'
          : 'ISSUED';
  const updated = await tx.invoice.update({
    where: { id: invoice.id },
    data: {
      paidMinor,
      adjustmentMinor,
      balanceMinor,
      status,
      version: { increment: 1 },
    },
  });

  const installments = await tx.invoiceInstallment.findMany({
    where: { invoiceId },
    orderBy: { sequence: 'asc' },
  });
  let remaining = paidMinor;
  for (const installment of installments) {
    const paid = Math.min(installment.amountMinor, Math.max(0, remaining));
    remaining -= paid;
    await tx.invoiceInstallment.update({
      where: { id: installment.id },
      data: { paidMinor: paid },
    });
  }
  return updated;
}

/**
 * Creates one issued invoice for an approved library charge. The library module calls this
 * service instead of writing invoice rows directly. The charge id is the idempotency key.
 */
export async function createLibraryChargeInvoice(
  context: AuthContext,
  input: {
    chargeId: string;
    branchId: string;
    studentId: string;
    amountMinor: number;
    currencyCode: string;
    descriptionEn: string;
    descriptionAr: string;
    dueDate?: Date;
  },
) {
  await requireBranch(context, input.branchId);
  const organization = await getOrganization(prisma, context.user.organizationId);
  const configuration = await ensureFinanceConfiguration(context, input.branchId);
  const academicYear = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { organizationId: context.user.organizationId, isActive: true },
      orderBy: { startsOn: 'desc' },
    }),
  );
  if (!academicYear) {
    throw financeError(400, 'academic_year_missing', 'An active academic year is required');
  }
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: {
        id: input.studentId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
      },
    }),
  );
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');

  const currencyMeta = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    input.currencyCode,
  );
  const baseMeta = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    organization.baseCurrencyCode,
  );
  const now = new Date();
  const dueDate = input.dueDate ?? new Date(now.getTime() + 30 * 86_400_000);
  const billingPeriodKey = `LIBRARY:${input.chargeId}`;

  const existing = await withSqliteRetry(() =>
    prisma.invoice.findUnique({
      where: {
        organizationId_studentId_academicYearId_billingPeriodKey: {
          organizationId: context.user.organizationId,
          studentId: input.studentId,
          academicYearId: academicYear.id,
          billingPeriodKey,
        },
      },
    }),
  );
  if (existing) return existing;

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const snapshot = await createExchangeRateSnapshot(tx, {
        context,
        branchId: input.branchId,
        currencyCode: input.currencyCode,
        effectiveDate: now,
      });
      const rate = snapshot.rate;
      const baseAmount = convertToBaseMinor({
        amountMinor: input.amountMinor,
        rate,
        transactionPrecision: currencyMeta.precision,
        basePrecision: baseMeta.precision,
        roundingMode: organization.roundingMode as FinanceRoundingMode,
      });
      const category = await tx.feeCategory.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: 'LIBRARY',
          },
        },
        create: {
          organizationId: context.user.organizationId,
          code: 'LIBRARY',
          nameEn: 'Library charges',
          nameAr: 'رسوم المكتبة',
          description: 'Charges generated by the library module.',
          createdBy: context.user.id,
        },
        update: {},
      });
      const feeItem = await tx.feeItem.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: 'LIBRARY_CHARGE',
          },
        },
        create: {
          organizationId: context.user.organizationId,
          categoryId: category.id,
          code: 'LIBRARY_CHARGE',
          nameEn: 'Library charge',
          nameAr: 'رسم مكتبة',
          description: 'Approved library incident or overdue charge.',
          createdBy: context.user.id,
        },
        update: { categoryId: category.id },
      });
      const invoiceNumber = await nextDocumentNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        documentType: 'INVOICE',
        prefix: configuration.invoicePrefix,
        padding: configuration.documentPadding,
      });
      const invoice = await tx.invoice.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          academicYearId: academicYear.id,
          invoiceNumber,
          billingPeriodKey,
          issueDate: now,
          dueDate,
          currencyCode: input.currencyCode,
          exchangeRateSnapshotId: snapshot.id,
          exchangeRate: rate,
          baseCurrencyCode: organization.baseCurrencyCode,
          baseSubtotalMinor: baseAmount,
          baseDiscountMinor: 0,
          baseTotalMinor: baseAmount,
          subtotalMinor: input.amountMinor,
          discountMinor: 0,
          totalMinor: input.amountMinor,
          paidMinor: 0,
          adjustmentMinor: 0,
          baseAdjustmentMinor: 0,
          balanceMinor: input.amountMinor,
          status: 'ISSUED',
          source: 'LIBRARY',
          notes: `Library charge ${input.chargeId}`,
          issuedBy: context.user.id,
          issuedAt: now,
          createdBy: context.user.id,
        },
      });
      await tx.invoiceLine.create({
        data: {
          organizationId: context.user.organizationId,
          invoiceId: invoice.id,
          lineKey: `LIBRARY:${input.chargeId}`,
          feeItemId: feeItem.id,
          descriptionEn: input.descriptionEn,
          descriptionAr: input.descriptionAr,
          quantity: 1,
          amountMinor: input.amountMinor,
          discountMinor: 0,
          netAmountMinor: input.amountMinor,
        },
      });
      await tx.invoiceInstallment.create({
        data: {
          organizationId: context.user.organizationId,
          invoiceId: invoice.id,
          sequence: 1,
          dueDate,
          amountMinor: input.amountMinor,
          paidMinor: 0,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'invoice',
        entityId: invoice.id,
        action: 'finance.invoice.library_charge_issued',
        toStatus: 'ISSUED',
        reason: `Library charge ${input.chargeId}`,
        actorId: context.user.id,
      });
      return invoice;
    }),
  );
}

export async function createTransportationChargeInvoice(
  context: AuthContext,
  input: {
    chargeId: string;
    branchId: string;
    academicYearId: string;
    studentId: string;
    amountMinor: number;
    currencyCode: string;
    descriptionEn: string;
    descriptionAr: string;
    dueDate?: Date;
  },
) {
  await requireBranch(context, input.branchId);
  const organization = await getOrganization(prisma, context.user.organizationId);
  const configuration = await ensureFinanceConfiguration(context, input.branchId);
  const academicYear = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: {
        id: input.academicYearId,
        organizationId: context.user.organizationId,
      },
    }),
  );
  if (!academicYear) {
    throw financeError(
      400,
      'academic_year_missing',
      'The transportation academic year was not found',
    );
  }
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: {
        id: input.studentId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
      },
    }),
  );
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');

  const currencyMeta = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    input.currencyCode,
  );
  const baseMeta = await getCurrencyMetadata(
    prisma,
    context.user.organizationId,
    organization.baseCurrencyCode,
  );
  const now = new Date();
  const dueDate = input.dueDate ?? new Date(now.getTime() + 30 * 86_400_000);
  const billingPeriodKey = `TRANSPORT:${input.chargeId}`;

  const existing = await withSqliteRetry(() =>
    prisma.invoice.findUnique({
      where: {
        organizationId_studentId_academicYearId_billingPeriodKey: {
          organizationId: context.user.organizationId,
          studentId: input.studentId,
          academicYearId: academicYear.id,
          billingPeriodKey,
        },
      },
    }),
  );
  if (existing) return existing;

  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const snapshot = await createExchangeRateSnapshot(tx, {
        context,
        branchId: input.branchId,
        currencyCode: input.currencyCode,
        effectiveDate: now,
      });
      const rate = snapshot.rate;
      const baseAmount = convertToBaseMinor({
        amountMinor: input.amountMinor,
        rate,
        transactionPrecision: currencyMeta.precision,
        basePrecision: baseMeta.precision,
        roundingMode: organization.roundingMode as FinanceRoundingMode,
      });
      const category = await tx.feeCategory.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: 'TRANSPORTATION',
          },
        },
        create: {
          organizationId: context.user.organizationId,
          code: 'TRANSPORTATION',
          nameEn: 'Transportation fees',
          nameAr: 'رسوم النقل',
          description: 'Charges generated by the transportation module.',
          createdBy: context.user.id,
        },
        update: {},
      });
      const feeItem = await tx.feeItem.upsert({
        where: {
          organizationId_code: {
            organizationId: context.user.organizationId,
            code: 'TRANSPORTATION_CHARGE',
          },
        },
        create: {
          organizationId: context.user.organizationId,
          categoryId: category.id,
          code: 'TRANSPORTATION_CHARGE',
          nameEn: 'Transportation charge',
          nameAr: 'رسم نقل',
          description: 'Approved student transportation subscription charge.',
          createdBy: context.user.id,
        },
        update: { categoryId: category.id },
      });
      const invoiceNumber = await nextDocumentNumber(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        documentType: 'INVOICE',
        prefix: configuration.invoicePrefix,
        padding: configuration.documentPadding,
      });
      const invoice = await tx.invoice.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          studentId: input.studentId,
          academicYearId: academicYear.id,
          invoiceNumber,
          billingPeriodKey,
          issueDate: now,
          dueDate,
          currencyCode: input.currencyCode,
          exchangeRateSnapshotId: snapshot.id,
          exchangeRate: rate,
          baseCurrencyCode: organization.baseCurrencyCode,
          baseSubtotalMinor: baseAmount,
          baseDiscountMinor: 0,
          baseTotalMinor: baseAmount,
          subtotalMinor: input.amountMinor,
          discountMinor: 0,
          totalMinor: input.amountMinor,
          paidMinor: 0,
          adjustmentMinor: 0,
          baseAdjustmentMinor: 0,
          balanceMinor: input.amountMinor,
          status: 'ISSUED',
          source: 'TRANSPORTATION',
          notes: `Transportation charge ${input.chargeId}`,
          issuedBy: context.user.id,
          issuedAt: now,
          createdBy: context.user.id,
        },
      });
      await tx.invoiceLine.create({
        data: {
          organizationId: context.user.organizationId,
          invoiceId: invoice.id,
          lineKey: `TRANSPORT:${input.chargeId}`,
          feeItemId: feeItem.id,
          descriptionEn: input.descriptionEn,
          descriptionAr: input.descriptionAr,
          quantity: 1,
          amountMinor: input.amountMinor,
          discountMinor: 0,
          netAmountMinor: input.amountMinor,
        },
      });
      await tx.invoiceInstallment.create({
        data: {
          organizationId: context.user.organizationId,
          invoiceId: invoice.id,
          sequence: 1,
          dueDate,
          amountMinor: input.amountMinor,
          paidMinor: 0,
        },
      });
      await recordFinanceEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        entityType: 'invoice',
        entityId: invoice.id,
        action: 'finance.invoice.transportation_charge_issued',
        toStatus: 'ISSUED',
        reason: `Transportation charge ${input.chargeId}`,
        actorId: context.user.id,
      });
      return invoice;
    }),
  );
}
