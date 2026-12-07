import 'server-only';
import type { Prisma, PrismaClient } from '@/src/generated/prisma/client';
import { addDays, dateOnly, enumerateDates, isSameOrAfter, isSameOrBefore } from './dates';

type Client =
  | Pick<
      PrismaClient,
      | 'schoolCalendar'
      | 'academicCalendarEvent'
      | 'studentEnrollment'
      | 'studentWithdrawal'
      | 'enrollmentTransfer'
      | 'academicYear'
    >
  | Prisma.TransactionClient;

export interface CalendarState {
  configured: boolean;
  workingWeekdays: Set<number>;
  holidayRanges: Array<{ startsOn: Date; endsOn: Date; academicYearId: string | null }>;
}

export interface EligibleEnrollment {
  enrollmentId: string;
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  enrollmentDate: Date;
  sectionId: string;
  gradeId: string;
  branchId: string;
  academicYearId: string;
  status: string;
}

export async function getCalendarState(
  client: Client,
  organizationId: string,
  branchId: string,
): Promise<CalendarState> {
  const calendar = await client.schoolCalendar.findFirst({
    where: { organizationId, branchId, isActive: true },
    include: { days: true },
  });
  const events = await client.academicCalendarEvent.findMany({
    where: {
      organizationId,
      isActive: true,
      eventType: { in: ['HOLIDAY', 'CLOSURE'] },
      OR: [{ branchId }, { branchId: null }],
    },
    select: { startsOn: true, endsOn: true, academicYearId: true },
  });
  return {
    configured: Boolean(calendar),
    workingWeekdays: new Set(
      (calendar?.days ?? []).filter((day) => day.isWorking).map((day) => day.weekday),
    ),
    holidayRanges: events.map((event) => ({
      startsOn: dateOnly(event.startsOn),
      endsOn: dateOnly(event.endsOn),
      academicYearId: event.academicYearId,
    })),
  };
}

export function isWorkingDate(
  state: CalendarState,
  value: string | Date,
  academicYearId: string,
): boolean {
  if (!state.configured) return false;
  const date = dateOnly(value);
  if (!state.workingWeekdays.has(date.getUTCDay())) return false;
  return !state.holidayRanges.some(
    (range) =>
      (range.academicYearId === null || range.academicYearId === academicYearId) &&
      isSameOrAfter(date, range.startsOn) &&
      isSameOrBefore(date, range.endsOn),
  );
}

export function workingDates(
  state: CalendarState,
  from: string | Date,
  to: string | Date,
  academicYearId: string,
): Date[] {
  return enumerateDates(from, to).filter((date) => isWorkingDate(state, date, academicYearId));
}

export async function listEligibleEnrollments(
  client: Client,
  input: {
    organizationId: string;
    branchId: string;
    academicYearId: string;
    sectionId: string;
    date: string | Date;
  },
): Promise<EligibleEnrollment[]> {
  const date = dateOnly(input.date);
  const enrollments = await client.studentEnrollment.findMany({
    where: {
      organizationId: input.organizationId,
      branchId: input.branchId,
      academicYearId: input.academicYearId,
      sectionId: input.sectionId,
      enrollmentDate: { lte: new Date(`${date.toISOString().slice(0, 10)}T23:59:59.999Z`) },
      status: { in: ['ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN'] },
    },
    include: { student: { include: { personProfile: true } } },
  });
  if (enrollments.length === 0) return [];
  const ids = enrollments.map((enrollment) => enrollment.id);
  const [withdrawals, transfers] = await Promise.all([
    client.studentWithdrawal.findMany({
      where: {
        organizationId: input.organizationId,
        enrollmentId: { in: ids },
        status: 'COMPLETED',
      },
      select: { enrollmentId: true, finalWithdrawalDate: true },
    }),
    client.enrollmentTransfer.findMany({
      where: { organizationId: input.organizationId, fromEnrollmentId: { in: ids } },
      select: { fromEnrollmentId: true, effectiveDate: true },
    }),
  ]);
  const withdrawalByEnrollment = new Map(
    withdrawals.map((item) => [item.enrollmentId, item.finalWithdrawalDate]),
  );
  const transferByEnrollment = new Map(
    transfers.map((item) => [item.fromEnrollmentId, item.effectiveDate]),
  );
  return enrollments
    .filter((enrollment) => {
      const enrollmentDate = dateOnly(enrollment.enrollmentDate);
      if (date.getTime() < enrollmentDate.getTime()) return false;
      if (enrollment.status === 'WITHDRAWN') {
        const finalDate = withdrawalByEnrollment.get(enrollment.id);
        return finalDate ? date.getTime() < dateOnly(finalDate).getTime() : false;
      }
      if (enrollment.status === 'TRANSFERRED') {
        const effective = transferByEnrollment.get(enrollment.id);
        return effective ? date.getTime() < dateOnly(effective).getTime() : false;
      }
      return true;
    })
    .map((enrollment) => ({
      enrollmentId: enrollment.id,
      studentId: enrollment.studentId,
      studentNumber: enrollment.student.studentNumber,
      nameEn: enrollment.student.personProfile.nameEn,
      nameAr: enrollment.student.personProfile.nameAr,
      enrollmentDate: dateOnly(enrollment.enrollmentDate),
      sectionId: enrollment.sectionId,
      gradeId: enrollment.gradeId,
      branchId: enrollment.branchId,
      academicYearId: enrollment.academicYearId,
      status: enrollment.status,
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
}

export interface EnrollmentWindow {
  enrollment: EligibleEnrollment;
  start: Date;
  end: Date;
}

export async function enrollmentWindows(
  client: Client,
  input: {
    organizationId: string;
    branchId?: string;
    academicYearId: string;
    sectionId?: string;
    studentId?: string;
    from: string | Date;
    to: string | Date;
  },
): Promise<EnrollmentWindow[]> {
  const year = await client.academicYear.findFirst({
    where: { organizationId: input.organizationId, id: input.academicYearId },
    select: { startsOn: true, endsOn: true },
  });
  if (!year) return [];
  const enrollments = await client.studentEnrollment.findMany({
    where: {
      organizationId: input.organizationId,
      academicYearId: input.academicYearId,
      ...(input.branchId ? { branchId: input.branchId } : {}),
      ...(input.sectionId ? { sectionId: input.sectionId } : {}),
      ...(input.studentId ? { studentId: input.studentId } : {}),
      status: { in: ['ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN'] },
    },
    include: { student: { include: { personProfile: true } } },
  });
  if (enrollments.length === 0) return [];
  const ids = enrollments.map((enrollment) => enrollment.id);
  const [withdrawals, transfers] = await Promise.all([
    client.studentWithdrawal.findMany({
      where: {
        organizationId: input.organizationId,
        enrollmentId: { in: ids },
        status: 'COMPLETED',
      },
      select: { enrollmentId: true, finalWithdrawalDate: true },
    }),
    client.enrollmentTransfer.findMany({
      where: { organizationId: input.organizationId, fromEnrollmentId: { in: ids } },
      select: { fromEnrollmentId: true, effectiveDate: true },
    }),
  ]);
  const withdrawalByEnrollment = new Map(
    withdrawals.map((item) => [item.enrollmentId, item.finalWithdrawalDate]),
  );
  const transferByEnrollment = new Map(
    transfers.map((item) => [item.fromEnrollmentId, item.effectiveDate]),
  );
  const requestedFrom = dateOnly(input.from);
  const requestedTo = dateOnly(input.to);
  return enrollments
    .map((enrollment) => {
      const enrollmentDate = dateOnly(enrollment.enrollmentDate);
      const yearStart = dateOnly(year.startsOn);
      const yearEnd = dateOnly(year.endsOn);
      let end = yearEnd;
      const withdrawalDate = withdrawalByEnrollment.get(enrollment.id);
      if (enrollment.status === 'WITHDRAWN' && withdrawalDate) {
        end = addDays(withdrawalDate, -1);
      }
      const transferDate = transferByEnrollment.get(enrollment.id);
      if (enrollment.status === 'TRANSFERRED' && transferDate) {
        end = addDays(transferDate, -1);
      }
      const start = enrollmentDate.getTime() > yearStart.getTime() ? enrollmentDate : yearStart;
      const boundedEnd = end.getTime() > yearEnd.getTime() ? yearEnd : end;
      return {
        enrollment: {
          enrollmentId: enrollment.id,
          studentId: enrollment.studentId,
          studentNumber: enrollment.student.studentNumber,
          nameEn: enrollment.student.personProfile.nameEn,
          nameAr: enrollment.student.personProfile.nameAr,
          enrollmentDate,
          sectionId: enrollment.sectionId,
          gradeId: enrollment.gradeId,
          branchId: enrollment.branchId,
          academicYearId: enrollment.academicYearId,
          status: enrollment.status,
        },
        start,
        end: boundedEnd,
      };
    })
    .filter(
      (window) =>
        window.end.getTime() >= window.start.getTime() &&
        window.end.getTime() >= requestedFrom.getTime() &&
        window.start.getTime() <= requestedTo.getTime(),
    );
}
