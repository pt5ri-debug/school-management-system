'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import type { Dictionary, Locale } from '@sms/i18n';

type Labels = Dictionary['admin']['reporting'];
type CatalogItem = {
  key: string;
  category: string;
  titleEn: string;
  titleAr: string;
  descriptionEn: string;
  descriptionAr: string;
};
type Field = { key: string; labelEn: string; labelAr: string; type: string };
type Source = { key: string; labelEn: string; labelAr: string; category: string; fields: Field[] };
type Options = {
  branches: Array<{ id: string; nameEn: string; nameAr: string }>;
  academicYears: Array<{ id: string; name: string; isActive: boolean }>;
  catalog: CatalogItem[];
  customSources: Source[];
};
type Card = {
  key: string;
  category: string;
  labelEn: string;
  labelAr: string;
  value: number;
  unit: 'count' | 'currency' | 'percent';
  sensitive: boolean;
};
type Dashboard = {
  generatedAt: string;
  baseCurrencyCode: string;
  cards: Card[];
  breakdowns: Record<string, Array<Record<string, string | number>>>;
  notes: string[];
};
type Column = { key: string; labelEn: string; labelAr: string; type: string };
type ReportResult = {
  reportKey: string;
  titleEn: string;
  titleAr: string;
  category: string;
  generatedAt: string;
  scope: Record<string, unknown>;
  columns: Column[];
  rows: Array<Record<string, string | number | boolean | null>>;
  totals: Record<string, string | number>;
  notes: string[];
  total: number;
};
type SavedDefinition = {
  id: string;
  nameEn: string;
  nameAr: string;
  category: string;
  dataSource: string;
  columns: string[];
  isShared: boolean;
  ownerUserId: string;
  updatedAt: string;
};
type Schedule = {
  id: string;
  nameEn: string;
  nameAr: string;
  reportKey: string;
  frequency: string;
  format: string;
  nextRunAt: string;
  lastRunAt: string | null;
  isActive: boolean;
};
type Run = {
  id: string;
  reportKey: string;
  reportNameEn: string;
  reportNameAr: string;
  format: string;
  status: string;
  rowCount: number;
  fileName: string | null;
  startedAt: string;
};
type QualityCheck = {
  key: string;
  titleEn: string;
  titleAr: string;
  severity: string;
  count: number;
  rows: Array<Record<string, string | number | null>>;
};
type AuditRow = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  actorId: string | null;
  createdAt: string;
};

const TABS = [
  'overview',
  'catalog',
  'custom',
  'saved',
  'schedules',
  'runs',
  'quality',
  'audit',
] as const;
type Tab = (typeof TABS)[number];
const FORMATS = ['CSV', 'XLSX', 'PDF', 'HTML'];

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  const payload = (await response.json().catch(() => null)) as {
    message?: string;
    error?: string;
  } | null;
  if (!response.ok) throw new Error(payload?.message ?? payload?.error ?? 'Request failed');
  return payload as T;
}

function money(value: number, currency: string): string {
  return `${new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value / 100)} ${currency}`;
}

function dateText(value: string | null | undefined): string {
  return value ? new Date(value).toLocaleString() : '';
}

export function ReportingAdminShell({
  locale,
  labels,
  csrfToken,
  initialTab,
}: {
  locale: Locale;
  labels: Labels;
  csrfToken: string;
  initialTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [options, setOptions] = useState<Options | null>(null);
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [definitions, setDefinitions] = useState<SavedDefinition[]>([]);
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [runs, setRuns] = useState<Run[]>([]);
  const [quality, setQuality] = useState<QualityCheck[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [result, setResult] = useState<ReportResult | null>(null);
  const [lastSavedId, setLastSavedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [branchId, setBranchId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [academicYearId, setAcademicYearId] = useState('');
  const [sourceKey, setSourceKey] = useState('');
  const [columns, setColumns] = useState<string[]>([]);
  const [groupBy, setGroupBy] = useState('');
  const [aggregationField, setAggregationField] = useState('');
  const [aggregationOperation, setAggregationOperation] = useState('COUNT');
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [share, setShare] = useState(false);
  const [sharedRoles, setSharedRoles] = useState('');
  const [scheduleSource, setScheduleSource] = useState('');
  const [scheduleNameEn, setScheduleNameEn] = useState('');
  const [scheduleNameAr, setScheduleNameAr] = useState('');
  const [scheduleFrequency, setScheduleFrequency] = useState('MONTHLY');
  const [scheduleFormat, setScheduleFormat] = useState('CSV');
  const [scheduleNextRun, setScheduleNextRun] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');

  const source = useMemo(
    () => options?.customSources.find((item) => item.key === sourceKey) ?? null,
    [options, sourceKey],
  );
  const breakdownSections: Array<[string, string]> = [
    ['studentsByBranch', labels.dashboard.studentsByBranch],
    ['studentsByStage', labels.dashboard.studentsByStage],
    ['studentsByGrade', labels.dashboard.studentsByGrade],
    ['attendanceByStatus', labels.dashboard.attendanceByStatus],
    ['employeesByBranch', labels.dashboard.employeesByBranch],
  ];
  const scope = useCallback(() => {
    const params = new URLSearchParams();
    if (branchId) params.set('branchId', branchId);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (academicYearId) params.set('academicYearId', academicYearId);
    return params;
  }, [branchId, from, to, academicYearId]);

  const loadOverview = useCallback(
    async () =>
      setDashboard(await request<Dashboard>(`/api/v1/admin/reporting/overview?${scope()}`)),
    [scope],
  );
  const loadOptions = useCallback(async () => {
    const data = await request<Options>('/api/v1/admin/reporting/options');
    setOptions(data);
    setSourceKey((current) => current || data.customSources[0]?.key || '');
  }, []);
  const loadDefinitions = useCallback(
    async () =>
      setDefinitions(
        (await request<{ items: SavedDefinition[] }>('/api/v1/admin/reporting/definitions')).items,
      ),
    [],
  );
  const loadSchedules = useCallback(
    async () =>
      setSchedules(
        (await request<{ items: Schedule[] }>('/api/v1/admin/reporting/schedules')).items,
      ),
    [],
  );
  const loadRuns = useCallback(
    async () =>
      setRuns((await request<{ items: Run[] }>('/api/v1/admin/reporting/runs?pageSize=50')).items),
    [],
  );
  const loadQuality = useCallback(
    async () =>
      setQuality(
        (
          await request<{ checks: QualityCheck[] }>(
            `/api/v1/admin/reporting/data-quality?${scope()}`,
          )
        ).checks,
      ),
    [scope],
  );
  const loadAudit = useCallback(
    async () =>
      setAudit((await request<{ items: AuditRow[] }>('/api/v1/admin/reporting/audit')).items),
    [],
  );

  useEffect(() => {
    loadOptions().catch((caught: Error) => setError(caught.message));
  }, [loadOptions]);

  useEffect(() => {
    setBusy(true);
    setError('');
    const loader =
      tab === 'overview'
        ? loadOverview()
        : tab === 'saved'
          ? loadDefinitions()
          : tab === 'schedules'
            ? loadSchedules()
            : tab === 'runs'
              ? loadRuns()
              : tab === 'quality'
                ? loadQuality()
                : tab === 'audit'
                  ? loadAudit()
                  : Promise.resolve();
    loader.catch((caught: Error) => setError(caught.message)).finally(() => setBusy(false));
  }, [tab, loadOverview, loadDefinitions, loadSchedules, loadRuns, loadQuality, loadAudit]);

  async function runCatalogReport(key: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      setResult(
        await request<ReportResult>(
          `/api/v1/admin/reporting/reports/${encodeURIComponent(key)}?${scope()}`,
        ),
      );
      setLastSavedId(null);
      setDownloadUrl('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function runSaved(id: string) {
    setBusy(true);
    setError('');
    try {
      setResult(
        await request<ReportResult>(`/api/v1/admin/reporting/definitions/${id}/run`, {
          method: 'POST',
          headers: { 'x-csrf-token': csrfToken },
          body: JSON.stringify({
            branchId: branchId || undefined,
            from: from || undefined,
            to: to || undefined,
          }),
        }),
      );
      setLastSavedId(id);
      setDownloadUrl('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function runCustom() {
    if (!source) return;
    if (columns.length === 0) {
      setError(labels.custom.invalidColumns);
      return;
    }
    setBusy(true);
    setError('');
    try {
      setResult(
        await request<ReportResult>('/api/v1/admin/reporting/reports/custom', {
          method: 'POST',
          headers: { 'x-csrf-token': csrfToken },
          body: JSON.stringify({
            dataSource: source.key,
            columns,
            groupBy: groupBy || undefined,
            aggregations:
              aggregationField && groupBy
                ? [{ field: aggregationField, operation: aggregationOperation }]
                : undefined,
            filters: {},
            branchId: branchId || undefined,
            from: from || undefined,
            to: to || undefined,
          }),
        }),
      );
      setLastSavedId(null);
      setDownloadUrl('');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function saveDefinition() {
    if (!source || columns.length === 0) {
      setError(labels.custom.invalidColumns);
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request('/api/v1/admin/reporting/definitions', {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: JSON.stringify({
          nameEn,
          nameAr,
          category: source.category,
          dataSource: source.key,
          columns,
          groupBy: groupBy || undefined,
          aggregations:
            aggregationField && groupBy
              ? [{ field: aggregationField, operation: aggregationOperation }]
              : undefined,
          filters: {},
          isShared: share,
          sharedRoleCodes: sharedRoles
            .split(',')
            .map((role) => role.trim())
            .filter(Boolean),
        }),
      });
      setNotice(labels.common.saved);
      await loadDefinitions();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function archiveDefinition(id: string) {
    setBusy(true);
    try {
      await request(`/api/v1/admin/reporting/definitions/${id}/archive`, {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: JSON.stringify({}),
      });
      await loadDefinitions();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function exportResult(format: string) {
    setBusy(true);
    setError('');
    setDownloadUrl('');
    try {
      const data = await request<{ downloadUrl: string }>('/api/v1/admin/reporting/exports', {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: JSON.stringify({
          ...(lastSavedId
            ? { savedReportId: lastSavedId, reportKey: 'SAVED_REPORT' }
            : { reportKey: result?.reportKey }),
          format,
          branchId: branchId || undefined,
          from: from || undefined,
          to: to || undefined,
          academicYearId: academicYearId || undefined,
        }),
      });
      setDownloadUrl(data.downloadUrl);
      await loadRuns();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function createSchedule() {
    setBusy(true);
    setError('');
    try {
      const [kind, id] = scheduleSource.split(':');
      await request('/api/v1/admin/reporting/schedules', {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: JSON.stringify({
          nameEn: scheduleNameEn,
          nameAr: scheduleNameAr,
          reportKey: kind === 'saved' ? 'SAVED_REPORT' : id,
          savedReportId: kind === 'saved' ? id : undefined,
          branchId: branchId || undefined,
          frequency: scheduleFrequency,
          format: scheduleFormat,
          nextRunAt: new Date(scheduleNextRun || Date.now() + 86_400_000).toISOString(),
          isActive: true,
          filters: {},
        }),
      });
      setNotice(labels.common.success);
      await loadSchedules();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function deactivateSchedule(id: string) {
    setBusy(true);
    try {
      await request(`/api/v1/admin/reporting/schedules/${id}/deactivate`, {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: JSON.stringify({}),
      });
      await loadSchedules();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  async function dispatchSchedules() {
    setBusy(true);
    try {
      await request('/api/v1/admin/reporting/schedules/dispatch-due', {
        method: 'POST',
        headers: { 'x-csrf-token': csrfToken },
        body: JSON.stringify({}),
      });
      setNotice(labels.schedules.dispatched);
      await Promise.all([loadSchedules(), loadRuns()]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.common.error);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mt-8">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">{labels.title}</p>
      <p className="mt-1 max-w-3xl text-sm text-ink/70">{labels.subtitle}</p>
      <nav
        className="mb-5 mt-4 flex flex-wrap gap-2 border-b border-ink/10 pb-3"
        aria-label={labels.title}
      >
        {TABS.map((item) => (
          <Link
            key={item}
            href={`/${locale}/admin/reporting${item === 'overview' ? '' : `/${item}`}`}
            onClick={() => setTab(item)}
            className={`rounded-full px-3 py-1.5 text-sm font-medium ${tab === item ? 'bg-ink text-white' : 'bg-white text-ink/70 hover:bg-ink/5'}`}
          >
            {labels.nav[item]}
          </Link>
        ))}
      </nav>

      <div className="mb-5 grid gap-3 rounded-xl border border-ink/10 bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <label className="text-sm">
          <span className="mb-1 block font-medium text-ink/70">{labels.filters.branch}</span>
          <select
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
            value={branchId}
            onChange={(event) => setBranchId(event.target.value)}
          >
            <option value="">{labels.filters.allBranches}</option>
            {options?.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-ink/70">{labels.filters.academicYear}</span>
          <select
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
            value={academicYearId}
            onChange={(event) => setAcademicYearId(event.target.value)}
          >
            <option value="">{labels.filters.allYears}</option>
            {options?.academicYears.map((year) => (
              <option key={year.id} value={year.id}>
                {year.name}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-ink/70">{labels.filters.from}</span>
          <input
            type="date"
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
            value={from}
            onChange={(event) => setFrom(event.target.value)}
          />
        </label>
        <label className="text-sm">
          <span className="mb-1 block font-medium text-ink/70">{labels.filters.to}</span>
          <input
            type="date"
            className="w-full rounded-lg border border-ink/15 px-3 py-2"
            value={to}
            onChange={(event) => setTo(event.target.value)}
          />
        </label>
        <div className="flex items-end">
          <button
            type="button"
            className="w-full rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-white"
            onClick={() => loadOverview().catch((caught: Error) => setError(caught.message))}
          >
            {labels.filters.apply}
          </button>
        </div>
      </div>

      {error ? (
        <p className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p
          className="mb-4 rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
          role="status"
        >
          {notice}
        </p>
      ) : null}
      {busy ? (
        <p className="mb-4 text-sm text-ink/60" role="status">
          {labels.common.loading}
        </p>
      ) : null}

      {tab === 'overview' && dashboard ? (
        <div className="space-y-5">
          <div className="flex flex-wrap gap-3 text-xs text-ink/60">
            <span>
              {labels.dashboard.generated}: {dateText(dashboard.generatedAt)}
            </span>
            <span>
              {labels.dashboard.baseCurrency}: {dashboard.baseCurrencyCode}
            </span>
          </div>
          {dashboard.cards.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/20 bg-white p-6 text-sm text-ink/60">
              {labels.dashboard.noCards}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {dashboard.cards.map((card) => (
                <article
                  key={card.key}
                  className="rounded-xl border border-ink/10 bg-white p-4 shadow-sm"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink/50">
                    {card.category}
                  </p>
                  <p className="mt-2 text-sm text-ink/70">
                    {locale === 'ar' ? card.labelAr : card.labelEn}
                  </p>
                  <p className="mt-2 text-2xl font-semibold text-ink">
                    {card.unit === 'currency'
                      ? money(card.value, dashboard.baseCurrencyCode)
                      : card.unit === 'percent'
                        ? `${card.value}%`
                        : new Intl.NumberFormat().format(card.value)}
                  </p>
                  {card.sensitive ? (
                    <p className="mt-1 text-[11px] text-amber-700">Confidential / سري</p>
                  ) : null}
                </article>
              ))}
            </div>
          )}
          <div className="grid gap-4 lg:grid-cols-3">
            {breakdownSections.map(([key, title]) =>
              dashboard.breakdowns[key]?.length ? (
                <article key={key} className="rounded-xl border border-ink/10 bg-white p-4">
                  <h2 className="text-sm font-semibold text-ink">{title}</h2>
                  <ul className="mt-3 space-y-1 text-sm text-ink/70">
                    {dashboard.breakdowns[key].map((row, index) => (
                      <li key={`${key}-${index}`} className="flex justify-between gap-3">
                        <span>{String(row.group ?? '')}</span>
                        <span className="font-medium text-ink">{String(row.count ?? '')}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ) : null,
            )}
          </div>
          <article className="rounded-xl border border-ink/10 bg-white p-4">
            <h2 className="text-sm font-semibold text-ink">{labels.dashboard.notes}</h2>
            <ul className="mt-2 list-disc space-y-1 ps-5 text-xs text-ink/60">
              {dashboard.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          </article>
        </div>
      ) : null}

      {tab === 'catalog' ? (
        <div className="space-y-5">
          <div>
            <h2 className="text-lg font-semibold text-ink">{labels.catalog.title}</h2>
            <p className="mt-1 text-sm text-ink/60">{labels.catalog.description}</p>
          </div>
          {options?.catalog.length ? (
            Object.entries(
              options.catalog.reduce<Record<string, CatalogItem[]>>((groups, item) => {
                groups[item.category] = [...(groups[item.category] ?? []), item];
                return groups;
              }, {}),
            ).map(([category, items]) => (
              <section key={category}>
                <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-ink/50">
                  {category}
                </h3>
                <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                  {items.map((item) => (
                    <article
                      key={item.key}
                      className="rounded-xl border border-ink/10 bg-white p-4"
                    >
                      <h4 className="font-semibold text-ink">
                        {locale === 'ar' ? item.titleAr : item.titleEn}
                      </h4>
                      <p className="mt-1 text-sm text-ink/60">
                        {locale === 'ar' ? item.descriptionAr : item.descriptionEn}
                      </p>
                      <button
                        type="button"
                        className="mt-3 rounded-lg bg-ink px-3 py-1.5 text-sm font-medium text-white"
                        onClick={() => runCatalogReport(item.key)}
                      >
                        {labels.catalog.run}
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            ))
          ) : (
            <p className="rounded-xl border border-dashed border-ink/20 bg-white p-6 text-sm text-ink/60">
              {labels.catalog.empty}
            </p>
          )}
        </div>
      ) : null}

      {tab === 'custom' ? (
        <div className="grid gap-5 lg:grid-cols-[2fr_1fr]">
          <article className="rounded-xl border border-ink/10 bg-white p-4">
            <h2 className="text-lg font-semibold text-ink">{labels.custom.title}</h2>
            <p className="mt-1 text-sm text-ink/60">{labels.custom.description}</p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-ink/70">{labels.custom.source}</span>
                <select
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={sourceKey}
                  onChange={(event) => {
                    setSourceKey(event.target.value);
                    setColumns([]);
                    setGroupBy('');
                    setAggregationField('');
                  }}
                >
                  {options?.customSources.map((item) => (
                    <option key={item.key} value={item.key}>
                      {locale === 'ar' ? item.labelAr : item.labelEn}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-ink/70">{labels.custom.groupBy}</span>
                <select
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={groupBy}
                  onChange={(event) => setGroupBy(event.target.value)}
                >
                  <option value="">{labels.custom.noGroup}</option>
                  {source?.fields.map((field) => (
                    <option key={field.key} value={field.key}>
                      {locale === 'ar' ? field.labelAr : field.labelEn}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <fieldset className="mt-4">
              <legend className="text-sm font-medium text-ink/70">{labels.custom.columns}</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {source?.fields.map((field) => (
                  <label key={field.key} className="flex items-center gap-2 text-sm text-ink/70">
                    <input
                      type="checkbox"
                      checked={columns.includes(field.key)}
                      onChange={(event) =>
                        setColumns((current) =>
                          event.target.checked
                            ? [...current, field.key]
                            : current.filter((key) => key !== field.key),
                        )
                      }
                    />
                    {locale === 'ar' ? field.labelAr : field.labelEn}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="text-sm">
                <span className="mb-1 block font-medium text-ink/70">
                  {labels.custom.operation}
                </span>
                <select
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={aggregationOperation}
                  onChange={(event) => setAggregationOperation(event.target.value)}
                >
                  {['COUNT', 'SUM', 'AVG', 'MIN', 'MAX'].map((operation) => (
                    <option key={operation} value={operation}>
                      {operation}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm">
                <span className="mb-1 block font-medium text-ink/70">{labels.custom.field}</span>
                <select
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={aggregationField}
                  onChange={(event) => setAggregationField(event.target.value)}
                >
                  <option value="">{labels.custom.noAggregation}</option>
                  {source?.fields.map((field) => (
                    <option key={field.key} value={field.key}>
                      {locale === 'ar' ? field.labelAr : field.labelEn}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="button"
              className="mt-4 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
              onClick={runCustom}
            >
              {labels.custom.run}
            </button>
          </article>
          <article className="rounded-xl border border-ink/10 bg-white p-4">
            <h2 className="text-base font-semibold text-ink">{labels.custom.save}</h2>
            <div className="mt-3 space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink/70">{labels.custom.nameEn}</span>
                <input
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={nameEn}
                  onChange={(event) => setNameEn(event.target.value)}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink/70">{labels.custom.nameAr}</span>
                <input
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={nameAr}
                  onChange={(event) => setNameAr(event.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-ink/70">
                <input
                  type="checkbox"
                  checked={share}
                  onChange={(event) => setShare(event.target.checked)}
                />
                {labels.custom.share}
              </label>
              {share ? (
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-ink/70">
                    {labels.custom.sharedRoles}
                  </span>
                  <input
                    className="w-full rounded-lg border border-ink/15 px-3 py-2"
                    value={sharedRoles}
                    onChange={(event) => setSharedRoles(event.target.value)}
                  />
                </label>
              ) : null}
              <button
                type="button"
                className="w-full rounded-lg bg-ink px-4 py-2 text-sm font-semibold text-white"
                onClick={saveDefinition}
              >
                {labels.custom.save}
              </button>
            </div>
          </article>
        </div>
      ) : null}

      {tab === 'saved' ? (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-ink">{labels.saved.title}</h2>
          {definitions.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/20 bg-white p-6 text-sm text-ink/60">
              {labels.saved.empty}
            </p>
          ) : null}
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {definitions.map((definition) => (
              <article key={definition.id} className="rounded-xl border border-ink/10 bg-white p-4">
                <h3 className="font-semibold text-ink">
                  {locale === 'ar' ? definition.nameAr : definition.nameEn}
                </h3>
                <p className="mt-1 text-xs text-ink/50">
                  {definition.category} · {definition.dataSource}
                </p>
                <p className="mt-2 text-xs text-ink/60">
                  {labels.saved.columns}: {definition.columns.join(', ')}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    className="rounded-lg bg-ink px-3 py-1.5 text-sm text-white"
                    onClick={() => runSaved(definition.id)}
                  >
                    {labels.saved.run}
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-700"
                    onClick={() => archiveDefinition(definition.id)}
                  >
                    {labels.saved.archive}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}

      {tab === 'schedules' ? (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
          <article className="rounded-xl border border-ink/10 bg-white p-4">
            <h2 className="text-lg font-semibold text-ink">{labels.schedules.create}</h2>
            <p className="mt-1 text-xs text-ink/60">{labels.schedules.description}</p>
            <div className="mt-3 space-y-3">
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink/70">
                  {labels.schedules.nameEn}
                </span>
                <input
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={scheduleNameEn}
                  onChange={(event) => setScheduleNameEn(event.target.value)}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink/70">
                  {labels.schedules.nameAr}
                </span>
                <input
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={scheduleNameAr}
                  onChange={(event) => setScheduleNameAr(event.target.value)}
                />
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink/70">
                  {labels.schedules.report}
                </span>
                <select
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={scheduleSource}
                  onChange={(event) => setScheduleSource(event.target.value)}
                >
                  <option value="">{labels.schedules.report}</option>
                  {options?.catalog.map((item) => (
                    <option key={`catalog:${item.key}`} value={`catalog:${item.key}`}>
                      {locale === 'ar' ? item.titleAr : item.titleEn}
                    </option>
                  ))}
                  {definitions.map((item) => (
                    <option key={`saved:${item.id}`} value={`saved:${item.id}`}>
                      {locale === 'ar' ? item.nameAr : item.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-ink/70">
                    {labels.schedules.frequency}
                  </span>
                  <select
                    className="w-full rounded-lg border border-ink/15 px-3 py-2"
                    value={scheduleFrequency}
                    onChange={(event) => setScheduleFrequency(event.target.value)}
                  >
                    {['DAILY', 'WEEKLY', 'MONTHLY', 'ACADEMIC_TERM'].map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="mb-1 block font-medium text-ink/70">
                    {labels.schedules.format}
                  </span>
                  <select
                    className="w-full rounded-lg border border-ink/15 px-3 py-2"
                    value={scheduleFormat}
                    onChange={(event) => setScheduleFormat(event.target.value)}
                  >
                    {FORMATS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-ink/70">
                  {labels.schedules.nextRun}
                </span>
                <input
                  type="datetime-local"
                  className="w-full rounded-lg border border-ink/15 px-3 py-2"
                  value={scheduleNextRun}
                  onChange={(event) => setScheduleNextRun(event.target.value)}
                />
              </label>
              <button
                type="button"
                className="w-full rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-white"
                onClick={createSchedule}
              >
                {labels.schedules.create}
              </button>
            </div>
          </article>
          <article className="rounded-xl border border-ink/10 bg-white p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-semibold text-ink">{labels.schedules.title}</h2>
              <button
                type="button"
                className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
                onClick={dispatchSchedules}
              >
                {labels.schedules.dispatch}
              </button>
            </div>
            {schedules.length === 0 ? (
              <p className="mt-4 text-sm text-ink/60">{labels.schedules.empty}</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-ink/10 text-start text-ink/60">
                      <th className="p-2">{labels.schedules.nameEn}</th>
                      <th className="p-2">{labels.schedules.frequency}</th>
                      <th className="p-2">{labels.schedules.nextRun}</th>
                      <th className="p-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {schedules.map((schedule) => (
                      <tr key={schedule.id} className="border-b border-ink/5">
                        <td className="p-2">
                          {locale === 'ar' ? schedule.nameAr : schedule.nameEn}
                        </td>
                        <td className="p-2">{schedule.frequency}</td>
                        <td className="p-2">{dateText(schedule.nextRunAt)}</td>
                        <td className="p-2">
                          <button
                            type="button"
                            className="text-red-700"
                            onClick={() => deactivateSchedule(schedule.id)}
                          >
                            {labels.schedules.deactivate}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </div>
      ) : null}

      {tab === 'runs' ? (
        <article className="rounded-xl border border-ink/10 bg-white p-4">
          <h2 className="text-lg font-semibold text-ink">{labels.runs.title}</h2>
          {runs.length === 0 ? (
            <p className="mt-4 text-sm text-ink/60">{labels.runs.empty}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink/10 text-start text-ink/60">
                    <th className="p-2">{labels.runs.report}</th>
                    <th className="p-2">{labels.runs.format}</th>
                    <th className="p-2">{labels.runs.status}</th>
                    <th className="p-2">{labels.runs.rows}</th>
                    <th className="p-2">{labels.runs.generated}</th>
                    <th className="p-2" />
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => (
                    <tr key={run.id} className="border-b border-ink/5">
                      <td className="p-2">
                        {locale === 'ar' ? run.reportNameAr : run.reportNameEn}
                      </td>
                      <td className="p-2">{run.format}</td>
                      <td className="p-2">{run.status}</td>
                      <td className="p-2">{run.rowCount}</td>
                      <td className="p-2">{dateText(run.startedAt)}</td>
                      <td className="p-2">
                        {run.status === 'SUCCESS' ? (
                          <a
                            className="text-accent underline"
                            href={`/api/v1/admin/reporting/runs/${run.id}/download`}
                          >
                            {labels.runs.download}
                          </a>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      ) : null}

      {tab === 'quality' ? (
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-ink">{labels.quality.title}</h2>
          <p className="text-sm text-ink/60">{labels.quality.description}</p>
          {quality.length === 0 ? (
            <p className="rounded-xl border border-dashed border-ink/20 bg-white p-6 text-sm text-ink/60">
              {labels.quality.empty}
            </p>
          ) : null}
          {quality.map((check) => {
            const first = check.rows[0];
            const keys = first ? Object.keys(first) : [];
            return (
              <article key={check.key} className="rounded-xl border border-ink/10 bg-white p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-semibold text-ink">
                    {locale === 'ar' ? check.titleAr : check.titleEn}
                  </h3>
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${check.severity === 'HIGH' ? 'bg-red-50 text-red-700' : check.severity === 'MEDIUM' ? 'bg-amber-50 text-amber-700' : 'bg-slate-50 text-slate-600'}`}
                  >
                    {check.severity} · {check.count}
                  </span>
                </div>
                {first ? (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-ink/10 text-start text-ink/60">
                          {keys.map((key) => (
                            <th key={key} className="p-1.5">
                              {key}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {check.rows.slice(0, 20).map((row, index) => (
                          <tr key={index} className="border-b border-ink/5">
                            {keys.map((key) => (
                              <td key={key} className="p-1.5">
                                {String(row[key] ?? '')}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}

      {tab === 'audit' ? (
        <article className="rounded-xl border border-ink/10 bg-white p-4">
          <h2 className="text-lg font-semibold text-ink">{labels.audit.title}</h2>
          {audit.length === 0 ? (
            <p className="mt-4 text-sm text-ink/60">{labels.audit.empty}</p>
          ) : (
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-ink/10 text-start text-ink/60">
                    <th className="p-2">{labels.audit.action}</th>
                    <th className="p-2">{labels.audit.entity}</th>
                    <th className="p-2">{labels.audit.actor}</th>
                    <th className="p-2">{labels.audit.time}</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((row) => (
                    <tr key={row.id} className="border-b border-ink/5">
                      <td className="p-2">{row.action}</td>
                      <td className="p-2">
                        {row.entityType}
                        {row.entityId ? ` · ${row.entityId}` : ''}
                      </td>
                      <td className="p-2">{row.actorId ?? 'system'}</td>
                      <td className="p-2">{dateText(row.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </article>
      ) : null}

      {result ? (
        <section className="mt-8 rounded-xl border border-ink/10 bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                {locale === 'ar' ? result.titleAr : result.titleEn}
              </h2>
              <p className="mt-1 text-xs text-ink/50">
                {result.reportKey} · {dateText(result.generatedAt)} · {result.total}{' '}
                {labels.common.rows}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {FORMATS.map((format) => (
                <button
                  key={format}
                  type="button"
                  className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
                  onClick={() => exportResult(format)}
                >
                  {labels.common.export} {format}
                </button>
              ))}
              <button
                type="button"
                className="rounded-lg border border-ink/15 px-3 py-1.5 text-sm"
                onClick={() => {
                  setResult(null);
                  setDownloadUrl('');
                }}
              >
                {labels.common.close}
              </button>
            </div>
          </div>
          {downloadUrl ? (
            <p className="mt-3 text-sm">
              <a className="text-accent underline" href={downloadUrl}>
                {labels.common.download}
              </a>
            </p>
          ) : null}
          {result.rows.length === 0 ? (
            <p className="mt-4 text-sm text-ink/60">{labels.common.noData}</p>
          ) : (
            <div className="mt-4 max-h-[32rem] overflow-auto">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-slate-50">
                  <tr>
                    {result.columns.map((column) => (
                      <th key={column.key} className="border-b border-ink/10 p-2 text-start">
                        {locale === 'ar' ? column.labelAr : column.labelEn}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {result.rows.map((row, index) => (
                    <tr key={index} className="border-b border-ink/5">
                      {result.columns.map((column) => (
                        <td key={column.key} className="p-2">
                          {String(row[column.key] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {result.notes.length > 0 ? (
            <ul className="mt-3 list-disc space-y-1 ps-5 text-xs text-ink/50">
              {result.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </section>
  );
}
