import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { createLibraryChargeInvoice } from '../finance/invoices';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_AUDIT_ACTIONS, LIBRARY_PERMISSIONS } from './constants';
import type { ChargeInput, IncidentInput } from './schemas';
import {
  accessibleBranchIds,
  libraryError,
  pageParams,
  recordLibraryAudit,
  requireBranch,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.incidentsView)) {
    throw libraryError(403, 'forbidden', 'You cannot view library incidents');
  }
}

function assertManage(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.incidentsManage)) {
    throw libraryError(403, 'forbidden', 'You cannot manage library incidents');
  }
}

function assertApprove(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.chargesApprove)) {
    throw libraryError(403, 'forbidden', 'You cannot approve library charges');
  }
}

async function baseCurrency(organizationId: string) {
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({ where: { id: organizationId } }),
  );
  return organization.baseCurrencyCode;
}

export async function listIncidents(
  context: AuthContext,
  query: {
    branchId?: string;
    libraryId?: string;
    status?: string;
    type?: string;
    borrowerId?: string;
    page?: number;
    pageSize?: number;
  },
) {
  assertView(context);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.libraryId ? { libraryId: query.libraryId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
    ...(query.borrowerId ? { borrowerId: query.borrowerId } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.libraryIncident.findMany({
        where,
        include: {
          library: true,
          copy: { include: { title: true } },
          loan: true,
          borrower: { include: { student: { include: { personProfile: true } } } },
          charges: { orderBy: { createdAt: 'desc' } },
        },
        orderBy: [{ reportedAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.libraryIncident.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function getIncident(context: AuthContext, incidentId: string) {
  assertView(context);
  const incident = await withSqliteRetry(() =>
    prisma.libraryIncident.findFirst({
      where: { id: incidentId, organizationId: context.user.organizationId },
      include: {
        library: true,
        branch: true,
        copy: { include: { title: true } },
        loan: true,
        borrower: { include: { student: { include: { personProfile: true } } } },
        charges: { orderBy: { createdAt: 'desc' } },
      },
    }),
  );
  if (!incident) throw libraryError(404, 'incident_not_found', 'Library incident was not found');
  await requireBranch(context, incident.branchId);
  return incident;
}

export async function reportIncident(context: AuthContext, input: IncidentInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const library = await withSqliteRetry(() =>
    prisma.library.findFirst({
      where: {
        id: input.libraryId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
      },
    }),
  );
  if (!library) throw libraryError(404, 'library_not_found', 'Library was not found');
  const copy = await withSqliteRetry(() =>
    prisma.bookCopy.findFirst({
      where: {
        id: input.copyId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        libraryId: input.libraryId,
      },
      include: { title: true },
    }),
  );
  if (!copy) throw libraryError(404, 'copy_not_found', 'Book copy was not found');
  const activeLoan = await withSqliteRetry(() =>
    prisma.libraryLoan.findFirst({
      where: {
        organizationId: context.user.organizationId,
        copyId: input.copyId,
        status: 'ACTIVE',
      },
      orderBy: { createdAt: 'desc' },
    }),
  );
  if (input.loanId && activeLoan && input.loanId !== activeLoan.id) {
    throw libraryError(400, 'loan_mismatch', 'The loan does not belong to this copy');
  }
  const borrowerId = input.borrowerId ?? activeLoan?.borrowerId ?? null;
  if (borrowerId) {
    const borrower = await withSqliteRetry(() =>
      prisma.libraryBorrower.findFirst({
        where: {
          id: borrowerId,
          organizationId: context.user.organizationId,
          libraryId: input.libraryId,
        },
      }),
    );
    if (!borrower) throw libraryError(404, 'borrower_not_found', 'Library borrower was not found');
  }
  const now = new Date();
  const currencyCode =
    input.currencyCode ??
    library.chargeCurrencyCode ??
    (await baseCurrency(context.user.organizationId));

  const result = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const incident = await tx.libraryIncident.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          copyId: input.copyId,
          loanId: activeLoan?.id ?? input.loanId ?? null,
          borrowerId,
          type: input.type,
          status: 'OPEN',
          reportedAt: now,
          reportedBy: context.user.id,
          description: input.description,
          createdBy: context.user.id,
        },
      });

      if (input.type === 'LOST' || input.type === 'DAMAGED') {
        const toStatus = input.type === 'LOST' ? 'LOST' : 'DAMAGED';
        await tx.bookCopy.update({
          where: { id: copy.id },
          data: { status: toStatus, version: { increment: 1 }, updatedBy: context.user.id },
        });
        await tx.bookCopyStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            libraryId: input.libraryId,
            copyId: copy.id,
            fromStatus: copy.status,
            toStatus,
            condition: input.type === 'DAMAGED' ? 'DAMAGED' : copy.condition,
            reason: `Incident ${incident.id}: ${input.description.slice(0, 180)}`,
            changedBy: context.user.id,
          },
        });
        if (activeLoan) {
          await tx.libraryLoan.update({
            where: { id: activeLoan.id },
            data:
              input.type === 'LOST'
                ? { status: 'LOST' }
                : {
                    status: 'RETURNED',
                    returnedAt: now,
                    returnCondition: 'DAMAGED',
                    returnedBy: context.user.id,
                  },
          });
        }
      }

      let chargeId: string | null = null;
      const amountMinor =
        input.chargeAmountMinor ??
        (input.type === 'LOST'
          ? library.lostChargeMinor
          : input.type === 'DAMAGED'
            ? library.damagedChargeMinor
            : null);
      const shouldCharge =
        (input.createCharge === true ||
          (input.type === 'LOST' && library.autoChargeLost) ||
          (input.type === 'DAMAGED' && library.autoChargeDamaged)) &&
        amountMinor !== null &&
        amountMinor !== undefined &&
        amountMinor > 0 &&
        borrowerId !== null;
      if (shouldCharge) {
        const charge = await tx.libraryCharge.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            libraryId: input.libraryId,
            chargeKey: `INCIDENT:${incident.id}`,
            incidentId: incident.id,
            loanId: activeLoan?.id ?? null,
            borrowerId: borrowerId!,
            type: input.type,
            amountMinor: amountMinor!,
            currencyCode,
            status: 'PENDING_APPROVAL',
            createdBy: context.user.id,
          },
        });
        chargeId = charge.id;
      }
      await recordLibraryAudit(tx, {
        context,
        branchId: input.branchId,
        action: LIBRARY_AUDIT_ACTIONS.incidentReported,
        entityType: 'library_incident',
        entityId: incident.id,
        details: { type: input.type, copyId: input.copyId, chargeId },
      });
      return { incident, chargeId };
    }),
  );
  return result;
}

export async function resolveIncident(
  context: AuthContext,
  incidentId: string,
  input: {
    action: 'INVESTIGATE' | 'RESOLVE' | 'WAIVE';
    resolution: string;
    withdrawCopy?: boolean;
    restoreCopy?: boolean;
    chargeAmountMinor?: number;
    chargeType?: string;
    currencyCode?: string;
  },
) {
  assertManage(context);
  const incident = await getIncident(context, incidentId);
  if (['RESOLVED', 'WAIVED'].includes(incident.status)) {
    throw libraryError(409, 'incident_closed', 'The incident is already closed');
  }
  const now = new Date();
  const nextStatus =
    input.action === 'INVESTIGATE'
      ? 'INVESTIGATING'
      : input.action === 'WAIVE'
        ? 'WAIVED'
        : 'RESOLVED';
  const currencyCode =
    input.currencyCode ??
    incident.library.chargeCurrencyCode ??
    (await baseCurrency(context.user.organizationId));

  const result = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      let chargeId: string | null = null;
      if (
        input.action === 'RESOLVE' &&
        input.chargeAmountMinor &&
        input.chargeAmountMinor > 0 &&
        incident.borrowerId
      ) {
        const existing = await tx.libraryCharge.findUnique({
          where: {
            organizationId_chargeKey: {
              organizationId: context.user.organizationId,
              chargeKey: `INCIDENT:${incidentId}`,
            },
          },
        });
        if (!existing) {
          const charge = await tx.libraryCharge.create({
            data: {
              organizationId: context.user.organizationId,
              branchId: incident.branchId,
              libraryId: incident.libraryId,
              chargeKey: `INCIDENT:${incidentId}`,
              incidentId,
              loanId: incident.loanId,
              borrowerId: incident.borrowerId,
              type: input.chargeType ?? incident.type,
              amountMinor: input.chargeAmountMinor,
              currencyCode,
              status: 'PENDING_APPROVAL',
              createdBy: context.user.id,
            },
          });
          chargeId = charge.id;
        } else {
          chargeId = existing.id;
        }
      }
      if (input.withdrawCopy) {
        const copy = await tx.bookCopy.findFirstOrThrow({
          where: { id: incident.copyId, organizationId: context.user.organizationId },
        });
        await tx.bookCopy.update({
          where: { id: copy.id },
          data: { status: 'WITHDRAWN', version: { increment: 1 }, updatedBy: context.user.id },
        });
        await tx.bookCopyStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: incident.branchId,
            libraryId: incident.libraryId,
            copyId: copy.id,
            fromStatus: copy.status,
            toStatus: 'WITHDRAWN',
            condition: copy.condition,
            reason: `Incident ${incidentId}: ${input.resolution.slice(0, 180)}`,
            changedBy: context.user.id,
          },
        });
      } else if (input.restoreCopy) {
        const copy = await tx.bookCopy.findFirstOrThrow({
          where: { id: incident.copyId, organizationId: context.user.organizationId },
        });
        await tx.bookCopy.update({
          where: { id: copy.id },
          data: { status: 'AVAILABLE', version: { increment: 1 }, updatedBy: context.user.id },
        });
        await tx.bookCopyStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: incident.branchId,
            libraryId: incident.libraryId,
            copyId: copy.id,
            fromStatus: copy.status,
            toStatus: 'AVAILABLE',
            condition: copy.condition,
            reason: `Incident ${incidentId} resolved`,
            changedBy: context.user.id,
          },
        });
      }
      await tx.libraryIncident.update({
        where: { id: incidentId },
        data: {
          status: nextStatus,
          resolution: input.resolution,
          resolvedAt: input.action === 'INVESTIGATE' ? null : now,
          resolvedBy: input.action === 'INVESTIGATE' ? null : context.user.id,
          updatedBy: context.user.id,
        },
      });
      await recordLibraryAudit(tx, {
        context,
        branchId: incident.branchId,
        action: LIBRARY_AUDIT_ACTIONS.incidentResolved,
        entityType: 'library_incident',
        entityId: incidentId,
        details: { action: input.action, status: nextStatus, chargeId },
      });
      return { incidentId, status: nextStatus, chargeId };
    }),
  );
  return result;
}

export async function listCharges(
  context: AuthContext,
  query: {
    branchId?: string;
    libraryId?: string;
    status?: string;
    type?: string;
    page?: number;
    pageSize?: number;
  },
) {
  assertView(context);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.libraryId ? { libraryId: query.libraryId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.type ? { type: query.type } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.libraryCharge.findMany({
        where,
        include: {
          library: true,
          incident: true,
          loan: true,
          borrower: { include: { student: { include: { personProfile: true } } } },
          invoice: true,
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.libraryCharge.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function createCharge(context: AuthContext, input: ChargeInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const [library, borrower, incident, loan] = await Promise.all([
    withSqliteRetry(() =>
      prisma.library.findFirst({
        where: {
          id: input.libraryId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryBorrower.findFirst({
        where: {
          id: input.borrowerId,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
        },
      }),
    ),
    input.incidentId
      ? withSqliteRetry(() =>
          prisma.libraryIncident.findFirst({
            where: { id: input.incidentId!, organizationId: context.user.organizationId },
          }),
        )
      : Promise.resolve(null),
    input.loanId
      ? withSqliteRetry(() =>
          prisma.libraryLoan.findFirst({
            where: { id: input.loanId!, organizationId: context.user.organizationId },
          }),
        )
      : Promise.resolve(null),
  ]);
  if (!library) throw libraryError(404, 'library_not_found', 'Library was not found');
  if (!borrower) throw libraryError(404, 'borrower_not_found', 'Library borrower was not found');
  if (input.incidentId && !incident)
    throw libraryError(404, 'incident_not_found', 'Incident was not found');
  if (input.loanId && !loan) throw libraryError(404, 'loan_not_found', 'Loan was not found');
  const chargeKey = input.incidentId
    ? `INCIDENT:${input.incidentId}`
    : input.loanId
      ? `LOAN:${input.loanId}:${input.type}`
      : `MANUAL:${crypto.randomUUID()}`;
  const charge = await withSqliteRetry(() =>
    prisma.libraryCharge.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        libraryId: input.libraryId,
        chargeKey,
        incidentId: input.incidentId ?? null,
        loanId: input.loanId ?? null,
        borrowerId: input.borrowerId,
        type: input.type,
        amountMinor: input.amountMinor,
        currencyCode: input.currencyCode,
        status: 'PENDING_APPROVAL',
        createdBy: context.user.id,
      },
    }),
  ).catch((error: unknown) => {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      throw libraryError(
        409,
        'duplicate_charge',
        'A charge already exists for this incident or loan',
      );
    }
    throw error;
  });
  await recordLibraryAudit(prisma, {
    context,
    branchId: input.branchId,
    action: LIBRARY_AUDIT_ACTIONS.chargeCreated,
    entityType: 'library_charge',
    entityId: charge.id,
    details: { type: input.type, amountMinor: input.amountMinor, currencyCode: input.currencyCode },
  });
  return charge;
}

export async function actOnCharge(
  context: AuthContext,
  chargeId: string,
  action: 'APPROVE' | 'REJECT' | 'DEFER',
  reason?: string,
) {
  assertApprove(context);
  const charge = await withSqliteRetry(() =>
    prisma.libraryCharge.findFirst({
      where: { id: chargeId, organizationId: context.user.organizationId },
      include: {
        library: true,
        borrower: { include: { student: { include: { personProfile: true } } } },
      },
    }),
  );
  if (!charge) throw libraryError(404, 'charge_not_found', 'Library charge was not found');
  await requireBranch(context, charge.branchId);
  if (charge.status !== 'PENDING_APPROVAL') {
    throw libraryError(409, 'charge_not_pending', 'Only pending charges can be reviewed');
  }
  if (action === 'REJECT') {
    const updated = await withSqliteRetry(() =>
      prisma.libraryCharge.update({
        where: { id: chargeId },
        data: {
          status: 'REJECTED',
          rejectedReason: reason ?? null,
          approvedBy: context.user.id,
          approvedAt: new Date(),
        },
      }),
    );
    await recordLibraryAudit(prisma, {
      context,
      branchId: charge.branchId,
      action: LIBRARY_AUDIT_ACTIONS.chargeRejected,
      entityType: 'library_charge',
      entityId: chargeId,
      details: { reason: reason ?? null },
    });
    return updated;
  }
  if (action === 'DEFER') {
    const updated = await withSqliteRetry(() =>
      prisma.libraryCharge.update({
        where: { id: chargeId },
        data: {
          status: 'DEFERRED',
          approvedBy: context.user.id,
          approvedAt: new Date(),
          rejectedReason: reason ?? null,
        },
      }),
    );
    await recordLibraryAudit(prisma, {
      context,
      branchId: charge.branchId,
      action: LIBRARY_AUDIT_ACTIONS.chargeDeferred,
      entityType: 'library_charge',
      entityId: chargeId,
      details: { reason: reason ?? null },
    });
    return updated;
  }

  if (!charge.borrower.studentId) {
    const updated = await withSqliteRetry(() =>
      prisma.libraryCharge.update({
        where: { id: chargeId },
        data: {
          status: 'DEFERRED',
          approvedBy: context.user.id,
          approvedAt: new Date(),
          rejectedReason:
            'Financial charging is currently limited to student borrowers; staff charges require manual finance review.',
        },
      }),
    );
    await recordLibraryAudit(prisma, {
      context,
      branchId: charge.branchId,
      action: LIBRARY_AUDIT_ACTIONS.chargeDeferred,
      entityType: 'library_charge',
      entityId: chargeId,
      details: { reason: 'non_student_borrower' },
    });
    return updated;
  }

  const invoice = await createLibraryChargeInvoice(context, {
    chargeId: charge.id,
    branchId: charge.branchId,
    studentId: charge.borrower.studentId,
    amountMinor: charge.amountMinor,
    currencyCode: charge.currencyCode,
    descriptionEn: `Library charge: ${charge.type}`,
    descriptionAr: `رسم مكتبة: ${charge.type}`,
  });
  const updated = await withSqliteRetry(() =>
    prisma.libraryCharge.update({
      where: { id: chargeId },
      data: {
        status: 'INVOICED',
        invoiceId: invoice.id,
        approvedBy: context.user.id,
        approvedAt: new Date(),
        rejectedReason: null,
      },
    }),
  );
  await recordLibraryAudit(prisma, {
    context,
    branchId: charge.branchId,
    action: LIBRARY_AUDIT_ACTIONS.chargeApproved,
    entityType: 'library_charge',
    entityId: chargeId,
    details: { invoiceId: invoice.id, invoiceNumber: invoice.invoiceNumber },
  });
  return updated;
}
