export const ATTENDANCE_MODES = ['DAILY', 'PERIOD'] as const;
export type AttendanceMode = (typeof ATTENDANCE_MODES)[number];

export const ATTENDANCE_REGISTER_STATUSES = [
  'OPEN',
  'IN_PROGRESS',
  'SUBMITTED',
  'FINALIZED',
  'REOPENED',
] as const;
export type AttendanceRegisterStatus = (typeof ATTENDANCE_REGISTER_STATUSES)[number];

export const ATTENDANCE_STATUSES = [
  'NOT_RECORDED',
  'PRESENT',
  'ABSENT',
  'LATE',
  'EXCUSED',
  'EARLY_LEAVE',
] as const;
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number];

export const ATTENDANCE_EXCUSE_STATUSES = [
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'RETURNED_FOR_CORRECTION',
] as const;
export type AttendanceExcuseStatus = (typeof ATTENDANCE_EXCUSE_STATUSES)[number];

export const ACTIVE_EXCUSE_STATUSES = ['SUBMITTED', 'UNDER_REVIEW', 'APPROVED'] as const;

export const ATTENDANCE_EXCUSE_CATEGORIES = [
  'MEDICAL',
  'FAMILY',
  'TRANSPORT',
  'WEATHER',
  'SCHOOL_ACTIVITY',
  'OTHER',
] as const;
export type AttendanceExcuseCategory = (typeof ATTENDANCE_EXCUSE_CATEGORIES)[number];

export const ATTENDANCE_EXCUSE_SOURCES = [
  'PORTAL',
  'PHONE',
  'IN_PERSON',
  'DOCUMENT',
  'OTHER',
] as const;
export type AttendanceExcuseSource = (typeof ATTENDANCE_EXCUSE_SOURCES)[number];

export const ATTENDANCE_REPORT_TYPES = [
  'DAILY_REGISTER',
  'DAILY_ABSENCE',
  'LATE_ARRIVAL',
  'EARLY_DEPARTURE',
  'EXCUSED_UNEXCUSED',
  'STUDENT_HISTORY',
  'REPEATED_ABSENCE',
  'CONSECUTIVE_ABSENCE',
  'BY_SECTION',
  'BY_GRADE',
  'BY_BRANCH',
  'MONTHLY',
  'TERM',
  'YEAR',
] as const;
export type AttendanceReportType = (typeof ATTENDANCE_REPORT_TYPES)[number];

export const DEFAULT_ATTENDANCE_CONFIG = {
  mode: 'DAILY' as AttendanceMode,
  schoolStartTime: '08:00',
  schoolEndTime: '14:00',
  lateThresholdMinutes: 15,
  earlyDepartureThresholdMinutes: 15,
  requireCompleteRegister: true,
  allowReopen: true,
  repeatedAbsenceThreshold: 3,
  consecutiveAbsenceThreshold: 3,
  notifyGuardiansOnAbsence: true,
  notifyGuardiansOnLate: true,
  notifyGuardiansOnEarlyLeave: true,
} as const;

export const ATTENDED_STATUSES: readonly AttendanceStatus[] = ['PRESENT', 'LATE', 'EARLY_LEAVE'];
export const ABSENCE_STATUSES: readonly AttendanceStatus[] = ['ABSENT', 'EXCUSED'];

export function isAttendanceStatus(value: string): value is AttendanceStatus {
  return (ATTENDANCE_STATUSES as readonly string[]).includes(value);
}

export function isRegisterStatus(value: string): value is AttendanceRegisterStatus {
  return (ATTENDANCE_REGISTER_STATUSES as readonly string[]).includes(value);
}

export function isExcuseStatus(value: string): value is AttendanceExcuseStatus {
  return (ATTENDANCE_EXCUSE_STATUSES as readonly string[]).includes(value);
}
