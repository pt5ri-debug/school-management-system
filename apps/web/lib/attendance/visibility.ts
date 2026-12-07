import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { SecurityError } from '../security/errors';
import type { AuthContext } from '../security/session';
import { enrollmentWindows, getCalendarState, isWorkingDate } from './calendar';
import { dateKey, dateOnly, isSameOrAfter, isSameOrBefore } from './dates';
import { notFound } from './shared';

export interface LinkedStudentView {
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  gradeNameEn: string | null;
  gradeNameAr: string | null;
  sectionNameEn: string | null;
  sectionNameAr: string | null;
}

async function linkedStudentIds(context: AuthContext): Promise<string[]> {
  if (!context.user.personProfileId) return [];
  if (context.user.category === 'GUARDIAN') {
    const links = await withSqliteRetry(() =>
      prisma.guardianStudentLink.findMany({
        where: {
          organizationId: context.user.organizationId,
          guardianProfileId: context.user.personProfileId!,
        },
        select: { studentProfileId: true },
      }),
    );
    if (links.length === 0) return [];
    const students = await withSqliteRetry(() =>
      prisma.student.findMany({
        where: {
          organizationId: context.user.organizationId,
          personProfileId: { in: links.map((link) => link.studentProfileId) },
        },
        select: { id: true },
      }),
    );
    return students.map((student) => student.id);
  }
  if (context.user.category === 'STUDENT') {
    const student = await withSqliteRetry(() =>
      prisma.student.findFirst({
        where: {
          organizationId: context.user.organizationId,
          personProfileId: context.user.personProfileId!,
        },
        select: { id: true },
      }),
    );
    return student ? [student.id] : [];
  }
  return [];
}

async function studentView(
  studentId: string,
  organizationId: string,
): Promise<LinkedStudentView | null> {
  const student = await withSqliteRetry(() =>
    prisma.student.findFirst({
      where: { id: studentId, organizationId },
      include: {
        personProfile: true,
        branch: true,
        enrollments: {
          where: { status: 'ACTIVE' },
          orderBy: { enrollmentDate: 'desc' },
          take: 1,
          include: { grade: true, section: true },
        },
      },
    }),
  );
  if (!student) return null;
  const enrollment = student.enrollments[0];
  return {
    studentId: student.id,
    studentNumber: student.studentNumber,
    nameEn: student.personProfile.nameEn,
    nameAr: student.personProfile.nameAr,
    branchId: student.branchId,
    branchNameEn: student.branch.nameEn,
    branchNameAr: student.branch.nameAr,
    gradeNameEn: enrollment?.grade.nameEn ?? null,
    gradeNameAr: enrollment?.grade.nameAr ?? null,
    sectionNameEn: enrollment?.section.nameEn ?? null,
    sectionNameAr: enrollment?.section.nameAr ?? null,
  };
}

export async function listLinkedStudents(context: AuthContext): Promise<LinkedStudentView[]> {
  const ids = await linkedStudentIds(context);
  const students = await Promise.all(ids.map((id) => studentView(id, context.user.organizationId)));
  return students.filter((student): student is LinkedStudentView => Boolean(student));
}

export async function getLinkedStudentAttendance(
  context: AuthContext,
  studentId: string,
  fromInput?: string,
  toInput?: string,
) {
  const ids = await linkedStudentIds(context);
  if (!ids.includes(studentId)) {
    throw new SecurityError(404, 'not_found', 'Student was not found');
  }
  const student = await studentView(studentId, context.user.organizationId);
  if (!student) throw notFound('Student was not found');
  const enrollment = await withSqliteRetry(() =>
    prisma.studentEnrollment.findFirst({
      where: {
        organizationId: context.user.organizationId,
        studentId,
        status: { in: ['ACTIVE', 'COMPLETED', 'TRANSFERRED', 'WITHDRAWN'] },
      },
      orderBy: { enrollmentDate: 'desc' },
    }),
  );
  if (!enrollment) {
    return { student, from: null, to: null, summary: null, records: [], excuses: [] };
  }
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: enrollment.academicYearId, organizationId: context.user.organizationId },
      select: { startsOn: true, endsOn: true },
    }),
  );
  if (!year) throw notFound('Academic year was not found');
  const from = fromInput ? dateOnly(fromInput) : dateOnly(year.startsOn);
  const to = toInput ? dateOnly(toInput) : dateOnly(year.endsOn);
  const calendar = await withSqliteRetry(() =>
    getCalendarState(prisma, context.user.organizationId, enrollment.branchId),
  );
  const windows = await withSqliteRetry(() =>
    enrollmentWindows(prisma, {
      organizationId: context.user.organizationId,
      branchId: enrollment.branchId,
      academicYearId: enrollment.academicYearId,
      studentId,
      from,
      to,
    }),
  );
  const expected = new Set<string>();
  for (const window of windows) {
    const start = window.start.getTime() > from.getTime() ? window.start : from;
    const end = window.end.getTime() < to.getTime() ? window.end : to;
    for (
      let cursor = start;
      cursor.getTime() <= end.getTime();
      cursor = new Date(cursor.getTime() + 86400000)
    ) {
      if (isWorkingDate(calendar, cursor, enrollment.academicYearId)) expected.add(dateKey(cursor));
    }
  }
  const records = await withSqliteRetry(() =>
    prisma.attendanceRecord.findMany({
      where: {
        organizationId: context.user.organizationId,
        studentId,
        attendanceDate: { gte: from, lte: to },
      },
      include: {
        excuses: {
          where: { status: { in: ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED', 'REJECTED'] } },
          orderBy: { submittedAt: 'desc' },
        },
      },
      orderBy: { attendanceDate: 'asc' },
    }),
  );
  const recordsByDate = new Map(records.map((record) => [dateKey(record.attendanceDate), record]));
  let presentDays = 0;
  let lateDays = 0;
  let earlyLeaveDays = 0;
  let excusedAbsenceDays = 0;
  let unexcusedAbsenceDays = 0;
  let unrecordedDays = 0;
  for (const day of expected) {
    const record = recordsByDate.get(day);
    if (!record) {
      unrecordedDays += 1;
      continue;
    }
    if (record.status === 'PRESENT') presentDays += 1;
    else if (record.status === 'LATE') lateDays += 1;
    else if (record.status === 'EARLY_LEAVE') earlyLeaveDays += 1;
    else if (record.status === 'EXCUSED') excusedAbsenceDays += 1;
    else if (record.status === 'ABSENT') {
      if (record.excuses.some((excuse) => excuse.status === 'APPROVED')) excusedAbsenceDays += 1;
      else unexcusedAbsenceDays += 1;
    } else unrecordedDays += 1;
  }
  const expectedDays = expected.size;
  const attended = presentDays + lateDays + earlyLeaveDays;
  return {
    student,
    from: dateKey(from),
    to: dateKey(to),
    summary: {
      expectedDays,
      presentDays,
      lateDays,
      earlyLeaveDays,
      excusedAbsenceDays,
      unexcusedAbsenceDays,
      unrecordedDays,
      attendanceRate: expectedDays > 0 ? Math.round((attended / expectedDays) * 10000) / 100 : null,
    },
    records: records.map((record) => ({
      id: record.id,
      attendanceDate: dateKey(record.attendanceDate),
      status: record.status,
      arrivalTime: record.arrivalTime,
      earlyDepartureTime: record.earlyDepartureTime,
      lateMinutes: record.lateMinutes,
      earlyLeaveMinutes: record.earlyLeaveMinutes,
      remarks: record.remarks,
      excuseStatus: record.excuses[0]?.status ?? null,
    })),
    excuses: records.flatMap((record) =>
      record.excuses.map((excuse) => ({
        id: excuse.id,
        dateFrom: dateKey(excuse.dateFrom),
        dateTo: dateKey(excuse.dateTo),
        status: excuse.status,
        category: excuse.category,
        submittedAt: excuse.submittedAt.toISOString(),
        rejectionReason: excuse.rejectionReason,
      })),
    ),
  };
}

export function assertLinkedStudentAccess(context: AuthContext, studentId: string): Promise<void> {
  return linkedStudentIds(context).then((ids) => {
    if (!ids.includes(studentId)) throw notFound('Student was not found');
  });
}

export function visibleDateRange(from?: string, to?: string): { from: Date; to: Date } {
  const start = from ? dateOnly(from) : dateOnly(new Date());
  const end = to ? dateOnly(to) : dateOnly(new Date());
  if (!isSameOrAfter(end, start) || !isSameOrBefore(start, end)) {
    throw new SecurityError(400, 'invalid_date_range', 'Invalid date range');
  }
  return { from: start, to: end };
}
