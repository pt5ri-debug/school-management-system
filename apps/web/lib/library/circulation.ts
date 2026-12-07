import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { getBorrowerEligibility } from './borrowers';
import { LIBRARY_AUDIT_ACTIONS, LIBRARY_PERMISSIONS } from './constants';
import type { CheckoutInput, RenewInput, ReturnInput } from './schemas';
import {
  accessibleBranchIds,
  addDays,
  libraryError,
  nextLibraryNumber,
  pageParams,
  recordLibraryAudit,
  requireBranch,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.loansView)) {
    throw libraryError(403, 'forbidden', 'You cannot view library loans');
  }
}

function assertCheckout(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.checkout)) {
    throw libraryError(403, 'forbidden', 'You cannot check out library books');
  }
}

function assertReturn(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.return)) {
    throw libraryError(403, 'forbidden', 'You cannot register library returns');
  }
}

function assertRenew(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.renew)) {
    throw libraryError(403, 'forbidden', 'You cannot renew library loans');
  }
}

async function userNames(userIds: string[]) {
  if (userIds.length === 0)
    return new Map<string, { nameEn: string; nameAr: string | null; email: string }>();
  const users = await withSqliteRetry(() =>
    prisma.user.findMany({
      where: { id: { in: userIds } },
      select: { id: true, nameEn: true, nameAr: true, email: true },
    }),
  );
  return new Map(users.map((user) => [user.id, user]));
}

function borrowerName(borrower: {
  student: {
    personProfile: { nameEn: string; nameAr: string | null };
    studentNumber: string;
  } | null;
  userId: string | null;
}) {
  if (borrower.student) {
    return {
      nameEn: borrower.student.personProfile.nameEn,
      nameAr: borrower.student.personProfile.nameAr,
      identifier: borrower.student.studentNumber,
    };
  }
  return { nameEn: borrower.userId ?? '—', nameAr: null, identifier: borrower.userId ?? '—' };
}

export async function checkoutBook(context: AuthContext, input: CheckoutInput) {
  assertCheckout(context);
  await requireBranch(context, input.branchId);
  const library = await withSqliteRetry(() =>
    prisma.library.findFirst({
      where: {
        id: input.libraryId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        isActive: true,
      },
    }),
  );
  if (!library) throw libraryError(404, 'library_not_found', 'Library was not found');

  const borrower = await withSqliteRetry(() =>
    prisma.libraryBorrower.findFirst({
      where: {
        id: input.borrowerId,
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        libraryId: input.libraryId,
      },
      include: { student: { include: { personProfile: true } } },
    }),
  );
  if (!borrower) throw libraryError(404, 'borrower_not_found', 'Library borrower was not found');

  const eligibility = await getBorrowerEligibility(context, input.borrowerId, input.libraryId);
  if (!eligibility.eligible) {
    throw libraryError(409, 'borrower_ineligible', 'The borrower is not eligible for checkout', {
      reasons: eligibility.reasons,
    });
  }

  const copy = await withSqliteRetry(() =>
    prisma.bookCopy.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        libraryId: input.libraryId,
        ...(input.copyId ? { id: input.copyId } : { barcode: input.barcode! }),
      },
      include: { title: true },
    }),
  );
  if (!copy) throw libraryError(404, 'copy_not_found', 'Book copy was not found');
  if (!['AVAILABLE', 'RESERVED'].includes(copy.status)) {
    throw libraryError(409, 'copy_unavailable', 'This copy is not available for checkout', {
      status: copy.status,
    });
  }

  const queue = await withSqliteRetry(() =>
    prisma.libraryReservation.findFirst({
      where: {
        organizationId: context.user.organizationId,
        libraryId: input.libraryId,
        titleId: copy.titleId,
        status: { in: ['WAITING', 'READY'] },
      },
      orderBy: { reservedAt: 'asc' },
    }),
  );
  if (queue && queue.borrowerId !== input.borrowerId) {
    throw libraryError(409, 'reservation_queue', 'This title is reserved for another borrower');
  }
  if (copy.status === 'RESERVED' && !queue) {
    throw libraryError(409, 'copy_reserved', 'This copy is reserved');
  }

  const now = new Date();
  const dueAt = input.dueAt ?? addDays(now, library.defaultLoanDays);
  if (dueAt <= now)
    throw libraryError(400, 'invalid_due_date', 'The due date must be in the future');

  const loan = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.bookCopy.updateMany({
        where: {
          id: copy.id,
          organizationId: context.user.organizationId,
          version: copy.version,
          status: { in: ['AVAILABLE', 'RESERVED'] },
        },
        data: { status: 'ON_LOAN', version: { increment: 1 }, updatedBy: context.user.id },
      });
      if (updated.count !== 1) {
        throw libraryError(409, 'copy_conflict', 'This copy was borrowed by another user');
      }
      const created = await tx.libraryLoan.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          borrowerId: input.borrowerId,
          copyId: copy.id,
          loanNumber: await nextLibraryNumber(tx, {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            prefix: 'LOAN',
          }),
          borrowedAt: now,
          dueAt,
          status: 'ACTIVE',
          checkoutBy: context.user.id,
          notes: input.notes ?? null,
        },
      });
      await tx.bookCopyStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          copyId: copy.id,
          fromStatus: copy.status,
          toStatus: 'ON_LOAN',
          condition: copy.condition,
          reason: `Checked out on loan ${created.loanNumber}`,
          changedBy: context.user.id,
        },
      });
      if (queue && queue.borrowerId === input.borrowerId) {
        await tx.libraryReservation.update({
          where: { id: queue.id },
          data: {
            status: 'FULFILLED',
            copyId: copy.id,
            fulfilledAt: now,
          },
        });
        await recordLibraryAudit(tx, {
          context,
          branchId: input.branchId,
          action: LIBRARY_AUDIT_ACTIONS.reservationFulfilled,
          entityType: 'library_reservation',
          entityId: queue.id,
          details: { loanId: created.id, copyId: copy.id },
        });
      }
      await recordLibraryAudit(tx, {
        context,
        branchId: input.branchId,
        action: LIBRARY_AUDIT_ACTIONS.loanCreated,
        entityType: 'library_loan',
        entityId: created.id,
        details: { copyId: copy.id, borrowerId: input.borrowerId, dueAt: dueAt.toISOString() },
      });
      return created;
    }),
  );
  return loan;
}

export async function returnBook(context: AuthContext, input: ReturnInput) {
  assertReturn(context);
  const loan = await withSqliteRetry(() =>
    prisma.libraryLoan.findFirst({
      where: { id: input.loanId, organizationId: context.user.organizationId },
      include: {
        library: true,
        borrower: { include: { student: { include: { personProfile: true } } } },
        copy: { include: { title: true } },
      },
    }),
  );
  if (!loan) throw libraryError(404, 'loan_not_found', 'Loan was not found');
  await requireBranch(context, loan.branchId);
  if (loan.status !== 'ACTIVE') {
    throw libraryError(409, 'loan_not_active', 'Only active loans can be returned');
  }
  const returnedAt = input.returnedAt ?? new Date();
  if (returnedAt < loan.borrowedAt) {
    throw libraryError(400, 'invalid_return_date', 'Return date cannot precede the loan date');
  }

  const organization = await withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({ where: { id: context.user.organizationId } }),
  );
  const currencyCode = loan.library.chargeCurrencyCode ?? organization.baseCurrencyCode;
  const overdueDays = Math.max(
    0,
    Math.ceil((returnedAt.getTime() - loan.dueAt.getTime()) / 86_400_000) -
      loan.library.overdueGraceDays,
  );
  const overdueAmount = overdueDays * loan.library.overdueFinePerDayMinor;

  const result = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updatedLoan = await tx.libraryLoan.updateMany({
        where: {
          id: loan.id,
          organizationId: context.user.organizationId,
          status: 'ACTIVE',
        },
        data: {
          status: 'RETURNED',
          returnedAt,
          returnCondition: input.condition,
          returnedBy: context.user.id,
          notes: [loan.notes, input.notes].filter(Boolean).join('\n') || null,
        },
      });
      if (updatedLoan.count !== 1) {
        throw libraryError(409, 'loan_conflict', 'The loan was already returned by another user');
      }

      const nextReservation = await tx.libraryReservation.findFirst({
        where: {
          organizationId: context.user.organizationId,
          libraryId: loan.libraryId,
          titleId: loan.copy.titleId,
          status: 'WAITING',
        },
        orderBy: { reservedAt: 'asc' },
      });
      const nextStatus = nextReservation ? 'RESERVED' : 'AVAILABLE';
      const copyUpdated = await tx.bookCopy.updateMany({
        where: {
          id: loan.copyId,
          organizationId: context.user.organizationId,
          version: loan.copy.version,
          status: 'ON_LOAN',
        },
        data: {
          status: nextStatus,
          condition: input.condition,
          version: { increment: 1 },
          updatedBy: context.user.id,
        },
      });
      if (copyUpdated.count !== 1) {
        throw libraryError(409, 'copy_conflict', 'The copy was changed by another user');
      }
      await tx.bookCopyStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: loan.branchId,
          libraryId: loan.libraryId,
          copyId: loan.copyId,
          fromStatus: 'ON_LOAN',
          toStatus: nextStatus,
          condition: input.condition,
          reason: input.damagedComponents
            ? `Returned; damaged components: ${input.damagedComponents}`
            : 'Returned to library',
          changedBy: context.user.id,
        },
      });
      if (nextReservation) {
        const expiresAt = addDays(returnedAt, loan.library.reservationHoldDays);
        await tx.libraryReservation.update({
          where: { id: nextReservation.id },
          data: {
            status: 'READY',
            copyId: loan.copyId,
            readyAt: returnedAt,
            expiresAt,
          },
        });
        await recordLibraryAudit(tx, {
          context,
          branchId: loan.branchId,
          action: LIBRARY_AUDIT_ACTIONS.reservationReady,
          entityType: 'library_reservation',
          entityId: nextReservation.id,
          details: { copyId: loan.copyId, expiresAt: expiresAt.toISOString() },
        });
      }

      let chargeId: string | null = null;
      if (
        overdueAmount > 0 &&
        loan.library.autoChargeOverdue &&
        loan.library.overdueFinePerDayMinor > 0
      ) {
        const existing = await tx.libraryCharge.findUnique({
          where: {
            organizationId_chargeKey: {
              organizationId: context.user.organizationId,
              chargeKey: `OVERDUE:${loan.id}`,
            },
          },
        });
        if (!existing) {
          const charge = await tx.libraryCharge.create({
            data: {
              organizationId: context.user.organizationId,
              branchId: loan.branchId,
              libraryId: loan.libraryId,
              chargeKey: `OVERDUE:${loan.id}`,
              loanId: loan.id,
              borrowerId: loan.borrowerId,
              type: 'OVERDUE',
              amountMinor: overdueAmount,
              currencyCode,
              status: 'PENDING_APPROVAL',
              createdBy: context.user.id,
            },
          });
          chargeId = charge.id;
          await recordLibraryAudit(tx, {
            context,
            branchId: loan.branchId,
            action: LIBRARY_AUDIT_ACTIONS.chargeCreated,
            entityType: 'library_charge',
            entityId: charge.id,
            details: { type: 'OVERDUE', amountMinor: overdueAmount, days: overdueDays },
          });
        }
      }

      await recordLibraryAudit(tx, {
        context,
        branchId: loan.branchId,
        action: LIBRARY_AUDIT_ACTIONS.loanReturned,
        entityType: 'library_loan',
        entityId: loan.id,
        details: { returnedAt: returnedAt.toISOString(), condition: input.condition, chargeId },
      });
      return { loanId: loan.id, returnedAt, overdueDays, overdueAmount, chargeId };
    }),
  );
  return result;
}

export async function renewLoan(context: AuthContext, input: RenewInput) {
  assertRenew(context);
  const loan = await withSqliteRetry(() =>
    prisma.libraryLoan.findFirst({
      where: { id: input.loanId, organizationId: context.user.organizationId },
      include: { library: true, borrower: true, copy: { include: { title: true } } },
    }),
  );
  if (!loan) throw libraryError(404, 'loan_not_found', 'Loan was not found');
  await requireBranch(context, loan.branchId);
  if (loan.status !== 'ACTIVE')
    throw libraryError(409, 'loan_not_active', 'Only active loans can be renewed');
  if (loan.renewalCount >= loan.library.maxRenewals) {
    throw libraryError(409, 'renewal_limit_reached', 'The renewal limit has been reached');
  }
  if (loan.borrower.status !== 'ACTIVE') {
    throw libraryError(409, 'borrower_not_active', 'The borrower is not active');
  }
  if (loan.library.blockOnOverdue && loan.dueAt < new Date()) {
    throw libraryError(409, 'overdue_loan', 'Overdue loans cannot be renewed');
  }
  const reservation = await withSqliteRetry(() =>
    prisma.libraryReservation.findFirst({
      where: {
        organizationId: context.user.organizationId,
        libraryId: loan.libraryId,
        titleId: loan.copy.titleId,
        status: { in: ['WAITING', 'READY'] },
        borrowerId: { not: loan.borrowerId },
      },
      select: { id: true },
    }),
  );
  if (reservation) {
    throw libraryError(409, 'reservation_exists', 'A reservation exists for this title');
  }
  const newDueAt = addDays(loan.dueAt, loan.library.renewalDays);
  const renewed = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.libraryLoan.updateMany({
        where: { id: loan.id, organizationId: context.user.organizationId, status: 'ACTIVE' },
        data: { dueAt: newDueAt, renewalCount: { increment: 1 } },
      });
      if (updated.count !== 1) {
        throw libraryError(409, 'loan_conflict', 'The loan was changed by another user');
      }
      await tx.libraryLoanRenewal.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: loan.branchId,
          libraryId: loan.libraryId,
          loanId: loan.id,
          previousDueAt: loan.dueAt,
          newDueAt,
          renewedBy: context.user.id,
          notes: input.notes ?? null,
        },
      });
      await recordLibraryAudit(tx, {
        context,
        branchId: loan.branchId,
        action: LIBRARY_AUDIT_ACTIONS.loanRenewed,
        entityType: 'library_loan',
        entityId: loan.id,
        details: { previousDueAt: loan.dueAt.toISOString(), newDueAt: newDueAt.toISOString() },
      });
      return {
        loanId: loan.id,
        previousDueAt: loan.dueAt,
        newDueAt,
        renewalCount: loan.renewalCount + 1,
      };
    }),
  );
  return renewed;
}

export async function listLoans(
  context: AuthContext,
  query: {
    branchId?: string;
    libraryId?: string;
    status?: string;
    borrowerId?: string;
    q?: string;
    overdueOnly?: boolean;
    page?: number;
    pageSize?: number;
  },
) {
  assertView(context);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const now = new Date();
  const q = query.q?.trim();
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.libraryId ? { libraryId: query.libraryId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(query.borrowerId ? { borrowerId: query.borrowerId } : {}),
    ...(query.overdueOnly ? { status: 'ACTIVE', dueAt: { lt: now } } : {}),
    ...(q
      ? {
          OR: [
            { loanNumber: { contains: q } },
            { copy: { barcode: { contains: q } } },
            { copy: { title: { titleEn: { contains: q } } } },
            { copy: { title: { titleAr: { contains: q } } } },
            { borrower: { student: { studentNumber: { contains: q } } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.libraryLoan.findMany({
        where,
        include: {
          library: true,
          borrower: { include: { student: { include: { personProfile: true } } } },
          copy: { include: { title: true } },
          renewals: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.libraryLoan.count({ where })),
  ]);
  const names = await userNames(
    items.map((item) => item.borrower.userId).filter(Boolean) as string[],
  );
  return {
    items: items.map((item) => ({
      ...item,
      borrower: {
        ...item.borrower,
        display: borrowerName(item.borrower),
        user: item.borrower.userId ? (names.get(item.borrower.userId) ?? null) : null,
      },
      isOverdue: item.status === 'ACTIVE' && item.dueAt < now,
    })),
    total,
    page,
    pageSize,
  };
}

export async function getLoan(context: AuthContext, loanId: string) {
  assertView(context);
  const loan = await withSqliteRetry(() =>
    prisma.libraryLoan.findFirst({
      where: { id: loanId, organizationId: context.user.organizationId },
      include: {
        library: true,
        branch: true,
        borrower: { include: { student: { include: { personProfile: true } } } },
        copy: { include: { title: true } },
        renewals: { orderBy: { createdAt: 'desc' } },
        charges: { orderBy: { createdAt: 'desc' } },
      },
    }),
  );
  if (!loan) throw libraryError(404, 'loan_not_found', 'Loan was not found');
  await requireBranch(context, loan.branchId);
  const user = loan.borrower.userId
    ? await withSqliteRetry(() =>
        prisma.user.findUnique({
          where: { id: loan.borrower.userId! },
          select: { id: true, nameEn: true, nameAr: true, email: true },
        }),
      )
    : null;
  return {
    ...loan,
    borrower: { ...loan.borrower, display: borrowerName(loan.borrower), user },
    isOverdue: loan.status === 'ACTIVE' && loan.dueAt < new Date(),
  };
}
