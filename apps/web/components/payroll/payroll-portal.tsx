'use client';

import type { Dictionary } from '@sms/i18n';
import { formatMoney } from '@/lib/finance/money';
import {
  Notice,
  PayrollPanel,
  PayrollTable,
  StatusPill,
  child,
  isoDate,
  record,
  records,
  text,
  useHrFetch,
} from './payroll-ui';

type PortalData = {
  employee?: Record<string, unknown>;
  salary?: Record<string, unknown> | null;
  payslips?: unknown[];
  payments?: unknown[];
  currencyPrecisions?: Record<string, number>;
};

export function PayrollPortal({ dictionary }: { dictionary: Dictionary }) {
  const t = dictionary.admin.payroll;
  const { data, loading, error } = useHrFetch<PortalData>('/api/v1/payroll/me');
  if (loading) return <p className="p-6 text-sm text-slate-500">{t.common.loading}</p>;
  if (error) {
    return (
      <div className="space-y-2 p-6">
        <h1 className="text-2xl font-semibold text-slate-900">{t.portal.heading}</h1>
        <Notice tone="error">{error}</Notice>
        <p className="text-sm text-slate-600">{t.messages.confidentiality}</p>
      </div>
    );
  }
  const employee = record(data?.employee);
  const salary = record(data?.salary);
  const payslips = records(data?.payslips);
  const payments = records(data?.payments);
  const precisions = data?.currencyPrecisions ?? {};
  const money = (minor: unknown, currencyCode: unknown) => {
    const code = text(currencyCode);
    const amount = typeof minor === 'number' ? minor : Number(minor ?? 0);
    return (
      <span dir="ltr" className="whitespace-nowrap tabular-nums">
        {formatMoney(Number.isFinite(amount) ? amount : 0, precisions[code] ?? 2)} {code}
      </span>
    );
  };
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{t.portal.heading}</h1>
        <p className="mt-1 text-sm text-slate-600">{t.portal.description}</p>
      </div>
      <PayrollPanel title={t.common.employee}>
        <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <span className="text-slate-500">{t.common.employeeNumber}: </span>
            {text(employee['employeeNumber'])}
          </div>
          <div>
            <span className="text-slate-500">{t.common.branch}: </span>
            {text(child(employee, 'branch')['nameEn'])}
          </div>
          <div>
            <span className="text-slate-500">{t.common.department}: </span>
            {text(child(employee, 'department')['nameEn'])}
          </div>
          <div>
            <span className="text-slate-500">{t.common.jobTitle}: </span>
            {text(child(employee, 'jobTitle')['nameEn'])}
          </div>
        </div>
      </PayrollPanel>
      <PayrollPanel title={t.portal.currentSalary}>
        {salary['id'] ? (
          <PayrollTable
            headers={[
              t.common.basicSalary,
              t.common.currency,
              t.common.effectiveFrom,
              t.common.status,
            ]}
            rows={[
              [
                money(salary['basicSalaryMinor'], salary['currencyCode']),
                text(salary['currencyCode']),
                isoDate(text(salary['effectiveFrom'])),
                <StatusPill key="status" value={text(salary['status'])} />,
              ],
            ]}
            empty={t.common.noRecords}
          />
        ) : (
          <p className="text-sm text-slate-500">{t.common.noRecords}</p>
        )}
      </PayrollPanel>
      <PayrollPanel title={t.portal.payslips}>
        <PayrollTable
          headers={[
            t.common.reference,
            t.common.period,
            t.common.gross,
            t.common.deductions,
            t.common.net,
            t.common.status,
            t.payslips.generatedAt,
          ]}
          rows={payslips.map((item) => {
            const payslip = record(item);
            return [
              text(payslip['reference']),
              text(child(payslip, 'period')['code']),
              money(payslip['grossMinor'], payslip['currencyCode']),
              money(payslip['deductionsMinor'], payslip['currencyCode']),
              money(payslip['netMinor'], payslip['currencyCode']),
              <StatusPill key="status" value={text(payslip['status'])} />,
              isoDate(text(payslip['generatedAt'])),
            ];
          })}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
      <PayrollPanel title={t.portal.payments}>
        <PayrollTable
          headers={[
            t.payments.batchNumber,
            t.payments.paymentDate,
            t.common.amount,
            t.common.status,
          ]}
          rows={payments.map((item) => {
            const payment = record(item);
            const batch = child(payment, 'batch');
            return [
              text(batch['batchNumber']),
              isoDate(text(batch['paymentDate'])),
              money(payment['amountMinor'], batch['currencyCode']),
              <StatusPill key="status" value={text(payment['status'])} />,
            ];
          })}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
      <Notice tone="info">{t.payments.noConfirmation}</Notice>
    </div>
  );
}
