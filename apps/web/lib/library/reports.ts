import 'server-only';
import { prisma } from '../db';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_PERMISSIONS, type LibraryReportType } from './constants';
import type { ReportQueryInput } from './schemas';
import {
  accessibleBranchIds,
  addDays,
  dateOnly,
  libraryError,
  pageParams,
  requireBranch,
} from './shared';

function assertView(context: AuthContext) {
  if (!hasPermission(context, LIBRARY_PERMISSIONS.reportsView)) {
    throw libraryError(403, 'forbidden', 'You cannot view library reports');
  }
}

export interface LibraryReport {
  type: LibraryReportType;
  columns: Array<{ key: string; labelEn: string; labelAr: string }>;
  rows: Array<Record<string, unknown>>;
  total: number;
  page: number;
  pageSize: number;
}

function date(value: Date | null | undefined): string {
  return value ? value.toISOString().slice(0, 10) : '';
}

function borrowerLabel(borrower: {
  student: {
    personProfile: { nameEn: string; nameAr: string | null };
    studentNumber: string;
  } | null;
  userId: string | null;
}) {
  return borrower.student
    ? `${borrower.student.studentNumber} — ${borrower.student.personProfile.nameEn}`
    : (borrower.userId ?? '—');
}

export async function runLibraryReport(
  context: AuthContext,
  query: ReportQueryInput,
): Promise<LibraryReport> {
  assertView(context);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const { skip, take, page, pageSize } = pageParams(query.page, query.pageSize);
  const base = {
    organizationId: context.user.organizationId,
    branchId: { in: branchIds },
    ...(query.libraryId ? { libraryId: query.libraryId } : {}),
  };
  const from = query.from ? dateOnly(query.from) : undefined;
  const to = query.to ? addDays(dateOnly(query.to), 1) : undefined;
  const now = new Date();

  switch (query.type) {
    case 'CATALOG': {
      const where = {
        organizationId: context.user.organizationId,
        ...(query.categoryId ? { categories: { some: { categoryId: query.categoryId } } } : {}),
        ...(query.status ? { isActive: query.status === 'ACTIVE' } : {}),
        ...(query.branchId ? { copies: { some: { branchId: query.branchId } } } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.bookTitle.findMany({
          where,
          include: {
            authors: { include: { author: true }, orderBy: { position: 'asc' } },
            categories: { include: { category: true } },
            copies: { select: { status: true } },
          },
          orderBy: { titleEn: 'asc' },
          skip,
          take,
        }),
        prisma.bookTitle.count({ where }),
      ]);
      return {
        type: query.type,
        columns: [
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'isbn', labelEn: 'ISBN', labelAr: 'ISBN' },
          { key: 'authors', labelEn: 'Authors', labelAr: 'المؤلفون' },
          { key: 'categories', labelEn: 'Categories', labelAr: 'التصنيفات' },
          { key: 'copies', labelEn: 'Copies', labelAr: 'النسخ' },
          { key: 'available', labelEn: 'Available', labelAr: 'المتاح' },
        ],
        rows: items.map((item) => ({
          title: item.titleEn,
          isbn: item.isbn ?? '',
          authors: item.authors.map((link) => link.author.nameEn).join(', '),
          categories: item.categories.map((link) => link.category.nameEn).join(', '),
          copies: item.copies.length,
          available: item.copies.filter((copy) => copy.status === 'AVAILABLE').length,
        })),
        total,
        page,
        pageSize,
      };
    }
    case 'AVAILABLE_COPIES':
    case 'BORROWED':
    case 'OVERDUE':
    case 'LOST':
    case 'DAMAGED': {
      if (query.type === 'AVAILABLE_COPIES') {
        const where = { ...base, status: 'AVAILABLE' };
        const [items, total] = await Promise.all([
          prisma.bookCopy.findMany({
            where,
            include: { title: true, library: true },
            orderBy: { barcode: 'asc' },
            skip,
            take,
          }),
          prisma.bookCopy.count({ where }),
        ]);
        return {
          type: query.type,
          columns: [
            { key: 'barcode', labelEn: 'Barcode', labelAr: 'الباركود' },
            { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
            { key: 'copyNumber', labelEn: 'Copy', labelAr: 'النسخة' },
            { key: 'shelf', labelEn: 'Shelf', labelAr: 'الرف' },
            { key: 'library', labelEn: 'Library', labelAr: 'المكتبة' },
          ],
          rows: items.map((item) => ({
            barcode: item.barcode,
            title: item.title.titleEn,
            copyNumber: item.copyNumber,
            shelf: item.shelfLocation ?? '',
            library: item.library.nameEn,
          })),
          total,
          page,
          pageSize,
        };
      }
      if (query.type === 'BORROWED' || query.type === 'OVERDUE') {
        const where = {
          ...base,
          status: 'ACTIVE',
          ...(query.type === 'OVERDUE' ? { dueAt: { lt: now } } : {}),
        };
        const [items, total] = await Promise.all([
          prisma.libraryLoan.findMany({
            where,
            include: {
              copy: { include: { title: true } },
              borrower: { include: { student: { include: { personProfile: true } } } },
            },
            orderBy: { dueAt: 'asc' },
            skip,
            take,
          }),
          prisma.libraryLoan.count({ where }),
        ]);
        return {
          type: query.type,
          columns: [
            { key: 'loan', labelEn: 'Loan', labelAr: 'الإعارة' },
            { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
            { key: 'borrower', labelEn: 'Borrower', labelAr: 'المستعير' },
            { key: 'borrowed', labelEn: 'Borrowed', labelAr: 'تاريخ الإعارة' },
            { key: 'due', labelEn: 'Due', labelAr: 'الاستحقاق' },
          ],
          rows: items.map((item) => ({
            loan: item.loanNumber,
            title: item.copy.title.titleEn,
            borrower: borrowerLabel(item.borrower),
            borrowed: date(item.borrowedAt),
            due: date(item.dueAt),
          })),
          total,
          page,
          pageSize,
        };
      }
      const where = {
        ...base,
        ...(query.type === 'LOST' ? { type: 'LOST' } : { type: 'DAMAGED' }),
        ...(query.status ? { status: query.status } : {}),
        ...(from ? { reportedAt: { gte: from } } : {}),
        ...(to ? { reportedAt: { lt: to } } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.libraryIncident.findMany({
          where,
          include: {
            copy: { include: { title: true } },
            borrower: { include: { student: { include: { personProfile: true } } } },
          },
          orderBy: { reportedAt: 'desc' },
          skip,
          take,
        }),
        prisma.libraryIncident.count({ where }),
      ]);
      return {
        type: query.type,
        columns: [
          { key: 'incident', labelEn: 'Incident', labelAr: 'الحادث' },
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'borrower', labelEn: 'Borrower', labelAr: 'المستعير' },
          { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
          { key: 'reported', labelEn: 'Reported', labelAr: 'تاريخ الإبلاغ' },
        ],
        rows: items.map((item) => ({
          incident: item.id,
          title: item.copy.title.titleEn,
          borrower: item.borrower ? borrowerLabel(item.borrower) : '',
          status: item.status,
          reported: date(item.reportedAt),
        })),
        total,
        page,
        pageSize,
      };
    }
    case 'RESERVATIONS': {
      const where = {
        ...base,
        status: query.status ?? 'WAITING',
      };
      const [items, total] = await Promise.all([
        prisma.libraryReservation.findMany({
          where,
          include: {
            title: true,
            borrower: { include: { student: { include: { personProfile: true } } } },
          },
          orderBy: { reservedAt: 'asc' },
          skip,
          take,
        }),
        prisma.libraryReservation.count({ where }),
      ]);
      return {
        type: query.type,
        columns: [
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'borrower', labelEn: 'Borrower', labelAr: 'المستعير' },
          { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
          { key: 'reserved', labelEn: 'Reserved', labelAr: 'تاريخ الحجز' },
          { key: 'expires', labelEn: 'Expires', labelAr: 'الانتهاء' },
        ],
        rows: items.map((item) => ({
          title: item.title.titleEn,
          borrower: borrowerLabel(item.borrower),
          status: item.status,
          reserved: date(item.reservedAt),
          expires: date(item.expiresAt),
        })),
        total,
        page,
        pageSize,
      };
    }
    case 'INVENTORY': {
      const groups = await prisma.bookCopy.groupBy({
        by: ['branchId', 'libraryId', 'status'],
        where: base,
        _count: { _all: true },
      });
      const rows = groups.map((group) => ({
        branchId: group.branchId,
        libraryId: group.libraryId,
        status: group.status,
        count: group._count._all,
      }));
      return {
        type: query.type,
        columns: [
          { key: 'branchId', labelEn: 'Branch', labelAr: 'الفرع' },
          { key: 'libraryId', labelEn: 'Library', labelAr: 'المكتبة' },
          { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
          { key: 'count', labelEn: 'Copies', labelAr: 'النسخ' },
        ],
        rows: rows.slice(skip, skip + take),
        total: rows.length,
        page,
        pageSize,
      };
    }
    case 'STUDENT_HISTORY':
    case 'STAFF_HISTORY': {
      const where = {
        ...base,
        borrower: {
          borrowerType: query.type === 'STUDENT_HISTORY' ? 'STUDENT' : { not: 'STUDENT' },
          ...(query.studentId ? { studentId: query.studentId } : {}),
        },
        ...(from ? { borrowedAt: { gte: from } } : {}),
        ...(to ? { borrowedAt: { lt: to } } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.libraryLoan.findMany({
          where,
          include: {
            copy: { include: { title: true } },
            borrower: { include: { student: { include: { personProfile: true } } } },
          },
          orderBy: { borrowedAt: 'desc' },
          skip,
          take,
        }),
        prisma.libraryLoan.count({ where }),
      ]);
      return {
        type: query.type,
        columns: [
          { key: 'borrower', labelEn: 'Borrower', labelAr: 'المستعير' },
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'borrowed', labelEn: 'Borrowed', labelAr: 'الإعارة' },
          { key: 'due', labelEn: 'Due', labelAr: 'الاستحقاق' },
          { key: 'returned', labelEn: 'Returned', labelAr: 'الإرجاع' },
          { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
        ],
        rows: items.map((item) => ({
          borrower: borrowerLabel(item.borrower),
          title: item.copy.title.titleEn,
          borrowed: date(item.borrowedAt),
          due: date(item.dueAt),
          returned: date(item.returnedAt),
          status: item.status,
        })),
        total,
        page,
        pageSize,
      };
    }
    case 'MOST_BORROWED': {
      const groups = await prisma.libraryLoan.groupBy({
        by: ['copyId'],
        where: base,
        _count: { _all: true },
        orderBy: { _count: { copyId: 'desc' } },
        take: 100,
      });
      const copies = await prisma.bookCopy.findMany({
        where: { id: { in: groups.map((group) => group.copyId) } },
        include: { title: true },
      });
      const byTitle = new Map<string, { title: string; count: number }>();
      for (const group of groups) {
        const copy = copies.find((item) => item.id === group.copyId);
        if (!copy) continue;
        const current = byTitle.get(copy.titleId);
        byTitle.set(copy.titleId, {
          title: copy.title.titleEn,
          count: (current?.count ?? 0) + group._count._all,
        });
      }
      const rows = [...byTitle.values()].sort((a, b) => b.count - a.count);
      return {
        type: query.type,
        columns: [
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'count', labelEn: 'Loans', labelAr: 'الإعارات' },
        ],
        rows: rows.slice(skip, skip + take),
        total: rows.length,
        page,
        pageSize,
      };
    }
    case 'UNUSED_INVENTORY': {
      const copies = await prisma.bookCopy.findMany({
        where: { ...base, loans: { none: {} } },
        include: { title: true },
        orderBy: { createdAt: 'asc' },
        skip,
        take,
      });
      const total = await prisma.bookCopy.count({ where: { ...base, loans: { none: {} } } });
      return {
        type: query.type,
        columns: [
          { key: 'barcode', labelEn: 'Barcode', labelAr: 'الباركود' },
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
        ],
        rows: copies.map((copy) => ({
          barcode: copy.barcode,
          title: copy.title.titleEn,
          status: copy.status,
        })),
        total,
        page,
        pageSize,
      };
    }
    case 'ACTIVITY': {
      const where = {
        ...base,
        ...(from ? { borrowedAt: { gte: from } } : {}),
        ...(to ? { borrowedAt: { lt: to } } : {}),
      };
      const [loans, total] = await Promise.all([
        prisma.libraryLoan.findMany({
          where,
          include: {
            copy: { include: { title: true } },
            borrower: { include: { student: { include: { personProfile: true } } } },
          },
          orderBy: { borrowedAt: 'desc' },
          skip,
          take,
        }),
        prisma.libraryLoan.count({ where }),
      ]);
      return {
        type: query.type,
        columns: [
          { key: 'loan', labelEn: 'Loan', labelAr: 'الإعارة' },
          { key: 'title', labelEn: 'Title', labelAr: 'العنوان' },
          { key: 'borrower', labelEn: 'Borrower', labelAr: 'المستعير' },
          { key: 'borrowed', labelEn: 'Borrowed', labelAr: 'الإعارة' },
          { key: 'returned', labelEn: 'Returned', labelAr: 'الإرجاع' },
        ],
        rows: loans.map((loan) => ({
          loan: loan.loanNumber,
          title: loan.copy.title.titleEn,
          borrower: borrowerLabel(loan.borrower),
          borrowed: date(loan.borrowedAt),
          returned: date(loan.returnedAt),
        })),
        total,
        page,
        pageSize,
      };
    }
    case 'CHARGE_SUMMARY': {
      const where = {
        ...base,
        ...(query.status ? { status: query.status } : {}),
        ...(from ? { createdAt: { gte: from } } : {}),
        ...(to ? { createdAt: { lt: to } } : {}),
      };
      const [items, total] = await Promise.all([
        prisma.libraryCharge.findMany({
          where,
          include: {
            borrower: { include: { student: { include: { personProfile: true } } } },
            invoice: true,
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take,
        }),
        prisma.libraryCharge.count({ where }),
      ]);
      return {
        type: query.type,
        columns: [
          { key: 'type', labelEn: 'Type', labelAr: 'النوع' },
          { key: 'borrower', labelEn: 'Borrower', labelAr: 'المستعير' },
          { key: 'amount', labelEn: 'Amount (minor)', labelAr: 'المبلغ (وحدات صغرى)' },
          { key: 'currency', labelEn: 'Currency', labelAr: 'العملة' },
          { key: 'status', labelEn: 'Status', labelAr: 'الحالة' },
          { key: 'invoice', labelEn: 'Invoice', labelAr: 'الفاتورة' },
        ],
        rows: items.map((item) => ({
          type: item.type,
          borrower: borrowerLabel(item.borrower),
          amount: item.amountMinor,
          currency: item.currencyCode,
          status: item.status,
          invoice: item.invoice?.invoiceNumber ?? '',
        })),
        total,
        page,
        pageSize,
      };
    }
    default:
      throw libraryError(400, 'unknown_report', 'Unknown library report type');
  }
}

export function reportToCsv(report: LibraryReport): string {
  const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  return [
    report.columns.map((column) => escape(column.labelEn)).join(','),
    ...report.rows.map((row) => report.columns.map((column) => escape(row[column.key])).join(',')),
  ].join('\n');
}
