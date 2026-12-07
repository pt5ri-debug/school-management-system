import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_AUDIT_ACTIONS, LIBRARY_PERMISSIONS } from './constants';
import type { LibrarySettingsInput } from './schemas';
import {
  accessibleBranchIds,
  libraryError,
  parseCsvList,
  recordLibraryAudit,
  requireBranch,
} from './shared';

function assertManage(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.settingsManage)) {
    throw libraryError(403, 'forbidden', 'You cannot manage library settings');
  }
}

export async function listLibraries(context: AuthContext, branchId?: string) {
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.library.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
      },
      include: {
        branch: true,
        openingHours: { orderBy: { dayOfWeek: 'asc' } },
        _count: { select: { copies: true, loans: true, borrowers: true } },
      },
      orderBy: [{ branchId: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function getLibrarySettings(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.library.findFirst({
      where: { organizationId: context.user.organizationId, branchId },
      include: { openingHours: { orderBy: { dayOfWeek: 'asc' } }, branch: true },
      orderBy: { createdAt: 'asc' },
    }),
  );
}

export async function saveLibrarySettings(context: AuthContext, input: LibrarySettingsInput) {
  assertManage(context);
  await requireBranch(context, input.branchId);
  const existing = await withSqliteRetry(() =>
    prisma.library.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        code: input.code,
      },
    }),
  );
  const data = {
    organizationId: context.user.organizationId,
    branchId: input.branchId,
    code: input.code,
    nameEn: input.nameEn,
    nameAr: input.nameAr,
    locationEn: input.locationEn ?? null,
    locationAr: input.locationAr ?? null,
    maxBorrowingLimit: input.maxBorrowingLimit,
    defaultLoanDays: input.defaultLoanDays,
    maxRenewals: input.maxRenewals,
    renewalDays: input.renewalDays,
    allowReservations: input.allowReservations,
    reservationHoldDays: input.reservationHoldDays,
    maxActiveReservations: input.maxActiveReservations,
    allowStudents: input.allowStudents,
    allowStaff: input.allowStaff,
    allowOther: input.allowOther,
    requireActiveEnrollment: input.requireActiveEnrollment,
    blockOnOverdue: input.blockOnOverdue,
    blockOnLost: input.blockOnLost,
    blockOnOpenIncident: input.blockOnOpenIncident,
    overdueGraceDays: input.overdueGraceDays,
    overdueFinePerDayMinor: input.overdueFinePerDayMinor,
    lostChargeMinor: input.lostChargeMinor ?? null,
    damagedChargeMinor: input.damagedChargeMinor ?? null,
    replacementChargeMinor: input.replacementChargeMinor ?? null,
    autoChargeOverdue: input.autoChargeOverdue,
    autoChargeLost: input.autoChargeLost,
    autoChargeDamaged: input.autoChargeDamaged,
    requireChargeApproval: input.requireChargeApproval,
    chargeCurrencyCode: input.chargeCurrencyCode ?? null,
    notes: input.notes ?? null,
    updatedBy: context.user.id,
  };

  const library = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const saved = existing
        ? await tx.library.update({ where: { id: existing.id }, data })
        : await tx.library.create({ data: { ...data, createdBy: context.user.id } });

      const openingDays = parseCsvList(input.openingDays)
        .map((day) => Number(day))
        .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
      if (openingDays.length > 0) {
        if (!input.opensAt || !input.closesAt) {
          throw libraryError(
            400,
            'opening_hours_required',
            'Opening and closing times are required',
          );
        }
        await tx.libraryOpeningHour.deleteMany({
          where: { organizationId: context.user.organizationId, libraryId: saved.id },
        });
        await tx.libraryOpeningHour.createMany({
          data: openingDays.map((day) => ({
            organizationId: context.user.organizationId,
            libraryId: saved.id,
            dayOfWeek: day,
            opensAt: input.opensAt!,
            closesAt: input.closesAt!,
            isClosed: false,
          })),
        });
      }

      await recordLibraryAudit(tx, {
        context,
        branchId: saved.branchId,
        action: LIBRARY_AUDIT_ACTIONS.libraryConfigured,
        entityType: 'library',
        entityId: saved.id,
        details: { code: saved.code, nameEn: saved.nameEn, nameAr: saved.nameAr },
      });
      return saved;
    }),
  );
  return library;
}

export async function getLibraryDashboard(context: AuthContext, branchId?: string) {
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  const where = { organizationId: context.user.organizationId, branchId: { in: branchIds } };
  const now = new Date();
  const [
    libraries,
    titles,
    copies,
    activeLoans,
    overdueLoans,
    reservations,
    openIncidents,
    charges,
  ] = await Promise.all([
    prisma.library.count({ where }),
    prisma.bookTitle.count({ where: { organizationId: context.user.organizationId } }),
    prisma.bookCopy.groupBy({
      by: ['status'],
      where,
      _count: { _all: true },
    }),
    prisma.libraryLoan.count({ where: { ...where, status: 'ACTIVE' } }),
    prisma.libraryLoan.count({ where: { ...where, status: 'ACTIVE', dueAt: { lt: now } } }),
    prisma.libraryReservation.count({
      where: { ...where, status: { in: ['WAITING', 'READY'] } },
    }),
    prisma.libraryIncident.count({
      where: { ...where, status: { in: ['OPEN', 'INVESTIGATING'] } },
    }),
    prisma.libraryCharge.count({ where: { ...where, status: 'PENDING_APPROVAL' } }),
  ]);
  return {
    libraries,
    titles,
    copies: Object.fromEntries(copies.map((row) => [row.status, row._count._all])),
    activeLoans,
    overdueLoans,
    reservations,
    openIncidents,
    charges,
  };
}
