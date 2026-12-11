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
  const active = tabs.some((tab) => tab.key === initialTab)
    ? initialTab
    : (tabs[0]?.key ?? 'overview');
  const props = { locale, t, options, csrfToken, permissions, branchId };
  return (
    <div className="space-y-4">
      {options.branches.length > 1 ? (
        <div className="flex justify-end">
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
        </div>
      ) : null}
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
