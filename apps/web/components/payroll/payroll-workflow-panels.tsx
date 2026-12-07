'use client';

import { useState, type FormEvent } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { PayrollOptions, PayrollPermissions } from '@/lib/payroll/types';
import {
  Money,
  Notice,
  PayrollButton,
  PayrollField,
  PayrollInput,
  PayrollPanel,
  PayrollSelect,
  PayrollTable,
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
type PanelProps = {
  locale: Locale;
  t: Dictionary['admin']['payroll'];
  options: PayrollOptions;
  csrfToken: string;
  permissions: PayrollPermissions;
  branchId: string;
};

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
      setError(caught instanceof Error ? caught.message : 'Request failed');
    } finally {
      setBusy(false);
    }
  }
  return { error, success, busy, run, setError };
}

export function PeriodsPanel({ t, options, csrfToken, permissions, branchId }: PanelProps) {
  const list = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/periods?branchId=${encodeURIComponent(branchId)}`,
  );
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const detail = useHrFetch<Record<string, unknown>>(
    selectedId ? `/api/v1/admin/payroll/periods/${selectedId}` : null,
  );
  const action = useAction();
  const periods = records(list.data?.['periods']);
  const period = record(detail.data?.['period']);
  const entries = records(detail.data?.['entries']);
  const payslips = records(detail.data?.['payslips']);
  const batches = records(detail.data?.['paymentBatches']);
  const status = text(period['status']);
  const actionNeedsReason = (actionName: string) =>
    ['RETURN', 'REOPEN', 'CANCEL'].includes(actionName);
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action.run(
      () =>
        sendHr('/api/v1/admin/payroll/periods', 'POST', csrfToken, {
          branchId,
          periodKey: text(form.get('periodKey')),
          paymentDate: text(form.get('paymentDate')),
          cutoffDate: text(form.get('cutoffDate')) || null,
        }),
      t.messages.created,
    );
    list.reload();
  }
  async function act(actionName: string) {
    if (!selectedId) {
      action.setError(t.messages.noSelection);
      return;
    }
    if (actionNeedsReason(actionName) && !reason.trim()) {
      action.setError(t.common.reason);
      return;
    }
    await action.run(
      () =>
        sendHr(`/api/v1/admin/payroll/periods/${selectedId}/actions`, 'POST', csrfToken, {
          action: actionName,
          ...(reason.trim() ? { reason } : {}),
        }),
      t.messages.saved,
    );
    setReason('');
    list.reload();
    detail.reload();
  }
  return (
    <div className="space-y-4">
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="success">{action.success}</Notice> : null}
      {permissions.process ? (
        <PayrollPanel title={t.periods.create} subtitle={t.periods.description}>
          <form onSubmit={create} className="grid gap-3 md:grid-cols-4">
            <PayrollField label={t.periods.periodKey}>
              <PayrollInput
                name="periodKey"
                placeholder="2026-01"
                pattern="\d{4}-(0[1-9]|1[0-2])"
                required
              />
            </PayrollField>
            <PayrollField label={t.periods.paymentDate}>
              <PayrollInput name="paymentDate" type="date" required />
            </PayrollField>
            <PayrollField label={t.periods.cutoffDate}>
              <PayrollInput name="cutoffDate" type="date" />
            </PayrollField>
            <div className="flex items-end">
              <PayrollButton type="submit" disabled={action.busy}>
                {t.periods.create}
              </PayrollButton>
            </div>
          </form>
        </PayrollPanel>
      ) : null}
      <PayrollPanel title={t.periods.heading}>
        <PayrollTable
          headers={[
            t.periods.code,
            t.periods.periodKey,
            t.common.status,
            t.periods.employees,
            t.common.gross,
            t.common.net,
            t.common.actions,
          ]}
          rows={periods.map((row) => [
            text(row['code']),
            text(row['periodKey']),
            <StatusPill key="status" value={text(row['status'])} />,
            text(row['employeeCount']),
            <Money
              key="gross"
              minor={row['grossMinor']}
              currencyCode={row['currencyCode']}
              options={options}
            />,
            <Money
              key="net"
              minor={row['netMinor']}
              currencyCode={row['currencyCode']}
              options={options}
            />,
            <button
              key="open"
              type="button"
              className="text-brand underline"
              onClick={() => setSelectedId(text(row['id']))}
            >
              {t.common.select}
            </button>,
          ])}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
      {selectedId && period['id'] ? (
        <PayrollPanel
          title={`${t.periods.heading} — ${text(period['code'])}`}
          subtitle={text(period['periodKey'])}
        >
          {detail.error ? <Notice tone="error">{detail.error}</Notice> : null}
          <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <span className="text-slate-500">{t.common.status}: </span>
              <StatusPill value={status} />
            </div>
            <div>
              <span className="text-slate-500">{t.common.gross}: </span>
              <Money
                minor={period['grossMinor']}
                currencyCode={period['currencyCode']}
                options={options}
              />
            </div>
            <div>
              <span className="text-slate-500">{t.common.deductions}: </span>
              <Money
                minor={period['deductionsMinor']}
                currencyCode={period['currencyCode']}
                options={options}
              />
            </div>
            <div>
              <span className="text-slate-500">{t.common.net}: </span>
              <Money
                minor={period['netMinor']}
                currencyCode={period['currencyCode']}
                options={options}
              />
            </div>
            <div>
              <span className="text-slate-500">{t.periods.calculationVersion}: </span>
              {text(period['calculationVersion'])}
            </div>
          </div>
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <PayrollField label={t.common.reason} hint={t.messages.confirm}>
              <PayrollInput value={reason} onChange={(event) => setReason(event.target.value)} />
            </PayrollField>
            {['DRAFT', 'RETURNED'].includes(status) && permissions.process ? (
              <PayrollButton onClick={() => void act('GENERATE')} disabled={action.busy}>
                {t.periods.generate}
              </PayrollButton>
            ) : null}
            {['DRAFT', 'RETURNED'].includes(status) && permissions.process ? (
              <PayrollButton
                tone="secondary"
                onClick={() => void act('SUBMIT')}
                disabled={action.busy}
              >
                {t.periods.submit}
              </PayrollButton>
            ) : null}
            {status === 'UNDER_REVIEW' && permissions.approve ? (
              <PayrollButton onClick={() => void act('APPROVE')} disabled={action.busy}>
                {t.periods.approve}
              </PayrollButton>
            ) : null}
            {['UNDER_REVIEW', 'APPROVED'].includes(status) && permissions.approve ? (
              <PayrollButton
                tone="secondary"
                onClick={() => void act('RETURN')}
                disabled={action.busy}
              >
                {t.periods.return}
              </PayrollButton>
            ) : null}
            {status === 'APPROVED' && permissions.finalize ? (
              <PayrollButton onClick={() => void act('FINALIZE')} disabled={action.busy}>
                {t.periods.finalize}
              </PayrollButton>
            ) : null}
            {['FINALIZED', 'PAYMENT_IN_PROGRESS'].includes(status) && permissions.reopen ? (
              <PayrollButton
                tone="secondary"
                onClick={() => void act('REOPEN')}
                disabled={action.busy}
              >
                {t.periods.reopen}
              </PayrollButton>
            ) : null}
            {['DRAFT', 'RETURNED', 'UNDER_REVIEW'].includes(status) && permissions.process ? (
              <PayrollButton
                tone="danger"
                onClick={() => void act('CANCEL')}
                disabled={action.busy}
              >
                {t.periods.cancelPeriod}
              </PayrollButton>
            ) : null}
          </div>
          <h3 className="text-sm font-semibold text-slate-900">{t.periods.entryDetails}</h3>
          <PayrollTable
            headers={[
              t.common.employee,
              t.common.basicSalary,
              t.common.gross,
              t.common.deductions,
              t.common.net,
              t.common.status,
            ]}
            rows={entries.map((entry) => {
              const employee = child(entry, 'employee');
              return [
                `${text(employee['employeeNumber'])} — ${text(employee['nameEn'])}`,
                <Money
                  key="basic"
                  minor={entry['basicMinor']}
                  currencyCode={entry['currencyCode']}
                  options={options}
                />,
                <Money
                  key="gross"
                  minor={entry['grossMinor']}
                  currencyCode={entry['currencyCode']}
                  options={options}
                />,
                <Money
                  key="ded"
                  minor={entry['deductionsMinor']}
                  currencyCode={entry['currencyCode']}
                  options={options}
                />,
                <Money
                  key="net"
                  minor={entry['netMinor']}
                  currencyCode={entry['currencyCode']}
                  options={options}
                />,
                <StatusPill key="status" value={text(entry['status'])} />,
              ];
            })}
            empty={t.common.noRecords}
          />
          <div className="grid gap-4 lg:grid-cols-3">
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">{t.periods.payslips}</h3>
              <PayrollTable
                headers={[t.common.reference, t.common.employee, t.common.net, t.common.status]}
                rows={payslips.map((payslip) => [
                  text(payslip['reference']),
                  text(child(payslip, 'employee')['nameEn']),
                  <Money
                    key="net"
                    minor={payslip['netMinor']}
                    currencyCode={payslip['currencyCode']}
                    options={options}
                  />,
                  <StatusPill key="status" value={text(payslip['status'])} />,
                ])}
                empty={t.common.noRecords}
              />
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">{t.periods.adjustments}</h3>
              <p className="text-sm text-slate-600">
                {text(records(detail.data?.['adjustments']).length)}
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold text-slate-900">{t.periods.payments}</h3>
              <p className="text-sm text-slate-600">{batches.length}</p>
            </div>
          </div>
        </PayrollPanel>
      ) : null}
    </div>
  );
}

export function AdjustmentsPanel({ t, options, csrfToken, permissions, branchId }: PanelProps) {
  const list = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/adjustments?branchId=${encodeURIComponent(branchId)}`,
  );
  const periodList = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/periods?branchId=${encodeURIComponent(branchId)}`,
  );
  const action = useAction();
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const adjustments = records(list.data?.['adjustments']);
  const employees = options.employees.filter((employee) => employee.branchId === branchId);
  const periods = records(periodList.data?.['periods']).filter(
    (period) =>
      !['FINALIZED', 'PAYMENT_IN_PROGRESS', 'PAID', 'CANCELLED'].includes(text(period['status'])),
  );
  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action.run(
      () =>
        sendHr('/api/v1/admin/payroll/adjustments', 'POST', csrfToken, {
          periodId: text(form.get('periodId')),
          employeeId: text(form.get('employeeId')),
          adjustmentType: text(form.get('adjustmentType')),
          amount: text(form.get('amount')),
          reason: text(form.get('reason')),
          idempotencyKey,
          submit: form.get('submit') === 'on',
        }),
      t.messages.created,
    );
    setIdempotencyKey(crypto.randomUUID());
    list.reload();
  }
  async function act(actionName: string) {
    if (!selectedId) {
      action.setError(t.messages.noSelection);
      return;
    }
    if (['REJECT', 'CANCEL'].includes(actionName) && !reason.trim()) {
      action.setError(t.common.reason);
      return;
    }
    await action.run(
      () =>
        sendHr(`/api/v1/admin/payroll/adjustments/${selectedId}/actions`, 'POST', csrfToken, {
          action: actionName,
          ...(reason.trim() ? { reason } : {}),
        }),
      t.messages.saved,
    );
    setReason('');
    list.reload();
  }
  return (
    <div className="space-y-4">
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="success">{action.success}</Notice> : null}
      {permissions.adjustmentManage ? (
        <PayrollPanel title={t.adjustments.create} subtitle={t.adjustments.description}>
          <form onSubmit={create} className="grid gap-3 md:grid-cols-3">
            <PayrollField label={t.common.period}>
              <PayrollSelect name="periodId" required>
                <option value="">{t.common.select}</option>
                {periods.map((period) => (
                  <option key={text(period['id'])} value={text(period['id'])}>
                    {text(period['code'])} — {text(period['periodKey'])}
                  </option>
                ))}
              </PayrollSelect>
            </PayrollField>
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
            <PayrollField label={t.adjustments.type}>
              <PayrollSelect name="adjustmentType" defaultValue="BONUS">
                {[
                  'OVERTIME',
                  'BONUS',
                  'INCENTIVE',
                  'TEMPORARY_ALLOWANCE',
                  'RETROACTIVE',
                  'CORRECTION',
                  'DEDUCTION',
                  'PENALTY',
                ].map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </PayrollSelect>
            </PayrollField>
            <PayrollField label={t.common.amount}>
              <PayrollInput name="amount" inputMode="decimal" required />
            </PayrollField>
            <PayrollField label={t.common.reason}>
              <PayrollInput name="reason" required minLength={3} />
            </PayrollField>
            <PayrollField label={t.adjustments.idempotencyKey}>
              <PayrollInput value={idempotencyKey} readOnly />
            </PayrollField>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="submit" /> {t.adjustments.submit}
            </label>
            <div className="flex items-end">
              <PayrollButton type="submit" disabled={action.busy}>
                {t.common.create}
              </PayrollButton>
            </div>
          </form>
        </PayrollPanel>
      ) : null}
      <PayrollPanel title={t.adjustments.heading}>
        <PayrollTable
          headers={[
            t.common.period,
            t.common.employee,
            t.adjustments.type,
            t.common.amount,
            t.common.status,
            t.common.actions,
          ]}
          rows={adjustments.map((adjustment) => [
            text(child(adjustment, 'period')['code']),
            text(child(adjustment, 'employee')['nameEn']),
            text(adjustment['adjustmentType']),
            <Money
              key="amount"
              minor={adjustment['amountMinor']}
              currencyCode={adjustment['currencyCode']}
              options={options}
            />,
            <StatusPill key="status" value={text(adjustment['status'])} />,
            <button
              key="select"
              type="button"
              className="text-brand underline"
              onClick={() => setSelectedId(text(adjustment['id']))}
            >
              {t.common.select}
            </button>,
          ])}
          empty={t.common.noRecords}
        />
        {selectedId ? (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <PayrollField label={t.common.reason}>
              <PayrollInput value={reason} onChange={(event) => setReason(event.target.value)} />
            </PayrollField>
            {permissions.adjustmentManage ? (
              <PayrollButton tone="secondary" onClick={() => void act('SUBMIT')}>
                {t.adjustments.submit}
              </PayrollButton>
            ) : null}
            {permissions.adjustmentApprove ? (
              <PayrollButton onClick={() => void act('APPROVE')}>
                {t.adjustments.approve}
              </PayrollButton>
            ) : null}
            {permissions.adjustmentApprove ? (
              <PayrollButton tone="danger" onClick={() => void act('REJECT')}>
                {t.adjustments.reject}
              </PayrollButton>
            ) : null}
            {permissions.adjustmentManage ? (
              <PayrollButton tone="secondary" onClick={() => void act('CANCEL')}>
                {t.adjustments.cancelAdjustment}
              </PayrollButton>
            ) : null}
          </div>
        ) : null}
      </PayrollPanel>
    </div>
  );
}

export function PayslipsPanel({ t, options, csrfToken, permissions, branchId }: PanelProps) {
  const list = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/payslips?branchId=${encodeURIComponent(branchId)}`,
  );
  const action = useAction();
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const payslips = records(list.data?.['payslips']);
  async function act(actionName: 'REPRINT' | 'CANCEL') {
    if (!selectedId) {
      action.setError(t.messages.noSelection);
      return;
    }
    if (actionName === 'CANCEL' && !reason.trim()) {
      action.setError(t.common.reason);
      return;
    }
    await action.run(
      () =>
        sendHr(`/api/v1/admin/payroll/payslips/${selectedId}/actions`, 'POST', csrfToken, {
          action: actionName,
          ...(reason.trim() ? { reason } : {}),
        }),
      t.messages.saved,
    );
    setReason('');
    list.reload();
  }
  return (
    <div className="space-y-4">
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="success">{action.success}</Notice> : null}
      <PayrollPanel title={t.payslips.heading} subtitle={t.payslips.description}>
        <PayrollTable
          headers={[
            t.common.reference,
            t.common.employee,
            t.common.period,
            t.common.gross,
            t.common.deductions,
            t.common.net,
            t.common.status,
            t.payslips.reprintCount,
            t.common.actions,
          ]}
          rows={payslips.map((payslip) => [
            text(payslip['reference']),
            text(child(payslip, 'employee')['nameEn']),
            text(child(payslip, 'period')['code']),
            <Money
              key="gross"
              minor={payslip['grossMinor']}
              currencyCode={payslip['currencyCode']}
              options={options}
            />,
            <Money
              key="ded"
              minor={payslip['deductionsMinor']}
              currencyCode={payslip['currencyCode']}
              options={options}
            />,
            <Money
              key="net"
              minor={payslip['netMinor']}
              currencyCode={payslip['currencyCode']}
              options={options}
            />,
            <StatusPill key="status" value={text(payslip['status'])} />,
            text(payslip['reprintCount']),
            <button
              key="select"
              type="button"
              className="text-brand underline"
              onClick={() => setSelectedId(text(payslip['id']))}
            >
              {t.common.select}
            </button>,
          ])}
          empty={t.common.noRecords}
        />
        {selectedId && permissions.payslipGenerate ? (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <PayrollField label={t.common.reason}>
              <PayrollInput value={reason} onChange={(event) => setReason(event.target.value)} />
            </PayrollField>
            <PayrollButton tone="secondary" onClick={() => void act('REPRINT')}>
              {t.payslips.reprint}
            </PayrollButton>
            <PayrollButton tone="danger" onClick={() => void act('CANCEL')}>
              {t.payslips.cancelPayslip}
            </PayrollButton>
          </div>
        ) : null}
      </PayrollPanel>
    </div>
  );
}

export function PaymentsPanel({ t, options, csrfToken, branchId }: PanelProps) {
  const list = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/payments?branchId=${encodeURIComponent(branchId)}`,
  );
  const periodList = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/periods?branchId=${encodeURIComponent(branchId)}`,
  );
  const action = useAction();
  const [selectedId, setSelectedId] = useState('');
  const [reason, setReason] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const batches = records(list.data?.['batches']);
  const periods = records(periodList.data?.['periods']).filter(
    (period) => text(period['status']) === 'FINALIZED',
  );
  async function initiate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await action.run(
      () =>
        sendHr('/api/v1/admin/payroll/payments', 'POST', csrfToken, {
          periodId: text(form.get('periodId')),
          paymentDate: text(form.get('paymentDate')),
          paymentMethodId: text(form.get('paymentMethodId')),
          idempotencyKey,
        }),
      t.messages.created,
    );
    setIdempotencyKey(crypto.randomUUID());
    list.reload();
  }
  async function cancel() {
    if (!selectedId || !reason.trim()) {
      action.setError(t.common.reason);
      return;
    }
    await action.run(
      () =>
        sendHr(`/api/v1/admin/payroll/payments/${selectedId}/actions`, 'POST', csrfToken, {
          action: 'CANCEL',
          reason,
        }),
      t.messages.saved,
    );
    setReason('');
    list.reload();
  }
  return (
    <div className="space-y-4">
      <Notice tone="info">{t.payments.noConfirmation}</Notice>
      {list.error ? <Notice tone="error">{list.error}</Notice> : null}
      {action.error ? <Notice tone="error">{action.error}</Notice> : null}
      {action.success ? <Notice tone="success">{action.success}</Notice> : null}
      <PayrollPanel title={t.payments.initiate} subtitle={t.payments.description}>
        <form onSubmit={initiate} className="grid gap-3 md:grid-cols-4">
          <PayrollField label={t.common.period}>
            <PayrollSelect name="periodId" required>
              <option value="">{t.common.select}</option>
              {periods.map((period) => (
                <option key={text(period['id'])} value={text(period['id'])}>
                  {text(period['code'])} — {text(period['periodKey'])}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.payments.method}>
            <PayrollSelect name="paymentMethodId" required>
              <option value="">{t.common.select}</option>
              {options.paymentMethods.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.code} — {labelName(method, 'en')}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <PayrollField label={t.payments.paymentDate}>
            <PayrollInput name="paymentDate" type="date" required />
          </PayrollField>
          <div className="flex items-end">
            <PayrollButton type="submit" disabled={action.busy}>
              {t.payments.initiate}
            </PayrollButton>
          </div>
        </form>
      </PayrollPanel>
      <PayrollPanel title={t.payments.heading}>
        <PayrollTable
          headers={[
            t.payments.batchNumber,
            t.common.period,
            t.common.total,
            t.common.status,
            t.payments.paymentCount,
            t.common.actions,
          ]}
          rows={batches.map((batch) => [
            text(batch['batchNumber']),
            text(child(batch, 'period')['code']),
            <Money
              key="total"
              minor={batch['totalMinor']}
              currencyCode={batch['currencyCode']}
              options={options}
            />,
            <StatusPill key="status" value={text(batch['status'])} />,
            text(records(batch['payments']).length),
            <button
              key="select"
              type="button"
              className="text-brand underline"
              onClick={() => setSelectedId(text(batch['id']))}
            >
              {t.common.select}
            </button>,
          ])}
          empty={t.common.noRecords}
        />
        {selectedId ? (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <PayrollField label={t.common.reason}>
              <PayrollInput value={reason} onChange={(event) => setReason(event.target.value)} />
            </PayrollField>
            <PayrollButton tone="danger" onClick={() => void cancel()}>
              {t.payments.cancelBatch}
            </PayrollButton>
          </div>
        ) : null}
      </PayrollPanel>
    </div>
  );
}

export function ReportsPanel({ t, branchId, permissions }: PanelProps) {
  const [report, setReport] = useState('PAYROLL_SUMMARY');
  const { data, loading, error } = useHrFetch<Record<string, unknown>>(
    `/api/v1/admin/payroll/reports?report=${encodeURIComponent(report)}&branchId=${encodeURIComponent(branchId)}`,
  );
  const columns = Array.isArray(data?.['columns']) ? (data?.['columns'] as string[]) : [];
  const rows = records(data?.['rows']);
  const query = new URLSearchParams({ report, branchId, format: 'csv' });
  return (
    <div className="space-y-4">
      {error ? <Notice tone="error">{error}</Notice> : null}
      <PayrollPanel
        title={t.reports.heading}
        subtitle={t.reports.description}
        actions={
          permissions.reportExport ? (
            <a
              href={`/api/v1/admin/payroll/reports?${query.toString()}`}
              className="rounded-lg border border-brand bg-brand px-3 py-2 text-sm font-medium text-white"
            >
              {t.reports.export}
            </a>
          ) : null
        }
      >
        <div className="grid gap-3 md:grid-cols-3">
          <PayrollField label={t.reports.type}>
            <PayrollSelect value={report} onChange={(event) => setReport(event.target.value)}>
              {[
                'PAYROLL_SUMMARY',
                'PAYROLL_BY_BRANCH',
                'PAYROLL_BY_DEPARTMENT',
                'PAYROLL_BY_EMPLOYEE',
                'GROSS_SALARY',
                'NET_SALARY',
                'ALLOWANCES',
                'DEDUCTIONS',
                'OVERTIME',
                'ADJUSTMENTS',
                'UNPAID_PAYROLL',
                'PAYMENT_STATUS',
                'PAYROLL_HISTORY',
                'SALARY_CHANGE_HISTORY',
              ].map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </PayrollSelect>
          </PayrollField>
          <div className="text-xs text-slate-500 md:col-span-2">
            {data?.['generatedAt']
              ? `${t.payslips.generatedAt}: ${isoDate(text(data['generatedAt']))}`
              : null}
          </div>
        </div>
        {loading ? <p className="text-sm text-slate-500">{t.common.loading}</p> : null}
        <PayrollTable
          headers={columns}
          rows={rows.map((row) => columns.map((column) => text(row[column])))}
          empty={t.common.noRecords}
        />
      </PayrollPanel>
      <Notice tone="info">{t.messages.confidentiality}</Notice>
    </div>
  );
}
