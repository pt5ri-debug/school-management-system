'use client';

import { useEffect, useRef, useState } from 'react';
import {
  asRecord,
  Checkbox,
  Field,
  PageMessage,
  PrimaryButton,
  SecondaryButton,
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

function itemFrom(data: unknown): Record<string, unknown> {
  return asRecord(asRecord(data).item);
}

export function OrganizationTab({
  labels,
  csrfToken,
}: {
  labels: SettingsLabels;
  csrfToken: string;
}) {
  const { data, loading, error, reload } = useSettingsLoad('/organization');
  const item = itemFrom(data);
  const [form, setForm] = useState<Form>({});
  const [branding, setBranding] = useState<Form>({});
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setForm({
      nameEn: text(item.nameEn),
      nameAr: text(item.nameAr),
      legalNameEn: text(item.legalNameEn),
      legalNameAr: text(item.legalNameAr),
      registrationNumber: text(item.registrationNumber),
      phone: text(item.phone),
      email: text(item.email),
      website: text(item.website),
      addressEn: text(item.addressEn),
      addressAr: text(item.addressAr),
    });
    setBranding({
      theme: text(item.theme, 'light'),
      loginMessageEn: text(item.loginMessageEn),
      loginMessageAr: text(item.loginMessageAr),
    });
  }, [data]);

  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function saveProfile() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/organization', {
        method: 'POST',
        csrfToken,
        body: {
          nameEn: form.nameEn,
          nameAr: form.nameAr,
          legalNameEn: form.legalNameEn || null,
          legalNameAr: form.legalNameAr || null,
          registrationNumber: form.registrationNumber || null,
          phone: form.phone || null,
          email: form.email || null,
          website: form.website || null,
          addressEn: form.addressEn || null,
          addressAr: form.addressAr || null,
        },
      });
      setMessage(labels.organization.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function saveBranding() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/branding', {
        method: 'POST',
        csrfToken,
        body: {
          theme: branding.theme,
          loginMessageEn: branding.loginMessageEn || null,
          loginMessageAr: branding.loginMessageAr || null,
        },
      });
      setMessage(labels.common.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo() {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('scope', 'organization');
      await settingsRequest('/branding/logo', { method: 'POST', csrfToken, form: formData });
      setMessage(labels.common.saved);
      reload();
    } catch (uploadError) {
      setFailure(uploadError instanceof Error ? uploadError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function removeLogo() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/branding/logo/remove', {
        method: 'POST',
        csrfToken,
        body: { scope: 'organization' },
      });
      setMessage(labels.common.saved);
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
      <Section title={labels.organization.title} description={labels.organization.subtitle}>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={labels.organization.nameEn}>
            <TextInput
              value={form.nameEn ?? ''}
              onChange={(event) => set('nameEn', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.nameAr}>
            <TextInput
              dir="rtl"
              value={form.nameAr ?? ''}
              onChange={(event) => set('nameAr', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.legalNameEn}>
            <TextInput
              value={form.legalNameEn ?? ''}
              onChange={(event) => set('legalNameEn', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.legalNameAr}>
            <TextInput
              dir="rtl"
              value={form.legalNameAr ?? ''}
              onChange={(event) => set('legalNameAr', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.registrationNumber}>
            <TextInput
              value={form.registrationNumber ?? ''}
              onChange={(event) => set('registrationNumber', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.phone}>
            <TextInput
              value={form.phone ?? ''}
              onChange={(event) => set('phone', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.email}>
            <TextInput
              type="email"
              value={form.email ?? ''}
              onChange={(event) => set('email', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.website}>
            <TextInput
              value={form.website ?? ''}
              onChange={(event) => set('website', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.addressEn}>
            <TextArea
              value={form.addressEn ?? ''}
              onChange={(event) => set('addressEn', event.target.value)}
            />
          </Field>
          <Field label={labels.organization.addressAr}>
            <TextArea
              dir="rtl"
              value={form.addressAr ?? ''}
              onChange={(event) => set('addressAr', event.target.value)}
            />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <PrimaryButton onClick={saveProfile} disabled={saving}>
            {saving ? labels.common.saving : labels.common.save}
          </PrimaryButton>
          <span className="text-xs text-ink/45">
            {labels.organization.slug}: {text(item.slug)}
          </span>
        </div>
      </Section>

      <Section title={labels.organization.logo} description={labels.organization.logoHelp}>
        <div className="flex flex-wrap items-center gap-3">
          {item.logo ? (
            <img
              src={text(asRecord(item.logo).url)}
              alt={labels.organization.logo}
              className="h-20 w-20 rounded-2xl border border-ink/10 bg-white object-contain p-2"
            />
          ) : null}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="text-sm"
          />
          <PrimaryButton onClick={uploadLogo} disabled={saving}>
            {labels.organization.uploadLogo}
          </PrimaryButton>
          {item.logo ? (
            <SecondaryButton onClick={removeLogo} disabled={saving}>
              {labels.organization.removeLogo}
            </SecondaryButton>
          ) : null}
        </div>
      </Section>

      <Section title={labels.tabs.organization} description={labels.tabs.organization}>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={labels.preferences.theme}>
            <Select
              value={branding.theme ?? 'light'}
              onChange={(event) =>
                setBranding((current) => ({ ...current, theme: event.target.value }))
              }
            >
              <option value="light">{labels.preferences.light}</option>
              <option value="system">{labels.preferences.system}</option>
            </Select>
          </Field>
          <Field label={labels.organization.nameEn}>
            <TextInput
              value={branding.loginMessageEn ?? ''}
              onChange={(event) =>
                setBranding((current) => ({ ...current, loginMessageEn: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.organization.nameAr}>
            <TextInput
              dir="rtl"
              value={branding.loginMessageAr ?? ''}
              onChange={(event) =>
                setBranding((current) => ({ ...current, loginMessageAr: event.target.value }))
              }
            />
          </Field>
        </div>
        <PrimaryButton onClick={saveBranding} disabled={saving}>
          {labels.common.save}
        </PrimaryButton>
      </Section>
    </div>
  );
}

export function PrintingTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/printing');
  const item = itemFrom(data);
  const [form, setForm] = useState<Form>({});
  const [showPageNumbers, setShowPageNumbers] = useState(true);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setForm({
      printPaperSize: text(item.printPaperSize, 'A4'),
      printOrientation: text(item.printOrientation, 'portrait'),
      printMarginMm: text(item.printMarginMm, '15'),
      printHeaderEn: text(item.printHeaderEn),
      printHeaderAr: text(item.printHeaderAr),
      printFooterEn: text(item.printFooterEn),
      printFooterAr: text(item.printFooterAr),
    });
    setShowPageNumbers(item.printShowPageNumbers !== false);
  }, [data]);
  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));
  async function save() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/printing', {
        method: 'POST',
        csrfToken,
        body: {
          printPaperSize: form.printPaperSize,
          printOrientation: form.printOrientation,
          printMarginMm: Number(form.printMarginMm),
          printHeaderEn: form.printHeaderEn || null,
          printHeaderAr: form.printHeaderAr || null,
          printFooterEn: form.printFooterEn || null,
          printFooterAr: form.printFooterAr || null,
          printShowPageNumbers: showPageNumbers,
        },
      });
      setMessage(labels.printing.saved);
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
    <Section title={labels.printing.title} description={labels.printing.subtitle}>
      <PageMessage error={failure} success={message} />
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={labels.printing.paperSize}>
          <Select
            value={form.printPaperSize ?? 'A4'}
            onChange={(event) => set('printPaperSize', event.target.value)}
          >
            <option value="A4">A4</option>
            <option value="A5">A5</option>
            <option value="LETTER">Letter</option>
          </Select>
        </Field>
        <Field label={labels.printing.orientation}>
          <Select
            value={form.printOrientation ?? 'portrait'}
            onChange={(event) => set('printOrientation', event.target.value)}
          >
            <option value="portrait">{labels.printing.portrait}</option>
            <option value="landscape">{labels.printing.landscape}</option>
          </Select>
        </Field>
        <Field label={labels.printing.marginMm}>
          <TextInput
            type="number"
            min={5}
            max={50}
            value={form.printMarginMm ?? '15'}
            onChange={(event) => set('printMarginMm', event.target.value)}
          />
        </Field>
        <Field label={labels.printing.headerEn}>
          <TextArea
            value={form.printHeaderEn ?? ''}
            onChange={(event) => set('printHeaderEn', event.target.value)}
          />
        </Field>
        <Field label={labels.printing.headerAr}>
          <TextArea
            dir="rtl"
            value={form.printHeaderAr ?? ''}
            onChange={(event) => set('printHeaderAr', event.target.value)}
          />
        </Field>
        <Field label={labels.printing.footerEn}>
          <TextArea
            value={form.printFooterEn ?? ''}
            onChange={(event) => set('printFooterEn', event.target.value)}
          />
        </Field>
        <Field label={labels.printing.footerAr}>
          <TextArea
            dir="rtl"
            value={form.printFooterAr ?? ''}
            onChange={(event) => set('printFooterAr', event.target.value)}
          />
        </Field>
      </div>
      <Checkbox
        label={labels.printing.showPageNumbers}
        checked={showPageNumbers}
        onChange={setShowPageNumbers}
      />
      <PrimaryButton onClick={save} disabled={saving}>
        {saving ? labels.common.saving : labels.printing.save}
      </PrimaryButton>
      <p className="text-xs text-ink/45">{labels.printing.note}</p>
    </Section>
  );
}
