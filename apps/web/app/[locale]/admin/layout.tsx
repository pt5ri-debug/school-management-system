import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  getDictionary,
  isLocale,
  monitoringAr,
  monitoringEn,
  settingsAr,
  settingsEn,
} from '@sms/i18n';
import { AdminNav } from '@/components/admin/admin-nav';
import { SectionWorkspaceNav } from '@/components/admin/section-workspace-nav';
import { AdminSidebar } from '@/components/dashboard/admin-sidebar';
import { Breadcrumbs } from '@/components/dashboard/breadcrumbs';
import { GlobalSearchForm } from '@/components/dashboard/global-search-form';
import { LanguageSwitcher } from '@/components/language-switcher';
import { SETTINGS_ADMIN_PERMISSIONS } from '@/lib/settings/constants';
import { ChangePasswordForm } from '@/components/admin/change-password-form';
import { SignOutButton } from '@/components/admin/sign-out-button';
import { hasAnyPermission, hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { prisma } from '@/lib/db';
import { accessibleWidgets } from '@/lib/dashboard/preferences';
import { unreadNotificationCount } from '@/lib/communications/notifications';
import { HR_ADMIN_PERMISSIONS, HR_PERMISSIONS } from '@/lib/hr/constants';
import { PAYROLL_ADMIN_PERMISSIONS, PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import { PROCUREMENT_ADMIN_PERMISSIONS } from '@/lib/procurement/constants';
import { FACILITIES_ADMIN_PERMISSIONS } from '@/lib/facilities/constants';
import { COMMUNICATIONS_PERMISSIONS } from '@/lib/communications/constants';
import { REPORTING_ADMIN_PERMISSIONS } from '@/lib/reporting/constants';
import { DOCUMENT_ADMIN_PERMISSIONS } from '@/lib/documents/constants';
import { MONITORING_ADMIN_PERMISSIONS } from '@/lib/monitoring/constants';
import { getActiveMaintenanceWindow } from '@/lib/maintenance-mode';
import { getSectionNavigation } from '@/lib/navigation/section-navigation';

export const dynamic = 'force-dynamic';

type AdminLayoutProps = {
  children: ReactNode;
  params: Promise<{ locale: string }>;
};

export default async function AdminLayout({ children, params }: AdminLayoutProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);
  const monitoringLabels = locale === 'ar' ? monitoringAr : monitoringEn;
  const maintenance = await getActiveMaintenanceWindow(context.user.organizationId, {
    useCache: false,
  });
  const defaultBranchId =
    context.user.defaultBranchId &&
    (context.allBranches || context.branchIds.has(context.user.defaultBranchId))
      ? context.user.defaultBranchId
      : null;
  const [organization, defaultBranch, unreadNotifications] = await Promise.all([
    prisma.organization.findUnique({
      where: { id: context.user.organizationId },
      select: { nameEn: true, nameAr: true },
    }),
    defaultBranchId
      ? prisma.branch.findFirst({
          where: {
            id: defaultBranchId,
            organizationId: context.user.organizationId,
          },
          select: { nameEn: true, nameAr: true },
        })
      : Promise.resolve(null),
    unreadNotificationCount(context),
  ]);
  const widgetKeys = accessibleWidgets(context);
  const sectionNavigation = getSectionNavigation(locale, context);

  if (context.user.mustChangePassword) {
    return (
      <section className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-8 shadow-sm">
          <h1 className="text-2xl font-semibold text-ink">{dictionary.auth.changePassword}</h1>
          <p className="mt-2 text-sm text-ink/70">
            {dictionary.admin.userAdmin.mustChangePassword}
          </p>
          <div className="mt-6 rounded-xl bg-white p-5">
            <ChangePasswordForm csrfToken={await getServerCsrfToken()} labels={dictionary.auth} />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <header className="mb-6 rounded-3xl border border-ink/10 bg-card p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
              {dictionary.dashboard.signedInAs}: {context.user.email}
            </p>
            <h1 className="mt-2 text-2xl font-semibold text-ink sm:text-3xl">
              {dictionary.dashboard.title}
            </h1>
            <p className="mt-1 text-xs text-ink/55">
              {locale === 'ar' ? organization?.nameAr : organization?.nameEn}
              {' · '}
              {defaultBranch
                ? locale === 'ar'
                  ? defaultBranch.nameAr
                  : defaultBranch.nameEn
                : dictionary.dashboard.allBranches}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/${locale}/notifications`}
              className="rounded-xl border border-ink/10 px-3 py-2 text-sm font-medium text-ink/75 transition hover:border-brand/30 hover:text-brand"
            >
              {dictionary.dashboard.unreadNotifications}: {unreadNotifications}
            </Link>
            <Link
              href={`/${locale}/admin/account`}
              className="rounded-xl border border-ink/10 px-3 py-2 text-sm font-medium text-ink/75 transition hover:border-brand/30 hover:text-brand"
            >
              {dictionary.dashboard.nav.account}
            </Link>
            <LanguageSwitcher locale={locale} label={dictionary.common.switchLanguage} />
            <SignOutButton
              locale={locale}
              csrfToken={await getServerCsrfToken()}
              label={dictionary.auth.signOut}
            />
          </div>
        </div>
        <div className="mt-4 max-w-3xl">
          <GlobalSearchForm
            locale={locale}
            placeholder={dictionary.dashboard.searchPlaceholder}
            label={dictionary.dashboard.nav.search}
          />
        </div>
      </header>
      <Breadcrumbs locale={locale} />
      {maintenance ? (
        <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-semibold">{monitoringLabels.overview.maintenanceActive}</p>
          <p className="mt-1">{maintenance.reason}</p>
        </div>
      ) : null}
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <AdminSidebar
          label={dictionary.dashboard.nav.workspaces}
          openLabel={dictionary.dashboard.nav.workspaces}
          closeLabel={dictionary.dashboard.nav.dashboard}
        >
          <AdminNav
            locale={locale}
            labels={dictionary.admin.userAdmin}
            academicLabels={dictionary.admin.academic}
            admissionLabels={dictionary.admin.admissions}
            affairsLabels={dictionary.admin.studentAffairs}
            attendanceLabels={dictionary.admin.attendance}
            examLabels={dictionary.admin.exams}
            financeLabels={dictionary.admin.finance}
            libraryLabels={dictionary.admin.library}
            transportationLabels={dictionary.admin.transportation}
            hrLabels={dictionary.admin.hr}
            payrollLabels={dictionary.admin.payroll}
            procurementLabels={dictionary.admin.procurement}
            facilitiesLabels={dictionary.admin.facilities}
            communicationsLabels={dictionary.admin.communications}
            reportingLabels={dictionary.admin.reporting}
            documentsLabels={dictionary.admin.documents}
            settingsLabels={locale === 'ar' ? settingsAr : settingsEn}
            monitoringLabels={monitoringLabels}
            dashboardLabels={dictionary.dashboard}
            canViewOwner={widgetKeys.includes('owner')}
            canViewSystem={widgetKeys.includes('system')}
            canViewUsers={hasPermission(context, 'security.user.view')}
            canViewMonitoring={hasAnyPermission(context, [...MONITORING_ADMIN_PERMISSIONS])}
            canViewSettings={hasAnyPermission(context, [...SETTINGS_ADMIN_PERMISSIONS])}
            canManageRoles={hasPermission(context, 'security.role.manage')}
            canAudit={hasPermission(context, 'security.audit.view')}
            canManageSessions={hasPermission(context, 'security.session.manage')}
            canManageProfiles={hasPermission(context, 'security.user.profile')}
            canViewAcademic={hasAnyPermission(context, [
              'academic.year.view',
              'academic.term.view',
              'academic.stage.view',
              'academic.grade.view',
              'academic.section.view',
              'academic.classroom.view',
              'academic.calendar.view',
            ])}
            canManageAcademicSettings={hasPermission(context, 'academic.settings.manage')}
            canViewAdmissions={hasPermission(context, 'admission.application.view')}
            canViewStudents={hasPermission(context, 'student.profile.view')}
            canRegisterStudent={
              hasPermission(context, 'student.profile.create') &&
              hasPermission(context, 'enrollment.create') &&
              hasPermission(context, 'guardian.manage')
            }
            canViewGuardians={hasPermission(context, 'guardian.view')}
            canViewEnrollments={hasPermission(context, 'enrollment.view')}
            canManageAdmissionSettings={hasPermission(context, 'admission.settings.manage')}
            canViewAffairsRecords={hasPermission(context, 'student-affairs.record.view')}
            canViewAffairsRequests={hasPermission(context, 'student-affairs.request.view')}
            canViewAffairsNotes={hasPermission(context, 'student-affairs.note.view')}
            canViewAffairsReports={hasPermission(context, 'student-affairs.report.view')}
            canIssueAffairsDocuments={hasPermission(context, 'student-affairs.document.issue')}
            canViewAttendance={hasPermission(context, 'attendance.register.view')}
            canViewAttendanceExcuses={hasAnyPermission(context, [
              'attendance.excuse.submit',
              'attendance.excuse.review',
              'attendance.excuse.approve',
              'attendance.excuse.reject',
            ])}
            canViewAttendanceReports={hasPermission(context, 'attendance.report.view')}
            canManageAttendanceSettings={hasPermission(context, 'attendance.settings.manage')}
            canViewExams={hasPermission(context, 'exam.view')}
            canViewExamPeriods={hasPermission(context, 'exam.view')}
            canViewExamCategories={hasPermission(context, 'exam.view')}
            canViewExamSchedules={hasPermission(context, 'exam.view')}
            canViewExamRegisters={hasPermission(context, 'exam.view')}
            canViewExamMakeups={hasPermission(context, 'exam.makeup.manage')}
            canViewExamResults={hasPermission(context, 'exam.result.view')}
            canViewExamReports={hasPermission(context, 'exam.report.view')}
            canManageExamSettings={hasPermission(context, 'exam.settings.manage')}
            canViewFinance={hasAnyPermission(context, [
              'finance.dashboard.view',
              'finance.invoice.view',
              'finance.payment.view',
              'finance.report.view',
            ])}
            canManageFinanceSettings={hasPermission(context, 'finance.settings.manage')}
            canManageFinanceCatalog={hasAnyPermission(context, [
              'finance.fee_category.manage',
              'finance.fee_item.manage',
              'finance.payment_method.manage',
            ])}
            canViewFeeStructures={hasPermission(context, 'finance.fee_structure.manage')}
            canViewInvoices={hasPermission(context, 'finance.invoice.view')}
            canViewPayments={hasPermission(context, 'finance.payment.view')}
            canViewDiscounts={hasPermission(context, 'finance.discount.view')}
            canViewRefunds={hasPermission(context, 'finance.refund.view')}
            canViewAdjustments={hasPermission(context, 'finance.adjustment.view')}
            canViewCashier={hasPermission(context, 'finance.cashier.manage')}
            canViewFinanceReports={hasPermission(context, 'finance.report.view')}
            canViewStudentFinance={hasPermission(context, 'finance.account.view')}
            canViewTransportation={hasAnyPermission(context, [
              'transportation.dashboard.view',
              'transportation.vehicles.view',
              'transportation.staff.view',
              'transportation.routes.view',
              'transportation.subscriptions.view',
              'transportation.trips.view',
              'transportation.incidents.view',
              'transportation.maintenance.view',
              'transportation.reports.view',
              'transportation.settings.manage',
              'transportation.finance.manage',
            ])}
            canViewHr={hasAnyPermission(context, HR_ADMIN_PERMISSIONS)}
            canUseHrPortal={hasPermission(context, HR_PERMISSIONS.selfView)}
            canViewPayroll={hasAnyPermission(context, PAYROLL_ADMIN_PERMISSIONS)}
            canViewProcurement={hasAnyPermission(context, PROCUREMENT_ADMIN_PERMISSIONS)}
            canViewFacilities={hasAnyPermission(context, FACILITIES_ADMIN_PERMISSIONS)}
            canViewReporting={hasAnyPermission(context, [...REPORTING_ADMIN_PERMISSIONS])}
            canViewDocuments={hasAnyPermission(context, [...DOCUMENT_ADMIN_PERMISSIONS])}
            canViewCommunications={hasAnyPermission(context, [
              COMMUNICATIONS_PERMISSIONS.dashboardView,
              COMMUNICATIONS_PERMISSIONS.announcementView,
              COMMUNICATIONS_PERMISSIONS.requestView,
              COMMUNICATIONS_PERMISSIONS.eventManage,
              COMMUNICATIONS_PERMISSIONS.reportView,
              COMMUNICATIONS_PERMISSIONS.settingsManage,
              COMMUNICATIONS_PERMISSIONS.templateManage,
            ])}
            canUsePayrollPortal={hasPermission(context, PAYROLL_PERMISSIONS.selfView)}
            canViewLibrary={hasAnyPermission(context, [
              'library.dashboard.view',
              'library.catalog.view',
              'library.copies.view',
              'library.borrowers.view',
              'library.loans.view',
              'library.reservations.view',
              'library.incidents.view',
              'library.reports.view',
              'library.settings.manage',
            ])}
          />
        </AdminSidebar>
        <div className="min-w-0">
          <SectionWorkspaceNav
            locale={locale}
            sections={sectionNavigation}
            dashboardLabel={dictionary.dashboard.nav.dashboard}
            workspaceLabel={dictionary.nav.overview}
          >
            {children}
          </SectionWorkspaceNav>
        </div>
      </div>
    </section>
  );
}
