import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { accessibleBranchIds } from './shared';

export async function getLibraryPageOptions(context: AuthContext) {
  const branchIds = await accessibleBranchIds(context);
  const [
    branches,
    libraries,
    titles,
    categories,
    borrowers,
    students,
    staff,
    copies,
    activeLoans,
    incidents,
    currencies,
  ] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          id: { in: branchIds },
          isActive: true,
        },
        orderBy: { code: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.library.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          isActive: true,
        },
        include: { branch: true },
        orderBy: [{ branchId: 'asc' }, { nameEn: 'asc' }],
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookTitle.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true, titleEn: true, titleAr: true, isbn: true },
        orderBy: { titleEn: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookCategory.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { nameEn: 'asc' },
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryBorrower.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'ACTIVE',
        },
        include: {
          student: { include: { personProfile: true } },
          library: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'ACTIVE',
        },
        include: { personProfile: true, branch: true },
        orderBy: { studentNumber: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.user.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: {
          id: true,
          nameEn: true,
          nameAr: true,
          email: true,
          employeeNumber: true,
          defaultBranchId: true,
          allBranches: true,
        },
        orderBy: { nameEn: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.bookCopy.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'AVAILABLE',
        },
        include: { title: true, library: true },
        orderBy: { barcode: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryLoan.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: 'ACTIVE',
        },
        include: {
          borrower: { include: { student: { include: { personProfile: true } } } },
          copy: { include: { title: true } },
          library: true,
        },
        orderBy: { dueAt: 'asc' },
        take: 500,
      }),
    ),
    withSqliteRetry(() =>
      prisma.libraryIncident.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId: { in: branchIds },
          status: { in: ['OPEN', 'INVESTIGATING'] },
        },
        include: {
          borrower: { include: { student: { include: { personProfile: true } } } },
          copy: { include: { title: true } },
          library: true,
        },
        orderBy: { reportedAt: 'desc' },
        take: 300,
      }),
    ),
    withSqliteRetry(() =>
      prisma.organizationCurrency.findMany({
        where: { organizationId: context.user.organizationId, isEnabled: true },
        include: { currency: true },
        orderBy: { currencyCode: 'asc' },
      }),
    ),
  ]);
  return {
    branches,
    libraries,
    titles,
    categories,
    borrowers,
    students,
    staff,
    copies,
    activeLoans,
    incidents,
    currencies,
  };
}

export type LibraryPageOptions = Awaited<ReturnType<typeof getLibraryPageOptions>>;

export function borrowerLabel(
  borrower: LibraryPageOptions['borrowers'][number],
  locale: 'en' | 'ar',
): string {
  if (borrower.student) {
    return `${borrower.student.studentNumber} — ${
      locale === 'ar'
        ? (borrower.student.personProfile.nameAr ?? borrower.student.personProfile.nameEn)
        : borrower.student.personProfile.nameEn
    }`;
  }
  return borrower.userId ?? borrower.id;
}

export function titleLabel(
  title: { titleEn: string; titleAr: string; isbn?: string | null },
  locale: 'en' | 'ar',
): string {
  return `${locale === 'ar' ? title.titleAr : title.titleEn}${title.isbn ? ` · ${title.isbn}` : ''}`;
}
