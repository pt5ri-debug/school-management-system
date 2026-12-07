'use client';

import { useState, type FormEvent } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { PayrollOptions, PayrollPermissions } from '@/lib/payroll/types';
import {
  Money,
  Notice,
  moneyText,
  PayrollButton,
  PayrollField,
  PayrollInput,
  PayrollPanel,
  PayrollSelect,
  PayrollTable,
  PayrollTextarea,
  StatCard,
  StatusPill,
  child,
  employeeLabel,
  isoDate,
  labelName,
  record,
  records,
  sendHr,
  text,
  useHrFetch,
} from './payroll-ui';

type Locale = 'en' | 'ar';
export type PayrollPanelProps = {
  locale: Locale;
  t: Dictionary['admin']['payroll'];
  options: PayrollOptions;
  csrfToken: string;
  permissions: PayrollPermissions;
  branchId: string;
};

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Request failed';
}

function useAction() {
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function run(operation: () => Promise<unknown>, successMessage: string) {
    setBusy(true);
    setError(null);
    setSuccess(null);
    try {
      await operation();
      setSuccess(successMessage);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }
  return { error, success, busy, run, setError };
}

export function OverviewPanel({
  t,
  options,
  branchId,
  dashboard,
}: PayrollPanelProps & { dashboard?: Record<string, unknown> }) {
  const { data, loading, error } = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/overview?branchId=${encodeURIComponent(branchId)}`,
  );
  const view = data ?? dashboard ?? {};
  const periods = records(view['periods']);
  const latest = record(view['latest']);
  return (
    <div className="space-y-4">
      {loading ? <p className="text-sm text-slate-500">{t.common.loading}</p> : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t.periods.heading}
          value={text(latest['periodKey']) || '—'}
          hint={text(latest['status'])}
        />
        <StatCard
          label={t.common.net}
          value={
            latest['id'] ? moneyText(latest['netMinor'], latest['currencyCode'], options) : '—'
          }
          hint={t.common.period}
        />
        <StatCard
          label={t.salaries.heading}
          value={text(view['activeSalaryCount'] ?? 0)}
          hint={t.statuses.ACTIVE}
        />
        <StatCard
          label={t.adjustments.heading}
          value={text(view['pendingAdjustmentCount'] ?? 0)}
          hint={t.statuses.SUBMITTED}
        />
      </div>
      <PayrollPanel title={t.periods.heading} subtitle={t.periods.description}>
        <PayrollTable
          headers={[
            t.periods.code,
            t.periods.periodKey,
            t.common.status,
            t.periods.employees,
            t.common.gross,
            t.common.deductions,
            t.common.net,
          ]}
          rows={periods.map((period) => [
            text(period['code']),
            text(period['periodKey']),
            <StatusPill key="status" value={text(period['status'])} />,
            text(period['employeeCount']),
            <Money
              key="gross"
              minor={period['grossMinor']}
              currencyCode={period['currencyCode']}
              options={options}
            />,
            <Money
              key="ded"
              minor={period['deductionsMinor']}
              currencyCode={period['currencyCode']}
              options={options}
            />,
            <Money
              key="net"
              minor={period['netMinor']}
              currencyCode={period['currencyCode']}
              options={options}
            />,
          ])}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
      <Notice tone="info">{t.messages.confidentiality}</Notice>
    </div>
  );
}

export function SettingsPanel({ t, options, csrfToken, branchId }: PayrollPanelProps) {
  const { data, loading, error, reload } = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/settings?branchId=${encodeURIComponent(branchId)}`,
  );
  const action = useAction();
  const setting = record(data?.['setting']);
  const currencies = records(data?.['currencies']);
  const availableCurrencies = currencies.length > 0 ? currencies : options.currencies;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = {
      branchId,
      defaultCurrencyCode: text(form.get('defaultCurrencyCode')),
      payrollFrequency: 'MONTHLY',
      payrollPrefix: text(form.get('payrollPrefix')),
      payslipPrefix: text(form.get('payslipPrefix')),
      paymentPrefix: text(form.get('paymentPrefix')),
      workingDaysPerMonth: Number(form.get('workingDaysPerMonth')),
      workingHoursPerDay: Number(form.get('workingHoursPerDay')),
      roundingMode: text(form.get('roundingMode')),
      cutoffDay: Number(form.get('cutoffDay')),
      requireSeparateApprover: form.get('requireSeparateApprover') === 'on',
      allowReopen: form.get('allowReopen') === 'on',
      deductUnpaidLeave: form.get('deductUnpaidLeave') === 'on',
      unpaidLeaveDeductionBasisPoints: Number(form.get('unpaidLeaveDeductionBasisPoints')),
      deductAbsence: form.get('deductAbsence') === 'on',
      absenceDeductionBasisPoints: Number(form.get('absenceDeductionBasisPoints')),
      deductLateMinutes: form.get('deductLateMinutes') === 'on',
      lateDeductionPerMinuteMinor: Number(form.get('lateDeductionPerMinuteMinor')),
      deductEarlyDeparture: form.get('deductEarlyDeparture') === 'on',
      earlyDeductionPerMinuteMinor: Number(form.get('earlyDeductionPerMinuteMinor')),
      overtimeEnabled: form.get('overtimeEnabled') === 'on',
      overtimeRateBasisPoints: Number(form.get('overtimeRateBasisPoints')),
      notes: text(form.get('notes')) || null,
    };
    await action.run(
      () => sendHr('/api/v1/admin/payroll/settings', 'PATCH', csrfToken, payload),
      t.messages.saved,
    );
    reload();
  }
  if (loading && !setting['id'])
    return <p className="text-sm text-slate-500">{t.common.loading}</p>;
  if (error) return <Notice tone="error">{error}</Notice>;
  return (
    <PayrollPanel title={t.settings.heading} subtitle={t.settings.description}>
      <form
        key={`${text(setting['id'])}-${text(setting['updatedAt'])}`}
        onSubmit={submit}
        className="space-y-4"
      >
        {action.error ? <Notice tone="error">{action.error}</Notice> : null}
        {action.success ? <Notice tone="success">{action.success}</Notice> : null}
        <div className="grid gap-3 md:grid-cols-3">
          <PayrollField label={t.settings.defaultCurrency}>
            <PayrollSelect
              name="defaultCurrencyCode"
              defaultValue={text(setting['defaultCurrencyCode'])}
            >
              {availableCurrencies.map((currency) => (
                <option key={text(currency['code'])} value={text(currency['code'])}>
                  {text(currency['code'])} — {text(currency['nameEn'])}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.settings.payrollPrefix}>
            <PayrollInput
              name="payrollPrefix"
              defaultValue={text(setting['payrollPrefix'] ?? 'PAY')}
              required
            />
          </PayrollField>
          <PayrollField label={t.settings.payslipPrefix}>
            <PayrollInput
              name="payslipPrefix"
              defaultValue={text(setting['payslipPrefix'] ?? 'PSL')}
              required
            />
          </PayrollField>
          <PayrollField label={t.settings.paymentPrefix}>
            <PayrollInput
              name="paymentPrefix"
              defaultValue={text(setting['paymentPrefix'] ?? 'PMT')}
              required
            />
          </PayrollField>
          <PayrollField label={t.settings.workingDays}>
            <PayrollInput
              name="workingDaysPerMonth"
              type="number"
              min={1}
              max={31}
              defaultValue={text(setting['workingDaysPerMonth'] ?? 22)}
              required
            />
          </PayrollField>
          <PayrollField label={t.settings.workingHours}>
            <PayrollInput
              name="workingHoursPerDay"
              type="number"
              min={1}
              max={24}
              defaultValue={text(setting['workingHoursPerDay'] ?? 8)}
              required
            />
          </PayrollField>
          <PayrollField label={t.settings.rounding}>
            <PayrollSelect
              name="roundingMode"
              defaultValue={text(setting['roundingMode'] ?? 'half_up')}
            >
              <option value="half_up">half_up</option>
              <option value="half_even">half_even</option>
              <option value="down">down</option>
              <option value="up">up</option>
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.settings.cutoffDay}>
            <PayrollInput
              name="cutoffDay"
              type="number"
              min={1}
              max={31}
              defaultValue={text(setting['cutoffDay'] ?? 25)}
              required
            />
          </PayrollField>
          <PayrollField label={t.settings.unpaidLeaveRate}>
            <PayrollInput
              name="unpaidLeaveDeductionBasisPoints"
              type="number"
              min={0}
              max={100000}
              defaultValue={text(setting['unpaidLeaveDeductionBasisPoints'] ?? 10000)}
            />
          </PayrollField>
          <PayrollField label={t.settings.absenceRate}>
            <PayrollInput
              name="absenceDeductionBasisPoints"
              type="number"
              min={0}
              max={100000}
              defaultValue={text(setting['absenceDeductionBasisPoints'] ?? 10000)}
            />
          </PayrollField>
          <PayrollField label={t.settings.lateRate}>
            <PayrollInput
              name="lateDeductionPerMinuteMinor"
              type="number"
              min={0}
              defaultValue={text(setting['lateDeductionPerMinuteMinor'] ?? 0)}
            />
          </PayrollField>
          <PayrollField label={t.settings.earlyRate}>
            <PayrollInput
              name="earlyDeductionPerMinuteMinor"
              type="number"
              min={0}
              defaultValue={text(setting['earlyDeductionPerMinuteMinor'] ?? 0)}
            />
          </PayrollField>
          <PayrollField label={t.settings.overtimeRate}>
            <PayrollInput
              name="overtimeRateBasisPoints"
              type="number"
              min={0}
              max={100000}
              defaultValue={text(setting['overtimeRateBasisPoints'] ?? 12500)}
            />
          </PayrollField>
        </div>
        <div className="grid gap-2 text-sm md:grid-cols-2">
          {[
            [
              'requireSeparateApprover',
              t.settings.separateApprover,
              setting['requireSeparateApprover'],
            ],
            ['allowReopen', t.settings.allowReopen, setting['allowReopen']],
            ['deductUnpaidLeave', t.settings.deductUnpaidLeave, setting['deductUnpaidLeave']],
            ['deductAbsence', t.settings.deductAbsence, setting['deductAbsence']],
            ['deductLateMinutes', t.settings.deductLate, setting['deductLateMinutes']],
            ['deductEarlyDeparture', t.settings.deductEarly, setting['deductEarlyDeparture']],
            ['overtimeEnabled', t.settings.overtimeEnabled, setting['overtimeEnabled']],
          ].map(([name, label, checked]) => (
            <label
              key={String(name)}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2"
            >
              <input type="checkbox" name={String(name)} defaultChecked={Boolean(checked)} />
              <span>{String(label)}</span>
            </label>
          ))}
        </div>
        <PayrollField label={t.common.notes}>
          <PayrollTextarea name="notes" defaultValue={text(setting['notes'])} rows={3} />
        </PayrollField>
        <PayrollButton type="submit" disabled={action.busy}>
          {action.busy ? t.common.saving : t.common.save}
        </PayrollButton>
      </form>
    </PayrollPanel>
  );
}

export function StructuresPanel({ t, options, csrfToken }: PayrollPanelProps) {
  const { data, error, reload } = useHrFetch<Record<string, unknown>>(
    '/api/v1/admin/payroll/structures',
  );
  const action = useAction();
  const structures = records(data?.['structures']).length
    ? records(data?.['structures'])
    : options.structures;
  const components = options.components;
  async function createComponent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action.run(
      () =>
        sendHr('/api/v1/admin/payroll/components', 'POST', csrfToken, {
          code: text(form.get('code')),
          nameEn: text(form.get('nameEn')),
          nameAr: text(form.get('nameAr')),
          componentType: text(form.get('componentType')),
          calculationMethod: text(form.get('calculationMethod')),
          sortOrder: Number(form.get('sortOrder') ?? 0),
        }),
      t.messages.created,
    );
    reload();
  }
  async function createStructure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const componentId = text(form.get('componentId'));
    const amount = text(form.get('amount'));
    await action.run(
      () =>
        sendHr('/api/v1/admin/payroll/structures', 'POST', csrfToken, {
          code: text(form.get('code')),
          nameEn: text(form.get('nameEn')),
          nameAr: text(form.get('nameAr')),
          currencyCode: text(form.get('currencyCode')),
          effectiveFrom: text(form.get('effectiveFrom')),
          status: 'ACTIVE',
          components: componentId
            ? [{ componentId, calculationMethod: 'FIXED', amount: amount || null }]
            : [],
        }),
      t.messages.created,
    );
    reload();
  }
  return (
    <div className="space-y-4">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="success">{action.success}</Notice> : null}
      <PayrollPanel title={t.components.heading} subtitle={t.components.description}>
        <form onSubmit={createComponent} className="grid gap-3 md:grid-cols-3">
          <PayrollField label={t.components.code}>
            <PayrollInput name="code" required />
          </PayrollField>
          <PayrollField label={t.components.nameEn}>
            <PayrollInput name="nameEn" required />
          </PayrollField>
          <PayrollField label={t.components.nameAr}>
            <PayrollInput name="nameAr" required />
          </PayrollField>
          <PayrollField label={t.components.type}>
            <PayrollSelect name="componentType" defaultValue="FIXED_ALLOWANCE">
              {[
                'FIXED_ALLOWANCE',
                'VARIABLE_EARNING',
                'DEDUCTION',
                'OVERTIME',
                'BONUS',
                'ADJUSTMENT',
                'UNPAID_LEAVE',
                'ABSENCE',
              ].map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.components.method}>
            <PayrollSelect name="calculationMethod" defaultValue="FIXED">
              {['FIXED', 'PERCENT_BASIC', 'PER_DAY', 'PER_HOUR', 'MANUAL'].map((method) => (
                <option key={method} value={method}>
                  {method}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label="Sort">
            <PayrollInput name="sortOrder" type="number" defaultValue={100} />
          </PayrollField>
          <div className="flex items-end">
            <PayrollButton type="submit" disabled={action.busy}>
              {t.common.create}
            </PayrollButton>
          </div>
        </form>
        <PayrollTable
          headers={[
            t.components.code,
            t.components.nameEn,
            t.components.type,
            t.components.method,
            t.common.status,
          ]}
          rows={components.map((component) => [
            text(component.code),
            labelName(component, 'en'),
            text(component.componentType),
            text(component.calculationMethod),
            <StatusPill key="active" value={component.isActive ? 'ACTIVE' : 'CANCELLED'} />,
          ])}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
      <PayrollPanel title={t.structures.heading} subtitle={t.structures.description}>
        <form onSubmit={createStructure} className="grid gap-3 md:grid-cols-3">
          <PayrollField label={t.structures.code}>
            <PayrollInput name="code" required />
          </PayrollField>
          <PayrollField label={t.components.nameEn}>
            <PayrollInput name="nameEn" required />
          </PayrollField>
          <PayrollField label={t.components.nameAr}>
            <PayrollInput name="nameAr" required />
          </PayrollField>
          <PayrollField label={t.common.currency}>
            <PayrollSelect name="currencyCode" defaultValue={options.currencies[0]?.code ?? 'USD'}>
              {options.currencies.map((currency) => (
                <option key={currency.code} value={currency.code}>
                  {currency.code}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.common.effectiveFrom}>
            <PayrollInput name="effectiveFrom" type="date" required />
          </PayrollField>
          <PayrollField label={t.structures.components}>
            <PayrollSelect name="componentId" defaultValue="">
              <option value="">{t.common.none}</option>
              {components
                .filter((component) => component.isActive)
                .map((component) => (
                  <option key={component.id} value={component.id}>
                    {component.code} — {labelName(component, 'en')}
                  </option>
                ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.common.amount}>
            <PayrollInput name="amount" inputMode="decimal" placeholder="0.00" />
          </PayrollField>
          <div className="flex items-end">
            <PayrollButton type="submit" disabled={action.busy}>
              {t.common.create}
            </PayrollButton>
          </div>
        </form>
        <PayrollTable
          headers={[
            t.structures.code,
            t.components.nameEn,
            t.common.currency,
            t.common.effectiveFrom,
            t.common.status,
            t.structures.components,
          ]}
          rows={structures.map((structure) => {
            const parts = records(structure['components']);
            return [
              text(structure['code']),
              text(structure['nameEn']),
              text(structure['currencyCode']),
              isoDate(text(structure['effectiveFrom'])),
              <StatusPill key="status" value={text(structure['status'])} />,
              parts.map((part) => text(child(part, 'component')['code'])).join(', ') || '—',
            ];
          })}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
    </div>
  );
}

export function SalariesPanel({ t, options, csrfToken, branchId, permissions }: PayrollPanelProps) {
  const { data, loading, error, reload } = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/salaries?branchId=${encodeURIComponent(branchId)}`,
  );
  const action = useAction();
  const salaries = records(data?.['salaries']);
  const employees = options.employees.filter((employee) => employee.branchId === branchId);
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action.run(
      () =>
        sendHr('/api/v1/admin/payroll/salaries', 'POST', csrfToken, {
          employeeId: text(form.get('employeeId')),
          structureId: text(form.get('structureId')) || null,
          currencyCode: text(form.get('currencyCode')),
          basicSalary: text(form.get('basicSalary')),
          effectiveFrom: text(form.get('effectiveFrom')),
          effectiveTo: text(form.get('effectiveTo')) || null,
          reason: text(form.get('reason')),
          closePrevious: true,
        }),
      t.messages.created,
    );
    reload();
  }
  async function act(actionName: 'SUSPEND' | 'RESUME' | 'END') {
    if (!selectedId || !reason.trim()) {
      action.setError(t.messages.noSelection);
      return;
    }
    await action.run(
      () =>
        sendHr(`/api/v1/admin/payroll/salaries/${selectedId}`, 'POST', csrfToken, {
          action: actionName,
          reason,
        }),
      t.messages.saved,
    );
    setReason('');
    reload();
  }
  return (
    <div className="space-y-4">
      {error ? <Notice tone="error">{error}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="success">{action.success}</Notice> : null}
      {permissions.salaryModify ? (
        <PayrollPanel title={t.salaries.assign} subtitle={t.salaries.description}>
          <form onSubmit={assign} className="grid gap-3 md:grid-cols-3">
            <PayrollField label={t.common.employee}>
              <PayrollSelect name="employeeId" required>
                <option value="">{t.common.select}</option>
                {employees.map((employee) => (
                  <option key={employee.id} value={employee.id}>
                    {employeeLabel(employee, 'en')}
                  </option>
                ))}
              </PayrollSelect>
            </PayrollField>
            <PayrollField label={t.salaries.structure}>
              <PayrollSelect name="structureId" defaultValue="">
                <option value="">{t.common.none}</option>
                {options.structures.map((structure) => (
                  <option key={structure.id} value={structure.id}>
                    {structure.code} — {labelName(structure, 'en')}
                  </option>
                ))}
              </PayrollSelect>
            </PayrollField>
            <PayrollField label={t.common.currency}>
              <PayrollSelect
                name="currencyCode"
                defaultValue={options.currencies[0]?.code ?? 'USD'}
              >
                {options.currencies.map((currency) => (
                  <option key={currency.code} value={currency.code}>
                    {currency.code}
                  </option>
                ))}
              </PayrollSelect>
            </PayrollField>
            <PayrollField label={t.common.basicSalary}>
              <PayrollInput name="basicSalary" inputMode="decimal" required />
            </PayrollField>
            <PayrollField label={t.common.effectiveFrom}>
              <PayrollInput name="effectiveFrom" type="date" required />
            </PayrollField>
            <PayrollField label={t.common.effectiveTo}>
              <PayrollInput name="effectiveTo" type="date" />
            </PayrollField>
            <PayrollField label={t.common.reason}>
              <PayrollInput name="reason" required minLength={3} />
            </PayrollField>
            <div className="flex items-end">
              <PayrollButton type="submit" disabled={action.busy}>
                {t.salaries.assign}
              </PayrollButton>
            </div>
          </form>
        </PayrollPanel>
      ) : null}
      <PayrollPanel title={t.salaries.heading} subtitle={t.salaries.description}>
        {loading ? <p className="text-sm text-slate-500">{t.common.loading}</p> : null}
        <PayrollTable
          headers={[
            t.common.employee,
            t.salaries.structure,
            t.common.basicSalary,
            t.common.currency,
            t.common.effectiveFrom,
            t.common.effectiveTo,
            t.common.status,
            t.common.actions,
          ]}
          rows={salaries.map((salary) => {
            const employee = child(salary, 'employee');
            return [
              `${text(employee['employeeNumber'])} — ${text(employee['nameEn'])}`,
              text(child(salary, 'structure')['code']) || '—',
              <Money
                key="basic"
                minor={salary['basicSalaryMinor']}
                currencyCode={salary['currencyCode']}
                options={options}
              />,
              text(salary['currencyCode']),
              isoDate(text(salary['effectiveFrom'])),
              isoDate(text(salary['effectiveTo'])) || '—',
              <StatusPill key="status" value={text(salary['status'])} />,
              permissions.salaryModify ? (
                <button
                  key="select"
                  type="button"
                  className="text-brand underline"
                  onClick={() => setSelectedId(text(salary['id']))}
                >
                  {t.common.select}
                </button>
              ) : (
                '—'
              ),
            ];
          })}
          empty={t.common.noRecords}
        />
        {selectedId && permissions.salaryModify ? (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <PayrollField label={t.common.reason}>
              <PayrollInput value={reason} onChange={(event) => setReason(event.target.value)} />
            </PayrollField>
            <PayrollButton tone="secondary" onClick={() => void act('SUSPEND')}>
              {t.salaries.suspend}
            </PayrollButton>
            <PayrollButton tone="secondary" onClick={() => void act('RESUME')}>
              {t.salaries.resume}
            </PayrollButton>
            <PayrollButton tone="danger" onClick={() => void act('END')}>
              {t.salaries.end}
            </PayrollButton>
          </div>
        ) : null}
      </PayrollPanel>
    </div>
  );
}
