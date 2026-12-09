import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { hasPermission } from '../security/authorization';
import { accessibleBranchIds } from '../reporting/shared';

export interface GlobalSearchItem {
  id: string;
  labelEn: string;
  labelAr: string;
  metaEn: string;
  metaAr: string;
  href: string;
}

export interface GlobalSearchGroup {
  key: string;
  labelEn: string;
  labelAr: string;
  items: GlobalSearchItem[];
}

export type GlobalSearchNote = 'min_length' | 'no_branch' | 'no_results';

export interface GlobalSearchResult {
  query: string;
  generatedAt: string;
  groups: GlobalSearchGroup[];
  note: string | null;
  noteKey: GlobalSearchNote | null;
}

const LIMIT = 5;

export async function getGlobalSearch(
  context: AuthContext,
  rawQuery: string,
): Promise<GlobalSearchResult> {
  const query = rawQuery.trim();
  if (query.length < 2) {
    return {
      query,
      generatedAt: new Date().toISOString(),
      groups: [],
      note: 'Enter at least two characters to search.',
      noteKey: 'min_length',
    };
  }
  const branchIds = await accessibleBranchIds(context);
  if (branchIds.length === 0) {
    return {
      query,
      generatedAt: new Date().toISOString(),
      groups: [],
      note: 'No accessible branch is available.',
      noteKey: 'no_branch',
    };
  }
  const branch = { organizationId: context.user.organizationId, branchId: { in: branchIds } };
  const groups: GlobalSearchGroup[] = [];

  if (hasPermission(context, 'student.profile.view')) {
    const rows = await withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          ...branch,
          OR: [
            { studentNumber: { contains: query } },
            { personProfile: { nameEn: { contains: query } } },
            { personProfile: { nameAr: { contains: query } } },
          ],
        },
        select: {
          id: true,
          studentNumber: true,
          personProfile: { select: { nameEn: true, nameAr: true } },
          branch: { select: { nameEn: true, nameAr: true } },
        },
        take: LIMIT,
      }),
    );
    groups.push({
      key: 'students',
      labelEn: 'Students',
      labelAr: 'الطلاب',
      items: rows.map((row) => ({
        id: row.id,
        labelEn: row.personProfile.nameEn,
        labelAr: row.personProfile.nameAr ?? row.personProfile.nameEn,
        metaEn: `${row.studentNumber} · ${row.branch.nameEn}`,
        metaAr: `${row.studentNumber} · ${row.branch.nameAr}`,
        href: `/admin/students/${row.id}`,
      })),
    });
  }

  if (hasPermission(context, 'hr.employee.view')) {
    const rows = await withSqliteRetry(() =>
      prisma.hrEmployee.findMany({
        where: {
          ...branch,
          OR: [
            { employeeNumber: { contains: query } },
            { nameEn: { contains: query } },
            { nameAr: { contains: query } },
          ],
        },
        select: {
          id: true,
          employeeNumber: true,
          nameEn: true,
          nameAr: true,
          branch: { select: { nameEn: true, nameAr: true } },
        },
        take: LIMIT,
      }),
    );
    groups.push({
      key: 'employees',
      labelEn: 'Employees',
      labelAr: 'الموظفون',
      items: rows.map((row) => ({
        id: row.id,
        labelEn: row.nameEn,
        labelAr: row.nameAr ?? row.nameEn,
        metaEn: `${row.employeeNumber} · ${row.branch.nameEn}`,
        metaAr: `${row.employeeNumber} · ${row.branch.nameAr}`,
        href: `/admin/hr/employees/${row.id}`,
      })),
    });
  }

  if (hasPermission(context, 'security.user.view')) {
    const branchScope = context.allBranches
      ? {}
      : {
          OR: [
            { defaultBranchId: { in: branchIds } },
            { branchAccess: { some: { branchId: { in: branchIds } } } },
          ],
        };
    const rows = await withSqliteRetry(() =>
      prisma.user.findMany({
        where: {
          organizationId: context.user.organizationId,
          AND: [
            {
              OR: [
                { email: { contains: query } },
                { nameEn: { contains: query } },
                { nameAr: { contains: query } },
              ],
            },
            branchScope,
          ],
        },
        select: { id: true, email: true, nameEn: true, nameAr: true },
        take: LIMIT,
      }),
    );
    groups.push({
      key: 'users',
      labelEn: 'User accounts',
      labelAr: 'حسابات المستخدمين',
      items: rows.map((row) => ({
        id: row.id,
        labelEn: row.nameEn,
        labelAr: row.nameAr ?? row.nameEn,
        metaEn: row.email,
        metaAr: row.email,
        href: `/admin/users/${row.id}`,
      })),
    });
  }

  if (hasPermission(context, 'finance.invoice.view')) {
    const rows = await withSqliteRetry(() =>
      prisma.invoice.findMany({
        where: {
          ...branch,
          OR: [{ invoiceNumber: { contains: query } }],
        },
        select: {
          id: true,
          invoiceNumber: true,
          status: true,
          branch: { select: { nameEn: true, nameAr: true } },
        },
        take: LIMIT,
      }),
    );
    groups.push({
      key: 'invoices',
      labelEn: 'Invoices',
      labelAr: 'الفواتير',
      items: rows.map((row) => ({
        id: row.id,
        labelEn: row.invoiceNumber,
        labelAr: row.invoiceNumber,
        metaEn: `${row.status} · ${row.branch.nameEn}`,
        metaAr: `${row.status} · ${row.branch.nameAr}`,
        href: `/admin/finance/invoices?search=${encodeURIComponent(row.invoiceNumber)}`,
      })),
    });
  }

  if (hasPermission(context, 'documents.document.view')) {
    const rows = await withSqliteRetry(() =>
      prisma.document.findMany({
        where: {
          ...branch,
          isArchived: false,
          OR: [
            { reference: { contains: query } },
            { titleEn: { contains: query } },
            { titleAr: { contains: query } },
          ],
        },
        select: { id: true, reference: true, titleEn: true, titleAr: true },
        take: LIMIT,
      }),
    );
    groups.push({
      key: 'documents',
      labelEn: 'Documents',
      labelAr: 'المستندات',
      items: rows.map((row) => ({
        id: row.id,
        labelEn: row.titleEn,
        labelAr: row.titleAr,
        metaEn: row.reference,
        metaAr: row.reference,
        href: `/admin/documents/${row.id}`,
      })),
    });
  }

  if (hasPermission(context, 'library.catalog.view')) {
    const rows = await withSqliteRetry(() =>
      prisma.bookTitle.findMany({
        where: {
          organizationId: context.user.organizationId,
          OR: [
            { titleEn: { contains: query } },
            { titleAr: { contains: query } },
            { isbn: { contains: query } },
          ],
        },
        select: { id: true, titleEn: true, titleAr: true, isbn: true },
        take: LIMIT,
      }),
    );
    groups.push({
      key: 'library',
      labelEn: 'Library catalog',
      labelAr: 'فهرس المكتبة',
      items: rows.map((row) => ({
        id: row.id,
        labelEn: row.titleEn,
        labelAr: row.titleAr,
        metaEn: row.isbn ?? '',
        metaAr: row.isbn ?? '',
        href: `/admin/library/catalog?search=${encodeURIComponent(query)}`,
      })),
    });
  }

  const visibleGroups = groups.filter((group) => group.items.length > 0);
  return {
    query,
    generatedAt: new Date().toISOString(),
    groups: visibleGroups,
    note:
      visibleGroups.length === 0
        ? 'No permitted records matched. Search does not bypass branch, role, or confidentiality restrictions.'
        : null,
    noteKey: visibleGroups.length === 0 ? 'no_results' : null,
  };
}
