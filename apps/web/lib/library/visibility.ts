import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { listLinkedStudents } from '../attendance/visibility';
import { hasAnyPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import { LIBRARY_PERMISSIONS } from './constants';
import { libraryError } from './shared';

function canView(context: AuthContext) {
  return hasAnyPermission(context, [
    LIBRARY_PERMISSIONS.loansView,
    LIBRARY_PERMISSIONS.portalView,
    LIBRARY_PERMISSIONS.borrowersView,
  ]);
}

export async function getStudentLibrarySummary(context: AuthContext, studentId: string) {
  if (!canView(context)) {
    throw libraryError(403, 'forbidden', 'You cannot view library records');
  }
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId: context.user.organizationId },
      include: { personProfile: true, branch: true },
    }),
  );
  if (!student) throw libraryError(404, 'student_not_found', 'Student was not found');
  const borrower = await withSqliteRetry(() =>
    prisma.libraryBorrower.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId,
      },
      include: {
        library: true,
        loans: {
          include: { copy: { include: { title: true } } },
          orderBy: { borrowedAt: 'desc' },
          take: 100,
        },
        reservations: {
          include: { title: true },
          orderBy: { reservedAt: 'desc' },
          take: 50,
        },
        incidents: { orderBy: { reportedAt: 'desc' }, take: 50 },
        charges: { orderBy: { createdAt: 'desc' }, take: 50 },
      },
    }),
  );
  if (!borrower) {
    return {
      student,
      borrower: null,
      activeLoans: [],
      history: [],
      reservations: [],
      incidents: [],
      charges: [],
      summary: { activeLoans: 0, overdue: 0, reservations: 0, openIncidents: 0, pendingCharges: 0 },
    };
  }
  const now = new Date();
  const activeLoans = borrower.loans.filter((loan) => loan.status === 'ACTIVE');
  return {
    student,
    borrower,
    activeLoans,
    history: borrower.loans,
    reservations: borrower.reservations.filter((reservation) =>
      ['WAITING', 'READY'].includes(reservation.status),
    ),
    incidents: borrower.incidents,
    charges: borrower.charges,
    summary: {
      activeLoans: activeLoans.length,
      overdue: activeLoans.filter((loan) => loan.dueAt < now).length,
      reservations: borrower.reservations.filter((reservation) =>
        ['WAITING', 'READY'].includes(reservation.status),
      ).length,
      openIncidents: borrower.incidents.filter((incident) =>
        ['OPEN', 'INVESTIGATING'].includes(incident.status),
      ).length,
      pendingCharges: borrower.charges.filter((charge) => charge.status === 'PENDING_APPROVAL')
        .length,
    },
  };
}

export async function listLinkedStudentLibrary(context: AuthContext) {
  if (!hasAnyPermission(context, [LIBRARY_PERMISSIONS.portalView, LIBRARY_PERMISSIONS.loansView])) {
    throw libraryError(403, 'forbidden', 'You cannot view linked student library records');
  }
  const students = await listLinkedStudents(context);
  const rows = await Promise.all(
    students.map(async (student) => {
      const borrower = await withSqliteRetry(() =>
        prisma.libraryBorrower.findFirst({
          where: {
            organizationId: context.user.organizationId,
            studentId: student.studentId,
          },
          include: {
            loans: {
              where: { status: 'ACTIVE' },
              include: { copy: { include: { title: true } } },
              orderBy: { dueAt: 'asc' },
            },
            reservations: {
              where: { status: { in: ['WAITING', 'READY'] } },
              include: { title: true },
              orderBy: { reservedAt: 'asc' },
            },
            _count: { select: { incidents: true, charges: true } },
          },
        }),
      );
      return { student, borrower };
    }),
  );
  return rows;
}

export async function getLinkedStudentLibrary(context: AuthContext, studentId: string) {
  if (!hasAnyPermission(context, [LIBRARY_PERMISSIONS.portalView, LIBRARY_PERMISSIONS.loansView])) {
    throw libraryError(403, 'forbidden', 'You cannot view linked student library records');
  }
  const linked = await listLinkedStudents(context);
  if (!linked.some((student) => student.studentId === studentId)) {
    throw libraryError(404, 'student_not_found', 'Student was not found');
  }
  return getStudentLibrarySummary(context, studentId);
}
