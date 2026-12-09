'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  asRecord,
  asRecords,
  Checkbox,
  EmptyState,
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

const WEEKDAYS = [
  ['0', 'Sunday'],
  ['1', 'Monday'],
  ['2', 'Tuesday'],
  ['3', 'Wednesday'],
  ['4', 'Thursday'],
  ['5', 'Friday'],
  ['6', 'Saturday'],
] as const;

export function BranchesTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/branches');
  const branches = useMemo(() => asRecords(asRecord(data).items), [data]);
  const [selectedId, setSelectedId] = useState('');
  const [form, setForm] = useState<Form>({});
  const [workingDays, setWorkingDays] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const selected = useMemo(
    () => branches.find((branch) => text(branch.id) === selectedId) ?? branches[0] ?? {},
    [branches, selectedId],
  );

  useEffect(() => {
    if (!selectedId && branches[0]) setSelectedId(text(branches[0].id));
  }, [branches, selectedId]);

  useEffect(() => {
    setForm({
      nameEn: text(selected.nameEn),
      nameAr: text(selected.nameAr),
      phone: text(selected.phone),
      email: text(selected.email),
      addressEn: text(selected.addressEn),
      addressAr: text(selected.addressAr),
      defaultLocale: text(selected.defaultLocale),
      opensAt: text(selected.opensAt),
      closesAt: text(selected.closesAt),
      dateFormat: text(selected.dateFormat),
      documentNumberPrefix: text(selected.documentNumberPrefix),
      printHeaderEn: text(selected.printHeaderEn),
      printHeaderAr: text(selected.printHeaderAr),
      printFooterEn: text(selected.printFooterEn),
      printFooterAr: text(selected.printFooterAr),
    });
    setWorkingDays(
      Array.isArray(selected.workingDays)
        ? selected.workingDays.map((day) => String(day))
        : ['0', '1', '2', '3', '4'],
    );
  }, [selected]);

  const set = (key: string, value: string) => setForm((current) => ({ ...current, [key]: value }));

  async function save() {
    if (!selectedId) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest(`/branches/${encodeURIComponent(selectedId)}`, {
        method: 'POST',
        csrfToken,
        body: {
          nameEn: form.nameEn,
          nameAr: form.nameAr,
          phone: form.phone || null,
          email: form.email || null,
          addressEn: form.addressEn || null,
          addressAr: form.addressAr || null,
          defaultLocale: form.defaultLocale || null,
          workingDays: workingDays.map(Number),
          opensAt: form.opensAt || null,
          closesAt: form.closesAt || null,
          dateFormat: form.dateFormat || null,
          documentNumberPrefix: form.documentNumberPrefix || null,
          printHeaderEn: form.printHeaderEn || null,
          printHeaderAr: form.printHeaderAr || null,
          printFooterEn: form.printFooterEn || null,
          printFooterAr: form.printFooterAr || null,
        },
      });
      setMessage(labels.branches.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo() {
    const file = fileRef.current?.files?.[0];
    if (!file || !selectedId) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('scope', 'branch');
      formData.set('branchId', selectedId);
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
    if (!selectedId) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/branding/logo/remove', {
        method: 'POST',
        csrfToken,
        body: { scope: 'branch', branchId: selectedId },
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
  if (branches.length === 0) return <EmptyState label={labels.common.noData} />;
  return (
    <div className="space-y-5">
      <PageMessage error={failure} success={message} />
      <Section title={labels.branches.title} description={labels.branches.subtitle}>
        <Field label={labels.branches.select}>
          <Select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            {branches.map((branch) => (
              <option key={text(branch.id)} value={text(branch.id)}>
                {text(branch.code)} — {text(branch.nameEn)}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={labels.branches.nameEn}>
            <TextInput
              value={form.nameEn ?? ''}
              onChange={(event) => set('nameEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.nameAr}>
            <TextInput
              dir="rtl"
              value={form.nameAr ?? ''}
              onChange={(event) => set('nameAr', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.phone}>
            <TextInput
              value={form.phone ?? ''}
              onChange={(event) => set('phone', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.email}>
            <TextInput
              type="email"
              value={form.email ?? ''}
              onChange={(event) => set('email', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.addressEn}>
            <TextArea
              value={form.addressEn ?? ''}
              onChange={(event) => set('addressEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.addressAr}>
            <TextArea
              dir="rtl"
              value={form.addressAr ?? ''}
              onChange={(event) => set('addressAr', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.defaultLocale}>
            <Select
              value={form.defaultLocale ?? ''}
              onChange={(event) => set('defaultLocale', event.target.value)}
            >
              <option value="">{labels.common.none}</option>
              <option value="ar">{labels.localization.arabic}</option>
              <option value="en">{labels.localization.english}</option>
            </Select>
          </Field>
          <Field label={labels.branches.dateFormat}>
            <Select
              value={form.dateFormat ?? ''}
              onChange={(event) => set('dateFormat', event.target.value)}
            >
              <option value="">{labels.common.none}</option>
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
              <option value="DD MMM YYYY">DD MMM YYYY</option>
            </Select>
          </Field>
          <Field label={labels.branches.opensAt}>
            <TextInput
              type="time"
              value={form.opensAt ?? ''}
              onChange={(event) => set('opensAt', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.closesAt}>
            <TextInput
              type="time"
              value={form.closesAt ?? ''}
              onChange={(event) => set('closesAt', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.documentNumberPrefix}>
            <TextInput
              value={form.documentNumberPrefix ?? ''}
              onChange={(event) => set('documentNumberPrefix', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.printHeaderEn}>
            <TextArea
              value={form.printHeaderEn ?? ''}
              onChange={(event) => set('printHeaderEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.printHeaderAr}>
            <TextArea
              dir="rtl"
              value={form.printHeaderAr ?? ''}
              onChange={(event) => set('printHeaderAr', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.printFooterEn}>
            <TextArea
              value={form.printFooterEn ?? ''}
              onChange={(event) => set('printFooterEn', event.target.value)}
            />
          </Field>
          <Field label={labels.branches.printFooterAr}>
            <TextArea
              dir="rtl"
              value={form.printFooterAr ?? ''}
              onChange={(event) => set('printFooterAr', event.target.value)}
            />
          </Field>
        </div>
        <div>
          <p className="mb-2 text-sm font-medium text-ink/75">{labels.branches.workingDays}</p>
          <p className="mb-2 text-xs text-ink/45">{labels.branches.workingDaysHint}</p>
          <div className="flex flex-wrap gap-3">
            {WEEKDAYS.map(([value, label]) => (
              <Checkbox
                key={value}
                label={label}
                checked={workingDays.includes(value)}
                onChange={(checked) =>
                  setWorkingDays((current) =>
                    checked
                      ? [...new Set([...current, value])]
                      : current.filter((day) => day !== value),
                  )
                }
              />
            ))}
          </div>
        </div>
        <PrimaryButton onClick={save} disabled={saving}>
          {saving ? labels.common.saving : labels.common.save}
        </PrimaryButton>
      </Section>
      <Section title={labels.branches.logo}>
        <div className="flex flex-wrap items-center gap-3">
          {selected.logo ? (
            <img
              src={text(asRecord(selected.logo).url)}
              alt={labels.branches.logo}
              className="h-20 w-20 rounded-2xl border border-ink/10 bg-white object-contain p-2"
            />
          ) : null}
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="text-sm" />
          <PrimaryButton onClick={uploadLogo} disabled={saving}>
            {labels.branches.uploadLogo}
          </PrimaryButton>
          {selected.logo ? (
            <SecondaryButton onClick={removeLogo} disabled={saving}>
              {labels.branches.removeLogo}
            </SecondaryButton>
          ) : null}
        </div>
      </Section>
    </div>
  );
}
