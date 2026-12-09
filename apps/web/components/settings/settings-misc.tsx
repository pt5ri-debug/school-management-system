'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  asRecord,
  asRecords,
  EmptyState,
  Field,
  PageMessage,
  Pill,
  PrimaryButton,
  Section,
  Select,
  SettingsLabels,
  settingsRequest,
  TextInput,
  text,
  useSettingsLoad,
} from './settings-common';

export function ModulesTab({ labels, locale }: { labels: SettingsLabels; locale: string }) {
  const { data, loading, error } = useSettingsLoad('/modules');
  const modules = asRecords(asRecord(data).modules);
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <Section title={labels.modules.title} description={labels.modules.subtitle}>
      <div className="grid gap-3 md:grid-cols-2">
        {modules.map((module) => (
          <div key={text(module.key)} className="rounded-2xl border border-ink/10 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{text(module.nameEn)}</p>
                <p className="mt-1 text-xs text-ink/50">{text(module.noteEn)}</p>
              </div>
              <Pill>{text(module.owner)}</Pill>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-sm">
              <Link className="text-brand" href={`/${locale}${text(module.settingsPath)}`}>
                {labels.modules.openSettings}
              </Link>
              <Link className="text-ink/50" href={`/${locale}${text(module.path)}`}>
                {labels.modules.openModule}
              </Link>
            </div>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink/45">{labels.modules.note}</p>
    </Section>
  );
}

export function SecurityTab({ labels }: { labels: SettingsLabels }) {
  const { data, loading, error } = useSettingsLoad('/security');
  const values = asRecord(asRecord(data).values);
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <Section title={labels.security.title} description={labels.security.subtitle}>
      <div className="flex flex-wrap gap-2">
        <Pill tone="warn">{labels.security.managedByEnvironment}</Pill>
        <Pill>{labels.security.readOnly}</Pill>
      </div>
      <div className="grid gap-2 md:grid-cols-2">
        {Object.entries(values).map(([key, value]) => (
          <div
            key={key}
            className="flex items-center justify-between gap-3 rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm"
          >
            <span className="text-ink/60">{key}</span>
            <span className="font-mono text-ink">{String(value)}</span>
          </div>
        ))}
      </div>
      <p className="text-xs text-ink/45">{labels.security.note}</p>
    </Section>
  );
}

export function BackupTab({ labels }: { labels: SettingsLabels }) {
  const { data, loading, error, reload } = useSettingsLoad('/backup');
  const backup = asRecord(data);
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <Section title={labels.backup.title} description={labels.backup.subtitle}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Info label={labels.backup.status} value={text(backup.status, labels.backup.unknown)} />
        <Info
          label={labels.backup.lastBackup}
          value={text(backup.lastBackupAt, labels.common.none)}
        />
        <Info label={labels.backup.backupCount} value={text(backup.backupCount)} />
        <Info label={labels.backup.retentionDays} value={text(backup.retentionDays)} />
      </div>
      <p className="text-sm text-ink/60">{text(backup.guidance)}</p>
      <p className="text-xs text-ink/45">{labels.backup.note}</p>
      <PrimaryButton onClick={reload}>{labels.backup.refresh}</PrimaryButton>
    </Section>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-4">
      <p className="text-xs uppercase tracking-wide text-ink/40">{label}</p>
      <p className="mt-1 break-words text-sm font-semibold text-ink">{value || '—'}</p>
    </div>
  );
}

export function HistoryTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/history?pageSize=50');
  const items = asRecords(asRecord(data).items);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  async function restore(id: string) {
    const reason = window.prompt(labels.history.restoreReason);
    if (!reason) return;
    setMessage('');
    setFailure('');
    try {
      await settingsRequest(`/history/${encodeURIComponent(id)}/restore`, {
        method: 'POST',
        csrfToken,
        body: { reason },
      });
      setMessage(labels.history.restored);
      reload();
    } catch (restoreError) {
      setFailure(restoreError instanceof Error ? restoreError.message : labels.errors.actionFailed);
    }
  }
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <Section title={labels.history.title} description={labels.history.subtitle}>
      <PageMessage error={failure} success={message} />
      {items.length === 0 ? (
        <EmptyState label={labels.history.noData} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-start text-xs uppercase text-ink/40">
                <th className="p-2">{labels.history.date}</th>
                <th className="p-2">{labels.history.scope}</th>
                <th className="p-2">{labels.history.key}</th>
                <th className="p-2">{labels.history.outcome}</th>
                <th className="p-2">{labels.history.actor}</th>
                <th className="p-2">{labels.common.actions}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const actor = asRecord(item.actor);
                return (
                  <tr key={text(item.id)} className="border-t border-ink/5 align-top">
                    <td className="p-2 text-xs text-ink/50">
                      {new Date(text(item.createdAt)).toLocaleString()}
                    </td>
                    <td className="p-2">{text(item.scope)}</td>
                    <td className="p-2 font-mono text-xs">{text(item.key)}</td>
                    <td className="p-2">{text(item.outcome)}</td>
                    <td className="p-2">{text(actor.nameEn)}</td>
                    <td className="p-2">
                      <button
                        type="button"
                        className="text-brand"
                        onClick={() => restore(text(item.id))}
                      >
                        {labels.history.restore}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Section>
  );
}

export function PreferencesTab({
  labels,
  csrfToken,
}: {
  labels: SettingsLabels;
  csrfToken: string;
}) {
  const { data, loading, error, reload } = useSettingsLoad('/preferences');
  const preferences = asRecord(data);
  const [form, setForm] = useState({
    preferredLocale: '',
    landingPage: '',
    dateFormat: '',
    timeFormat: '',
    tableDensity: 'comfortable',
    theme: 'light',
  });
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setForm({
      preferredLocale: text(preferences.preferredLocale),
      landingPage: text(preferences.landingPage),
      dateFormat: text(preferences.dateFormat),
      timeFormat: text(preferences.timeFormat),
      tableDensity: text(preferences.tableDensity, 'comfortable'),
      theme: text(preferences.theme, 'light'),
    });
  }, [data]);
  async function save() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/preferences', {
        method: 'POST',
        csrfToken,
        body: {
          preferredLocale: form.preferredLocale || null,
          landingPage: form.landingPage || null,
          dateFormat: form.dateFormat || null,
          timeFormat: form.timeFormat || null,
          tableDensity: form.tableDensity,
          theme: form.theme,
        },
      });
      setMessage(labels.preferences.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <Section title={labels.preferences.title} description={labels.preferences.subtitle}>
      <PageMessage error={failure} success={message} />
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={labels.preferences.preferredLocale}>
          <Select
            value={form.preferredLocale}
            onChange={(event) =>
              setForm((current) => ({ ...current, preferredLocale: event.target.value }))
            }
          >
            <option value="">{labels.common.none}</option>
            <option value="ar">{labels.localization.arabic}</option>
            <option value="en">{labels.localization.english}</option>
          </Select>
        </Field>
        <Field label={labels.preferences.landingPage}>
          <Select
            value={form.landingPage}
            onChange={(event) =>
              setForm((current) => ({ ...current, landingPage: event.target.value }))
            }
          >
            <option value="">{labels.common.none}</option>
            {Object.entries(labels.preferences.pages).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={labels.preferences.tableDensity}>
          <Select
            value={form.tableDensity}
            onChange={(event) =>
              setForm((current) => ({ ...current, tableDensity: event.target.value }))
            }
          >
            <option value="comfortable">{labels.preferences.comfortable}</option>
            <option value="compact">{labels.preferences.compact}</option>
          </Select>
        </Field>
        <Field label={labels.preferences.dateFormat}>
          <Select
            value={form.dateFormat}
            onChange={(event) =>
              setForm((current) => ({ ...current, dateFormat: event.target.value }))
            }
          >
            <option value="">{labels.common.none}</option>
            <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            <option value="DD MMM YYYY">DD MMM YYYY</option>
          </Select>
        </Field>
        <Field label={labels.preferences.timeFormat}>
          <Select
            value={form.timeFormat}
            onChange={(event) =>
              setForm((current) => ({ ...current, timeFormat: event.target.value }))
            }
          >
            <option value="">{labels.common.none}</option>
            <option value="24h">24h</option>
            <option value="12h">12h</option>
          </Select>
        </Field>
        <Field label={labels.preferences.theme}>
          <Select
            value={form.theme}
            onChange={(event) => setForm((current) => ({ ...current, theme: event.target.value }))}
          >
            <option value="light">{labels.preferences.light}</option>
            <option value="system">{labels.preferences.system}</option>
          </Select>
        </Field>
      </div>
      <PrimaryButton onClick={save} disabled={saving}>
        {saving ? labels.common.saving : labels.preferences.save}
      </PrimaryButton>
      <p className="text-xs text-ink/45">{labels.preferences.note}</p>
    </Section>
  );
}

export function ImportExportTab({
  labels,
  csrfToken,
}: {
  labels: SettingsLabels;
  csrfToken: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<unknown>(null);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);
  const previewData = asRecord(preview);
  const changes = asRecords(previewData.changes);
  const errors = Array.isArray(previewData.errors)
    ? previewData.errors.filter((item): item is string => typeof item === 'string')
    : [];
  async function readFile(): Promise<unknown> {
    if (!file) return null;
    const textValue = await file.text();
    if (textValue.length > 1_000_000) throw new Error(labels.importExport.fileTooLarge);
    return JSON.parse(textValue) as unknown;
  }
  async function doPreview() {
    setBusy(true);
    setMessage('');
    setFailure('');
    try {
      const payload = await readFile();
      setPreview(
        await settingsRequest('/import/preview', { method: 'POST', csrfToken, body: payload }),
      );
    } catch (previewError) {
      setFailure(previewError instanceof Error ? previewError.message : labels.errors.actionFailed);
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    setBusy(true);
    setMessage('');
    setFailure('');
    try {
      const payload = await readFile();
      await settingsRequest('/import/apply', { method: 'POST', csrfToken, body: payload });
      setMessage(labels.importExport.imported);
      setPreview(null);
    } catch (applyError) {
      setFailure(applyError instanceof Error ? applyError.message : labels.errors.actionFailed);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Section title={labels.importExport.title} description={labels.importExport.subtitle}>
      <PageMessage error={failure} success={message} />
      <div className="rounded-2xl border border-ink/10 bg-white p-4">
        <p className="text-sm text-ink/70">{labels.importExport.exportHelp}</p>
        <a
          className="mt-3 inline-block rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white"
          href="/api/v1/admin/settings/export"
        >
          {labels.importExport.export}
        </a>
      </div>
      <div className="rounded-2xl border border-ink/10 bg-white p-4">
        <Field label={labels.importExport.selectFile}>
          <TextInput
            type="file"
            accept="application/json,.json"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setPreview(null);
            }}
          />
        </Field>
        <div className="mt-3 flex flex-wrap gap-2">
          <PrimaryButton onClick={doPreview} disabled={busy || !file}>
            {labels.importExport.preview}
          </PrimaryButton>
          <PrimaryButton onClick={apply} disabled={busy || !previewData.valid}>
            {labels.importExport.apply}
          </PrimaryButton>
        </div>
      </div>
      {preview ? (
        <div className="space-y-3">
          <p
            className={`rounded-2xl p-3 text-sm ${previewData.valid ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`}
          >
            {previewData.valid ? labels.importExport.valid : labels.importExport.invalid}
          </p>
          {errors.length > 0 ? (
            <ul className="list-disc space-y-1 rounded-2xl bg-rose-50 p-4 text-sm text-rose-700">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          ) : null}
          {changes.length === 0 ? (
            <EmptyState label={labels.importExport.noChanges} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-start text-xs uppercase text-ink/40">
                    <th className="p-2">{labels.history.scope}</th>
                    <th className="p-2">{labels.history.key}</th>
                    <th className="p-2">{labels.history.before}</th>
                    <th className="p-2">{labels.history.after}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((change, index) => (
                    <tr key={`${text(change.key)}-${index}`} className="border-t border-ink/5">
                      <td className="p-2">{text(change.section)}</td>
                      <td className="p-2 font-mono text-xs">{text(change.key)}</td>
                      <td className="p-2 text-xs">{JSON.stringify(change.before)}</td>
                      <td className="p-2 text-xs">{JSON.stringify(change.after)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </Section>
  );
}
