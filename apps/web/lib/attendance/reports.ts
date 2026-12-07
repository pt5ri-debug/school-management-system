import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import {
  enrollmentWindows,
  getCalendarState,
  isWorkingDate,
  type EligibleEnrollment,
} from './calendar';
import type { AttendanceReportType } from './constants';
import { currentDateOnly, dateKey, dateOnly, monthBounds } from './dates';
import type { ReportQueryInput } from './schemas';
import {
  assertAcademicYear,
  assertBranch,
  badRequest,
  getOrCreateConfig,
  notFound,
  requirePermissionForService,
} from './shared';

export interface AttendanceSummaryRow {
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  gradeId: string;
  gradeNameEn: string;
  gradeNameAr: string;
  sectionId: string;
  sectionNameEn: string;
  sectionNameAr: string;
  expectedDays: number;
  recordedDays: number;
  presentDays: number;
  lateDays: number;
  earlyLeaveDays: number;
  excusedAbsenceDays: number;
  unexcusedAbsenceDays: number;
  unrecordedDays: number;
  attendanceRate: number | null;
  absenceRate: number | null;
  maxConsecutiveAbsences: number;
  repeatedAbsence: boolean;
  consecutiveAlert: boolean;
}

export interface AttendanceEventView {
  recordId: string;
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string | null;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  gradeNameEn: string;
  gradeNameAr: string;
  sectionNameEn: string;
  sectionNameAr: string;
  attendanceDate: string;
  status: string;
  arrivalTime: string | null;
  earlyDepartureTime: string | null;
  lateMinutes: number | null;
  earlyLeaveMinutes: number | null;
  remarks: string | null;
  excuseStatus: string | null;
  excuseId: string | null;
  attendanceRate: number | null;
}

export interface AttendanceGroupRow {
  key: string;
  nameEn: string;
  nameAr: string;
  expectedDays: number;
  recordedDays: number;
  presentDays: number;
  lateDays: number;
  earlyLeaveDays: number;
  excusedAbsenceDays: number;
  unexcusedAbsenceDays: number;
  unrecordedDays: number;
  attendanceRate: number | null;
}

export interface AttendanceReportResult {
  type: AttendanceReportType;
  from: string;
  to: string;
  academicYearId: string;
  calendarConfigured: boolean;
  rows: AttendanceSummaryRow[];
  events: AttendanceEventView[];
  groups: AttendanceGroupRow[];
  totals: Omit<
    AttendanceSummaryRow,
    | 'studentId'
    | 'studentNumber'
    | 'nameEn'
    | 'nameAr'
    | 'branchId'
    | 'branchNameEn'
    | 'branchNameAr'
    | 'gradeId'
    | 'gradeNameEn'
    | 'gradeNameAr'
    | 'sectionId'
    | 'sectionNameEn'
    | 'sectionNameAr'
    | 'maxConsecutiveAbsences'
    | 'repeatedAbsence'
    | 'consecutiveAlert'
  >;
  formula: {
    attendanceRate: string;
    excusedAbsence: string;
    expectedDays: string;
    periodMode: string;
  };
}

interface RangeContext {
  organizationId: string;
  branchIds: string[];
  academicYearId: string;
  from: Date;
  to: Date;
  query: ReportQueryInput;
}

async function resolveYear(context: AuthContext, query: ReportQueryInput): Promise<string> {
  if (query.academicYearId) {
    await assertAcademicYear(context, query.academicYearId);
    return query.academicYearId;
  }
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: {
        organizationId: context.user.organizationId,
        ...(query.branchId ? { sections: { some: { branchId: query.branchId } } } : {}),
      },
      orderBy: [{ isActive: 'desc' }, { startsOn: 'desc' }],
      select: { id: true },
    }),
  );
  if (!year) throw notFound('No academic year was found for attendance reporting');
  return year.id;
}

async function resolveRange(
  context: AuthContext,
  query: ReportQueryInput,
  academicYearId: string,
): Promise<{ from: Date; to: Date }> {
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: academicYearId, organizationId: context.user.organizationId },
      select: { startsOn: true, endsOn: true },
    }),
  );
  if (!year) throw notFound('Academic year was not found');
  let from = query.from ? dateOnly(query.from) : dateOnly(year.startsOn);
  let to = query.to ? dateOnly(query.to) : dateOnly(year.endsOn);
  if (query.type === 'MONTHLY' && !query.from && !query.to) {
    const bounds = monthBounds(currentDateOnly());
    from = bounds.from;
    to = bounds.to;
  }
  if (query.type === 'TERM' && query.termId) {
    const term = await withSqliteRetry(() =>
      prisma.academicTerm.findFirst({
        where: {
          id: query.termId,
          organizationId: context.user.organizationId,
          academicYearId,
        },
        select: { startsOn: true, endsOn: true },
      }),
    );
    if (!term) throw notFound('Academic term was not found');
    from = dateOnly(term.startsOn);
    to = dateOnly(term.endsOn);
  }
  if (from.getTime() > to.getTime())
    throw badRequest('Report start date must not be after end date');
  const yearStart = dateOnly(year.startsOn);
  const yearEnd = dateOnly(year.endsOn);
  if (from.getTime() < yearStart.getTime()) from = yearStart;
  if (to.getTime() > yearEnd.getTime()) to = yearEnd;
  return { from, to };
}

async function rangeContext(context: AuthContext, query: ReportQueryInput): Promise<RangeContext> {
  requirePermissionForService(context, 'attendance.report.view');
  const academicYearId = await resolveYear(context, query);
  const range = await resolveRange(context, query, academicYearId);
  let branchIds: string[];
  if (query.branchId) {
    await assertBranch(context, query.branchId);
    branchIds = [query.branchId];
  } else if (context.allBranches) {
    const branches = await withSqliteRetry(() =>
      prisma.branch.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        select: { id: true },
      }),
    );
    branchIds = branches.map((branch) => branch.id);
  } else {
    branchIds = [...context.branchIds];
  }
  return {
    organizationId: context.user.organizationId,
    branchIds,
    academicYearId,
    from: range.from,
    to: range.to,
    query,
  };
}

function rate(numerator: number, denominator: number): number | null {
  if (denominator <= 0) return null;
  return Math.round((numerator / denominator) * 10000) / 100;
}

async function branchReport(
  context: AuthContext,
  range: RangeContext,
  branchId: string,
): Promise<{
  rows: AttendanceSummaryRow[];
  events: AttendanceEventView[];
  calendarConfigured: boolean;
}> {
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: branchId, organizationId: range.organizationId },
      select: { id: true, nameEn: true, nameAr: true },
    }),
  );
  if (!branch) return { rows: [], events: [], calendarConfigured: false };
  const calendar = await withSqliteRetry(() =>
    getCalendarState(prisma, range.organizationId, branchId),
  );
  const config = await withSqliteRetry(() =>
    getOrCreateConfig(prisma, range.organizationId, branchId),
  );
  const windows = await withSqliteRetry(() =>
    enrollmentWindows(prisma, {
      organizationId: range.organizationId,
      branchId,
      academicYearId: range.academicYearId,
      sectionId: range.query.sectionId,
      studentId: range.query.studentId,
      from: range.from,
      to: range.to,
    }),
  );
  if (windows.length === 0)
    return { rows: [], events: [], calendarConfigured: calendar.configured };
  const enrollmentIds = windows.map((window) => window.enrollment.enrollmentId);
  const records = await withSqliteRetry(() =>
    prisma.attendanceRecord.findMany({
      where: {
        organizationId: range.organizationId,
        branchId,
        enrollmentId: { in: enrollmentIds },
        attendanceDate: { gte: range.from, lte: range.to },
        ...(range.query.gradeId ? { gradeId: range.query.gradeId } : {}),
        ...(range.query.sectionId ? { sectionId: range.query.sectionId } : {}),
      },
      include: {
        student: { include: { personProfile: true } },
        section: true,
        grade: true,
        branch: true,
        excuses: {
          where: { status: 'APPROVED' },
          orderBy: { decisionAt: 'desc' },
          take: 1,
        },
      },
      orderBy: [{ attendanceDate: 'asc' }],
    }),
  );
  const recordByStudentDate = new Map<string, (typeof records)[number]>();
  for (const record of records) {
    recordByStudentDate.set(`${record.studentId}:${dateKey(record.attendanceDate)}`, record);
  }
  const expectedByStudent = new Map<string, Set<string>>();
  const enrollmentByStudent = new Map<string, EligibleEnrollment>();
  const metaByStudent = new Map<
    string,
    {
      branchNameEn: string;
      branchNameAr: string;
      gradeNameEn: string;
      gradeNameAr: string;
      sectionNameEn: string;
      sectionNameAr: string;
    }
  >();
  for (const window of windows) {
    const enrollment = window.enrollment;
    enrollmentByStudent.set(enrollment.studentId, enrollment);
    const studentRecords = records.filter((record) => record.studentId === enrollment.studentId);
    const firstRecord = studentRecords[0];
    if (firstRecord) {
      metaByStudent.set(enrollment.studentId, {
        branchNameEn: firstRecord.branch.nameEn,
        branchNameAr: firstRecord.branch.nameAr,
        gradeNameEn: firstRecord.grade.nameEn,
        gradeNameAr: firstRecord.grade.nameAr,
        sectionNameEn: firstRecord.section.nameEn,
        sectionNameAr: firstRecord.section.nameAr,
      });
    } else {
      const section = await withSqliteRetry(() =>
        prisma.section.findFirst({
          where: { organizationId: range.organizationId, id: enrollment.sectionId },
          include: { grade: true },
        }),
      );
      if (section) {
        metaByStudent.set(enrollment.studentId, {
          branchNameEn: branch.nameEn,
          branchNameAr: branch.nameAr,
          gradeNameEn: section.grade.nameEn,
          gradeNameAr: section.grade.nameAr,
          sectionNameEn: section.nameEn,
          sectionNameAr: section.nameAr,
        });
      }
    }
    const dates = expectedByStudent.get(enrollment.studentId) ?? new Set<string>();
    const start = window.start.getTime() > range.from.getTime() ? window.start : range.from;
    const end = window.end.getTime() < range.to.getTime() ? window.end : range.to;
    if (start.getTime() <= end.getTime()) {
      for (
        let cursor = start;
        cursor.getTime() <= end.getTime();
        cursor = new Date(cursor.getTime() + 86400000)
      ) {
        if (isWorkingDate(calendar, cursor, range.academicYearId)) {
          dates.add(dateKey(cursor));
        }
      }
    }
    expectedByStudent.set(enrollment.studentId, dates);
  }
  const rows: AttendanceSummaryRow[] = [];
  for (const [studentId, expectedDates] of expectedByStudent) {
    const enrollment = enrollmentByStudent.get(studentId);
    if (!enrollment) continue;
    const meta = metaByStudent.get(studentId) ?? {
      branchNameEn: branch.nameEn,
      branchNameAr: branch.nameAr,
      gradeNameEn: '',
      gradeNameAr: '',
      sectionNameEn: '',
      sectionNameAr: '',
    };
    let presentDays = 0;
    let lateDays = 0;
    let earlyLeaveDays = 0;
    let excusedAbsenceDays = 0;
    let unexcusedAbsenceDays = 0;
    let unrecordedDays = 0;
    let maxConsecutiveAbsences = 0;
    let currentConsecutive = 0;
    const sortedDates = [...expectedDates].sort();
    for (const day of sortedDates) {
      const record = recordByStudentDate.get(`${studentId}:${day}`);
      if (!record) {
        unrecordedDays += 1;
        currentConsecutive = 0;
        continue;
      }
      if (record.status === 'PRESENT') presentDays += 1;
      else if (record.status === 'LATE') lateDays += 1;
      else if (record.status === 'EARLY_LEAVE') earlyLeaveDays += 1;
      else if (record.status === 'EXCUSED') excusedAbsenceDays += 1;
      else if (record.status === 'ABSENT') {
        if (record.excuses.length > 0) excusedAbsenceDays += 1;
        else unexcusedAbsenceDays += 1;
      } else {
        unrecordedDays += 1;
        currentConsecutive = 0;
        continue;
      }
      if (record.status === 'ABSENT' || record.status === 'EXCUSED') {
        currentConsecutive += 1;
        maxConsecutiveAbsences = Math.max(maxConsecutiveAbsences, currentConsecutive);
      } else {
        currentConsecutive = 0;
      }
    }
    const expectedDays = expectedDates.size;
    const recordedDays = expectedDays - unrecordedDays;
    const attendedDays = presentDays + lateDays + earlyLeaveDays;
    rows.push({
      studentId,
      studentNumber: enrollment.studentNumber,
      nameEn: enrollment.nameEn,
      nameAr: enrollment.nameAr,
      branchId,
      branchNameEn: meta.branchNameEn,
      branchNameAr: meta.branchNameAr,
      gradeId: enrollment.gradeId,
      gradeNameEn: meta.gradeNameEn,
      gradeNameAr: meta.gradeNameAr,
      sectionId: enrollment.sectionId,
      sectionNameEn: meta.sectionNameEn,
      sectionNameAr: meta.sectionNameAr,
      expectedDays,
      recordedDays,
      presentDays,
      lateDays,
      earlyLeaveDays,
      excusedAbsenceDays,
      unexcusedAbsenceDays,
      unrecordedDays,
      attendanceRate: rate(attendedDays, expectedDays),
      absenceRate: rate(excusedAbsenceDays + unexcusedAbsenceDays, expectedDays),
      maxConsecutiveAbsences,
      repeatedAbsence: unexcusedAbsenceDays >= config.repeatedAbsenceThreshold,
      consecutiveAlert: maxConsecutiveAbsences >= config.consecutiveAbsenceThreshold,
    });
  }
  const eventFilter = (status: string[]) =>
    records
      .filter((record) => status.includes(record.status))
      .map((record) => ({
        recordId: record.id,
        studentId: record.studentId,
        studentNumber: record.student.studentNumber,
        nameEn: record.student.personProfile.nameEn,
        nameAr: record.student.personProfile.nameAr,
        branchId: record.branchId,
        branchNameEn: record.branch.nameEn,
        branchNameAr: record.branch.nameAr,
        gradeNameEn: record.grade.nameEn,
        gradeNameAr: record.grade.nameAr,
        sectionNameEn: record.section.nameEn,
        sectionNameAr: record.section.nameAr,
        attendanceDate: dateKey(record.attendanceDate),
        status: record.status,
        arrivalTime: record.arrivalTime,
        earlyDepartureTime: record.earlyDepartureTime,
        lateMinutes: record.lateMinutes,
        earlyLeaveMinutes: record.earlyLeaveMinutes,
        remarks: record.remarks,
        excuseStatus: record.excuses[0]?.status ?? null,
        excuseId: record.excuses[0]?.id ?? null,
        attendanceRate: null,
      }));
  const events =
    range.query.type === 'DAILY_ABSENCE' || range.query.type === 'EXCUSED_UNEXCUSED'
      ? eventFilter(['ABSENT', 'EXCUSED'])
      : range.query.type === 'LATE_ARRIVAL'
        ? eventFilter(['LATE'])
        : range.query.type === 'EARLY_DEPARTURE'
          ? eventFilter(['EARLY_LEAVE'])
          : range.query.type === 'STUDENT_HISTORY'
            ? eventFilter(['PRESENT', 'ABSENT', 'LATE', 'EXCUSED', 'EARLY_LEAVE'])
            : [];
  return { rows, events, calendarConfigured: calendar.configured };
}

function totals(rows: AttendanceSummaryRow[]): AttendanceReportResult['totals'] {
  const sum = (key: keyof AttendanceSummaryRow) =>
    rows.reduce((total, row) => total + Number(row[key] ?? 0), 0);
  const expectedDays = sum('expectedDays');
  const presentDays = sum('presentDays');
  const lateDays = sum('lateDays');
  const earlyLeaveDays = sum('earlyLeaveDays');
  const excusedAbsenceDays = sum('excusedAbsenceDays');
  const unexcusedAbsenceDays = sum('unexcusedAbsenceDays');
  const unrecordedDays = sum('unrecordedDays');
  return {
    expectedDays,
    recordedDays: sum('recordedDays'),
    presentDays,
    lateDays,
    earlyLeaveDays,
    excusedAbsenceDays,
    unexcusedAbsenceDays,
    unrecordedDays,
    attendanceRate: rate(presentDays + lateDays + earlyLeaveDays, expectedDays),
    absenceRate: rate(excusedAbsenceDays + unexcusedAbsenceDays, expectedDays),
  };
}

function groupRows(
  rows: AttendanceSummaryRow[],
  type: 'BY_SECTION' | 'BY_GRADE' | 'BY_BRANCH',
): AttendanceGroupRow[] {
  const map = new Map<string, AttendanceGroupRow>();
  for (const row of rows) {
    const key =
      type === 'BY_SECTION' ? row.sectionId : type === 'BY_GRADE' ? row.gradeId : row.branchId;
    const nameEn =
      type === 'BY_SECTION'
        ? row.sectionNameEn
        : type === 'BY_GRADE'
          ? row.gradeNameEn
          : row.branchNameEn;
    const nameAr =
      type === 'BY_SECTION'
        ? row.sectionNameAr
        : type === 'BY_GRADE'
          ? row.gradeNameAr
          : row.branchNameAr;
    const existing = map.get(key) ?? {
      key,
      nameEn,
      nameAr,
      expectedDays: 0,
      recordedDays: 0,
      presentDays: 0,
      lateDays: 0,
      earlyLeaveDays: 0,
      excusedAbsenceDays: 0,
      unexcusedAbsenceDays: 0,
      unrecordedDays: 0,
      attendanceRate: null,
    };
    existing.expectedDays += row.expectedDays;
    existing.recordedDays += row.recordedDays;
    existing.presentDays += row.presentDays;
    existing.lateDays += row.lateDays;
    existing.earlyLeaveDays += row.earlyLeaveDays;
    existing.excusedAbsenceDays += row.excusedAbsenceDays;
    existing.unexcusedAbsenceDays += row.unexcusedAbsenceDays;
    existing.unrecordedDays += row.unrecordedDays;
    map.set(key, existing);
  }
  return [...map.values()]
    .map((row) => ({
      ...row,
      attendanceRate: rate(row.presentDays + row.lateDays + row.earlyLeaveDays, row.expectedDays),
    }))
    .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
}

export async function getAttendanceReport(
  context: AuthContext,
  query: ReportQueryInput,
): Promise<AttendanceReportResult> {
  const range = await rangeContext(context, query);
  const branchResults = await Promise.all(
    range.branchIds.map((branchId) => branchReport(context, range, branchId)),
  );
  let rows = branchResults.flatMap((result) => result.rows);
  let events = branchResults.flatMap((result) => result.events);
  if (query.type === 'REPEATED_ABSENCE') rows = rows.filter((row) => row.repeatedAbsence);
  if (query.type === 'CONSECUTIVE_ABSENCE') rows = rows.filter((row) => row.consecutiveAlert);
  if (query.type === 'STUDENT_HISTORY' && query.studentId) {
    rows = rows.filter((row) => row.studentId === query.studentId);
    events = events.filter((event) => event.studentId === query.studentId);
  }
  const groups =
    query.type === 'BY_SECTION'
      ? groupRows(rows, 'BY_SECTION')
      : query.type === 'BY_GRADE'
        ? groupRows(rows, 'BY_GRADE')
        : query.type === 'BY_BRANCH'
          ? groupRows(rows, 'BY_BRANCH')
          : [];
  return {
    type: query.type,
    from: dateKey(range.from),
    to: dateKey(range.to),
    academicYearId: range.academicYearId,
    calendarConfigured: branchResults.some((result) => result.calendarConfigured),
    rows,
    events,
    groups,
    totals: totals(rows),
    formula: {
      attendanceRate:
        '(PRESENT + LATE + EARLY_LEAVE) / expected school days, where expected days come from the branch working calendar and the student enrollment window.',
      excusedAbsence:
        'An approved excuse does not change the attendance status. ABSENT with an approved excuse is reported as an excused absence; all other ABSENT records are unexcused.',
      expectedDays:
        'Working weekdays from the branch school calendar, excluding HOLIDAY and CLOSURE events, bounded by the academic year and the student enrollment/withdrawal/transfer dates.',
      periodMode:
        'Daily attendance only. Period attendance is not available because no accepted timetable/period model exists, so daily and period metrics cannot be mixed.',
    },
  };
}

export async function getRegisterReport(
  context: AuthContext,
  registerId: string,
): Promise<AttendanceReportResult> {
  requirePermissionForService(context, 'attendance.report.view');
  const register = await withSqliteRetry(() =>
    prisma.attendanceRegister.findFirst({
      where: { id: registerId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        academicYear: true,
        grade: true,
        section: true,
        records: {
          include: {
            student: { include: { personProfile: true } },
            branch: true,
            grade: true,
            section: true,
            excuses: { where: { status: 'APPROVED' }, take: 1 },
          },
        },
      },
    }),
  );
  if (!register) throw notFound('Attendance register was not found');
  if (!context.allBranches && !context.branchIds.has(register.branchId)) {
    throw notFound('Attendance register was not found');
  }
  const events: AttendanceEventView[] = register.records.map((record) => ({
    recordId: record.id,
    studentId: record.studentId,
    studentNumber: record.student.studentNumber,
    nameEn: record.student.personProfile.nameEn,
    nameAr: record.student.personProfile.nameAr,
    branchId: record.branchId,
    branchNameEn: record.branch.nameEn,
    branchNameAr: record.branch.nameAr,
    gradeNameEn: record.grade.nameEn,
    gradeNameAr: record.grade.nameAr,
    sectionNameEn: record.section.nameEn,
    sectionNameAr: record.section.nameAr,
    attendanceDate: dateKey(record.attendanceDate),
    status: record.status,
    arrivalTime: record.arrivalTime,
    earlyDepartureTime: record.earlyDepartureTime,
    lateMinutes: record.lateMinutes,
    earlyLeaveMinutes: record.earlyLeaveMinutes,
    remarks: record.remarks,
    excuseStatus: record.excuses[0]?.status ?? null,
    excuseId: record.excuses[0]?.id ?? null,
    attendanceRate: null,
  }));
  return {
    type: 'DAILY_REGISTER',
    from: dateKey(register.attendanceDate),
    to: dateKey(register.attendanceDate),
    academicYearId: register.academicYearId,
    calendarConfigured: true,
    rows: [],
    events,
    groups: [],
    totals: totals([]),
    formula: {
      attendanceRate:
        '(PRESENT + LATE + EARLY_LEAVE) / expected school days, where expected days come from the branch working calendar and the student enrollment window.',
      excusedAbsence:
        'An approved excuse does not change the attendance status. ABSENT with an approved excuse is reported as an excused absence; all other ABSENT records are unexcused.',
      expectedDays:
        'Working weekdays from the branch school calendar, excluding HOLIDAY and CLOSURE events, bounded by the academic year and the student enrollment/withdrawal/transfer dates.',
      periodMode:
        'Daily attendance only. Period attendance is not available because no accepted timetable/period model exists, so daily and period metrics cannot be mixed.',
    },
  };
}

export function reportCsv(result: AttendanceReportResult): string {
  const header = [
    'student_number',
    'student_name_en',
    'student_name_ar',
    'branch',
    'grade',
    'section',
    'expected_days',
    'recorded_days',
    'present_days',
    'late_days',
    'early_leave_days',
    'excused_absence_days',
    'unexcused_absence_days',
    'unrecorded_days',
    'attendance_rate',
    'absence_rate',
    'max_consecutive_absences',
  ];
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? '' : String(value);
    return /^[=+\-@]/.test(text)
      ? `'${text.replace(/"/g, '""')}"`
      : `"${text.replace(/"/g, '""')}"`;
  };
  const rows = result.rows.map((row) =>
    [
      row.studentNumber,
      row.nameEn,
      row.nameAr,
      row.branchNameEn,
      row.gradeNameEn,
      row.sectionNameEn,
      row.expectedDays,
      row.recordedDays,
      row.presentDays,
      row.lateDays,
      row.earlyLeaveDays,
      row.excusedAbsenceDays,
      row.unexcusedAbsenceDays,
      row.unrecordedDays,
      row.attendanceRate,
      row.absenceRate,
      row.maxConsecutiveAbsences,
    ]
      .map(escape)
      .join(','),
  );
  return [header.join(','), ...rows].join('\n');
}

export function csvFileName(type: AttendanceReportType, from: string, to: string): string {
  return `attendance-${type.toLowerCase()}-${from}-${to}.csv`;
}
