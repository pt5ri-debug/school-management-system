import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_AUDIT_ACTIONS, LIBRARY_PERMISSIONS } from './constants';
import type { CopyInput } from './schemas';
import {
  accessibleBranchIds,
  libraryError,
  nextLibraryNumber,
  pageParams,
  recordLibraryAudit,
  requireBranch,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.copiesView)) {
    throw libraryError(403, 'forbidden', 'You cannot view library copies');
  }
}

function assertManage(context: AuthContext) {
  if (
    !hasPermission(context, LIBRARY_PERMISSIONS.copiesManage) &&
    !hasPermission(context, LIBRARY_PERMISSIONS.inventoryManage)
  ) {
    throw libraryError(403, 'forbidden', 'You cannot manage library copies');
  }
}

export async function listCopies(
  context: AuthContext,
  query: {
    branchId?: string;
    libraryId?: string;
    titleId?: string;
    status?: string;
    q?: string;
    page?: number;
    pageSize?: number;
  },
) {
  assertView(context);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const q = query.q?.trim();
  const where = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.libraryId ? { libraryId: query.libraryId } : {}),
    ...(query.titleId ? { titleId: query.titleId } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(q
      ? {
          OR: [
            { barcode: { contains: q } },
            { copyNumber: { contains: q } },
            { title: { titleEn: { contains: q } } },
            { title: { titleAr: { contains: q } } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.bookCopy.findMany({
        where,
        include: { title: true, library: true, branch: true },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.bookCopy.count({ where })),
  ]);
  return { items, total, page, pageSize };
}

export async function getCopy(context: AuthContext, copyId: string) {
  assertView(context);
  const copy = await withSqliteRetry(() =>
    prisma.bookCopy.findFirst({
      where: { id: copyId, organizationId: context.user.organizationId },
      include: {
        title: true,
        library: true,
        branch: true,
        statusHistory: { orderBy: { createdAt: 'desc' }, take: 50 },
        loans: {
          include: { borrower: { include: { student: { include: { personProfile: true } } } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
        incidents: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    }),
  );
  if (!copy) throw libraryError(404, 'copy_not_found', 'Book copy was not found');
  await requireBranch(context, copy.branchId);
  return copy;
}

export async function createCopy(context: AuthContext, input: CopyInput) {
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
  const title = await withSqliteRetry(() =>
    prisma.bookTitle.findFirst({
      where: { id: input.titleId, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!title) throw libraryError(404, 'title_not_found', 'Catalog title was not found');

  const copy = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const copyNumber =
        input.copyNumber?.trim() ||
        (await nextLibraryNumber(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          prefix: 'COPY',
        }));
      const barcode = input.barcode?.trim() || `${library.code}-${copyNumber}`;
      const created = await tx.bookCopy.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          titleId: input.titleId,
          copyNumber,
          barcode,
          shelfLocation: input.shelfLocation ?? title.shelfLocation ?? null,
          acquisitionDate: input.acquisitionDate ?? title.acquisitionDate ?? null,
          acquisitionSource: input.acquisitionSource ?? title.acquisitionSource ?? null,
          acquisitionCostMinor: input.acquisitionCostMinor ?? title.acquisitionCostMinor ?? null,
          currencyCode: input.currencyCode ?? title.currencyCode ?? null,
          status: input.status ?? 'AVAILABLE',
          condition: input.condition ?? 'GOOD',
          notes: input.notes ?? null,
          createdBy: context.user.id,
        },
      });
      await tx.bookCopyStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          copyId: created.id,
          fromStatus: null,
          toStatus: created.status,
          condition: created.condition,
          reason: 'Initial copy registration',
          changedBy: context.user.id,
        },
      });
      await recordLibraryAudit(tx, {
        context,
        branchId: input.branchId,
        action: LIBRARY_AUDIT_ACTIONS.copyCreated,
        entityType: 'book_copy',
        entityId: created.id,
        details: { barcode: created.barcode, copyNumber: created.copyNumber },
      });
      return created;
    }),
  ).catch((error: unknown) => {
    if (
      error &&
      typeof error === 'object' &&
      'code' in error &&
      (error as { code?: string }).code === 'P2002'
    ) {
      throw libraryError(409, 'duplicate_copy', 'Barcode or copy number already exists');
    }
    throw error;
  });
  return copy;
}

export async function updateCopyStatus(
  context: AuthContext,
  copyId: string,
  input: { status: string; condition?: string; reason: string },
) {
  assertManage(context);
  const copy = await getCopy(context, copyId);
  if (copy.status === input.status && (!input.condition || copy.condition === input.condition)) {
    throw libraryError(400, 'no_change', 'The copy already has the requested status');
  }
  const updated = await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const result = await tx.bookCopy.updateMany({
        where: {
          id: copyId,
          organizationId: context.user.organizationId,
          version: copy.version,
        },
        data: {
          status: input.status,
          ...(input.condition ? { condition: input.condition } : {}),
          version: { increment: 1 },
          updatedBy: context.user.id,
        },
      });
      if (result.count !== 1) {
        throw libraryError(409, 'copy_conflict', 'The copy was changed by another user');
      }
      const changed = await tx.bookCopy.findUniqueOrThrow({ where: { id: copyId } });
      await tx.bookCopyStatusHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: changed.branchId,
          libraryId: changed.libraryId,
          copyId,
          fromStatus: copy.status,
          toStatus: changed.status,
          condition: changed.condition,
          reason: input.reason,
          changedBy: context.user.id,
        },
      });
      await recordLibraryAudit(tx, {
        context,
        branchId: changed.branchId,
        action: LIBRARY_AUDIT_ACTIONS.copyStatusChanged,
        entityType: 'book_copy',
        entityId: copyId,
        details: { fromStatus: copy.status, toStatus: changed.status, reason: input.reason },
      });
      return changed;
    }),
  );
  return updated;
}

export async function getInventorySummary(context: AuthContext, branchId?: string) {
  assertView(context);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  const [byStatus, byBranch, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.bookCopy.groupBy({
        by: ['status'],
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        _count: { _all: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookCopy.groupBy({
        by: ['branchId'],
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
        _count: { _all: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookCopy.count({
        where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      }),
    ),
  ]);
  return { total, byStatus, byBranch };
}
