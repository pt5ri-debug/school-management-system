'use client';

import type { ReactNode } from 'react';
import { formatMoney } from '@/lib/finance/money';
import type { PayrollOptions } from '@/lib/payroll/types';
import {
  HrPanel,
  HrTable,
  StatCard,
  StatusPill,
  employeeLabel,
  isoDate,
  isoDateTime,
  labelName,
  sendHr,
  useHrFetch,
} from '@/components/hr/hr-ui';

export {
  HrPanel as PayrollPanel,
  HrTable as PayrollTable,
  StatCard,
  StatusPill,
  employeeLabel,
  isoDate,
  isoDateTime,
  labelName,
  sendHr,
  useHrFetch,
};

export type PayrollRow = Record<string, unknown>;

export function record(value: unknown): PayrollRow {
  return value && typeof value === 'object' ? (value as PayrollRow) : {};
}

export function records(value: unknown): PayrollRow[] {
  return Array.isArray(value) ? value.map((item) => record(item)) : [];
}

export function text(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

export function child(row: PayrollRow, key: string): PayrollRow {
  return record(row[key]);
}

export function moneyText(minor: unknown, currencyCode: unknown, options: PayrollOptions): string {
  const code = text(currencyCode);
  const precision = options.currencies.find((currency) => currency.code === code)?.precision ?? 2;
  const amount = typeof minor === 'number' ? minor : Number(minor ?? 0);
  return `${formatMoney(Number.isFinite(amount) ? amount : 0, precision)} ${code}`;
}

export function Money({
  minor,
  currencyCode,
  options,
}: {
  minor: unknown;
  currencyCode: unknown;
  options: PayrollOptions;
}) {
  return (
    <span dir="ltr" className="whitespace-nowrap tabular-nums">
      {moneyText(minor, currencyCode, options)}
    </span>
  );
}

export function PayrollButton({
  children,
  onClick,
  disabled,
  tone = 'primary',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger';
  type?: 'button' | 'submit';
}) {
  const styles =
    tone === 'danger'
      ? 'border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100'
      : tone === 'secondary'
        ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        : 'border-brand bg-brand text-white hover:bg-brand/90';
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg border px-3 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${styles}`}
    >
      {children}
    </button>
  );
}

export function PayrollField({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block space-y-1 text-sm">
      <span className="font-medium text-slate-700">{label}</span>
      {children}
      {hint ? <span className="block text-xs text-slate-500">{hint}</span> : null}
    </label>
  );
}

export function PayrollInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${props.className ?? ''}`}
    />
  );
}

export function PayrollSelect(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${props.className ?? ''}`}
    />
  );
}

export function PayrollTextarea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand focus:ring-2 focus:ring-brand/20 ${props.className ?? ''}`}
    />
  );
}

export function Notice({
  tone,
  children,
}: {
  tone: 'error' | 'success' | 'info';
  children: ReactNode;
}) {
  const styles =
    tone === 'error'
      ? 'border-rose-200 bg-rose-50 text-rose-700'
      : tone === 'success'
        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
        : 'border-sky-200 bg-sky-50 text-sky-700';
  return <p className={`rounded-lg border px-3 py-2 text-sm ${styles}`}>{children}</p>;
}
