import Link from 'next/link';
import type { Dictionary, Locale } from '@sms/i18n';

export function AdminNav({
  locale,
  labels,
  academicLabels,
  admissionLabels,
  affairsLabels,
  attendanceLabels,
  examLabels,
  canManageRoles,
  canAudit,
  canManageSessions,
  canManageProfiles,
  canViewAcademic,
  canManageAcademicSettings,
  canViewAdmissions,
  canViewStudents,
  canRegisterStudent,
  canViewGuardians,
  canViewEnrollments,
  canManageAdmissionSettings,
  canViewAffairsRecords,
  canViewAffairsRequests,
  canViewAffairsNotes,
  canViewAffairsReports,
  canIssueAffairsDocuments,
  canViewAttendance,
  canViewAttendanceExcuses,
  canViewAttendanceReports,
  canManageAttendanceSettings,
  canViewExams,
  canViewExamPeriods,
  canViewExamCategories,
  canViewExamSchedules,
  canViewExamRegisters,
  canViewExamMakeups,
  canViewExamResults,
  canViewExamReports,
  canManageExamSettings,
}: {
  locale: Locale;
  labels: Dictionary['admin']['userAdmin'];
  academicLabels: Dictionary['admin']['academic'];
  admissionLabels: Dictionary['admin']['admissions'];
  affairsLabels: Dictionary['admin']['studentAffairs'];
  attendanceLabels: Dictionary['admin']['attendance'];
  examLabels: Dictionary['admin']['exams'];
  canManageRoles: boolean;
  canAudit: boolean;
  canManageSessions: boolean;
  canManageProfiles: boolean;
  canViewAcademic: boolean;
  canManageAcademicSettings: boolean;
  canViewAdmissions: boolean;
  canViewStudents: boolean;
  canRegisterStudent: boolean;
  canViewGuardians: boolean;
  canViewEnrollments: boolean;
  canManageAdmissionSettings: boolean;
  canViewAffairsRecords: boolean;
  canViewAffairsRequests: boolean;
  canViewAffairsNotes: boolean;
  canViewAffairsReports: boolean;
  canIssueAffairsDocuments: boolean;
  canViewAttendance: boolean;
  canViewAttendanceExcuses: boolean;
  canViewAttendanceReports: boolean;
  canManageAttendanceSettings: boolean;
  canViewExams: boolean;
  canViewExamPeriods: boolean;
  canViewExamCategories: boolean;
  canViewExamSchedules: boolean;
  canViewExamRegisters: boolean;
  canViewExamMakeups: boolean;
  canViewExamResults: boolean;
  canViewExamReports: boolean;
  canManageExamSettings: boolean;
}) {
  const links = [
    { href: `/${locale}/admin`, label: labels.nav.dashboard },
    { href: `/${locale}/admin/users`, label: labels.nav.users },
    ...(canViewAcademic
      ? [
          { href: `/${locale}/admin/school`, label: academicLabels.nav.school },
          { href: `/${locale}/admin/branches`, label: academicLabels.nav.branches },
          { href: `/${locale}/admin/academic-years`, label: academicLabels.nav.years },
          { href: `/${locale}/admin/academic-terms`, label: academicLabels.nav.terms },
          { href: `/${locale}/admin/educational-stages`, label: academicLabels.nav.stages },
          { href: `/${locale}/admin/grades`, label: academicLabels.nav.grades },
          { href: `/${locale}/admin/sections`, label: academicLabels.nav.sections },
          { href: `/${locale}/admin/classrooms`, label: academicLabels.nav.classrooms },
          { href: `/${locale}/admin/academic-calendar`, label: academicLabels.nav.calendar },
          ...(canManageAcademicSettings
            ? [{ href: `/${locale}/admin/academic-settings`, label: academicLabels.nav.settings }]
            : []),
        ]
      : []),
    ...(canViewAdmissions
      ? [{ href: `/${locale}/admin/admissions`, label: admissionLabels.nav.applications }]
      : []),
    ...(canViewStudents
      ? [{ href: `/${locale}/admin/students`, label: admissionLabels.nav.students }]
      : []),
    ...(canRegisterStudent
      ? [{ href: `/${locale}/admin/students/new`, label: admissionLabels.nav.registerStudent }]
      : []),
    ...(canViewGuardians
      ? [{ href: `/${locale}/admin/guardians`, label: admissionLabels.nav.guardians }]
      : []),
    ...(canViewEnrollments
      ? [{ href: `/${locale}/admin/enrollments`, label: admissionLabels.nav.enrollments }]
      : []),
    ...(canManageAdmissionSettings
      ? [{ href: `/${locale}/admin/admission-settings`, label: admissionLabels.nav.settings }]
      : []),
    ...(canViewAttendance
      ? [{ href: `/${locale}/admin/attendance`, label: attendanceLabels.nav.overview }]
      : []),
    ...(canViewAttendance
      ? [{ href: `/${locale}/admin/attendance/registers`, label: attendanceLabels.nav.registers }]
      : []),
    ...(canViewAttendanceExcuses
      ? [{ href: `/${locale}/admin/attendance/excuses`, label: attendanceLabels.nav.excuses }]
      : []),
    ...(canViewAttendanceReports
      ? [{ href: `/${locale}/admin/attendance/reports`, label: attendanceLabels.nav.reports }]
      : []),
    ...(canManageAttendanceSettings
      ? [{ href: `/${locale}/admin/attendance/settings`, label: attendanceLabels.nav.settings }]
      : []),
    ...(canViewExams ? [{ href: `/${locale}/admin/exams`, label: examLabels.nav.overview }] : []),
    ...(canViewExamPeriods
      ? [{ href: `/${locale}/admin/exams/periods`, label: examLabels.nav.periods }]
      : []),
    ...(canViewExamCategories
      ? [{ href: `/${locale}/admin/exams/categories`, label: examLabels.nav.categories }]
      : []),
    ...(canViewExamSchedules
      ? [{ href: `/${locale}/admin/exams/schedules`, label: examLabels.nav.schedules }]
      : []),
    ...(canViewExamRegisters
      ? [{ href: `/${locale}/admin/exams/marks-registers`, label: examLabels.nav.marksEntry }]
      : []),
    ...(canViewExamMakeups
      ? [{ href: `/${locale}/admin/exams/makeups`, label: examLabels.nav.makeups }]
      : []),
    ...(canViewExamResults
      ? [{ href: `/${locale}/admin/exams/results`, label: examLabels.nav.results }]
      : []),
    ...(canViewExamReports
      ? [{ href: `/${locale}/admin/exams/reports`, label: examLabels.nav.reports }]
      : []),
    ...(canManageExamSettings
      ? [{ href: `/${locale}/admin/exams/settings`, label: examLabels.nav.settings }]
      : []),
    ...(canViewAffairsRecords
      ? [
          { href: `/${locale}/admin/student-affairs`, label: affairsLabels.nav.records },
          {
            href: `/${locale}/admin/student-affairs/transfers`,
            label: affairsLabels.nav.transfers,
          },
          {
            href: `/${locale}/admin/student-affairs/withdrawals`,
            label: affairsLabels.nav.withdrawals,
          },
          {
            href: `/${locale}/admin/student-affairs/readmissions`,
            label: affairsLabels.nav.readmissions,
          },
        ]
      : []),
    ...(canViewAffairsRequests
      ? [{ href: `/${locale}/admin/student-affairs/requests`, label: affairsLabels.nav.requests }]
      : []),
    ...(canIssueAffairsDocuments
      ? [
          {
            href: `/${locale}/admin/student-affairs/certificates`,
            label: affairsLabels.nav.certificates,
          },
        ]
      : []),
    ...(canViewAffairsNotes
      ? [{ href: `/${locale}/admin/student-affairs/notes`, label: affairsLabels.nav.notes }]
      : []),
    ...(canViewAffairsReports
      ? [{ href: `/${locale}/admin/student-affairs/reports`, label: affairsLabels.nav.reports }]
      : []),
    ...(canManageRoles
      ? [
          { href: `/${locale}/admin/roles`, label: labels.nav.roles },
          { href: `/${locale}/admin/permissions`, label: labels.nav.permissions },
        ]
      : []),
    { href: `/${locale}/admin/branch-access`, label: labels.nav.branchAccess },
    ...(canManageSessions
      ? [{ href: `/${locale}/admin/sessions`, label: labels.nav.sessions }]
      : []),
    ...(canManageProfiles
      ? [{ href: `/${locale}/admin/profiles`, label: labels.nav.profiles }]
      : []),
    ...(canAudit ? [{ href: `/${locale}/admin/audit-log`, label: labels.nav.auditLog }] : []),
  ];
  return (
    <nav
      aria-label={labels.nav.dashboard}
      className="mb-8 flex flex-wrap gap-2 border-b border-ink/10 pb-4"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="rounded-lg border border-ink/10 bg-white/60 px-3 py-1.5 text-sm text-ink/75 transition hover:border-brand/30 hover:text-brand"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
