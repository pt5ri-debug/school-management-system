import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess } from '../security/authorization';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import {
  DEFAULT_FEE_CATEGORIES,
  DEFAULT_PAYMENT_METHODS,
  FINANCE_DOCUMENT_TYPES,
} from './constants';
import { formatDocumentNumber } from './money';

export type FinanceClient = Prisma.TransactionClient | PrismaClient;

export interface CurrencyMetadata {
  code: string;
  precision: number;
  minorUnits: number;
}

export function financeError(
  status: number,
  code: string,
  message: string,
  details?: unknown,
): SecurityError {
  return new SecurityError(status, code, message, details);
}

export async function requireBranch(context: AuthContext, branchId: string): Promise<void> {
  await assertBranchAccess(context, branchId);
}

export async function accessibleBranchIds(context: AuthContext): Promise<string[]> {
  if (context.allBranches) {
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
      }),
    );
    return branches.map((branch) => branch.id);
  }
  return [...context.branchIds];
}

export async function getOrganization(client: FinanceClient, organizationId: string) {
  const organization = await client.organization.findUnique({ where: { id: organizationId } });
  if (!organization) throw financeError(404, 'not_found', 'Organization was not found');
  return organization;
}

export async function getCurrencyMetadata(
  client: FinanceClient,
  organizationId: string,
  code: string,
): Promise<CurrencyMetadata> {
  const organizationCurrency = await client.organizationCurrency.findUnique({
    where: { organizationId_currencyCode: { organizationId, currencyCode: code } },
    include: { currency: true },
  });
  if (!organizationCurrency || !organizationCurrency.isEnabled) {
    throw financeError(400, 'currency_not_enabled', 'The selected currency is not enabled');
  }
  return {
    code,
    precision: organizationCurrency.precisionOverride ?? organizationCurrency.currency.minorUnits,
    minorUnits: organizationCurrency.currency.minorUnits,
  };
}

export async function ensureFinanceConfiguration(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  const existing = await withSqliteRetry(() =>
    prisma.financeConfiguration.findUnique({
      where: {
        organizationId_branchId: { organizationId: context.user.organizationId, branchId },
      },
    }),
  );
  if (existing) return existing;

  const organization = await getOrganization(prisma, context.user.organizationId);
  return withSqliteRetry(() =>
    prisma.financeConfiguration.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        defaultCurrencyCode: organization.baseCurrencyCode,
        updatedBy: context.user.id,
      },
    }),
  );
}

export async function ensureFinanceCatalogDefaults(
  client: FinanceClient,
  organizationId: string,
  userId: string,
): Promise<void> {
  for (const category of DEFAULT_FEE_CATEGORIES) {
    await client.feeCategory.upsert({
      where: { organizationId_code: { organizationId, code: category.code } },
      create: {
        organizationId,
        code: category.code,
        nameEn: category.nameEn,
        nameAr: category.nameAr,
        createdBy: userId,
      },
      update: {},
    });
  }
  for (const method of DEFAULT_PAYMENT_METHODS) {
    await client.paymentMethod.upsert({
      where: { organizationId_code: { organizationId, code: method.code } },
      create: {
        organizationId,
        code: method.code,
        nameEn: method.nameEn,
        nameAr: method.nameAr,
        kind: method.kind,
        isCash: method.isCash,
        createdBy: userId,
      },
      update: {},
    });
  }
}

export async function nextDocumentNumber(
  client: FinanceClient,
  input: {
    organizationId: string;
    branchId: string;
    documentType: (typeof FINANCE_DOCUMENT_TYPES)[number];
    prefix: string;
    padding: number;
  },
): Promise<string> {
  const key = {
    organizationId: input.organizationId,
    branchId: input.branchId,
    documentType: input.documentType,
  };
  const sequence = await client.financeNumberSequence.upsert({
    where: { organizationId_branchId_documentType: key },
    create: {
      ...key,
      prefix: input.prefix,
      padding: input.padding,
    },
    update: {
      prefix: input.prefix,
      padding: input.padding,
    },
  });
  const updated = await client.financeNumberSequence.update({
    where: { organizationId_branchId_documentType: key },
    data: { nextNumber: { increment: 1 } },
  });
  return formatDocumentNumber(sequence.prefix, updated.nextNumber - 1, updated.padding);
}

export async function createExchangeRateSnapshot(
  client: FinanceClient,
  input: {
    context: AuthContext;
    branchId: string | null;
    currencyCode: string;
    effectiveDate: Date;
  },
) {
  const organization = await getOrganization(client, input.context.user.organizationId);
  if (input.currencyCode === organization.baseCurrencyCode) {
    return client.exchangeRateSnapshot.create({
      data: {
        organizationId: organization.id,
        branchId: input.branchId,
        baseCurrencyCode: organization.baseCurrencyCode,
        quoteCurrencyCode: input.currencyCode,
        rate: '1',
        effectiveDate: input.effectiveDate,
        sourceType: 'BASE',
        capturedBy: input.context.user.id,
      },
    });
  }

  const rate = await client.exchangeRate.findFirst({
    where: {
      organizationId: organization.id,
      baseCurrencyCode: organization.baseCurrencyCode,
      quoteCurrencyCode: input.currencyCode,
      effectiveFrom: { lte: input.effectiveDate },
      OR: [{ effectiveTo: null }, { effectiveTo: { gte: input.effectiveDate } }],
    },
    orderBy: { effectiveFrom: 'desc' },
  });
  if (!rate) {
    throw financeError(
      400,
      'exchange_rate_missing',
      'No effective exchange rate is configured for the transaction date',
    );
  }
  return client.exchangeRateSnapshot.create({
    data: {
      organizationId: organization.id,
      branchId: input.branchId,
      baseCurrencyCode: organization.baseCurrencyCode,
      quoteCurrencyCode: input.currencyCode,
      rate: rate.rate,
      effectiveDate: input.effectiveDate,
      sourceType: 'CONFIGURED',
      sourceReference: rate.source,
      exchangeRateId: rate.id,
      capturedBy: input.context.user.id,
    },
  });
}

export async function recordFinanceEvent(
  client: FinanceClient,
  input: {
    organizationId: string;
    branchId?: string | null;
    entityType: string;
    entityId: string;
    action: string;
    fromStatus?: string | null;
    toStatus?: string | null;
    reason?: string | null;
    actorId: string;
  },
): Promise<void> {
  await client.financeDocumentEvent.create({
    data: {
      organizationId: input.organizationId,
      branchId: input.branchId ?? null,
      entityType: input.entityType,
      entityId: input.entityId,
      action: input.action,
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      reason: input.reason ?? null,
      actorId: input.actorId,
    },
  });
  await recordAuditEvent(client, {
    organizationId: input.organizationId,
    branchId: input.branchId ?? null,
    actorType: 'user',
    actorId: input.actorId,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    details: {
      fromStatus: input.fromStatus ?? null,
      toStatus: input.toStatus ?? null,
      reason: input.reason ?? null,
    },
  });
}

export async function assertStudentInBranch(
  client: FinanceClient,
  input: { organizationId: string; branchId: string; studentId: string },
) {
  const student = await client.student.findFirst({
    where: {
      id: input.studentId,
      organizationId: input.organizationId,
      branchId: input.branchId,
    },
  });
  if (!student) throw financeError(404, 'student_not_found', 'Student was not found');
  return student;
}

export async function assertInvoiceAccess(
  client: FinanceClient,
  input: { organizationId: string; invoiceId: string; branchIds: readonly string[] },
) {
  const invoice = await client.invoice.findFirst({
    where: {
      id: input.invoiceId,
      organizationId: input.organizationId,
      branchId: { in: [...input.branchIds] },
    },
  });
  if (!invoice) throw financeError(404, 'invoice_not_found', 'Invoice was not found');
  return invoice;
}

export function dateRangeFilter(from?: string, to?: string): Prisma.DateTimeFilter | undefined {
  const filter: Prisma.DateTimeFilter = {};
  if (from) filter.gte = new Date(from);
  if (to) filter.lte = new Date(to);
  return Object.keys(filter).length > 0 ? filter : undefined;
}

export function pageParams(
  page?: number,
  pageSize?: number,
): { page: number; pageSize: number; skip: number; take: number } {
  const safePage = page ?? 1;
  const safePageSize = pageSize ?? 25;
  return {
    page: safePage,
    pageSize: safePageSize,
    skip: (safePage - 1) * safePageSize,
    take: safePageSize,
  };
}
