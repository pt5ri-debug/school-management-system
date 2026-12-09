'use client';

import { useEffect, useState } from 'react';
import {
  asRecord,
  asRecords,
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
  TextInput,
  text,
  useSettingsLoad,
} from './settings-common';

export function CurrencyTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/currency');
  const settings = asRecord(asRecord(data).settings);
  const currencies = asRecords(settings.currencies);
  const available = Array.isArray(settings.availableCodes)
    ? settings.availableCodes.filter((code): code is string => typeof code === 'string')
    : [];
  const [base, setBase] = useState('USD');
  const [precision, setPrecision] = useState('2');
  const [rounding, setRounding] = useState('half_up');
  const [rows, setRows] = useState<
    Array<{ code: string; isEnabled: boolean; precisionOverride: string }>
  >([]);
  const [newCode, setNewCode] = useState('');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setBase(text(settings.baseCurrencyCode, 'USD'));
    setPrecision(text(settings.currencyPrecision, '2'));
    setRounding(text(settings.roundingMode, 'half_up'));
    setRows(
      currencies.map((currency) => ({
        code: text(currency.code),
        isEnabled: currency.isEnabled !== false,
        precisionOverride:
          currency.precisionOverride === null || currency.precisionOverride === undefined
            ? ''
            : text(currency.precisionOverride),
      })),
    );
  }, [data]);
  function addCurrency() {
    if (!newCode || rows.some((row) => row.code === newCode)) return;
    setRows((current) => [...current, { code: newCode, isEnabled: true, precisionOverride: '' }]);
    setNewCode('');
  }
  async function save() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/currency', {
        method: 'POST',
        csrfToken,
        body: {
          baseCurrencyCode: base,
          currencyPrecision: Number(precision),
          roundingMode: rounding,
          currencies: rows.map((row) => ({
            code: row.code,
            isEnabled: row.isEnabled,
            precisionOverride: row.precisionOverride === '' ? null : Number(row.precisionOverride),
          })),
        },
      });
      setMessage(labels.currency.saved);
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
    <Section title={labels.currency.title} description={labels.currency.subtitle}>
      <PageMessage error={failure} success={message} />
      <div className="grid gap-4 md:grid-cols-3">
        <Field label={labels.currency.baseCurrency}>
          <Select value={base} onChange={(event) => setBase(event.target.value)}>
            {rows.map((row) => (
              <option key={row.code} value={row.code}>
                {row.code}
              </option>
            ))}
          </Select>
        </Field>
        <Field label={labels.currency.precision}>
          <TextInput
            type="number"
            min={0}
            max={4}
            value={precision}
            onChange={(event) => setPrecision(event.target.value)}
          />
        </Field>
        <Field label={labels.currency.rounding}>
          <Select value={rounding} onChange={(event) => setRounding(event.target.value)}>
            <option value="half_up">half_up</option>
            <option value="half_even">half_even</option>
            <option value="down">down</option>
            <option value="up">up</option>
          </Select>
        </Field>
      </div>
      <div className="space-y-2">
        {rows.map((row, index) => (
          <div
            key={row.code}
            className="grid items-center gap-3 rounded-2xl border border-ink/10 bg-white p-3 sm:grid-cols-4"
          >
            <span className="font-semibold text-ink">{row.code}</span>
            <Checkbox
              label={labels.currency.enabled}
              checked={row.isEnabled}
              onChange={(checked) =>
                setRows((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, isEnabled: checked } : item,
                  ),
                )
              }
            />
            <TextInput
              placeholder={labels.currency.precisionOverride}
              value={row.precisionOverride}
              onChange={(event) =>
                setRows((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index ? { ...item, precisionOverride: event.target.value } : item,
                  ),
                )
              }
            />
            <span className="text-xs text-ink/40">
              {row.code === base ? labels.currency.baseCurrency : ''}
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <Field label={labels.currency.code}>
          <Select value={newCode} onChange={(event) => setNewCode(event.target.value)}>
            <option value="">—</option>
            {available
              .filter((code) => !rows.some((row) => row.code === code))
              .slice(0, 300)
              .map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
          </Select>
        </Field>
        <PrimaryButton onClick={addCurrency}>{labels.common.create}</PrimaryButton>
      </div>
      <PrimaryButton onClick={save} disabled={saving || rows.length === 0}>
        {saving ? labels.common.saving : labels.currency.save}
      </PrimaryButton>
      <p className="text-xs text-ink/45">{labels.currency.note}</p>
    </Section>
  );
}

export function NumberingTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/numbering');
  const items = asRecords(asRecord(data).items);
  const [form, setForm] = useState({
    code: '',
    nameEn: '',
    nameAr: '',
    entityType: '',
    prefix: '',
    separator: '-',
    minWidth: '6',
    resetPolicy: 'NEVER',
    includeBranchCode: false,
    includeAcademicYear: false,
  });
  const [issued, setIssued] = useState('');
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  async function create() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/numbering', {
        method: 'POST',
        csrfToken,
        body: {
          ...form,
          prefix: form.prefix || '',
          separator: form.separator || '-',
          minWidth: Number(form.minWidth),
          isActive: true,
        },
      });
      setMessage(labels.numbering.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }
  async function allocate(code: string, branchId: string | null) {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      const result = asRecord(
        await settingsRequest(`/numbering/${encodeURIComponent(code)}/allocate`, {
          method: 'POST',
          csrfToken,
          body: { branchId },
        }),
      );
      setIssued(text(result.reference));
      setMessage(labels.numbering.allocated);
    } catch (allocateError) {
      setFailure(
        allocateError instanceof Error ? allocateError.message : labels.errors.actionFailed,
      );
    } finally {
      setSaving(false);
    }
  }
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <div className="space-y-5">
      <PageMessage error={failure} success={message} />
      {issued ? (
        <p className="rounded-2xl bg-emerald-50 p-4 font-mono text-sm text-emerald-700">{issued}</p>
      ) : null}
      <Section title={labels.numbering.title} description={labels.numbering.subtitle}>
        <div className="grid gap-4 md:grid-cols-3">
          <Field label={labels.numbering.code} hint={labels.numbering.entityHint}>
            <TextInput
              value={form.code}
              onChange={(event) =>
                setForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))
              }
            />
          </Field>
          <Field label={labels.numbering.nameEn}>
            <TextInput
              value={form.nameEn}
              onChange={(event) =>
                setForm((current) => ({ ...current, nameEn: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.numbering.nameAr}>
            <TextInput
              dir="rtl"
              value={form.nameAr}
              onChange={(event) =>
                setForm((current) => ({ ...current, nameAr: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.numbering.entityType}>
            <TextInput
              value={form.entityType}
              onChange={(event) =>
                setForm((current) => ({ ...current, entityType: event.target.value.toUpperCase() }))
              }
            />
          </Field>
          <Field label={labels.numbering.prefix}>
            <TextInput
              value={form.prefix}
              onChange={(event) =>
                setForm((current) => ({ ...current, prefix: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.numbering.separator}>
            <TextInput
              value={form.separator}
              onChange={(event) =>
                setForm((current) => ({ ...current, separator: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.numbering.minWidth}>
            <TextInput
              type="number"
              min={1}
              max={12}
              value={form.minWidth}
              onChange={(event) =>
                setForm((current) => ({ ...current, minWidth: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.numbering.resetPolicy}>
            <Select
              value={form.resetPolicy}
              onChange={(event) =>
                setForm((current) => ({ ...current, resetPolicy: event.target.value }))
              }
            >
              <option value="NEVER">{labels.numbering.never}</option>
              <option value="YEARLY">{labels.numbering.yearly}</option>
              <option value="MONTHLY">{labels.numbering.monthly}</option>
            </Select>
          </Field>
        </div>
        <div className="flex flex-wrap gap-4">
          <Checkbox
            label={labels.numbering.includeBranchCode}
            checked={form.includeBranchCode}
            onChange={(checked) =>
              setForm((current) => ({ ...current, includeBranchCode: checked }))
            }
          />
          <Checkbox
            label={labels.numbering.includeAcademicYear}
            checked={form.includeAcademicYear}
            onChange={(checked) =>
              setForm((current) => ({ ...current, includeAcademicYear: checked }))
            }
          />
        </div>
        <PrimaryButton
          onClick={create}
          disabled={saving || !form.code || !form.nameEn || !form.nameAr || !form.entityType}
        >
          {labels.numbering.create}
        </PrimaryButton>
        <p className="text-xs text-ink/45">{labels.numbering.note}</p>
      </Section>
      <Section title={labels.numbering.issuances}>
        {items.length === 0 ? (
          <EmptyState label={labels.common.noData} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-start text-xs uppercase text-ink/40">
                  <th className="p-2">{labels.numbering.code}</th>
                  <th className="p-2">{labels.numbering.entityType}</th>
                  <th className="p-2">{labels.numbering.prefix}</th>
                  <th className="p-2">{labels.numbering.resetPolicy}</th>
                  <th className="p-2">{labels.common.status}</th>
                  <th className="p-2">{labels.common.actions}</th>
                </tr>
              </thead>
              <tbody>
                {items.map((scheme) => (
                  <tr key={text(scheme.id)} className="border-t border-ink/5">
                    <td className="p-2 font-mono">{text(scheme.code)}</td>
                    <td className="p-2">{text(scheme.entityType)}</td>
                    <td className="p-2">{text(scheme.prefix)}</td>
                    <td className="p-2">{text(scheme.resetPolicy)}</td>
                    <td className="p-2">
                      <Pill tone={scheme.isActive === false ? 'neutral' : 'good'}>
                        {scheme.isActive === false ? labels.common.inactive : labels.common.active}
                      </Pill>
                    </td>
                    <td className="p-2">
                      <button
                        type="button"
                        className="text-brand"
                        onClick={() => allocate(text(scheme.code), text(scheme.branchId) || null)}
                      >
                        {labels.numbering.allocate}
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

export function ReferenceTab({ labels, csrfToken }: { labels: SettingsLabels; csrfToken: string }) {
  const { data, loading, error, reload } = useSettingsLoad('/reference-data');
  const categories = asRecords(asRecord(data).items);
  const [categoryForm, setCategoryForm] = useState({
    code: '',
    nameEn: '',
    nameAr: '',
    scope: 'ORGANIZATION',
  });
  const [selectedCategoryId, setSelectedCategoryId] = useState('');
  const [valueForm, setValueForm] = useState({ code: '', labelEn: '', labelAr: '' });
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (!selectedCategoryId && categories[0]) setSelectedCategoryId(text(categories[0].id));
  }, [categories, selectedCategoryId]);
  async function createCategory() {
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/reference-data/categories', {
        method: 'POST',
        csrfToken,
        body: { ...categoryForm, scope: categoryForm.scope },
      });
      setMessage(labels.reference.saved);
      reload();
    } catch (saveError) {
      setFailure(saveError instanceof Error ? saveError.message : labels.errors.saveFailed);
    } finally {
      setSaving(false);
    }
  }
  async function createValue() {
    if (!selectedCategoryId) return;
    setSaving(true);
    setMessage('');
    setFailure('');
    try {
      await settingsRequest('/reference-data/values', {
        method: 'POST',
        csrfToken,
        body: { categoryId: selectedCategoryId, ...valueForm },
      });
      setMessage(labels.reference.saved);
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
    <div className="space-y-5">
      <PageMessage error={failure} success={message} />
      <Section title={labels.reference.title} description={labels.reference.subtitle}>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label={labels.reference.code}>
            <TextInput
              value={categoryForm.code}
              onChange={(event) =>
                setCategoryForm((current) => ({
                  ...current,
                  code: event.target.value.toUpperCase(),
                }))
              }
            />
          </Field>
          <Field label={labels.reference.nameEn}>
            <TextInput
              value={categoryForm.nameEn}
              onChange={(event) =>
                setCategoryForm((current) => ({ ...current, nameEn: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.reference.nameAr}>
            <TextInput
              dir="rtl"
              value={categoryForm.nameAr}
              onChange={(event) =>
                setCategoryForm((current) => ({ ...current, nameAr: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.reference.scope}>
            <Select
              value={categoryForm.scope}
              onChange={(event) =>
                setCategoryForm((current) => ({ ...current, scope: event.target.value }))
              }
            >
              <option value="ORGANIZATION">{labels.reference.organizationScope}</option>
              <option value="BRANCH">{labels.reference.branchScope}</option>
            </Select>
          </Field>
        </div>
        <PrimaryButton
          onClick={createCategory}
          disabled={saving || !categoryForm.code || !categoryForm.nameEn || !categoryForm.nameAr}
        >
          {labels.reference.createCategory}
        </PrimaryButton>
        <p className="text-xs text-ink/45">{labels.reference.note}</p>
      </Section>
      <Section title={labels.reference.categories}>
        {categories.length === 0 ? (
          <EmptyState label={labels.common.noData} />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {categories.map((category) => {
              const values = asRecords(category.values);
              return (
                <div
                  key={text(category.id)}
                  className="rounded-2xl border border-ink/10 bg-white p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{text(category.nameEn)}</p>
                      <p className="text-xs text-ink/50">
                        {text(category.code)} · {text(category.scope)}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      {category.isSystem ? <Pill>{labels.reference.system}</Pill> : null}
                      <Pill tone={category.isActive === false ? 'neutral' : 'good'}>
                        {category.isActive === false
                          ? labels.common.inactive
                          : labels.common.active}
                      </Pill>
                    </div>
                  </div>
                  <ul className="mt-3 space-y-1 text-sm text-ink/70">
                    {values.map((value) => (
                      <li
                        key={text(value.id)}
                        className="flex items-center justify-between gap-2 rounded-lg bg-ink/5 px-2 py-1"
                      >
                        <span>{text(value.labelEn)}</span>
                        <span className="text-xs text-ink/40">{text(value.code)}</span>
                      </li>
                    ))}
                    {values.length === 0 ? (
                      <li className="text-xs text-ink/40">{labels.common.noData}</li>
                    ) : null}
                  </ul>
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <Section title={labels.reference.createValue}>
        <div className="grid gap-3 md:grid-cols-4">
          <Field label={labels.reference.category}>
            <Select
              value={selectedCategoryId}
              onChange={(event) => setSelectedCategoryId(event.target.value)}
            >
              {categories.map((category) => (
                <option key={text(category.id)} value={text(category.id)}>
                  {text(category.nameEn)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={labels.reference.code}>
            <TextInput
              value={valueForm.code}
              onChange={(event) =>
                setValueForm((current) => ({ ...current, code: event.target.value.toUpperCase() }))
              }
            />
          </Field>
          <Field label={labels.reference.labelEn}>
            <TextInput
              value={valueForm.labelEn}
              onChange={(event) =>
                setValueForm((current) => ({ ...current, labelEn: event.target.value }))
              }
            />
          </Field>
          <Field label={labels.reference.labelAr}>
            <TextInput
              dir="rtl"
              value={valueForm.labelAr}
              onChange={(event) =>
                setValueForm((current) => ({ ...current, labelAr: event.target.value }))
              }
            />
          </Field>
        </div>
        <PrimaryButton
          onClick={createValue}
          disabled={
            saving ||
            !selectedCategoryId ||
            !valueForm.code ||
            !valueForm.labelEn ||
            !valueForm.labelAr
          }
        >
          {labels.reference.createValue}
        </PrimaryButton>
      </Section>
    </div>
  );
}
