'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import type { Dictionary, Locale } from '@sms/i18n';

type Labels = Dictionary['admin']['communications'];
type Notification = {
  id: string;
  titleEn: string;
  titleAr: string;
  bodyEn: string;
  bodyAr: string;
  category: string;
  priority: string;
  status: string;
  sourceModule: string | null;
  actionUrl: string | null;
  readAt: string | null;
  createdAt: string;
};

const categories = [
  'ALL',
  'ANNOUNCEMENT',
  'ATTENDANCE',
  'EXAMINATION',
  'STUDENT_AFFAIRS',
  'FINANCE',
  'LIBRARY',
  'TRANSPORTATION',
  'HR',
  'PAYROLL',
  'PROCUREMENT',
  'MAINTENANCE',
  'EVENT',
  'SAFETY',
  'SECURITY',
  'SYSTEM',
  'GENERAL',
];
const statuses = ['UNREAD', 'READ', 'ARCHIVED', 'ALL'];

export function NotificationCenter({
  locale,
  labels,
  csrfToken,
}: {
  locale: Locale;
  labels: Labels;
  csrfToken: string;
}) {
  const [items, setItems] = useState<Notification[]>([]);
  const [category, setCategory] = useState('ALL');
  const [status, setStatus] = useState('UNREAD');
  const [search, setSearch] = useState('');
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [preferences, setPreferences] = useState<Array<{ category: string; enabled: boolean }>>([]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ status, pageSize: '50' });
    if (category !== 'ALL') params.set('category', category);
    if (search) params.set('search', search);
    try {
      const response = await fetch(`/api/v1/notifications?${params.toString()}`);
      const payload = (await response.json().catch(() => ({}))) as {
        items?: Notification[];
        unread?: number;
        message?: string;
      };
      if (!response.ok) throw new Error(payload.message ?? labels.common.error);
      setItems(payload.items ?? []);
      setUnread(payload.unread ?? 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.common.error);
    } finally {
      setLoading(false);
    }
  }, [category, labels.common.error, search, status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    fetch('/api/v1/notifications/preferences')
      .then((response) => response.json())
      .then((payload: { preferences?: Array<{ category: string; enabled: boolean }> }) => {
        setPreferences(payload.preferences ?? []);
      })
      .catch(() => undefined);
  }, []);

  async function action(path: string, body?: unknown) {
    setError('');
    setSuccess('');
    try {
      const response = await fetch(`/api/v1/notifications/${path}`, {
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
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.common.error);
    }
  }

  async function savePreferences() {
    setError('');
    setSuccess('');
    try {
      const response = await fetch('/api/v1/notifications/preferences', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-csrf-token': csrfToken,
        },
        body: JSON.stringify({ preferences }),
      });
      const payload = (await response.json().catch(() => ({}))) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? labels.common.error);
      setSuccess(labels.notifications.savedPreferences);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.common.error);
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <header className="rounded-3xl border border-ink/10 bg-card p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-ink">{labels.notifications.title}</h1>
            <p className="mt-1 max-w-3xl text-sm text-ink/60">{labels.notifications.subtitle}</p>
          </div>
          <div className="rounded-2xl bg-brand/10 px-4 py-2 text-sm font-semibold text-brand">
            {labels.notifications.unreadCount}: {unread}
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-2">
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            {categories.map((value) => (
              <option key={value} value={value}>
                {value === 'ALL'
                  ? labels.common.allCategories
                  : (labels.categories[value as keyof typeof labels.categories] ?? value)}
              </option>
            ))}
          </select>
          <select
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="rounded-xl border border-ink/15 bg-white px-3 py-2 text-sm"
          >
            {statuses.map((value) => (
              <option key={value} value={value}>
                {value === 'ALL'
                  ? labels.common.allStatuses
                  : (labels.statuses[value as keyof typeof labels.statuses] ?? value)}
              </option>
            ))}
          </select>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={labels.common.search}
            className="min-w-48 rounded-xl border border-ink/15 px-3 py-2 text-sm"
          />
          <button
            type="button"
            onClick={() => void load()}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          >
            {labels.common.refresh}
          </button>
          <button
            type="button"
            onClick={() => action('read-all')}
            className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/70"
          >
            {labels.common.markAllRead}
          </button>
          <button
            type="button"
            onClick={() => action('archive-all-read')}
            className="rounded-xl border border-ink/15 px-4 py-2 text-sm font-semibold text-ink/70"
          >
            {labels.common.archiveRead}
          </button>
        </div>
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

      <section className="space-y-3">
        {items.map((notification) => (
          <article
            key={notification.id}
            className={`rounded-2xl border p-5 ${
              notification.status === 'UNREAD'
                ? 'border-brand/25 bg-brand/5'
                : 'border-ink/10 bg-card'
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-semibold text-ink">
                    {locale === 'ar' ? notification.titleAr : notification.titleEn}
                  </h2>
                  <span className="rounded-full bg-ink/5 px-2 py-0.5 text-[11px] text-ink/55">
                    {labels.categories[notification.category as keyof typeof labels.categories] ??
                      notification.category}
                  </span>
                  <span className="text-[11px] text-ink/40">{notification.priority}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm text-ink/70">
                  {locale === 'ar' ? notification.bodyAr : notification.bodyEn}
                </p>
                <p className="mt-2 text-xs text-ink/40">
                  {new Date(notification.createdAt).toLocaleString(locale)}
                  {notification.sourceModule ? ` · ${notification.sourceModule}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap gap-1.5">
                {notification.actionUrl ? (
                  <Link
                    href={`/${locale}${notification.actionUrl}`}
                    className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold text-ink/65"
                  >
                    {labels.notifications.openRecord}
                  </Link>
                ) : null}
                {notification.status === 'UNREAD' ? (
                  <button
                    type="button"
                    onClick={() => action(`${notification.id}/read`)}
                    className="rounded-full bg-brand px-2.5 py-1 text-xs font-semibold text-white"
                  >
                    {labels.notifications.markRead}
                  </button>
                ) : null}
                {notification.status !== 'ARCHIVED' ? (
                  <button
                    type="button"
                    onClick={() => action(`${notification.id}/archive`)}
                    className="rounded-full border border-ink/15 px-2.5 py-1 text-xs font-semibold text-ink/65"
                  >
                    {labels.notifications.archive}
                  </button>
                ) : null}
              </div>
            </div>
          </article>
        ))}
        {items.length === 0 && !loading ? (
          <p className="rounded-2xl border border-ink/10 bg-card p-6 text-sm text-ink/50">
            {labels.notifications.empty}
          </p>
        ) : null}
        {loading ? <p className="text-sm text-ink/45">{labels.common.loading}</p> : null}
      </section>

      <section className="rounded-3xl border border-ink/10 bg-card p-6">
        <h2 className="text-lg font-semibold text-ink">{labels.notifications.preferences}</h2>
        <p className="mt-1 text-sm text-ink/55">{labels.notifications.preferencesHelp}</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {preferences.map((preference) => (
            <label key={preference.category} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={preference.enabled}
                onChange={(event) =>
                  setPreferences((current) =>
                    current.map((item) =>
                      item.category === preference.category
                        ? { ...item, enabled: event.target.checked }
                        : item,
                    ),
                  )
                }
              />
              {labels.categories[preference.category as keyof typeof labels.categories] ??
                preference.category}
            </label>
          ))}
        </div>
        <button
          type="button"
          onClick={savePreferences}
          className="mt-4 rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          {labels.common.save}
        </button>
      </section>
    </div>
  );
}
