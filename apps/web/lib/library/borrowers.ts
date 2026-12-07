import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_AUDIT_ACTIONS, LIBRARY_PERMISSIONS } from './constants';
import type { BorrowerInput } from './schemas';
import {
  accessibleBranchIds,
  libraryError,
  pageParams,
  recordLibraryAudit,
  requireBranch,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.borrowersView)) {
    throw libraryError(403, 'forbidden', 'You cannot view library borrowers');
  }
}

function assertManage(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.borrowersManage)) {
    throw libraryError(403, 'forbidden', 'You cannot manage library borrowers');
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

export async function listBorrowers(
  context: AuthContext,
  query: {
    branchId?: string;
    libraryId?: string;
    borrowerType?: string;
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
    ...(query.borrowerType ? { borrowerType: query.borrowerType } : {}),
    ...(query.status ? { status: query.status } : {}),
    ...(q
      ? {
          OR: [
            { student: { studentNumber: { contains: q } } },
            { student: { personProfile: { nameEn: { contains: q } } } },
            { student: { personProfile: { nameAr: { contains: q } } } },
            { userId: { contains: q } },
          ],
        }
      : {}),
  };
  const [items, total] = await Promise.all([
    withSqliteRetry(() =>
      prisma.libraryBorrower.findMany({
        where,
        include: {
          library: true,
          student: { include: { personProfile: true } },
          _count: {
            select: {
              loans: true,
              reservations: true,
              incidents: true,
              charges: true,
            },
          },
        },
        orderBy: [{ createdAt: 'desc' }],
        skip,
        take,
      }),
    ),
    withSqliteRetry(() => prisma.libraryBorrower.count({ where })),
  ]);
  const names = await userNames(items.map((item) => item.userId).filter(Boolean) as string[]);
  return {
    items: items.map((item) => ({
      ...item,
      user: item.userId ? (names.get(item.userId) ?? null) : null,
    })),
    total,
    page,
    pageSize,
  };
}

export async function getBorrower(context: AuthContext, borrowerId: string) {
  assertView(context);
  const borrower = await withSqliteRetry(() =>
    prisma.libraryBorrower.findFirst({
      where: { id: borrowerId, organizationId: context.user.organizationId },
      include: {
        library: true,
        student: { include: { personProfile: true, branch: true } },
        loans: {
          include: { copy: { include: { title: true } } },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        reservations: {
          include: { title: true },
          orderBy: { createdAt: 'desc' },
          take: 50,
        },
        incidents: { orderBy: { createdAt: 'desc' }, take: 50 },
        charges: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    }),
  );
  if (!borrower) throw libraryError(404, 'borrower_not_found', 'Library borrower was not found');
  await requireBranch(context, borrower.branchId);
  const user = borrower.userId
    ? await withSqliteRetry(() =>
        prisma.user.findUnique({
          where: { id: borrower.userId! },
          select: { id: true, nameEn: true, nameAr: true, email: true, employeeNumber: true },
        }),
      )
    : null;
  return { ...borrower, user };
}

export async function registerBorrower(context: AuthContext, input: BorrowerInput) {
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

  if (input.borrowerType === 'STUDENT') {
    if (!input.studentId) throw libraryError(400, 'student_required', 'A student is required');
    const student = await withSqliteRetry(() =>
      prisma.student.findFirst({
        where: {
          id: input.studentId!,
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          status: 'ACTIVE',
        },
        include: { personProfile: true },
      }),
    );
    if (!student)
      throw libraryError(404, 'student_not_found', 'Active student was not found in this branch');
    const borrower = await withSqliteRetry(() =>
      prisma.libraryBorrower.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          libraryId: input.libraryId,
          borrowerKey: `STUDENT:${student.id}`,
          borrowerType: 'STUDENT',
          studentId: student.id,
          status: 'ACTIVE',
          notes: input.notes ?? null,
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
          'duplicate_borrower',
          'This student is already registered in this library',
        );
      }
      throw error;
    });
    await recordLibraryAudit(prisma, {
      context,
      branchId: input.branchId,
      action: LIBRARY_AUDIT_ACTIONS.borrowerRegistered,
      entityType: 'library_borrower',
      entityId: borrower.id,
      details: { borrowerType: 'STUDENT', studentId: student.id },
    });
    return borrower;
  }

  if (!input.userId) throw libraryError(400, 'user_required', 'A staff user is required');
  const user = await withSqliteRetry(() =>
    prisma.user.findFirst({
      where: { id: input.userId!, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!user) throw libraryError(404, 'user_not_found', 'Active staff user was not found');
  const branchAccess = await withSqliteRetry(() =>
    prisma.userBranchAccess.findMany({
      where: { organizationId: context.user.organizationId, userId: user.id },
      select: { branchId: true },
    }),
  );
  const hasBranch =
    user.allBranches ||
    user.defaultBranchId === input.branchId ||
    branchAccess.some((access) => access.branchId === input.branchId);
  if (!hasBranch) {
    throw libraryError(
      400,
      'user_branch_mismatch',
      'The staff user is not assigned to this branch',
    );
  }
  const borrower = await withSqliteRetry(() =>
    prisma.libraryBorrower.create({
      data: {
        organizationId: context.user.organizationId,
        branchId: input.branchId,
        libraryId: input.libraryId,
        borrowerKey: `USER:${user.id}`,
        borrowerType: input.borrowerType,
        userId: user.id,
        status: 'ACTIVE',
        notes: input.notes ?? null,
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
        'duplicate_borrower',
        'This staff user is already registered in this library',
      );
    }
    throw error;
  });
  await recordLibraryAudit(prisma, {
    context,
    branchId: input.branchId,
    action: LIBRARY_AUDIT_ACTIONS.borrowerRegistered,
    entityType: 'library_borrower',
    entityId: borrower.id,
    details: { borrowerType: input.borrowerType, userId: user.id },
  });
  return borrower;
}

export async function updateBorrowerStatus(
  context: AuthContext,
  borrowerId: string,
  input: { status: string; reason: string },
) {
  assertManage(context);
  const borrower = await getBorrower(context, borrowerId);
  const updated = await withSqliteRetry(() =>
    prisma.libraryBorrower.update({
      where: { id: borrowerId },
      data: {
        status: input.status,
        suspendedReason: input.status === 'SUSPENDED' ? input.reason : null,
        suspendedAt: input.status === 'SUSPENDED' ? new Date() : null,
        suspendedBy: input.status === 'SUSPENDED' ? context.user.id : null,
        updatedBy: context.user.id,
      },
    }),
  );
  await recordLibraryAudit(prisma, {
    context,
    branchId: borrower.branchId,
    action: LIBRARY_AUDIT_ACTIONS.borrowerStatusChanged,
    entityType: 'library_borrower',
    entityId: borrowerId,
    details: { fromStatus: borrower.status, toStatus: updated.status, reason: input.reason },
  });
  return updated;
}

export async function getBorrowerEligibility(
  context: AuthContext,
  borrowerId: string,
  libraryId: string,
) {
  const borrower = await withSqliteRetry(() =>
    prisma.libraryBorrower.findFirst({
      where: {
        id: borrowerId,
        organizationId: context.user.organizationId,
        libraryId,
      },
      include: {
        library: true,
        student: { include: { personProfile: true } },
      },
    }),
  );
  if (!borrower) throw libraryError(404, 'borrower_not_found', 'Library borrower was not found');
  await requireBranch(context, borrower.branchId);
  const library = borrower.library;
  const reasons: string[] = [];
  if (!library.isActive) reasons.push('library_inactive');
  if (borrower.status !== 'ACTIVE') reasons.push('borrower_not_active');
  if (borrower.borrowerType === 'STUDENT' && !library.allowStudents)
    reasons.push('students_not_allowed');
  if (
    borrower.borrowerType !== 'STUDENT' &&
    borrower.borrowerType !== 'OTHER' &&
    !library.allowStaff
  ) {
    reasons.push('staff_not_allowed');
  }
  if (borrower.borrowerType === 'OTHER' && !library.allowOther) reasons.push('other_not_allowed');
  if (borrower.borrowerType === 'STUDENT' && library.requireActiveEnrollment) {
    const enrollment = await withSqliteRetry(() =>
      prisma.studentEnrollment.findFirst({
        where: {
          organizationId: context.user.organizationId,
          studentId: borrower.studentId!,
          branchId: borrower.branchId,
          status: 'ACTIVE',
        },
        select: { id: true },
      }),
    );
    if (!enrollment) reasons.push('no_active_enrollment');
  }
  if (borrower.borrowerType !== 'STUDENT' && borrower.userId) {
    const user = await withSqliteRetry(() =>
      prisma.user.findFirst({
        where: { id: borrower.userId!, organizationId: context.user.organizationId },
        select: { isActive: true },
      }),
    );
    if (!user?.isActive) reasons.push('staff_inactive');
  }
  const now = new Date();
  const [activeLoans, overdueLoans, lostIncidents, openIncidents] = await Promise.all([
    withSqliteRetry(() =>
      prisma.libraryLoan.count({
        where: {
          organizationId: context.user.organizationId,
          borrowerId,
          status: 'ACTIVE',
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryLoan.count({
        where: {
          organizationId: context.user.organizationId,
          borrowerId,
          status: 'ACTIVE',
          dueAt: { lt: now },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryIncident.count({
        where: {
          organizationId: context.user.organizationId,
          borrowerId,
          type: 'LOST',
          status: { in: ['OPEN', 'INVESTIGATING'] },
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryIncident.count({
        where: {
          organizationId: context.user.organizationId,
          borrowerId,
          status: { in: ['OPEN', 'INVESTIGATING'] },
        },
      }),
    ),
  ]);
  if (activeLoans >= library.maxBorrowingLimit) reasons.push('borrowing_limit_reached');
  if (library.blockOnOverdue && overdueLoans > 0) reasons.push('overdue_loans');
  if (library.blockOnLost && lostIncidents > 0) reasons.push('lost_book_incident');
  if (library.blockOnOpenIncident && openIncidents > 0) reasons.push('open_incident');
  return {
    eligible: reasons.length === 0,
    reasons,
    activeLoans,
    overdueLoans,
    lostIncidents,
    openIncidents,
    borrower,
  };
}

export async function searchBorrowerCandidates(context: AuthContext, q: string, branchId: string) {
  assertManage(context);
  await requireBranch(context, branchId);
  const query = q.trim();
  if (!query) return { students: [], users: [] };
  const [students, users] = await Promise.all([
    withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId,
          status: 'ACTIVE',
          OR: [
            { studentNumber: { contains: query } },
            { personProfile: { nameEn: { contains: query } } },
            { personProfile: { nameAr: { contains: query } } },
          ],
        },
        include: { personProfile: true },
        take: 25,
      }),
    ),
    withSqliteRetry(() =>
      prisma.user.findMany({
        where: {
          organizationId: context.user.organizationId,
          isActive: true,
          OR: [
            { nameEn: { contains: query } },
            { nameAr: { contains: query } },
            { email: { contains: query } },
            { employeeNumber: { contains: query } },
          ],
        },
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          email: true,
          employeeNumber: true,
          defaultBranchId: true,
          allBranches: true,
          branchAccess: { select: { branchId: true } },
        },
        take: 25,
      }),
    ),
  ]);
  return {
    students,
    users: users.filter(
      (user) =>
        user.allBranches ||
        user.defaultBranchId === branchId ||
        user.branchAccess.some((access) => access.branchId === branchId),
    ),
  };
}
