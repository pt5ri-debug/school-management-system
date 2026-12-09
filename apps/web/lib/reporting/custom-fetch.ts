import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import type { ReportingScope } from './shared';
import { REPORTING_LIMITS } from './constants';

type Row = Record<string, string | number | boolean | null>;

function text(value: string | null | undefined): string {
  return value ?? '';
}

function dateText(value: Date | null | undefined): string {
  return value ? value.toISOString().slice(0, 10) : '';
}

function num(value: number | null | undefined): number {
  return value ?? 0;
}

export async function fetchCustomRows(
  context: AuthContext,
  scope: ReportingScope,
  dataSource: string,
): Promise<Row[]> {
  const organizationId = context.user.organizationId;
  const branchIds = scope.branchIds;
  const range = { gte: scope.from, lte: scope.to };
  const limit = REPORTING_LIMITS.maxRows;

  switch (dataSource) {
    case 'STUDENTS': {
      const items = await withSqliteRetry(() =>
        prisma.student.findMany({
          where: { organizationId, branchId: { in: branchIds }, createdAt: range },
          include: {
            personProfile: true,
            branch: true,
            enrollments: {
              where: { status: 'ACTIVE' },
              include: { grade: true, section: true },
              take: 1,
              orderBy: { enrollmentDate: 'desc' },
            },
          },
          orderBy: { studentNumber: 'asc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        studentNumber: item.studentNumber,
        nameEn: item.personProfile.nameEn,
        nameAr: text(item.personProfile.nameAr),
        status: item.status,
        gender: item.gender,
        branchName: item.branch.nameEn,
        gradeName: text(item.enrollments[0]?.grade.nameEn),
        sectionName: text(item.enrollments[0]?.section.nameEn),
        phone: text(item.phone),
        email: text(item.email),
        createdAt: dateText(item.createdAt),
      }));
    }
    case 'ENROLLMENTS': {
      const items = await withSqliteRetry(() =>
        prisma.studentEnrollment.findMany({
          where: { organizationId, branchId: { in: branchIds }, enrollmentDate: range },
          include: {
            student: { include: { personProfile: true } },
            academicYear: true,
            branch: true,
            stage: true,
            grade: true,
            section: true,
          },
          orderBy: { enrollmentDate: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        studentNumber: item.student.studentNumber,
        nameEn: item.student.personProfile.nameEn,
        academicYear: item.academicYear.name,
        branchName: item.branch.nameEn,
        stageName: item.stage.nameEn,
        gradeName: item.grade.nameEn,
        sectionName: item.section.nameEn,
        status: item.status,
        enrollmentDate: dateText(item.enrollmentDate),
      }));
    }
    case 'ATTENDANCE': {
      const items = await withSqliteRetry(() =>
        prisma.attendanceRecord.findMany({
          where: { organizationId, branchId: { in: branchIds }, attendanceDate: range },
          include: {
            student: { include: { personProfile: true } },
            branch: true,
            grade: true,
            section: true,
          },
          orderBy: { attendanceDate: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        attendanceDate: dateText(item.attendanceDate),
        studentNumber: item.student.studentNumber,
        studentName: item.student.personProfile.nameEn,
        branchName: item.branch.nameEn,
        gradeName: item.grade.nameEn,
        sectionName: item.section.nameEn,
        status: item.status,
        lateMinutes: item.lateMinutes,
        earlyLeaveMinutes: item.earlyLeaveMinutes,
      }));
    }
    case 'INVOICES': {
      const items = await withSqliteRetry(() =>
        prisma.invoice.findMany({
          where: { organizationId, branchId: { in: branchIds }, issueDate: range },
          include: { student: { include: { personProfile: true } }, branch: true },
          orderBy: { issueDate: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        invoiceNumber: item.invoiceNumber,
        studentNumber: item.student.studentNumber,
        studentName: item.student.personProfile.nameEn,
        branchName: item.branch.nameEn,
        issueDate: dateText(item.issueDate),
        dueDate: dateText(item.dueDate),
        currencyCode: item.currencyCode,
        totalMinor: num(item.totalMinor),
        paidMinor: num(item.paidMinor),
        balanceMinor: num(item.balanceMinor),
        status: item.status,
      }));
    }
    case 'PAYMENTS': {
      const items = await withSqliteRetry(() =>
        prisma.payment.findMany({
          where: { organizationId, branchId: { in: branchIds }, paymentDate: range },
          include: { student: { include: { personProfile: true } }, branch: true },
          orderBy: { paymentDate: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        receiptNumber: item.receiptNumber,
        studentNumber: item.student.studentNumber,
        studentName: item.student.personProfile.nameEn,
        branchName: item.branch.nameEn,
        paymentDate: dateText(item.paymentDate),
        currencyCode: item.currencyCode,
        amountMinor: num(item.amountMinor),
        baseAmountMinor: num(item.baseAmountMinor),
        status: item.status,
      }));
    }
    case 'EMPLOYEES': {
      const items = await withSqliteRetry(() =>
        prisma.hrEmployee.findMany({
          where: { organizationId, branchId: { in: branchIds }, hireDate: range },
          include: {
            branch: true,
            department: true,
            jobTitle: true,
            employmentType: true,
            employmentStatus: true,
          },
          orderBy: { employeeNumber: 'asc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        employeeNumber: item.employeeNumber,
        nameEn: item.nameEn,
        nameAr: item.nameAr,
        branchName: item.branch.nameEn,
        departmentName: text(item.department?.nameEn),
        jobTitleName: text(item.jobTitle?.nameEn),
        employmentType: text(item.employmentType?.nameEn),
        employmentStatus: item.employmentStatus.nameEn,
        hireDate: dateText(item.hireDate),
      }));
    }
    case 'PAYROLL_ENTRIES': {
      const items = await withSqliteRetry(() =>
        prisma.payrollEntry.findMany({
          where: { organizationId, branchId: { in: branchIds }, period: { startDate: range } },
          include: { employee: true, branch: true, period: true },
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        periodKey: item.period.periodKey,
        employeeNumber: item.employee.employeeNumber,
        employeeName: item.employee.nameEn,
        branchName: item.branch.nameEn,
        currencyCode: item.currencyCode,
        grossMinor: num(item.grossMinor),
        deductionsMinor: num(item.deductionsMinor),
        netMinor: num(item.netMinor),
        status: item.status,
      }));
    }
    case 'INVENTORY_STOCK': {
      const items = await withSqliteRetry(() =>
        prisma.inventoryStock.findMany({
          where: { organizationId, branchId: { in: branchIds }, lastMovementAt: range },
          include: { branch: true, warehouse: true, item: true },
          orderBy: { updatedAt: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        branchName: item.branch.nameEn,
        warehouseName: item.warehouse.nameEn,
        itemCode: item.item.code,
        itemName: item.item.nameEn,
        quantityOnHand: item.quantityOnHand,
        quantityReserved: item.quantityReserved,
        totalValueMinor: num(item.totalValueMinor),
        lastMovementAt: dateText(item.lastMovementAt),
      }));
    }
    case 'WORK_ORDERS': {
      const items = await withSqliteRetry(() =>
        prisma.workOrder.findMany({
          where: { organizationId, branchId: { in: branchIds }, createdAt: range },
          include: { branch: true, facility: true, priority: true },
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        workOrderNumber: item.workOrderNumber,
        title: item.title,
        branchName: item.branch.nameEn,
        facilityName: text(item.facility?.nameEn),
        priority: item.priority.nameEn,
        status: item.status,
        safetyCritical: item.safetyCritical,
        targetCompletion: dateText(item.targetCompletion),
        actualCostMinor: num(item.actualCostMinor),
      }));
    }
    case 'LIBRARY_LOANS': {
      const items = await withSqliteRetry(() =>
        prisma.libraryLoan.findMany({
          where: { organizationId, branchId: { in: branchIds }, borrowedAt: range },
          include: {
            branch: true,
            copy: { include: { title: true } },
            borrower: { include: { student: { include: { personProfile: true } } } },
          },
          orderBy: { borrowedAt: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        loanNumber: item.loanNumber,
        branchName: item.branch.nameEn,
        borrower: item.borrower.student
          ? item.borrower.student.personProfile.nameEn
          : item.borrower.borrowerKey,
        copyCode: item.copy.copyNumber,
        borrowedAt: dateText(item.borrowedAt),
        dueAt: dateText(item.dueAt),
        returnedAt: dateText(item.returnedAt),
        status: item.status,
      }));
    }
    case 'TRANSPORT_SUBSCRIPTIONS': {
      const items = await withSqliteRetry(() =>
        prisma.transportationSubscription.findMany({
          where: { organizationId, branchId: { in: branchIds }, startDate: range },
          include: {
            student: { include: { personProfile: true } },
            branch: true,
            route: true,
          },
          orderBy: { startDate: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        studentNumber: item.student.studentNumber,
        studentName: item.student.personProfile.nameEn,
        branchName: item.branch.nameEn,
        routeName: item.route.nameEn,
        servicePeriod: item.servicePeriod,
        startDate: dateText(item.startDate),
        endDate: dateText(item.endDate),
        status: item.status,
      }));
    }
    case 'ANNOUNCEMENTS': {
      const items = await withSqliteRetry(() =>
        prisma.announcement.findMany({
          where: {
            organizationId,
            OR: [{ branchId: null }, { branchId: { in: branchIds } }],
            createdAt: range,
          },
          include: { branch: true },
          orderBy: { createdAt: 'desc' },
          take: limit,
        }),
      );
      return items.map((item) => ({
        titleEn: item.titleEn,
        titleAr: item.titleAr,
        category: item.category,
        status: item.status,
        branchName: item.branch?.nameEn ?? '',
        publishedAt: dateText(item.publishedAt),
        createdAt: dateText(item.createdAt),
      }));
    }
    default:
      return [];
  }
}
