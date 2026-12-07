'use client';

import { useState, useTransition } from 'react';
import type { Dictionary } from '@sms/i18n';
import type { TransportationPageOptions } from '@/lib/transportation/page-options';
import { Panel, Table, labelName } from './transportation-admin';

type ReportResult = {
  report: string;
  title: string;
  columns: string[];
  rows: Array<Array<string | number | null>>;
  generatedAt: string;
};

const REPORTS = [
  ['VEHICLES', 'vehicles'],
  ['VEHICLE_AVAILABILITY', 'vehicleAvailability'],
  ['STAFF_ASSIGNMENTS', 'staffAssignments'],
  ['ROUTES', 'routes'],
  ['SUBSCRIPTIONS', 'subscriptions'],
  ['PASSENGER_ALLOCATION', 'passengerAllocation'],
  ['DAILY_TRIPS', 'dailyTrips'],
  ['TRIP_OUTCOMES', 'tripOutcomes'],
  ['MOVEMENTS', 'movements'],
  ['RECONCILIATION', 'reconciliation'],
  ['INCIDENTS', 'incidents'],
  ['MAINTENANCE', 'maintenance'],
  ['FEES', 'fees'],
] as const;

export function ReportsPanel({
  locale,
  t,
  options,
  canExport,
}: {
  locale: 'en' | 'ar';
  t: Dictionary['admin']['transportation'];
  options: TransportationPageOptions;
  canExport: boolean;
}) {
  const [report, setReport] = useState<string>('VEHICLES');
  const [branchId, setBranchId] = useState(options.branches[0]?.id ?? '');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [result, setResult] = useState<ReportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const params = new URLSearchParams({ report });
  if (branchId) params.set('branchId', branchId);
  if (from) params.set('from', from);
  if (to) params.set('to', to);

  function run() {
    setError(null);
    startTransition(async () => {
      try {
        const response = await fetch(`/api/v1/admin/transportation/reports?${params.toString()}`);
        const data = (await response.json().catch(() => ({}))) as {
          report?: ReportResult;
          message?: string;
        };
        if (!response.ok || !data.report) throw new Error(data.message ?? 'Request failed');
        setResult(data.report);
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'Request failed');
      }
    });
  }

  return (
    <Panel title={t.reports.title} subtitle={t.reports.subtitle}>
      <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-4 md:grid-cols-4">
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.reports.reportType}</span>
          <select
            value={report}
            onChange={(event) => setReport(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          >
            {REPORTS.map(([value, key]) => (
              <option key={value} value={value}>
                {t.reports[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.common.branch}</span>
          <select
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {labelName(branch, locale)}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.common.from}</span>
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <label className="text-sm">
          <span className="font-medium text-slate-700">{t.common.to}</span>
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2"
          />
        </label>
        <div className="flex gap-2 md:col-span-4">
          <button
            type="button"
            onClick={run}
            disabled={pending}
            className="rounded-md bg-slate-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {pending ? '…' : t.reports.run}
          </button>
          {canExport ? (
            <a
              href={`/api/v1/admin/transportation/reports?${params.toString()}&format=csv`}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800"
            >
              {t.reports.exportCsv}
            </a>
          ) : null}
        </div>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      {result ? (
        <div className="space-y-2">
          <p className="text-xs text-slate-500">
            {t.reports.generated}: {new Date(result.generatedAt).toLocaleString()} ·{' '}
            {result.rows.length} {t.reports.rows}
          </p>
          <Table
            headers={result.columns}
            rows={result.rows.map((row) => row.map((cell) => cell ?? '—'))}
            empty={t.common.noRecords}
          />
        </div>
      ) : null}
    </Panel>
  );
}
