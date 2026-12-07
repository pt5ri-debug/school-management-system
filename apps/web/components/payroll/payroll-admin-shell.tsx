'use client';

import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { PayrollOptions, PayrollPermissions } from '@/lib/payroll/types';
import { PayrollSelect } from './payroll-ui';
import { OverviewPanel, SalariesPanel, SettingsPanel, StructuresPanel } from './payroll-panels';
import {
  AdjustmentsPanel,
  PaymentsPanel,
  PayslipsPanel,
  PeriodsPanel,
  ReportsPanel,
} from './payroll-workflow-panels';

type Locale = 'en' | 'ar';

export function PayrollAdminShell({
  locale,
  dictionary,
  options,
  csrfToken,
  permissions,
  initialTab,
  dashboard,
}: {
  locale: Locale;
  dictionary: Dictionary;
  options: PayrollOptions;
  csrfToken: string;
  permissions: PayrollPermissions;
  initialTab: string;
  dashboard?: Record<string, unknown>;
}) {
  const t = dictionary.admin.payroll;
  const [activeTab, setActiveTab] = useState(initialTab);
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const tabs = [
    { key: 'overview', label: t.nav.overview, allowed: permissions.dashboardView },
    { key: 'settings', label: t.nav.settings, allowed: permissions.settingsManage },
    { key: 'structures', label: t.nav.structures, allowed: permissions.structureManage },
    { key: 'salaries', label: t.nav.salaries, allowed: permissions.salaryView },
    { key: 'periods', label: t.nav.periods, allowed: permissions.review },
    { key: 'adjustments', label: t.nav.adjustments, allowed: permissions.adjustmentManage },
    { key: 'payslips', label: t.nav.payslips, allowed: permissions.payslipView },
    { key: 'payments', label: t.nav.payments, allowed: permissions.paymentInitiate },
    { key: 'reports', label: t.nav.reports, allowed: permissions.reportView },
  ].filter((tab) => tab.allowed);
  const active = tabs.some((tab) => tab.key === activeTab)
    ? activeTab
    : (tabs[0]?.key ?? 'overview');
  const props = { locale, t, options, csrfToken, permissions, branchId };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{t.title}</h1>
          <p className="mt-1 max-w-3xl text-sm text-slate-600">{t.subtitle}</p>
        </div>
        {options.branches.length > 1 ? (
          <label className="text-sm">
            <span className="mb-1 block font-medium text-slate-700">{t.common.branch}</span>
            <PayrollSelect value={branchId} onChange={(event) => setBranchId(event.target.value)}>
              {options.branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.code} — {locale === 'ar' ? branch.nameAr : branch.nameEn}
                </option>
              ))}
            </PayrollSelect>
          </label>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${
              active === tab.key
                ? 'bg-brand text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {active === 'overview' ? <OverviewPanel {...props} dashboard={dashboard} /> : null}
      {active === 'settings' ? <SettingsPanel {...props} /> : null}
      {active === 'structures' ? <StructuresPanel {...props} /> : null}
      {active === 'salaries' ? <SalariesPanel {...props} /> : null}
      {active === 'periods' ? <PeriodsPanel {...props} /> : null}
      {active === 'adjustments' ? <AdjustmentsPanel {...props} /> : null}
      {active === 'payslips' ? <PayslipsPanel {...props} /> : null}
      {active === 'payments' ? <PaymentsPanel {...props} /> : null}
      {active === 'reports' ? <ReportsPanel {...props} /> : null}
    </div>
  );
}
