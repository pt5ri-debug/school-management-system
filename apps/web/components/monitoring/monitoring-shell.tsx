'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { MonitoringDictionary } from '@sms/i18n';

type Json = Record<string, unknown>;

const API = '/api/v1/admin/monitoring';

function asRecord(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Json) : {};
}

function asRecords(value: unknown): Json[] {
  return Array.isArray(value)
    ? value.filter((item): item is Json => Boolean(item) && typeof item === 'object')
    : [];
}

function text(value: unknown, fallback = '—'): string {
  if (typeof value === 'string' && value.trim()) return value;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return fallback;
}

function numberValue(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function booleanValue(value: unknown): boolean {
  return value === true;
}

function formatBytes(value: unknown): string {
  const bytes = numberValue(value);
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / 1024 ** index).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDate(value: unknown): string {
  if (typeof value !== 'string' || !value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function toneForStatus(status: string): string {
  if (
    status === 'HEALTHY' ||
    status === 'SUCCESS' ||
    status === 'RESOLVED' ||
    status === 'CLOSED'
  ) {
    return 'border-emerald-200 bg-emerald-50 text-emerald-700';
  }
  if (
    status === 'WARNING' ||
    status === 'WARN' ||
    status === 'ACKNOWLEDGED' ||
    status === 'IN_PROGRESS'
  ) {
    return 'border-amber-200 bg-amber-50 text-amber-800';
  }
  if (status === 'CRITICAL' || status === 'ERROR' || status === 'FATAL' || status === 'FAILURE') {
    return 'border-rose-200 bg-rose-50 text-rose-700';
  }
  return 'border-slate-200 bg-slate-50 text-slate-600';
}

function StatusPill({ status, labels }: { status: string; labels: MonitoringDictionary }) {
  const translated = (labels.statuses as Record<string, string>)[status] ?? status;
  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-semibold ${toneForStatus(status)}`}
    >
      {translated}
    </span>
  );
}

function Section({
  title,
  description,
  actions,
  children,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-ink/10 bg-card p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-ink">{title}</h2>
          {description ? <p className="mt-1 text-xs text-ink/55">{description}</p> : null}
        </div>
        {actions}
      </div>
      {children}
    </section>
  );
}

function Metric({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="rounded-xl border border-ink/10 bg-white p-3">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-ink/45">{label}</p>
      <div className="mt-1 text-sm font-medium text-ink">{value}</div>
    </div>
  );
}

function Empty({ label }: { label: string }) {
  return <p className="rounded-xl bg-ink/5 p-4 text-sm text-ink/55">{label}</p>;
}

function ErrorBox({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
      {message}
    </p>
  );
}

function Button({
  children,
  onClick,
  tone = 'primary',
  disabled,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  tone?: 'primary' | 'secondary' | 'danger';
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  const classes =
    tone === 'primary'
      ? 'bg-brand text-white hover:opacity-90'
      : tone === 'danger'
        ? 'bg-rose-600 text-white hover:bg-rose-700'
        : 'border border-ink/15 bg-white text-ink/75 hover:border-brand/30';
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 ${classes}`}
    >
      {children}
    </button>
  );
}

function useLoad(path: string) {
  const [data, setData] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(path, {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      });
      const body = (await response.json()) as Json;
      if (!response.ok) throw new Error(text(body.message, `HTTP ${response.status}`));
      setData(body);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Request failed');
    } finally {
      setLoading(false);
    }
  }, [path]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, loading, error, reload: load };
}

async function post(path: string, body: unknown, csrfToken: string): Promise<Json> {
  const response = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-csrf-token': csrfToken,
    },
    body: JSON.stringify(body ?? {}),
  });
  const payload = (await response.json()) as Json;
  if (!response.ok) throw new Error(text(payload.message, `HTTP ${response.status}`));
  return payload;
}

async function downloadExport(path: string, body: unknown, csrfToken: string, filename: string) {
  const response = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) {
    const payload = (await response.json()) as Json;
    throw new Error(text(payload.message, `HTTP ${response.status}`));
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function ComponentRows({
  components,
  labels,
}: {
  components: Json[];
  labels: MonitoringDictionary;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs uppercase tracking-wide text-ink/45">
          <tr>
            <th className="p-2">{labels.component}</th>
            <th className="p-2">{labels.status}</th>
            <th className="p-2">{labels.health.reason}</th>
          </tr>
        </thead>
        <tbody>
          {components.map((component) => (
            <tr key={text(component.key)} className="border-t border-ink/5">
              <td className="p-2 font-medium text-ink">
                {(labels.components as Record<string, string>)[text(component.key)] ??
                  text(component.key)}
              </td>
              <td className="p-2">
                <StatusPill status={text(component.status, 'UNKNOWN')} labels={labels} />
              </td>
              <td className="p-2 text-ink/65">{text(component.reasonEn, '—')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AuditTable({ rows, labels }: { rows: Json[]; labels: MonitoringDictionary }) {
  if (rows.length === 0) return <Empty label={labels.noData} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="uppercase tracking-wide text-ink/45">
          <tr>
            <th className="p-2">{labels.createdAt}</th>
            <th className="p-2">{labels.severity}</th>
            <th className="p-2">{labels.actor}</th>
            <th className="p-2">{labels.action}</th>
            <th className="p-2">{labels.entity}</th>
            <th className="p-2">{labels.outcome}</th>
            <th className="p-2">{labels.correlationId}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={text(row.id)} className="border-t border-ink/5">
              <td className="whitespace-nowrap p-2 text-ink/55">{formatDate(row.createdAt)}</td>
              <td className="p-2">
                <StatusPill status={text(row.severity, 'INFO')} labels={labels} />
              </td>
              <td className="p-2 text-ink/70">{text(row.actorId, 'system')}</td>
              <td className="p-2 font-medium text-ink">{text(row.action)}</td>
              <td className="p-2 text-ink/70">
                {text(row.entityType)}
                {row.entityId ? ` · ${text(row.entityId)}` : ''}
              </td>
              <td className="p-2">
                <StatusPill status={text(row.outcome, 'SUCCESS')} labels={labels} />
              </td>
              <td className="p-2 font-mono text-[10px] text-ink/50">{text(row.correlationId)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function MonitoringShell({
  labels,
  csrfToken,
  initialTab,
  allowedTabs,
}: {
  labels: MonitoringDictionary;
  csrfToken: string;
  initialTab: string;
  allowedTabs: string[];
}) {
  const [tab, setTab] = useState(initialTab);
  const tabs = [
    'overview',
    'health',
    'performance',
    'errors',
    'security',
    'audit',
    'backups',
    'storage',
    'database',
    'alerts',
    'diagnostics',
    'maintenance',
    'settings',
  ] as const;
  return (
    <div className="space-y-6">
      <header className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-ink">{labels.title}</h1>
        <p className="mt-2 max-w-4xl text-sm text-ink/60">{labels.subtitle}</p>
        <nav className="mt-5 flex flex-wrap gap-1.5" aria-label={labels.title}>
          {tabs
            .filter((item) => allowedTabs.includes(item))
            .map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  tab === item ? 'bg-brand text-white' : 'border border-ink/10 bg-white text-ink/60'
                }`}
              >
                {labels.tabs[item]}
              </button>
            ))}
        </nav>
      </header>
      {tab === 'overview' ? <OverviewTab labels={labels} /> : null}
      {tab === 'health' ? <HealthTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'performance' ? <PerformanceTab labels={labels} /> : null}
      {tab === 'errors' ? <ErrorsTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'security' ? <SecurityTab labels={labels} /> : null}
      {tab === 'audit' ? <AuditTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'backups' ? <BackupsTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'storage' ? <StorageTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'database' ? <DatabaseTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'alerts' ? <AlertsTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'diagnostics' ? <DiagnosticsTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'maintenance' ? <MaintenanceTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'settings' ? <SettingsTab labels={labels} csrfToken={csrfToken} /> : null}
    </div>
  );
}

function OverviewTab({ labels }: { labels: MonitoringDictionary }) {
  const { data, loading, error, reload } = useLoad(`${API}/dashboard`);
  const dashboard = asRecord(data);
  const health = asRecord(dashboard.health);
  const application = asRecord(health.application);
  const components = asRecords(health.components);
  const alerts = asRecords(dashboard.alerts);
  const recentErrors = asRecords(dashboard.recentErrors);
  const recentSecurity = asRecords(dashboard.recentSecurityEvents);
  const recentAudit = asRecords(dashboard.recentAuditEvents);
  const maintenance = asRecord(health.maintenance);
  const activeMaintenance = asRecord(maintenance.active);
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      <div className="flex justify-end">
        <Button onClick={() => void reload()}>{labels.refresh}</Button>
      </div>
      <Section title={labels.overview.overall}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={labels.overview.overall}
            value={<StatusPill status={text(health.status, 'UNKNOWN')} labels={labels} />}
          />
          <Metric label={labels.components.application} value={text(application.version)} />
          <Metric
            label={labels.overview.openAlerts}
            value={String(numberValue(health.openAlertCount))}
          />
          <Metric label={labels.lastUpdated} value={formatDate(dashboard.generatedAt)} />
        </div>
        {activeMaintenance.id ? (
          <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
            <p className="font-semibold">{labels.overview.maintenanceActive}</p>
            <p className="mt-1">{text(activeMaintenance.reason)}</p>
          </div>
        ) : null}
      </Section>
      <Section title={labels.health.title}>
        <ComponentRows components={components} labels={labels} />
      </Section>
      <Section title={labels.alerts.title}>
        {alerts.length === 0 ? (
          <Empty label={labels.alerts.noAlerts} />
        ) : (
          <AlertsList alerts={alerts} labels={labels} />
        )}
      </Section>
      <div className="grid gap-5 lg:grid-cols-3">
        <Section title={labels.overview.recentErrors}>
          {recentErrors.length === 0 ? (
            <Empty label={labels.errors.noErrors} />
          ) : (
            <MiniList rows={recentErrors} kind="error" labels={labels} />
          )}
        </Section>
        <Section title={labels.overview.recentSecurity}>
          {recentSecurity.length === 0 ? (
            <Empty label={labels.noData} />
          ) : (
            <MiniList rows={recentSecurity} kind="audit" labels={labels} />
          )}
        </Section>
        <Section title={labels.overview.recentAudit}>
          {recentAudit.length === 0 ? (
            <Empty label={labels.noData} />
          ) : (
            <MiniList rows={recentAudit} kind="audit" labels={labels} />
          )}
        </Section>
      </div>
    </div>
  );
}

function MiniList({
  rows,
  kind,
  labels,
}: {
  rows: Json[];
  kind: 'error' | 'audit';
  labels: MonitoringDictionary;
}) {
  return (
    <div className="space-y-2">
      {rows.map((row) => (
        <div key={text(row.id)} className="rounded-lg border border-ink/10 bg-white p-2 text-xs">
          <div className="flex items-center justify-between gap-2">
            <StatusPill
              status={text(kind === 'error' ? row.severity : row.action, 'INFO')}
              labels={labels}
            />
            <span className="text-ink/45">{formatDate(row.createdAt)}</span>
          </div>
          <p className="mt-1 text-ink/70">{text(kind === 'error' ? row.message : row.action)}</p>
        </div>
      ))}
    </div>
  );
}

function HealthTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const { data, loading, error, reload } = useLoad(`${API}/health`);
  const health = asRecord(data);
  const application = asRecord(health.application);
  const components = asRecords(health.components);
  const host = asRecord(health.host);
  const [actionError, setActionError] = useState<string | null>(null);
  async function runCheck() {
    setActionError(null);
    try {
      await post('/health/check', {}, csrfToken);
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      <Section
        title={labels.health.title}
        actions={<Button onClick={() => void runCheck()}>{labels.health.runCheck}</Button>}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label={labels.health.version} value={text(application.version)} />
          <Metric
            label={labels.health.uptime}
            value={`${numberValue(application.uptimeSeconds)} s`}
          />
          <Metric
            label={labels.health.ready}
            value={
              <StatusPill
                status={booleanValue(application.ready) ? 'HEALTHY' : 'CRITICAL'}
                labels={labels}
              />
            }
          />
          <Metric label={labels.health.lastCheck} value={formatDate(health.checkedAt)} />
        </div>
        <div className="mt-4">
          <ComponentRows components={components} labels={labels} />
        </div>
      </Section>
      <Section title={labels.components.host}>
        {Object.keys(host).length === 0 ? (
          <Empty label={labels.health.hostMetricsUnavailable} />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={labels.health.cpu}
              value={`${numberValue(host.cpuUtilizationPercent).toFixed(1)}%`}
            />
            <Metric
              label={labels.health.memory}
              value={`${numberValue(host.usedMemoryPercent).toFixed(1)}%`}
            />
            <Metric
              label={labels.health.diskFree}
              value={`${numberValue(host.diskFreePercent).toFixed(1)}%`}
            />
            <Metric
              label={labels.health.processMemory}
              value={formatBytes(host.processMemoryBytes)}
            />
          </div>
        )}
      </Section>
    </div>
  );
}

function PerformanceTab({ labels }: { labels: MonitoringDictionary }) {
  const [hours, setHours] = useState('24');
  const { data, loading, error, reload } = useLoad(
    `${API}/performance?hours=${encodeURIComponent(hours)}`,
  );
  const performance = asRecord(data);
  const aggregates = asRecords(performance.aggregates);
  return (
    <div className="space-y-5">
      <Section
        title={labels.performance.title}
        description={labels.performance.description}
        actions={
          <div className="flex items-end gap-2">
            <label className="text-xs text-ink/55">
              {labels.performance.hours}
              <input
                value={hours}
                onChange={(event) => setHours(event.target.value)}
                className="mt-1 block w-20 rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
              />
            </label>
            <Button onClick={() => void reload()}>{labels.refresh}</Button>
          </div>
        }
      >
        {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
        {error ? <ErrorBox message={error} /> : null}
        <p className="mb-3 text-xs text-ink/50">
          {labels.performance.threshold}: {numberValue(performance.slowRequestThresholdMs)} ms
        </p>
        {aggregates.length === 0 ? (
          <Empty label={labels.noData} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="uppercase tracking-wide text-ink/45">
                <tr>
                  <th className="p-2">{labels.performance.metric}</th>
                  <th className="p-2">{labels.performance.operation}</th>
                  <th className="p-2">{labels.performance.count}</th>
                  <th className="p-2">{labels.performance.average}</th>
                  <th className="p-2">{labels.performance.maximum}</th>
                  <th className="p-2">{labels.performance.errors}</th>
                  <th className="p-2">{labels.performance.slow}</th>
                </tr>
              </thead>
              <tbody>
                {aggregates.map((row) => (
                  <tr
                    key={`${text(row.metric)}-${text(row.operation)}`}
                    className="border-t border-ink/5"
                  >
                    <td className="p-2 font-medium text-ink">{text(row.metric)}</td>
                    <td className="p-2 text-ink/70">{text(row.operation)}</td>
                    <td className="p-2">{numberValue(row.count)}</td>
                    <td className="p-2">{numberValue(row.averageMs)} ms</td>
                    <td className="p-2">{numberValue(row.maxMs)} ms</td>
                    <td className="p-2">{numberValue(row.errorCount)}</td>
                    <td className="p-2">{numberValue(row.slowCount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </div>
  );
}

function ErrorsTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const { data, loading, error, reload } = useLoad(
    `${API}/errors?pageSize=25${search ? `&search=${encodeURIComponent(search)}` : ''}${severity ? `&severity=${encodeURIComponent(severity)}` : ''}`,
  );
  const page = asRecord(data);
  const rows = asRecords(page.items);
  const [actionError, setActionError] = useState<string | null>(null);
  async function prune() {
    setActionError(null);
    try {
      await post('/errors/prune', {}, csrfToken);
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      <Section
        title={labels.errors.title}
        description={labels.errors.subtitle}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={labels.search}
              className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
            />
            <select
              value={severity}
              onChange={(event) => setSeverity(event.target.value)}
              className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
            >
              <option value="">{labels.all}</option>
              {['DEBUG', 'INFO', 'WARN', 'ERROR', 'FATAL'].map((value) => (
                <option key={value} value={value}>
                  {labels.statuses[value as keyof typeof labels.statuses]}
                </option>
              ))}
            </select>
            <Button onClick={() => void reload()}>{labels.apply}</Button>
            <Button tone="secondary" onClick={() => void prune()}>
              {labels.errors.prune}
            </Button>
          </div>
        }
      >
        {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
        {error ? <ErrorBox message={error} /> : null}
        {actionError ? <ErrorBox message={actionError} /> : null}
        {rows.length === 0 ? (
          <Empty label={labels.errors.noErrors} />
        ) : (
          <div className="space-y-2">
            {rows.map((row) => (
              <div
                key={text(row.id)}
                className="rounded-xl border border-ink/10 bg-white p-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill status={text(row.severity, 'INFO')} labels={labels} />
                  <span className="text-ink/45">{formatDate(row.createdAt)}</span>
                </div>
                <p className="mt-2 text-sm text-ink/75">{text(row.message)}</p>
                <p className="mt-1 text-ink/45">
                  {text(row.component)} · {text(row.category)} · {text(row.requestMethod)}{' '}
                  {text(row.requestPath)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

function SecurityTab({ labels }: { labels: MonitoringDictionary }) {
  const [search, setSearch] = useState('');
  const { data, loading, error, reload } = useLoad(
    `${API}/security-events?pageSize=25${search ? `&search=${encodeURIComponent(search)}` : ''}`,
  );
  const page = asRecord(data);
  return (
    <Section
      title={labels.security.title}
      description={labels.security.subtitle}
      actions={
        <div className="flex gap-2">
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={labels.search}
            className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
          />
          <Button onClick={() => void reload()}>{labels.apply}</Button>
        </div>
      }
    >
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      <AuditTable rows={asRecords(page.items)} labels={labels} />
    </Section>
  );
}

function AuditTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const [search, setSearch] = useState('');
  const [severity, setSeverity] = useState('');
  const [outcome, setOutcome] = useState('');
  const [integrity, setIntegrity] = useState<Json | null>(null);
  const [retention, setRetention] = useState<Json | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const { data, loading, error, reload } = useLoad(
    `${API}/audit-log?pageSize=25${search ? `&search=${encodeURIComponent(search)}` : ''}${severity ? `&severity=${encodeURIComponent(severity)}` : ''}${outcome ? `&outcome=${encodeURIComponent(outcome)}` : ''}`,
  );
  const page = asRecord(data);
  const rows = asRecords(page.items);
  async function verify() {
    setActionError(null);
    try {
      setIntegrity(await post('/audit-log/integrity', {}, csrfToken));
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  async function loadRetention() {
    setActionError(null);
    try {
      const response = await fetch(`${API}/audit-log/retention`, { cache: 'no-store' });
      const body = (await response.json()) as Json;
      if (!response.ok) throw new Error(text(body.message, `HTTP ${response.status}`));
      setRetention(body);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  async function exportLog() {
    setActionError(null);
    try {
      await downloadExport(
        '/audit-log/export',
        {
          search: search || undefined,
          severity: severity || undefined,
          outcome: outcome || undefined,
        },
        csrfToken,
        `audit-log-${new Date().toISOString().slice(0, 10)}.json`,
      );
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      <Section
        title={labels.audit.title}
        description={labels.audit.subtitle}
        actions={
          <div className="flex flex-wrap items-end gap-2">
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={labels.search}
              className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
            />
            <select
              value={severity}
              onChange={(event) => setSeverity(event.target.value)}
              className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
            >
              <option value="">{labels.severity}</option>
              {['INFO', 'WARN', 'ERROR'].map((value) => (
                <option key={value} value={value}>
                  {labels.statuses[value as keyof typeof labels.statuses]}
                </option>
              ))}
            </select>
            <select
              value={outcome}
              onChange={(event) => setOutcome(event.target.value)}
              className="rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
            >
              <option value="">{labels.outcome}</option>
              {['SUCCESS', 'FAILURE', 'DENIED', 'PARTIAL'].map((value) => (
                <option key={value} value={value}>
                  {labels.statuses[value as keyof typeof labels.statuses]}
                </option>
              ))}
            </select>
            <Button onClick={() => void reload()}>{labels.apply}</Button>
            <Button tone="secondary" onClick={() => void verify()}>
              {labels.audit.verify}
            </Button>
            <Button tone="secondary" onClick={() => void exportLog()}>
              {labels.audit.export}
            </Button>
            <Button tone="secondary" onClick={() => void loadRetention()}>
              {labels.audit.retentionTitle}
            </Button>
          </div>
        }
      >
        {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
        {error ? <ErrorBox message={error} /> : null}
        {actionError ? <ErrorBox message={actionError} /> : null}
        <AuditTable rows={rows} labels={labels} />
      </Section>
      {integrity ? (
        <Section title={labels.audit.integrityTitle}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={labels.audit.integrityStatus}
              value={<StatusPill status={text(integrity.status, 'UNKNOWN')} labels={labels} />}
            />
            <Metric label={labels.audit.rows} value={String(numberValue(integrity.totalRows))} />
            <Metric
              label={labels.audit.verified}
              value={String(numberValue(integrity.verifiedRows))}
            />
            <Metric label={labels.audit.broken} value={String(numberValue(integrity.brokenRows))} />
            <Metric
              label={labels.audit.chained}
              value={String(numberValue(integrity.chainedRows))}
            />
            <Metric label={labels.audit.legacy} value={String(numberValue(integrity.legacyRows))} />
            <Metric
              label={labels.audit.chainMismatches}
              value={String(numberValue(integrity.chainMismatches))}
            />
            <Metric
              label={labels.audit.truncated}
              value={booleanValue(integrity.truncated) ? 'true' : 'false'}
            />
          </div>
        </Section>
      ) : null}
      {retention ? (
        <Section title={labels.audit.retentionTitle}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={labels.audit.retentionDays}
              value={String(numberValue(retention.auditRetentionDays))}
            />
            <Metric label={labels.total} value={String(numberValue(retention.total))} />
            <Metric
              label={labels.audit.olderThanPolicy}
              value={String(numberValue(retention.olderThanPolicy))}
            />
            <Metric
              label={labels.audit.automaticDeletion}
              value={labels.audit.noAutomaticDeletion}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}

function BackupsTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const { data, loading, error, reload } = useLoad(`${API}/backups`);
  const backup = asRecord(data);
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function verify() {
    setActionError(null);
    setMessage(null);
    try {
      const result = await post('/backups/verify', {}, csrfToken);
      setMessage(`${text(result.status)}: ${text(result.message)}`);
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      {message ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>
      ) : null}
      <Section
        title={labels.backups.title}
        actions={<Button onClick={() => void verify()}>{labels.backups.verify}</Button>}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={labels.status}
            value={<StatusPill status={text(backup.status, 'UNKNOWN')} labels={labels} />}
          />
          <Metric
            label={labels.backups.latest}
            value={text(backup.latestBackupId, labels.backups.noBackup)}
          />
          <Metric label={labels.backups.lastSuccess} value={formatDate(backup.lastSuccessAt)} />
          <Metric label={labels.backups.lastFailure} value={formatDate(backup.lastFailureAt)} />
          <Metric label={labels.backups.lastVerified} value={formatDate(backup.lastVerifiedAt)} />
          <Metric label={labels.backups.verification} value={text(backup.verificationStatus)} />
          <Metric label={labels.backups.age} value={`${numberValue(backup.backupAgeHours)} h`} />
          <Metric
            label={labels.backups.duration}
            value={backup.durationMs ? `${numberValue(backup.durationMs)} ms` : '—'}
          />
          <Metric
            label={labels.backups.databaseIncluded}
            value={booleanValue(backup.databaseIncluded) ? '✓' : '—'}
          />
          <Metric
            label={labels.backups.documentsIncluded}
            value={booleanValue(backup.documentsIncluded) ? '✓' : '—'}
          />
          <Metric
            label={labels.backups.retention}
            value={backup.retentionDays ? `${numberValue(backup.retentionDays)} d` : '—'}
          />
          <Metric
            label={labels.backups.overdue}
            value={booleanValue(backup.overdue) ? labels.statuses.WARNING : labels.statuses.HEALTHY}
          />
        </div>
      </Section>
    </div>
  );
}

function StorageTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const { data, loading, error, reload } = useLoad(`${API}/storage`);
  const storage = asRecord(data);
  const [result, setResult] = useState<Json | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  async function check() {
    setActionError(null);
    try {
      setResult(await post('/storage/integrity-check', {}, csrfToken));
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      <Section
        title={labels.storage.title}
        description={labels.storage.note}
        actions={<Button onClick={() => void check()}>{labels.storage.integrity}</Button>}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={labels.status}
            value={<StatusPill status={text(storage.status, 'UNKNOWN')} labels={labels} />}
          />
          <Metric
            label={labels.storage.available}
            value={booleanValue(storage.available) ? '✓' : '—'}
          />
          <Metric
            label={labels.storage.documents}
            value={String(numberValue(storage.documentCount))}
          />
          <Metric
            label={labels.storage.totalSize}
            value={formatBytes(storage.totalDocumentBytes)}
          />
          <Metric
            label={labels.storage.diskFree}
            value={`${numberValue(storage.diskFreePercent).toFixed(1)}%`}
          />
        </div>
      </Section>
      {result ? (
        <Section title={labels.storage.integrity}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={labels.status}
              value={<StatusPill status={text(result.status, 'UNKNOWN')} labels={labels} />}
            />
            <Metric
              label={labels.storage.scanned}
              value={String(numberValue(result.scannedFiles))}
            />
            <Metric
              label={labels.storage.missing}
              value={String(numberValue(result.missingCount))}
            />
            <Metric
              label={labels.storage.hashMismatch}
              value={String(numberValue(result.hashMismatchCount))}
            />
            <Metric
              label={labels.storage.orphans}
              value={String(numberValue(result.orphanCount))}
            />
            <Metric
              label={labels.storage.truncated}
              value={booleanValue(result.truncated) ? 'true' : 'false'}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}

function DatabaseTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const { data, loading, error, reload } = useLoad(`${API}/database`);
  const database = asRecord(data);
  const [result, setResult] = useState<Json | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  async function check() {
    setActionError(null);
    try {
      setResult(await post('/database/integrity-check', {}, csrfToken));
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      <Section
        title={labels.database.title}
        actions={<Button onClick={() => void check()}>{labels.database.integrity}</Button>}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label={labels.status}
            value={<StatusPill status={text(database.status, 'UNKNOWN')} labels={labels} />}
          />
          <Metric label={labels.database.engine} value={text(database.engine)} />
          <Metric label={labels.database.version} value={text(database.version)} />
          <Metric label={labels.database.schema} value={text(database.schemaVersion)} />
          <Metric
            label={labels.database.migrations}
            value={String(numberValue(database.appliedMigrations))}
          />
          <Metric label={labels.database.journal} value={text(database.journalMode)} />
          <Metric label={labels.database.size} value={formatBytes(database.databaseBytes)} />
          <Metric label={labels.database.wal} value={formatBytes(database.walBytes)} />
          <Metric label={labels.database.pages} value={String(numberValue(database.pageCount))} />
          <Metric
            label={labels.database.freePages}
            value={String(numberValue(database.freePages))}
          />
          <Metric
            label={labels.database.busyTimeout}
            value={`${numberValue(database.busyTimeoutMs)} ms`}
          />
        </div>
      </Section>
      {result ? (
        <Section title={labels.database.integrity}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric
              label={labels.status}
              value={<StatusPill status={text(result.status, 'UNKNOWN')} labels={labels} />}
            />
            <Metric label="quick_check" value={text(result.quickCheck)} />
            <Metric label="integrity_check" value={text(result.integrityCheck)} />
            <Metric
              label="foreign_key_check"
              value={String(numberValue(result.foreignKeyViolations))}
            />
          </div>
        </Section>
      ) : null}
    </div>
  );
}

function AlertsList({
  alerts,
  labels,
  onAction,
}: {
  alerts: Json[];
  labels: MonitoringDictionary;
  onAction?: (alert: Json, status: string, resolution?: string) => Promise<void>;
}) {
  const [resolution, setResolution] = useState<Record<string, string>>({});
  return (
    <div className="space-y-2">
      {alerts.map((alert) => {
        const status = text(alert.status, 'OPEN');
        const id = text(alert.id);
        return (
          <div key={id} className="rounded-xl border border-ink/10 bg-white p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <StatusPill status={text(alert.severity, 'INFO')} labels={labels} />
                <StatusPill status={status} labels={labels} />
                <span className="text-sm font-semibold text-ink">{text(alert.titleEn)}</span>
              </div>
              <span className="text-xs text-ink/45">{formatDate(alert.lastSeenAt)}</span>
            </div>
            <p className="mt-2 text-sm text-ink/70">{text(alert.descriptionEn)}</p>
            <p className="mt-1 text-xs text-ink/45">
              {labels.alerts.occurrence}: {numberValue(alert.occurrenceCount)} · {labels.component}:{' '}
              {text(alert.component)}
            </p>
            {onAction ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {status === 'OPEN' ? (
                  <Button onClick={() => void onAction(alert, 'ACKNOWLEDGED')}>
                    {labels.alerts.acknowledge}
                  </Button>
                ) : null}
                {status === 'ACKNOWLEDGED' ? (
                  <Button onClick={() => void onAction(alert, 'IN_PROGRESS')}>
                    {labels.alerts.start}
                  </Button>
                ) : null}
                {status === 'IN_PROGRESS' || status === 'ACKNOWLEDGED' ? (
                  <>
                    <input
                      value={resolution[id] ?? ''}
                      onChange={(event) =>
                        setResolution((current) => ({ ...current, [id]: event.target.value }))
                      }
                      placeholder={labels.alerts.resolution}
                      className="min-w-48 rounded-lg border border-ink/15 bg-white px-2 py-1 text-sm"
                    />
                    <Button
                      tone="secondary"
                      onClick={() => void onAction(alert, 'RESOLVED', resolution[id])}
                    >
                      {labels.alerts.resolve}
                    </Button>
                  </>
                ) : null}
                {status === 'RESOLVED' ? (
                  <Button tone="secondary" onClick={() => void onAction(alert, 'CLOSED')}>
                    {labels.alerts.close}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

function AlertsTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const { data, loading, error, reload } = useLoad(`${API}/alerts`);
  const alerts = asRecords(data);
  const [actionError, setActionError] = useState<string | null>(null);
  async function act(alert: Json, status: string, resolution?: string) {
    setActionError(null);
    try {
      if (status === 'ACKNOWLEDGED') {
        await post(`/alerts/${encodeURIComponent(text(alert.id))}/acknowledge`, {}, csrfToken);
      } else {
        await post(
          `/alerts/${encodeURIComponent(text(alert.id))}/status`,
          { status, resolution },
          csrfToken,
        );
      }
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      <Section title={labels.alerts.title}>
        {alerts.length === 0 ? (
          <Empty label={labels.alerts.noAlerts} />
        ) : (
          <AlertsList alerts={alerts} labels={labels} onAction={act} />
        )}
      </Section>
    </div>
  );
}

function DiagnosticsTab({
  labels,
  csrfToken,
}: {
  labels: MonitoringDictionary;
  csrfToken: string;
}) {
  const { data, loading, error } = useLoad(`${API}/diagnostics`);
  const [actionError, setActionError] = useState<string | null>(null);
  async function exportPackage() {
    setActionError(null);
    try {
      await downloadExport(
        '/diagnostics/export',
        {},
        csrfToken,
        `diagnostics-${new Date().toISOString().slice(0, 10)}.json`,
      );
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      <Section
        title={labels.diagnostics.title}
        description={labels.diagnostics.subtitle}
        actions={<Button onClick={() => void exportPackage()}>{labels.diagnostics.export}</Button>}
      >
        <p className="mb-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          {labels.diagnostics.warning}
        </p>
        <pre className="max-h-[32rem] overflow-auto rounded-xl bg-slate-950 p-4 text-xs text-slate-100">
          {JSON.stringify(data, null, 2)}
        </pre>
      </Section>
    </div>
  );
}

function MaintenanceTab({
  labels,
  csrfToken,
}: {
  labels: MonitoringDictionary;
  csrfToken: string;
}) {
  const { data, loading, error, reload } = useLoad(`${API}/maintenance`);
  const [history, setHistory] = useState<Json[]>([]);
  const [reason, setReason] = useState('');
  const [expectedEnd, setExpectedEnd] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const state = asRecord(data);
  const active = asRecord(state.active);
  const loadHistory = useCallback(async () => {
    try {
      const response = await fetch(`${API}/maintenance/history`, { cache: 'no-store' });
      const body = (await response.json()) as unknown;
      if (!response.ok) throw new Error('History request failed');
      setHistory(asRecords(body));
    } catch {
      setHistory([]);
    }
  }, []);
  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);
  async function enable() {
    setActionError(null);
    setMessage(null);
    try {
      await post(
        '/maintenance/enable',
        { reason, expectedEndAt: expectedEnd || undefined },
        csrfToken,
      );
      setMessage(labels.maintenance.enable);
      await Promise.all([reload(), loadHistory()]);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  async function disable() {
    setActionError(null);
    setMessage(null);
    try {
      await post('/maintenance/disable', {}, csrfToken);
      setMessage(labels.maintenance.disable);
      await Promise.all([reload(), loadHistory()]);
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      {message ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>
      ) : null}
      <Section title={labels.maintenance.title}>
        <p className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          {labels.maintenance.warning}
        </p>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <StatusPill status={active.id ? 'ACTIVE' : 'ENDED'} labels={labels} />
          {active.id ? (
            <>
              <span className="text-sm text-ink/70">{text(active.reason)}</span>
              <Button tone="danger" onClick={() => void disable()}>
                {labels.maintenance.disable}
              </Button>
            </>
          ) : (
            <span className="text-sm text-ink/60">{labels.maintenance.inactive}</span>
          )}
        </div>
        {!active.id ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-ink/60">
              {labels.maintenance.reason}
              <input
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm"
              />
            </label>
            <label className="text-xs text-ink/60">
              {labels.maintenance.expectedEnd}
              <input
                type="datetime-local"
                value={expectedEnd}
                onChange={(event) => setExpectedEnd(event.target.value)}
                className="mt-1 block w-full rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm"
              />
            </label>
            <div>
              <Button onClick={() => void enable()}>{labels.maintenance.enable}</Button>
            </div>
          </div>
        ) : null}
      </Section>
      <Section title={labels.maintenance.history}>
        {history.length === 0 ? (
          <Empty label={labels.noData} />
        ) : (
          <div className="space-y-2">
            {history.map((row) => (
              <div
                key={text(row.id)}
                className="rounded-xl border border-ink/10 bg-white p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <StatusPill status={text(row.status)} labels={labels} />
                  <span className="text-xs text-ink/45">{formatDate(row.createdAt)}</span>
                </div>
                <p className="mt-1 text-ink/70">{text(row.reason)}</p>
              </div>
            ))}
          </div>
        )}
      </Section>
    </div>
  );
}

const SETTINGS_FIELDS = [
  ['warningCpuPercent', 'cpuWarning'],
  ['criticalCpuPercent', 'cpuCritical'],
  ['warningMemoryPercent', 'memoryWarning'],
  ['criticalMemoryPercent', 'memoryCritical'],
  ['warningDiskFreePercent', 'diskWarning'],
  ['criticalDiskFreePercent', 'diskCritical'],
  ['slowRequestMs', 'slowRequest'],
  ['refreshSeconds', 'refresh'],
  ['errorRetentionDays', 'errorRetention'],
  ['auditRetentionDays', 'auditRetention'],
  ['alertCooldownMinutes', 'alertCooldown'],
] as const;

function SettingsTab({ labels, csrfToken }: { labels: MonitoringDictionary; csrfToken: string }) {
  const { data, loading, error, reload } = useLoad(`${API}/configuration`);
  const [form, setForm] = useState<Record<string, string>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  useEffect(() => {
    const record = asRecord(data);
    const next: Record<string, string> = {};
    for (const [key] of SETTINGS_FIELDS) next[key] = String(numberValue(record[key]));
    setForm(next);
  }, [data]);
  async function save() {
    setActionError(null);
    setMessage(null);
    try {
      await post(
        '/configuration',
        Object.fromEntries(SETTINGS_FIELDS.map(([key]) => [key, Number(form[key])])),
        csrfToken,
      );
      setMessage(labels.settings.title);
      await reload();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : 'Request failed');
    }
  }
  return (
    <div className="space-y-5">
      {loading ? <p className="text-sm text-ink/50">{labels.loading}</p> : null}
      {error ? <ErrorBox message={error} /> : null}
      {actionError ? <ErrorBox message={actionError} /> : null}
      {message ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>
      ) : null}
      <Section
        title={labels.settings.title}
        actions={<Button onClick={() => void save()}>{labels.save}</Button>}
      >
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {SETTINGS_FIELDS.map(([key, labelKey]) => (
            <label key={key} className="text-xs text-ink/60">
              {labels.settings[labelKey]}
              <input
                value={form[key] ?? ''}
                onChange={(event) =>
                  setForm((current) => ({ ...current, [key]: event.target.value }))
                }
                inputMode="numeric"
                className="mt-1 block w-full rounded-lg border border-ink/15 bg-white px-2 py-1.5 text-sm"
              />
            </label>
          ))}
        </div>
      </Section>
    </div>
  );
}
