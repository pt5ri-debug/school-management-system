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
  financeLabels,
  libraryLabels,
  transportationLabels,
  hrLabels,
  payrollLabels,
  procurementLabels,
  facilitiesLabels,
  communicationsLabels,
  reportingLabels,
  documentsLabels,
  settingsLabels,
  monitoringLabels,
  dashboardLabels,
  canViewOwner,
  canViewSystem,
  canViewUsers,
  canViewMonitoring,
  canViewCommunications,
  canViewReporting,
  canViewDocuments,
  canViewSettings,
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
  canViewFinance,
  canManageFinanceSettings,
  canManageFinanceCatalog,
  canViewFeeStructures,
  canViewInvoices,
  canViewPayments,
  canViewDiscounts,
  canViewRefunds,
  canViewAdjustments,
  canViewCashier,
  canViewFinanceReports,
  canViewStudentFinance,
  canViewLibrary,
  canViewTransportation,
  canViewHr,
  canUseHrPortal,
  canViewPayroll,
  canViewProcurement,
  canViewFacilities,
  canUsePayrollPortal,
}: {
  locale: Locale;
  labels: Dictionary['admin']['userAdmin'];
  academicLabels: Dictionary['admin']['academic'];
  admissionLabels: Dictionary['admin']['admissions'];
  affairsLabels: Dictionary['admin']['studentAffairs'];
  attendanceLabels: Dictionary['admin']['attendance'];
  examLabels: Dictionary['admin']['exams'];
  financeLabels: Dictionary['admin']['finance'];
  libraryLabels: Dictionary['admin']['library'];
  transportationLabels: Dictionary['admin']['transportation'];
  hrLabels: Dictionary['admin']['hr'];
  payrollLabels: Dictionary['admin']['payroll'];
  procurementLabels: Dictionary['admin']['procurement'];
  facilitiesLabels: Dictionary['admin']['facilities'];
  communicationsLabels: Dictionary['admin']['communications'];
  reportingLabels: Dictionary['admin']['reporting'];
  documentsLabels: Dictionary['admin']['documents'];
  settingsLabels: { nav: { overview: string } };
  monitoringLabels: { nav: { overview: string } };
  dashboardLabels: Dictionary['dashboard'];
  canViewOwner: boolean;
  canViewSystem: boolean;
  canViewUsers: boolean;
  canViewMonitoring: boolean;
  canViewSettings: boolean;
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
  canViewFinance: boolean;
  canManageFinanceSettings: boolean;
  canManageFinanceCatalog: boolean;
  canViewFeeStructures: boolean;
  canViewInvoices: boolean;
  canViewPayments: boolean;
  canViewDiscounts: boolean;
  canViewRefunds: boolean;
  canViewAdjustments: boolean;
  canViewCashier: boolean;
  canViewFinanceReports: boolean;
  canViewStudentFinance: boolean;
  canViewLibrary: boolean;
  canViewTransportation: boolean;
  canViewHr: boolean;
  canUseHrPortal: boolean;
  canViewPayroll: boolean;
  canViewProcurement: boolean;
  canViewFacilities: boolean;
  canViewCommunications: boolean;
  canViewReporting: boolean;
  canViewDocuments: boolean;
  canUsePayrollPortal: boolean;
}) {
  const primaryLinks = [
    { href: `/${locale}/admin`, label: dashboardLabels.nav.dashboard },
    ...(canViewOwner ? [{ href: `/${locale}/admin/owner`, label: dashboardLabels.nav.owner }] : []),
    ...(canViewSystem
      ? [{ href: `/${locale}/admin/system`, label: dashboardLabels.nav.system }]
      : []),
    { href: `/${locale}/admin/search`, label: dashboardLabels.nav.search },
    { href: `/${locale}/admin/account`, label: dashboardLabels.nav.account },
  ];
  const links = [
    ...(canViewUsers ? [{ href: `/${locale}/admin/users`, label: labels.nav.users }] : []),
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
    ...(canViewFinance
      ? [{ href: `/${locale}/admin/finance`, label: financeLabels.nav.overview }]
      : []),
    ...(canViewLibrary
      ? [{ href: `/${locale}/admin/library`, label: libraryLabels.nav.overview }]
      : []),
    ...(canViewTransportation
      ? [{ href: `/${locale}/admin/transportation`, label: transportationLabels.nav.dashboard }]
      : []),
    ...(canViewHr ? [{ href: `/${locale}/admin/hr`, label: hrLabels.nav.overview }] : []),
    ...(canUseHrPortal ? [{ href: `/${locale}/hr`, label: hrLabels.nav.portal }] : []),
    ...(canViewPayroll
      ? [{ href: `/${locale}/admin/payroll`, label: payrollLabels.nav.overview }]
      : []),
    ...(canViewProcurement
      ? [{ href: `/${locale}/admin/procurement`, label: procurementLabels.nav.overview }]
      : []),
    ...(canViewFacilities
      ? [{ href: `/${locale}/admin/facilities`, label: facilitiesLabels.nav.overview }]
      : []),
    ...(canViewCommunications
      ? [{ href: `/${locale}/admin/communications`, label: communicationsLabels.nav.overview }]
      : []),
    ...(canViewReporting
      ? [{ href: `/${locale}/admin/reporting`, label: reportingLabels.nav.overview }]
      : []),
    ...(canViewDocuments
      ? [{ href: `/${locale}/admin/documents`, label: documentsLabels.nav.overview }]
      : []),
    ...(canViewSettings
      ? [{ href: `/${locale}/admin/settings`, label: settingsLabels.nav.overview }]
      : []),
    ...(canViewMonitoring
      ? [{ href: `/${locale}/admin/monitoring`, label: monitoringLabels.nav.overview }]
      : []),
    ...(canUsePayrollPortal
      ? [{ href: `/${locale}/payroll`, label: payrollLabels.nav.portal }]
      : []),
    ...(canManageFinanceSettings
      ? [{ href: `/${locale}/admin/finance/settings`, label: financeLabels.nav.settings }]
      : []),
    ...(canManageFinanceCatalog
      ? [
          {
            href: `/${locale}/admin/finance/fee-categories`,
            label: financeLabels.nav.feeCategories,
          },
          { href: `/${locale}/admin/finance/fee-items`, label: financeLabels.nav.feeItems },
          {
            href: `/${locale}/admin/finance/payment-methods`,
            label: financeLabels.nav.paymentMethods,
          },
        ]
      : []),
    ...(canViewFeeStructures
      ? [
          {
            href: `/${locale}/admin/finance/fee-structures`,
            label: financeLabels.nav.feeStructures,
          },
        ]
      : []),
    ...(canViewInvoices
      ? [{ href: `/${locale}/admin/finance/invoices`, label: financeLabels.nav.invoices }]
      : []),
    ...(canViewPayments
      ? [{ href: `/${locale}/admin/finance/payments`, label: financeLabels.nav.payments }]
      : []),
    ...(canViewDiscounts
      ? [{ href: `/${locale}/admin/finance/discounts`, label: financeLabels.nav.discounts }]
      : []),
    ...(canViewRefunds
      ? [{ href: `/${locale}/admin/finance/refunds`, label: financeLabels.nav.refunds }]
      : []),
    ...(canViewAdjustments
      ? [{ href: `/${locale}/admin/finance/adjustments`, label: financeLabels.nav.adjustments }]
      : []),
    ...(canViewCashier
      ? [{ href: `/${locale}/admin/finance/cashier`, label: financeLabels.nav.cashier }]
      : []),
    ...(canViewFinanceReports
      ? [{ href: `/${locale}/admin/finance/reports`, label: financeLabels.nav.reports }]
      : []),
    ...(canViewStudentFinance
      ? [{ href: `/${locale}/admin/finance/account`, label: financeLabels.nav.account }]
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
    <nav aria-label={labels.nav.dashboard} className="space-y-4">
      <div className="space-y-1">
        {primaryLinks.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="block rounded-lg px-3 py-2 text-sm font-semibold text-ink/80 transition hover:bg-brand/10 hover:text-brand"
          >
            {link.label}
          </Link>
        ))}
      </div>
      <div className="space-y-1 border-t border-ink/10 pt-3">
        <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-ink/40">
          {dashboardLabels.nav.workspaces}
        </p>
        {links.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="block rounded-lg px-3 py-1.5 text-sm text-ink/70 transition hover:bg-brand/10 hover:text-brand"
          >
            {link.label}
          </Link>
        ))}
      </div>
    </nav>
  );
}
