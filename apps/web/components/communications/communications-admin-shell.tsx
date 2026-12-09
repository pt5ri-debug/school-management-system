'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { Labels, Options, Branch } from './communications-ui';
import { dateValue } from './communications-ui';
import { CommunicationsAnnouncements } from './communications-announcements';
import { CommunicationsTemplates } from './communications-templates';
import { CommunicationsEvents } from './communications-events';
import { CommunicationsRequests } from './communications-requests';
import { CommunicationsReports } from './communications-reports';
import { CommunicationsSettings, CommunicationsAudit } from './communications-settings';

type Tab =
  | 'overview'
  | 'announcements'
  | 'templates'
  | 'events'
  | 'requests'
  | 'reports'
  | 'settings'
  | 'audit';

const tabs: Tab[] = [
  'overview',
  'announcements',
  'templates',
  'events',
  'requests',
  'reports',
  'settings',
  'audit',
];

interface Props {
  locale: 'ar' | 'en';
  labels: Labels;
  csrfToken: string;
  branches: Branch[];
  initialBranchId: string;
  currentUserId: string;
  initialTab: string;
  permissions: Record<string, boolean>;
}

export function CommunicationsAdminShell({
  locale,
  labels,
  csrfToken,
  branches,
  initialBranchId,
  currentUserId,
  initialTab,
  permissions,
}: Props) {
  const allowedTabs = tabs.filter((item) => {
    if (item === 'overview') return Boolean(permissions.dashboardView);
    if (item === 'announcements') return Boolean(permissions.announcementView);
    if (item === 'templates') return Boolean(permissions.templateManage);
    if (item === 'events') return Boolean(permissions.eventManage);
    if (item === 'requests') return Boolean(permissions.requestView);
    if (item === 'reports') return Boolean(permissions.reportView);
    if (item === 'settings') return Boolean(permissions.settingsManage);
    if (item === 'audit') return Boolean(permissions.auditView);
    return false;
  });
  const tab = (
    allowedTabs.includes(initialTab as Tab) ? initialTab : (allowedTabs[0] ?? 'overview')
  ) as Tab;
  const [branchId, setBranchId] = useState(initialBranchId);
  const [options, setOptions] = useState<Options>({
    branches,
    stages: [],
    grades: [],
    sections: [],
    departments: [],
    users: [],
  });
  const [data, setData] = useState<unknown>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [busy, setBusy] = useState(false);

  const statusLabels = labels.statuses as Record<string, string>;
  const categoryLabels = labels.categories as Record<string, string>;
  const priorityLabels = labels.priorities as Record<string, string>;

  useEffect(() => {
    if (!branchId) return;
    let cancelled = false;
    fetch(`/api/v1/admin/communications/options?branchId=${encodeURIComponent(branchId)}`)
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as { message?: string };
          throw new Error(payload.message ?? labels.common.error);
        }
        return response.json() as Promise<Options>;
      })
      .then((value) => {
        if (!cancelled) setOptions(value);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : labels.common.error);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId, labels.common.error]);

  useEffect(() => {
    if (!branchId) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    const requested =
      tab === 'overview'
        ? `/api/v1/admin/communications/overview?branchId=${encodeURIComponent(branchId)}`
        : tab === 'settings'
          ? `/api/v1/admin/communications/settings?branchId=${encodeURIComponent(branchId)}`
          : tab === 'audit'
            ? '/api/v1/admin/communications/audit'
            : tab === 'requests'
              ? `/api/v1/admin/communications/requests?branchId=${encodeURIComponent(branchId)}`
              : tab === 'events'
                ? `/api/v1/admin/communications/events?branchId=${encodeURIComponent(branchId)}`
                : tab === 'templates'
                  ? '/api/v1/admin/communications/templates'
                  : tab === 'announcements'
                    ? `/api/v1/admin/communications/announcements?branchId=${encodeURIComponent(branchId)}`
                    : '';
    if (!requested) {
      setLoading(false);
      setData(null);
      return;
    }
    fetch(requested)
      .then(async (response) => {
        if (!response.ok) {
          const payload = (await response.json().catch(() => ({}))) as { message?: string };
          throw new Error(payload.message ?? labels.common.error);
        }
        return response.json();
      })
      .then((value) => {
        if (!cancelled) setData(value);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : labels.common.error);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [branchId, tab, refreshKey, labels.common.error]);

  async function post(path: string, body?: unknown) {
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`/api/v1/admin/communications/${path}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify(body ?? {}),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? labels.common.error);
      setSuccess(labels.common.saved);
      setRefreshKey((value) => value + 1);
      return payload;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.common.error);
      return null;
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <header className="rounded-3xl border border-ink/10 bg-card p-6">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {labels.nav.overview}
        </p>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold text-ink">{labels.title}</h2>
            <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.subtitle}</p>
          </div>
          <label className="text-sm text-ink/70">
            <span className="mb-1 block text-xs uppercase tracking-wide text-ink/45">
              {labels.common.branch}
            </span>
            <select
              value={branchId}
              onChange={(event) => setBranchId(event.target.value)}
              className="min-w-56 rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
            >
              {branches.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {locale === 'ar' ? branch.nameAr : branch.nameEn}
                </option>
              ))}
            </select>
          </label>
        </div>
        <nav className="mt-5 flex flex-wrap gap-2" aria-label={labels.nav.overview}>
          {allowedTabs.map((item) => (
            <Link
              key={item}
              href={`/${locale}/admin/communications${item === 'overview' ? '' : `/${item}`}`}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                item === tab ? 'bg-brand text-white' : 'bg-ink/5 text-ink/65 hover:bg-ink/10'
              }`}
            >
              {labels.tabs[item]}
            </Link>
          ))}
        </nav>
      </header>

      {error ? (
        <p className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-700">
          {success}
        </p>
      ) : null}

      {branchId && tab === 'overview' ? (
        <Overview
          data={data as Record<string, unknown> | null}
          labels={labels}
          locale={locale}
          busy={busy}
          onDispatch={() => post('dispatch-due')}
          onReminders={() => post('events/dispatch-reminders')}
          canPublish={Boolean(permissions.announcementPublish)}
          canManageEvents={Boolean(permissions.eventManage)}
        />
      ) : null}

      {branchId && tab === 'announcements' ? (
        <CommunicationsAnnouncements
          data={data as { items?: Array<Record<string, unknown>> } | null}
          options={options}
          labels={labels}
          locale={locale}
          branchId={branchId}
          busy={busy}
          statusLabels={statusLabels}
          categoryLabels={categoryLabels}
          priorityLabels={priorityLabels}
          onCreate={(body) => post('announcements', body)}
          onAction={(id, body) => post(`announcements/${id}/action`, body)}
          canCreate={Boolean(permissions.announcementCreate)}
        />
      ) : null}

      {tab === 'templates' ? (
        <CommunicationsTemplates
          data={data as { templates?: Array<Record<string, unknown>> } | null}
          labels={labels}
          locale={locale}
          busy={busy}
          categoryLabels={categoryLabels}
          onCreate={(body) => post('templates', body)}
          onPreview={(body) => post('templates/render', body)}
        />
      ) : null}

      {branchId && tab === 'events' ? (
        <CommunicationsEvents
          data={data as { items?: Array<Record<string, unknown>> } | null}
          options={options}
          labels={labels}
          locale={locale}
          branchId={branchId}
          busy={busy}
          statusLabels={statusLabels}
          categoryLabels={categoryLabels}
          onCreate={(body) => post('events', body)}
          onAction={(id, body) => post(`events/${id}/action`, body)}
          canCreate={Boolean(permissions.eventManage)}
        />
      ) : null}

      {branchId && tab === 'requests' ? (
        <CommunicationsRequests
          data={data as { items?: Array<Record<string, unknown>> } | null}
          options={options}
          labels={labels}
          locale={locale}
          branchId={branchId}
          currentUserId={currentUserId}
          busy={busy}
          statusLabels={statusLabels}
          priorityLabels={priorityLabels}
          categoryLabels={categoryLabels}
          onCreate={(body) => post('requests', body)}
          onAction={(id, body) => post(`requests/${id}/action`, body)}
        />
      ) : null}

      {tab === 'reports' ? (
        <CommunicationsReports labels={labels} branchId={branchId} busy={busy} />
      ) : null}

      {branchId && tab === 'settings' ? (
        <CommunicationsSettings
          data={data as Record<string, unknown> | null}
          labels={labels}
          busy={busy}
          canManage={Boolean(permissions.settingsManage)}
          categoryLabels={categoryLabels}
          onSave={(body) => post('settings', { ...(body as Record<string, unknown>), branchId })}
        />
      ) : null}

      {tab === 'audit' ? (
        <CommunicationsAudit
          data={data as { events?: Array<Record<string, unknown>> } | null}
          labels={labels}
          locale={locale}
        />
      ) : null}

      {loading ? <p className="p-2 text-sm text-ink/45">{labels.common.loading}</p> : null}
    </div>
  );
}

function Overview({
  data,
  labels,
  locale,
  busy,
  onDispatch,
  onReminders,
  canPublish,
  canManageEvents,
}: {
  data: Record<string, unknown> | null;
  labels: Labels;
  locale: 'ar' | 'en';
  busy: boolean;
  onDispatch: () => void;
  onReminders: () => void;
  canPublish: boolean;
  canManageEvents: boolean;
}) {
  const announcements = (data?.announcements ?? {}) as Record<string, number>;
  const requests = (data?.requests ?? {}) as Record<string, number>;
  const upcoming = (data?.upcomingEvents ?? []) as Array<Record<string, unknown>>;
  const cards = [
    [labels.dashboard.draft, announcements.draft ?? 0],
    [labels.dashboard.scheduled, announcements.scheduled ?? 0],
    [labels.dashboard.published, announcements.published ?? 0],
    [labels.dashboard.expired, announcements.expired ?? 0],
    [labels.dashboard.unread, Number(data?.unreadNotifications ?? 0)],
    [labels.dashboard.pendingRequests, Number(data?.pendingRequests ?? 0)],
  ] as const;
  return (
    <section className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([cardLabel, value]) => (
          <div key={cardLabel} className="rounded-2xl border border-ink/10 bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-ink/45">{cardLabel}</p>
            <p className="mt-2 text-3xl font-semibold text-ink">{value}</p>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {canPublish ? (
          <button
            type="button"
            disabled={busy}
            onClick={onDispatch}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
          >
            {labels.dashboard.dispatchDue}
          </button>
        ) : null}
        {canManageEvents ? (
          <button
            type="button"
            disabled={busy}
            onClick={onReminders}
            className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/75 disabled:opacity-50"
          >
            {labels.dashboard.dispatchReminders}
          </button>
        ) : null}
      </div>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="font-semibold text-ink">{labels.dashboard.notificationCategories}</h3>
          <div className="mt-3 space-y-2">
            {Object.entries(requests).length === 0 ? (
              <p className="text-sm text-ink/50">{labels.common.noRecords}</p>
            ) : (
              Object.entries(requests).map(([status, count]) => (
                <div key={status} className="flex justify-between text-sm">
                  <span>{labels.statuses[status as keyof typeof labels.statuses] ?? status}</span>
                  <span className="font-semibold">{count}</span>
                </div>
              ))
            )}
          </div>
        </div>
        <div className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="font-semibold text-ink">{labels.dashboard.upcomingEvents}</h3>
          <div className="mt-3 space-y-2">
            {upcoming.length === 0 ? (
              <p className="text-sm text-ink/50">{labels.common.noRecords}</p>
            ) : (
              upcoming.map((event) => {
                const calendar = event.calendarEvent as Record<string, unknown> | undefined;
                return (
                  <div key={String(event.id)} className="text-sm">
                    <p className="font-medium text-ink">
                      {locale === 'ar'
                        ? String(calendar?.titleAr ?? '')
                        : String(calendar?.titleEn ?? '')}
                    </p>
                    <p className="text-xs text-ink/45">
                      {dateValue(String(calendar?.startsOn ?? ''))}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
