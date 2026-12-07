'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dictionary, Locale } from '@sms/i18n';
import type { CurrencySettingsView } from '@/lib/configuration/currency';

type CurrencyEntry = CurrencySettingsView['currencies'][number];

export function CurrencySettingsForm({
  locale,
  csrfToken,
  initial,
  labels,
  canEdit,
}: {
  locale: Locale;
  csrfToken: string | null;
  initial: CurrencySettingsView;
  labels: Dictionary['admin']['academic'];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [baseCurrencyCode, setBaseCurrencyCode] = useState(initial.baseCurrencyCode);
  const [currencyPrecision, setCurrencyPrecision] = useState(String(initial.currencyPrecision));
  const [roundingMode, setRoundingMode] = useState(initial.roundingMode);
  const [currencies, setCurrencies] = useState<CurrencyEntry[]>(initial.currencies);
  const [newCode, setNewCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function addCurrency() {
    const code = newCode.trim().toUpperCase();
    setError(null);
    if (!/^[A-Z]{3}$/.test(code)) {
      setError(labels.messages.addCurrencyHint);
      return;
    }
    if (currencies.some((currency) => currency.code === code)) {
      setError(labels.messages.duplicate);
      return;
    }
    setCurrencies((current) => [
      ...current,
      {
        code,
        nameEn: code,
        nameAr: code,
        minorUnits: 2,
        isEnabled: true,
        precisionOverride: null,
      },
    ]);
    setNewCode('');
  }

  function removeCurrency(code: string) {
    if (code === baseCurrencyCode) {
      setError(labels.messages.baseCurrencyHint);
      return;
    }
    setCurrencies((current) => current.filter((currency) => currency.code !== code));
  }

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const response = await fetch('/api/v1/admin/configuration/currencies', {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken ?? '' },
        body: JSON.stringify({
          baseCurrencyCode,
          currencyPrecision: Number(currencyPrecision),
          roundingMode,
          currencies: currencies.map((currency) => ({
            code: currency.code,
            isEnabled: currency.isEnabled,
            precisionOverride:
              currency.precisionOverride === null || currency.precisionOverride === undefined
                ? null
                : Number(currency.precisionOverride),
          })),
        }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? labels.messages.currencyFailed);
      }
      const body = (await response.json()) as { settings: CurrencySettingsView };
      setCurrencies(body.settings.currencies);
      setMessage(labels.messages.currencySaved);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : labels.messages.currencyFailed);
    } finally {
      setSaving(false);
    }
  }

  const enabledCurrencies = currencies.filter((currency) => currency.isEnabled);
  return (
    <form
      onSubmit={save}
      className="space-y-5 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
    >
      <div>
        <h3 className="text-lg font-semibold text-ink">{labels.messages.currencySettings}</h3>
        <p className="mt-1 max-w-3xl text-sm text-ink/60">{labels.messages.currencySettingsHint}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <label className="space-y-1 text-sm text-ink">
          <span className="block font-medium">{labels.fields.baseCurrency}</span>
          <select
            value={baseCurrencyCode}
            onChange={(event) => setBaseCurrencyCode(event.target.value)}
            disabled={!canEdit}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            {enabledCurrencies.map((currency) => (
              <option key={currency.code} value={currency.code}>
                {currency.code} · {locale === 'ar' ? currency.nameAr : currency.nameEn}
              </option>
            ))}
          </select>
          <span className="block text-xs text-ink/55">{labels.messages.baseCurrencyHint}</span>
        </label>
        <label className="space-y-1 text-sm text-ink">
          <span className="block font-medium">{labels.fields.currencyPrecision}</span>
          <input
            type="number"
            min={0}
            max={4}
            value={currencyPrecision}
            onChange={(event) => setCurrencyPrecision(event.target.value)}
            disabled={!canEdit}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm text-ink">
          <span className="block font-medium">{labels.fields.roundingMode}</span>
          <select
            value={roundingMode}
            onChange={(event) => setRoundingMode(event.target.value)}
            disabled={!canEdit}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            {Object.entries(labels.roundingModes).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <span className="block text-xs text-ink/55">{labels.messages.roundingHint}</span>
        </label>
      </div>

      <section className="space-y-3">
        <h4 className="text-sm font-semibold text-ink">{labels.fields.enabledCurrencies}</h4>
        {currencies.length === 0 ? (
          <p className="text-sm text-ink/55">{labels.messages.noCurrencies}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
                <tr>
                  <th className="px-3 py-2 text-start">{labels.fields.currencyCode}</th>
                  <th className="px-3 py-2 text-start">{labels.fields.nameEn}</th>
                  <th className="px-3 py-2 text-start">{labels.fields.nameAr}</th>
                  <th className="px-3 py-2 text-start">{labels.fields.enabled}</th>
                  <th className="px-3 py-2 text-start">{labels.fields.precisionOverride}</th>
                  <th className="px-3 py-2 text-start">{labels.fields.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ink/5">
                {currencies.map((currency) => (
                  <tr key={currency.code}>
                    <td className="px-3 py-2 font-semibold text-ink">{currency.code}</td>
                    <td className="px-3 py-2">{currency.nameEn}</td>
                    <td className="px-3 py-2">{currency.nameAr}</td>
                    <td className="px-3 py-2">
                      <input
                        type="checkbox"
                        checked={currency.isEnabled}
                        disabled={!canEdit || currency.code === baseCurrencyCode}
                        onChange={(event) =>
                          setCurrencies((current) =>
                            current.map((entry) =>
                              entry.code === currency.code
                                ? { ...entry, isEnabled: event.target.checked }
                                : entry,
                            ),
                          )
                        }
                      />
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="number"
                        min={0}
                        max={4}
                        value={currency.precisionOverride ?? ''}
                        disabled={!canEdit}
                        onChange={(event) =>
                          setCurrencies((current) =>
                            current.map((entry) =>
                              entry.code === currency.code
                                ? {
                                    ...entry,
                                    precisionOverride:
                                      event.target.value === '' ? null : Number(event.target.value),
                                  }
                                : entry,
                            ),
                          )
                        }
                        className="w-24 rounded border border-ink/15 bg-white px-2 py-1"
                      />
                    </td>
                    <td className="px-3 py-2">
                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => removeCurrency(currency.code)}
                          disabled={currency.code === baseCurrencyCode}
                          className="text-xs text-red-700 underline disabled:opacity-40"
                        >
                          {labels.fields.removeCurrency}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canEdit ? (
        <div className="flex flex-wrap items-end gap-3 rounded-xl border border-ink/10 p-3">
          <label className="space-y-1 text-sm text-ink">
            <span className="block font-medium">{labels.fields.addCurrency}</span>
            <input
              value={newCode}
              onChange={(event) => setNewCode(event.target.value.toUpperCase())}
              maxLength={3}
              placeholder="USD"
              className="w-28 rounded-lg border border-ink/15 bg-white px-3 py-2"
            />
            <span className="block text-xs text-ink/55">{labels.messages.addCurrencyHint}</span>
          </label>
          <button
            type="button"
            onClick={addCurrency}
            className="rounded-lg border border-ink/15 px-3 py-2 text-sm"
          >
            {labels.fields.addCurrency}
          </button>
        </div>
      ) : null}

      <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
        {labels.messages.exchangeRatesDeferred}
      </p>

      {canEdit ? (
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? '…' : labels.actions.save}
          </button>
          {message ? <span className="text-sm text-green-700">{message}</span> : null}
          {error ? <span className="text-sm text-red-700">{error}</span> : null}
        </div>
      ) : (
        <p className="text-sm text-ink/55">{labels.messages.forbidden}</p>
      )}
    </form>
  );
}
