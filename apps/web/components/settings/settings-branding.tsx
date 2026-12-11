'use client';

import { useEffect, useRef, useState } from 'react';
import { BrandingLogo } from '@/components/branding-logo';
import {
  asRecord,
  Field,
  PageMessage,
  PrimaryButton,
  SecondaryButton,
  Section,
  Select,
  SettingsLabels,
  settingsRequest,
  TextInput,
  text,
  useSettingsLoad,
} from './settings-common';

type Form = Record<string, string>;

function itemFrom(data: unknown): Record<string, unknown> {
  return asRecord(asRecord(data).item);
}

export function BrandingTab({
  labels,
  csrfToken,
  locale,
}: {
  labels: SettingsLabels;
  csrfToken: string;
  locale: string;
}) {
  const { data, loading, error, reload } = useSettingsLoad('/branding');
  const item = itemFrom(data);
  const [form, setForm] = useState<Form>({});
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const current = itemFrom(data);
    setForm({
      nameEn: text(current.nameEn),
      nameAr: text(current.nameAr),
      shortNameEn: text(current.shortNameEn),
      shortNameAr: text(current.shortNameAr),
      sloganEn: text(current.sloganEn),
      sloganAr: text(current.sloganAr),
      theme: text(current.theme, 'light'),
      loginMessageEn: text(current.loginMessageEn),
      loginMessageAr: text(current.loginMessageAr),
    });
  }, [data]);

  useEffect(
    () => () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    },
    [previewUrl],
  );

  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const currentLogo = text(asRecord(item.logo).url) || null;
  const currentName = text(item.nameAr) || text(item.nameEn) || labels.branding.logoFallback;
  const canSave = Boolean(form.nameEn?.trim() && form.nameAr?.trim());

  async function saveBranding() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/branding', {
        method: 'POST',
        csrfToken,
        body: {
          nameEn: form.nameEn,
          nameAr: form.nameAr,
          shortNameEn: form.shortNameEn || null,
          shortNameAr: form.shortNameAr || null,
          sloganEn: form.sloganEn || null,
          sloganAr: form.sloganAr || null,
          theme: form.theme,
          loginMessageEn: form.loginMessageEn || null,
          loginMessageAr: form.loginMessageAr || null,
        },
      });
      setMessage(labels.branding.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  function chooseLogo(file: File | null) {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(file ? URL.createObjectURL(file) : null);
  }

  async function uploadLogo() {
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setFailure(labels.branding.logoRequired);
      return;
    }
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('scope', 'organization');
      await settingsRequest('/branding/logo', { method: 'POST', csrfToken, form: formData });
      if (fileRef.current) fileRef.current.value = '';
      chooseLogo(null);
      setMessage(labels.branding.logoSaved);
      reload();
    } catch (uploadError) {
      setFailure(uploadError instanceof Error ? uploadError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function removeLogo() {
    if (!window.confirm(labels.branding.removeConfirm)) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/branding/logo/remove', {
        method: 'POST',
        csrfToken,
        body: { scope: 'organization' },
      });
      chooseLogo(null);
      setMessage(labels.branding.logoRemoved);
      reload();
    } catch (removeError) {
      setFailure(removeError instanceof Error ? removeError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;

  return (
    <div className="space-y-5">
      <PageMessage error={failure} success={message} />

      <Section title={labels.branding.title} description={labels.branding.subtitle}>
        <div className="flex flex-wrap items-center gap-5 rounded-2xl border border-ink/10 bg-sand/40 p-5">
          <BrandingLogo
            name={currentName}
            logoUrl={previewUrl ?? currentLogo}
            className="h-24 w-24 bg-white"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-ink">{labels.branding.currentLogo}</p>
            <p className="mt-1 text-xs leading-5 text-ink/50">{labels.branding.logoHelp}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => chooseLogo(event.target.files?.[0] ?? null)}
                className="max-w-full text-sm"
                aria-label={labels.branding.chooseLogo}
              />
              <PrimaryButton onClick={uploadLogo} disabled={saving || !previewUrl}>
                {labels.branding.uploadLogo}
              </PrimaryButton>
              {currentLogo ? (
                <SecondaryButton onClick={removeLogo} disabled={saving}>
                  {labels.branding.removeLogo}
                </SecondaryButton>
              ) : null}
            </div>
            {previewUrl ? (
              <p className="mt-2 text-xs font-medium text-brand">{labels.branding.previewHint}</p>
            ) : null}
          </div>
        </div>
      </Section>

      <Section title={labels.branding.namesTitle} description={labels.branding.namesSubtitle}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={labels.branding.nameEn}>
            <TextInput
              value={form.nameEn ?? ''}
              onChange={(event) => set('nameEn', event.target.value)}
              required
            />
          </Field>
          <Field label={labels.branding.nameAr}>
            <TextInput
              dir="rtl"
              value={form.nameAr ?? ''}
              onChange={(event) => set('nameAr', event.target.value)}
              required
            />
          </Field>
          <Field label={labels.branding.shortNameEn}>
            <TextInput
              value={form.shortNameEn ?? ''}
              onChange={(event) => set('shortNameEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branding.shortNameAr}>
            <TextInput
              dir="rtl"
              value={form.shortNameAr ?? ''}
              onChange={(event) => set('shortNameAr', event.target.value)}
            />
          </Field>
          <Field label={labels.branding.sloganEn}>
            <TextInput
              value={form.sloganEn ?? ''}
              onChange={(event) => set('sloganEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branding.sloganAr}>
            <TextInput
              dir="rtl"
              value={form.sloganAr ?? ''}
              onChange={(event) => set('sloganAr', event.target.value)}
            />
          </Field>
        </div>
        <p className="text-xs text-ink/45">{labels.branding.languageHint}</p>
      </Section>

      <Section title={labels.branding.themeTitle} description={labels.branding.themeSubtitle}>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={labels.branding.theme}>
            <Select
              value={form.theme ?? 'light'}
              onChange={(event) => set('theme', event.target.value)}
            >
              <option value="light">{labels.preferences.light}</option>
              <option value="system">{labels.preferences.system}</option>
            </Select>
          </Field>
          <Field label={labels.branding.loginMessageEn}>
            <TextInput
              value={form.loginMessageEn ?? ''}
              onChange={(event) => set('loginMessageEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branding.loginMessageAr}>
            <TextInput
              dir="rtl"
              value={form.loginMessageAr ?? ''}
              onChange={(event) => set('loginMessageAr', event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton onClick={saveBranding} disabled={saving || !canSave}>
            {saving ? labels.common.saving : labels.common.save}
          </PrimaryButton>
          <span className="text-xs text-ink/45">{labels.branding.saveHint}</span>
        </div>
      </Section>

      <p className="text-xs text-ink/45">
        {locale === 'ar' ? labels.branding.localeNoteAr : labels.branding.localeNoteEn}
      </p>
    </div>
  );
}
