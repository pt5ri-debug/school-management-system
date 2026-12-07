import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { checkoutBook } from './circulation';
import {
  LIBRARY_AUDIT_ACTIONS,
  LIBRARY_PERMISSIONS,
  type LibraryReservationStatus,
} from './constants';
import type { ReservationInput } from './schemas';
import {
  accessibleBranchIds,
  addDays,
  libraryError,
  pageParams,
  recordLibraryAudit,
  requireBranch,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.reservationsView)) {
    throw libraryError(403, 'forbidden', 'You cannot view library reservations');
  }
}

function assertManage(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.reservationsManage)) {
    throw libraryError(403, 'forbidden', 'You cannot manage library reservations');
  }
}

export async function listReservations(
  context: AuthContext,
  query: {
    branchId?: string;
    libraryId?: string;
    titleId?: string;
    borrowerId?: string;
    status?: string;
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
    ...(query.titleId ? { titleId: query.titleId } : {}),
    ...(query.borrowerId ? { borrowerId: query.borrowerId } : {}),
    ...(query.status ? { status: query.status } : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.libraryReservation.findMany({
        where,
        include: {
          library: true,
          title: true,
          borrower: { include: { student: { include: { personProfile: true } } } },
          copy: true,
        },
        orderBy: [{ reservedAt: 'asc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.libraryReservation.count({ where })),
  ]);
  const now = new Date();
  return {
    items: items.map((item) => ({
      ...item,
      isExpired: item.status === 'READY' && item.expiresAt !== null && item.expiresAt < now,
    })),
    total,
    page,
    pageSize,
  };
}

export async function getReservation(context: AuthContext, reservationId: string) {
  assertView(context);
  const reservation = await withSqliteRetry(() =>
    prisma.libraryReservation.findFirst({
      where: { id: reservationId, organizationId: context.user.organizationId },
      include: {
        library: true,
        branch: true,
        title: true,
        borrower: { include: { student: { include: { personProfile: true } } } },
        copy: true,
      },
    }),
  );
  if (!reservation) throw libraryError(404, 'reservation_not_found', 'Reservation was not found');
  await requireBranch(context, reservation.branchId);
  return reservation;
}

export async function createReservation(context: AuthContext, input: ReservationInput) {
  assertManage(context);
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
  if (!library.allowReservations) {
    throw libraryError(409, 'reservations_disabled', 'Reservations are disabled for this library');
  }
  const [title, borrower, existing, activeCount] = await Promise.all([
    withSqliteRetry(() =>
      prisma.bookTitle.findFirst({
        where: { id: input.titleId, organizationId: context.user.organizationId, isActive: true },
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
    withSqliteRetry(() =>
      prisma.libraryReservation.findFirst({
        where: {
          organizationId: context.user.organizationId,
          libraryId: input.libraryId,
          titleId: input.titleId,
          borrowerId: input.borrowerId,
          status: { in: ['WAITING', 'READY'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryReservation.count({
        where: {
          organizationId: context.user.organizationId,
          libraryId: input.libraryId,
          borrowerId: input.borrowerId,
          status: { in: ['WAITING', 'READY'] },
        },
      }),
    ),
  ]);
  if (!title) throw libraryError(404, 'title_not_found', 'Catalog title was not found');
  if (!borrower) throw libraryError(404, 'borrower_not_found', 'Library borrower was not found');
  if (borrower.status !== 'ACTIVE') {
    throw libraryError(409, 'borrower_not_active', 'The borrower is not active');
  }
  if (existing) {
    throw libraryError(
      409,
      'duplicate_reservation',
      'This borrower already has an active reservation for the title',
    );
  }
  if (activeCount >= library.maxActiveReservations) {
    throw libraryError(
      409,
      'reservation_limit_reached',
      'The borrower has reached the reservation limit',
    );
  }

  const now = new Date();
  const reservation = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const available = await tx.bookCopy.findFirst({
        where: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          titleId: input.titleId,
          status: 'AVAILABLE',
        },
        orderBy: { createdAt: 'asc' },
      });
      const created = await tx.libraryReservation.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          titleId: input.titleId,
          borrowerId: input.borrowerId,
          status: available ? 'READY' : 'WAITING',
          reservedAt: now,
          copyId: available?.id ?? null,
          readyAt: available ? now : null,
          expiresAt: available ? addDays(now, library.reservationHoldDays) : null,
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      if (available) {
        const updated = await tx.bookCopy.updateMany({
          where: {
            id: available.id,
            organizationId: context.user.organizationId,
            version: available.version,
            status: 'AVAILABLE',
          },
          data: { status: 'RESERVED', version: { increment: 1 }, updatedBy: context.user.id },
        });
        if (updated.count !== 1) {
          throw libraryError(409, 'copy_conflict', 'The copy was changed by another user');
        }
        await tx.bookCopyStatusHistory.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            libraryId: input.libraryId,
            copyId: available.id,
            fromStatus: 'AVAILABLE',
            toStatus: 'RESERVED',
            condition: available.condition,
            reason: `Reserved for borrower ${input.borrowerId}`,
            changedBy: context.user.id,
          },
        });
      }
      await recordLibraryAudit(tx, {
        context,
        branchId: input.branchId,
        action: available
          ? LIBRARY_AUDIT_ACTIONS.reservationReady
          : LIBRARY_AUDIT_ACTIONS.reservationCreated,
        entityType: 'library_reservation',
        entityId: created.id,
        details: {
          titleId: input.titleId,
          borrowerId: input.borrowerId,
          copyId: available?.id ?? null,
        },
      });
      return created;
    }),
  );
  return reservation;
}

export async function cancelReservation(
  context: AuthContext,
  reservationId: string,
  reason: string | undefined,
) {
  assertManage(context);
  const reservation = await getReservation(context, reservationId);
  if (!['WAITING', 'READY'].includes(reservation.status)) {
    throw libraryError(
      409,
      'reservation_not_active',
      'Only waiting or ready reservations can be cancelled',
    );
  }
  const result = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.libraryReservation.updateMany({
        where: {
          id: reservationId,
          organizationId: context.user.organizationId,
          status: { in: ['WAITING', 'READY'] },
        },
        data: {
          status: 'CANCELLED',
          cancelledAt: new Date(),
          cancelledBy: context.user.id,
          notes: [reservation.notes, reason].filter(Boolean).join('\n') || null,
        },
      });
      if (updated.count !== 1) {
        throw libraryError(
          409,
          'reservation_conflict',
          'The reservation was changed by another user',
        );
      }
      if (reservation.copyId) {
        const next = await tx.libraryReservation.findFirst({
          where: {
            organizationId: context.user.organizationId,
            libraryId: reservation.libraryId,
            titleId: reservation.titleId,
            status: 'WAITING',
          },
          orderBy: { reservedAt: 'asc' },
        });
        if (next) {
          await tx.libraryReservation.update({
            where: { id: next.id },
            data: {
              status: 'READY',
              copyId: reservation.copyId,
              readyAt: new Date(),
              expiresAt: addDays(new Date(), reservation.library.reservationHoldDays),
            },
          });
        } else {
          const copy = await tx.bookCopy.findFirst({
            where: { id: reservation.copyId, organizationId: context.user.organizationId },
          });
          if (copy && copy.status === 'RESERVED') {
            await tx.bookCopy.update({
              where: { id: copy.id },
              data: { status: 'AVAILABLE', version: { increment: 1 }, updatedBy: context.user.id },
            });
            await tx.bookCopyStatusHistory.create({
              data: {
                organizationId: context.user.organizationId,
                branchId: copy.branchId,
                libraryId: copy.libraryId,
                copyId: copy.id,
                fromStatus: 'RESERVED',
                toStatus: 'AVAILABLE',
                condition: copy.condition,
                reason: 'Reservation cancelled',
                changedBy: context.user.id,
              },
            });
          }
        }
      }
      await recordLibraryAudit(tx, {
        context,
        branchId: reservation.branchId,
        action: LIBRARY_AUDIT_ACTIONS.reservationCancelled,
        entityType: 'library_reservation',
        entityId: reservationId,
        details: { reason: reason ?? null },
      });
      return { id: reservationId, status: 'CANCELLED' as LibraryReservationStatus };
    }),
  );
  return result;
}

export async function fulfillReservation(context: AuthContext, reservationId: string) {
  assertManage(context);
  const reservation = await getReservation(context, reservationId);
  if (!['WAITING', 'READY'].includes(reservation.status)) {
    throw libraryError(
      409,
      'reservation_not_active',
      'Only waiting or ready reservations can be fulfilled',
    );
  }
  if (!hasPermission(context, LIBRARY_PERMISSIONS.checkout)) {
    throw libraryError(403, 'forbidden', 'You cannot check out library books');
  }
  let copyId = reservation.copyId;
  if (!copyId) {
    const copy = await withSqliteRetry(() =>
      prisma.bookCopy.findFirst({
        where: {
          organizationId: context.user.organizationId,
          branchId: reservation.branchId,
          libraryId: reservation.libraryId,
          titleId: reservation.titleId,
          status: 'AVAILABLE',
        },
        orderBy: { createdAt: 'asc' },
      }),
    );
    if (!copy)
      throw libraryError(409, 'no_available_copy', 'No copy is available for this reservation');
    copyId = copy.id;
  }
  const loan = await checkoutBook(context, {
    branchId: reservation.branchId,
    libraryId: reservation.libraryId,
    borrowerId: reservation.borrowerId,
    copyId,
  });
  return { reservationId, loanId: loan.id, status: 'FULFILLED' };
}
