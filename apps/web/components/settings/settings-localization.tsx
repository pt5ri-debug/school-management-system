'use client';

import { useEffect, useState } from 'react';
import {
  asRecord,
  asRecords,
  booleanValue,
  Checkbox,
  EmptyState,
  Field,
  PageMessage,
  Pill,
  PrimaryButton,
  Section,
  Select,
  SettingsLabels,
  settingsRequest,
  TextArea,
  TextInput,
  text,
  useSettingsLoad,
} from './settings-common';

type Form = Record<string, string>;

function orgItem(data: unknown): Record<string, unknown> {
  return asRecord(asRecord(data).organization ?? asRecord(data).item);
}

export function LocalizationTab({
  labels,
  csrfToken,
}: {
  labels: SettingsLabels;
  csrfToken: string;
}) {
  const { data, loading, error, reload } = useSettingsLoad('/localization');
  const item = orgItem(data);
  const [defaultLocale, setDefaultLocale] = useState('ar');
  const [documentLanguage, setDocumentLanguage] = useState('ar');
  const [supported, setSupported] = useState<string[]>(['ar', 'en']);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDefaultLocale(text(item.defaultLocale, 'ar'));
    setDocumentLanguage(text(item.documentLanguage, 'ar'));
    setSupported(
      Array.isArray(item.supportedLocales) ? item.supportedLocales.map(String) : ['ar', 'en'],
    );
  }, [data]);
  async function save() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/localization', {
        method: 'POST',
        csrfToken,
        body: { defaultLocale, supportedLocales: supported, documentLanguage },
      });
      setMessage(labels.localization.saved);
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
    <Section title={labels.localization.title} description={labels.localization.subtitle}>
      <PageMessage error={failure} success={message} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={labels.localization.defaultLocale}>
          <Select value={defaultLocale} onChange={(event) => setDefaultLocale(event.target.value)}>
            <option value="ar">{labels.localization.arabic}</option>
            <option value="en">{labels.localization.english}</option>
          </Select>
        </Field>
        <Field label={labels.localization.documentLanguage}>
          <Select
            value={documentLanguage}
            onChange={(event) => setDocumentLanguage(event.target.value)}
          >
            <option value="ar">{labels.localization.arabic}</option>
            <option value="en">{labels.localization.english}</option>
          </Select>
        </Field>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-ink/75">
          {labels.localization.supportedLocales}
        </p>
        <div className="flex flex-wrap gap-4">
          {['ar', 'en'].map((locale) => (
            <Checkbox
              key={locale}
              label={locale === 'ar' ? labels.localization.arabic : labels.localization.english}
              checked={supported.includes(locale)}
              onChange={(checked) =>
                setSupported((current) =>
                  checked
                    ? [...new Set([...current, locale])]
                    : current.filter((value) => value !== locale),
                )
              }
            />
          ))}
        </div>
      </div>
      <PrimaryButton onClick={save} disabled={saving || supported.length === 0}>
        {saving ? labels.common.saving : labels.localization.save}
      </PrimaryButton>
      <p className="text-xs text-ink/45">{labels.localization.note}</p>
    </Section>
  );
}

export function RegionalTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/regional');
  const item = orgItem(data);
  const [form, setForm] = useState<Form>({});
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setForm({
      timeZone: text(item.timeZone, 'UTC'),
      dateFormat: text(item.dateFormat, 'DD/MM/YYYY'),
      timeFormat: text(item.timeFormat, '24h'),
      calendar: text(item.calendar, 'GREGORIAN'),
      numberFormat: text(item.numberFormat, 'latn'),
      weekStartsOn: text(item.weekStartsOn, '0'),
    });
  }, [data]);
  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  async function save() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/regional', {
        method: 'POST',
        csrfToken,
        body: {
          timeZone: form.timeZone,
          dateFormat: form.dateFormat,
          timeFormat: form.timeFormat,
          calendar: form.calendar,
          numberFormat: form.numberFormat,
          weekStartsOn: Number(form.weekStartsOn),
        },
      });
      setMessage(labels.regional.saved);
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
    <Section title={labels.regional.title} description={labels.regional.subtitle}>
      <PageMessage error={failure} success={message} />
      <div className="grid gap-4 md:grid-cols-2">
        <Field label={labels.regional.timeZone}>
          <TextInput
            value={form.timeZone ?? 'UTC'}
            onChange={(event) => set('timeZone', event.target.value)}
          />
        </Field>
        <Field label={labels.regional.dateFormat}>
          <Select
            value={form.dateFormat ?? 'DD/MM/YYYY'}
            onChange={(event) => set('dateFormat', event.target.value)}
          >
            <option value="DD/MM/YYYY">DD/MM/YYYY</option>
            <option value="MM/DD/YYYY">MM/DD/YYYY</option>
            <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            <option value="DD MMM YYYY">DD MMM YYYY</option>
          </Select>
        </Field>
        <Field label={labels.regional.timeFormat}>
          <Select
            value={form.timeFormat ?? '24h'}
            onChange={(event) => set('timeFormat', event.target.value)}
          >
            <option value="24h">24h</option>
            <option value="12h">12h</option>
          </Select>
        </Field>
        <Field label={labels.regional.calendar}>
          <Select
            value={form.calendar ?? 'GREGORIAN'}
            onChange={(event) => set('calendar', event.target.value)}
          >
            <option value="GREGORIAN">{labels.regional.gregorian}</option>
            <option value="HIJRI">{labels.regional.hijri}</option>
          </Select>
        </Field>
        <Field label={labels.regional.numberFormat}>
          <Select
            value={form.numberFormat ?? 'latn'}
            onChange={(event) => set('numberFormat', event.target.value)}
          >
            <option value="latn">{labels.regional.western}</option>
            <option value="arab">{labels.regional.arabicIndic}</option>
          </Select>
        </Field>
        <Field label={labels.regional.weekStartsOn}>
          <Select
            value={form.weekStartsOn ?? '0'}
            onChange={(event) => set('weekStartsOn', event.target.value)}
          >
            <option value="0">Sunday</option>
            <option value="1">Monday</option>
            <option value="6">Saturday</option>
          </Select>
        </Field>
      </div>
      <PrimaryButton onClick={save} disabled={saving}>
        {saving ? labels.common.saving : labels.regional.save}
      </PrimaryButton>
    </Section>
  );
}

export function TranslationsTab({
  labels,
  csrfToken,
}: {
  labels: SettingsLabels;
  csrfToken: string;
}) {
  const entries = useSettingsLoad('/translations');
  const completeness = useSettingsLoad('/translations/completeness');
  const items = asRecords(asRecord(entries.data).items);
  const stats = asRecord(completeness.data);
  const builtIn = asRecord(stats.builtIn);
  const overrides = asRecords(stats.overrides);
  const [form, setForm] = useState({ namespace: 'business', key: '', locale: 'ar', value: '' });
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/translations', { method: 'POST', csrfToken, body: form });
      setMessage(labels.translations.saved);
      entries.reload();
      completeness.reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }
  async function remove(id: string) {
    if (!window.confirm(labels.common.confirm)) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest(`/translations/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        csrfToken,
      });
      setMessage(labels.translations.deleted);
      entries.reload();
      completeness.reload();
    } catch (removeError) {
      setFailure(removeError instanceof Error ? removeError.message : labels.errors.actionFailed);
    } finally {
      setSaving(false);
    }
  }
  if (entries.loading || completeness.loading) {
    return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  }
  if (entries.error || completeness.error)
    return <PageMessage error={entries.error || completeness.error} />;
  return (
    <div className="space-y-5">
      <PageMessage error={failure} success={message} />
      <Section title={labels.translations.completeness}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
            <p className="text-ink/50">{labels.translations.builtIn}</p>
            <p className="mt-1 font-semibold text-ink">
              {text(builtIn.enKeys)} / {text(builtIn.arKeys)}
            </p>
            <p className="mt-1 text-xs text-ink/45">
              {booleanValue(builtIn.complete) ? labels.common.yes : labels.common.no}
            </p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
            <p className="text-ink/50">{labels.translations.missingInAr}</p>
            <p className="mt-1 font-semibold text-ink">{asRecords(builtIn.missingInAr).length}</p>
          </div>
          <div className="rounded-2xl border border-ink/10 bg-white p-4 text-sm">
            <p className="text-ink/50">{labels.translations.missingInEn}</p>
            <p className="mt-1 font-semibold text-ink">{asRecords(builtIn.missingInEn).length}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {overrides.map((row) => (
            <Pill key={`${text(row.namespace)}-${text(row.locale)}`}>
              {text(row.namespace)} · {text(row.locale)} · {text(row.count)}
            </Pill>
          ))}
        </div>
      </Section>
      <Section title={labels.translations.title} description={labels.translations.subtitle}>
        <div className="grid gap-3 md:grid-cols-2">
          <Field label={labels.translations.namespace}>
            <Select
              value={form.namespace}
              onChange={(event) =>
                setForm((current) => ({ ...current, namespace: event.target.value }))
              }
            >
              {Object.entries(labels.translations.namespaces).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={labels.translations.key}>
            <TextInput
              value={form.key}
              onChange={(event) => setForm((current) => ({ ...current, key: event.target.value }))}
            />
          </Field>
          <Field label={labels.translations.locale}>
            <Select
              value={form.locale}
              onChange={(event) =>
                setForm((current) => ({ ...current, locale: event.target.value }))
              }
            >
              <option value="ar">{labels.localization.arabic}</option>
              <option value="en">{labels.localization.english}</option>
            </Select>
          </Field>
          <Field label={labels.translations.value}>
            <TextArea
              value={form.value}
              onChange={(event) =>
                setForm((current) => ({ ...current, value: event.target.value }))
              }
            />
          </Field>
        </div>
        <PrimaryButton onClick={save} disabled={saving || !form.key || !form.value}>
          {labels.translations.add}
        </PrimaryButton>
        {items.length === 0 ? (
          <EmptyState label={labels.translations.noOverrides} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs uppercase text-ink/40">
                  <th className="p-2">{labels.translations.namespace}</th>
                  <th className="p-2">{labels.translations.key}</th>
                  <th className="p-2">{labels.translations.locale}</th>
                  <th className="p-2">{labels.translations.value}</th>
                  <th className="p-2">{labels.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((entry) => (
                  <tr key={text(entry.id)} className="border-t border-ink/5">
                    <td className="p-2">{text(entry.namespace)}</td>
                    <td className="p-2">{text(entry.key)}</td>
                    <td className="p-2">{text(entry.locale)}</td>
                    <td className="p-2">{text(entry.value)}</td>
                    <td className="p-2">
                      <button
                        type="button"
                        className="text-rose-600"
                        onClick={() => remove(text(entry.id))}
                      >
                        {labels.common.delete}
                      </button>
                    </td>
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
