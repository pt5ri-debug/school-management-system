'use client';

import { useState } from 'react';
import type { Labels } from './communications-ui';
import { Field } from './communications-ui';

export function CommunicationsReports({
  labels,
  branchId,
  busy,
}: {
  labels: Labels;
  branchId: string;
  busy: boolean;
}) {
  const reportOptions = [
    ['ANNOUNCEMENTS_BY_BRANCH', labels.reports.announcementsByBranch],
    ['ANNOUNCEMENTS_BY_CATEGORY', labels.reports.announcementsByCategory],
    ['NOTIFICATIONS_BY_GROUP', labels.reports.notificationsByGroup],
    ['READ_UNREAD', labels.reports.readUnread],
    ['REQUESTS_BY_STATUS', labels.reports.requestsByStatus],
    ['RESPONSE_TIME', labels.reports.responseTime],
    ['EXTERNAL_FAILURES', labels.reports.externalFailures],
  ] as const;
  const [report, setReport] = useState('ANNOUNCEMENTS_BY_BRANCH');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [rows, setRows] = useState<Array<Record<string, string | number>>>([]);
  const [error, setError] = useState('');
  async function generate(format: 'json' | 'csv' = 'json') {
    setError('');
    const params = new URLSearchParams({ report, format });
    if (branchId) params.set('branchId', branchId);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const response = await fetch(`/api/v1/admin/communications/reports?${params.toString()}`);
    const payload = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok) {
      setError(String(payload.message ?? labels.common.error));
      return;
    }
    if (format === 'csv') {
      const blob = new Blob([String(payload.csv ?? '')], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `communications-${report.toLowerCase()}.csv`;
      anchor.click();
      URL.revokeObjectURL(url);
      return;
    }
    setRows((payload.rows as Array<Record<string, string | number>>) ?? []);
  }
  const headers = rows.length > 0 ? Object.keys(rows[0] ?? {}) : [];
  return (
    <section className="space-y-4">
      <div>
        <h3 className="text-xl font-semibold text-ink">{labels.reports.title}</h3>
        <p className="text-sm text-ink/55">{labels.reports.subtitle}</p>
      </div>
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-ink/10 bg-card p-5">
        <Field label={labels.reports.report}>
          <select
            value={report}
            onChange={(event) => setReport(event.target.value)}
            className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
          >
            {reportOptions.map(([value, text]) => (
              <option key={value} value={value}>
                {text}
              </option>
            ))}
          </select>
        </Field>
        <Field label={labels.common.from}>
          <input
            type="date"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
            className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
          />
        </Field>
        <Field label={labels.common.to}>
          <input
            type="date"
            value={to}
            onChange={(event) => setTo(event.target.value)}
            className="rounded-xl border border-ink/15 px-3 py-2 text-sm"
          />
        </Field>
        <button
          type="button"
          disabled={busy}
          onClick={() => generate('json')}
          className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
        >
          {labels.reports.generate}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => generate('csv')}
          className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/70 disabled:opacity-50"
        >
          {labels.common.exportCsv}
        </button>
      </div>
      {error ? <p className="text-sm text-rose-700">{error}</p> : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="w-full text-sm">
          <thead className="bg-ink/5 text-left text-xs uppercase tracking-wide text-ink/45">
            <tr>
              {headers.map((header) => (
                <th key={header} className="p-3">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr key={index} className="border-t border-ink/5">
                {headers.map((header) => (
                  <td key={header} className="p-3">
                    {String(row[header] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 ? (
              <tr>
                <td className="p-6 text-sm text-ink/45" colSpan={Math.max(1, headers.length)}>
                  {labels.reports.noRows}
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </section>
  );
}
