'use client';

import Link from 'next/link';
import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { HrPageOptions } from '@/lib/hr/page-options';
import { HrTabs } from './hr-ui';
import {
  AssignmentsPanel,
  AttendancePanel,
  ContractsPanel,
  CorrectionsPanel,
  DepartmentsPanel,
  DocumentsPanel,
  EmployeeCreatePanel,
  EmployeeDetailPanel,
  EmployeesPanel,
  EvaluationsPanel,
  JobTitlesPanel,
  LeaveTypesPanel,
  LeavesPanel,
  OverviewPanel,
  PerformancePanel,
  ReportsPanel,
  RequestsPanel,
  SettingsPanel,
  TrainingPanel,
} from './hr-panels';

type Locale = 'en' | 'ar';

export type HrAdminShellProps = {
  locale: Locale;
  dictionary: Dictionary;
  options: HrPageOptions;
  csrfToken: string;
  permissions: Record<string, boolean>;
  initialTab: string;
  employeeId?: string;
  createMode?: boolean;
  dashboard?: Record<string, unknown>;
};

export function HrAdminShell({
  locale,
  dictionary,
  options,
  csrfToken,
  permissions,
  initialTab,
  employeeId,
  createMode,
  dashboard,
}: HrAdminShellProps) {
  const t = dictionary.admin.hr;
  const [activeTab, setActiveTab] = useState(initialTab);
  const tabs = [
    { key: 'overview', label: t.nav.overview, allowed: permissions.dashboardView },
    { key: 'settings', label: t.nav.settings, allowed: permissions.settingsManage },
    { key: 'employees', label: t.nav.employees, allowed: permissions.employeeView },
    { key: 'departments', label: t.nav.departments, allowed: permissions.settingsManage },
    { key: 'jobTitles', label: t.nav.jobTitles, allowed: permissions.settingsManage },
    { key: 'assignments', label: t.nav.assignments, allowed: permissions.assignmentManage },
    { key: 'contracts', label: t.nav.contracts, allowed: permissions.employeeView },
    { key: 'attendance', label: t.nav.attendance, allowed: permissions.attendanceView },
    { key: 'corrections', label: t.nav.corrections, allowed: permissions.attendanceView },
    { key: 'leaves', label: t.nav.leaves, allowed: permissions.leaveView },
    { key: 'leaveTypes', label: t.nav.leaveTypes, allowed: permissions.settingsManage },
    { key: 'performance', label: t.nav.performance, allowed: permissions.evaluationView },
    { key: 'evaluations', label: t.nav.evaluations, allowed: permissions.evaluationView },
    { key: 'training', label: t.nav.training, allowed: permissions.trainingView },
    { key: 'requests', label: t.nav.requests, allowed: permissions.requestView },
    { key: 'documents', label: t.nav.documents, allowed: permissions.documentView },
    { key: 'reports', label: t.nav.reports, allowed: permissions.reportView },
  ].filter((tab) => tab.allowed);
  const panelProps = { locale, t, options, csrfToken, permissions, dashboard };
  if (employeeId) {
    return (
      <div className="space-y-4">
        <Link href={`/${locale}/admin/hr/employees`} className="text-sm text-brand underline">
          ← {t.nav.employees}
        </Link>
        <EmployeeDetailPanel {...panelProps} employeeId={employeeId} />
      </div>
    );
  }
  if (createMode) {
    return (
      <div className="space-y-4">
        <Link href={`/${locale}/admin/hr/employees`} className="text-sm text-brand underline">
          ← {t.nav.employees}
        </Link>
        <EmployeeCreatePanel {...panelProps} />
      </div>
    );
  }
  const active = tabs.some((tab) => tab.key === activeTab)
    ? activeTab
    : (tabs[0]?.key ?? 'overview');
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{t.title}</h1>
        <p className="mt-1 text-sm text-slate-600">{t.subtitle}</p>
      </div>
      <HrTabs
        items={tabs.map(({ key, label }) => ({ key, label }))}
        active={active}
        onChange={setActiveTab}
      />
      {active === 'overview' ? <OverviewPanel {...panelProps} /> : null}
      {active === 'settings' ? <SettingsPanel {...panelProps} /> : null}
      {active === 'employees' ? <EmployeesPanel {...panelProps} /> : null}
      {active === 'departments' ? <DepartmentsPanel {...panelProps} /> : null}
      {active === 'jobTitles' ? <JobTitlesPanel {...panelProps} /> : null}
      {active === 'assignments' ? <AssignmentsPanel {...panelProps} /> : null}
      {active === 'contracts' ? <ContractsPanel {...panelProps} /> : null}
      {active === 'attendance' ? <AttendancePanel {...panelProps} /> : null}
      {active === 'corrections' ? <CorrectionsPanel {...panelProps} /> : null}
      {active === 'corrections' ? <CorrectionsPanel {...panelProps} /> : null}
      {active === 'leaves' ? <LeavesPanel {...panelProps} /> : null}
      {active === 'leaveTypes' ? <LeaveTypesPanel {...panelProps} /> : null}
      {active === 'performance' ? <PerformancePanel {...panelProps} /> : null}
      {active === 'evaluations' ? <EvaluationsPanel {...panelProps} /> : null}
      {active === 'training' ? <TrainingPanel {...panelProps} /> : null}
      {active === 'requests' ? <RequestsPanel {...panelProps} /> : null}
      {active === 'documents' ? <DocumentsPanel {...panelProps} /> : null}
      {active === 'reports' ? <ReportsPanel {...panelProps} /> : null}
    </div>
  );
}
