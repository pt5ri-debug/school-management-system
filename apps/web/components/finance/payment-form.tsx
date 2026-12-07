'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/components/admin/api';

export function PaymentForm({
  csrfToken,
  branches,
  students,
  methods,
  currencies,
  invoices,
  labels,
}: {
  csrfToken: string | null;
  branches: Array<{ value: string; label: string }>;
  students: Array<{ value: string; label: string }>;
  methods: Array<{ value: string; label: string }>;
  currencies: Array<{ value: string; label: string }>;
  invoices: Array<{ value: string; label: string; balanceMinor: number }>;
  labels: {
    branch: string;
    student: string;
    paymentDate: string;
    paymentMethod: string;
    currency: string;
    amountMinor: string;
    idempotencyKey: string;
    reference: string;
    notes: string;
    invoice: string;
    allocations: string;
    submit: string;
    saved: string;
    failed: string;
  };
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() =>
    typeof crypto === 'undefined' ? `pay-${Date.now()}` : crypto.randomUUID(),
  );

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const invoiceId = String(form.get('invoiceId') ?? '').trim();
    const allocationAmount = String(form.get('allocationAmountMinor') ?? '').trim();
    const body: Record<string, unknown> = {
      branchId: String(form.get('branchId') ?? ''),
      studentId: String(form.get('studentId') ?? ''),
      paymentDate: String(form.get('paymentDate') ?? ''),
      paymentMethodId: String(form.get('paymentMethodId') ?? ''),
      currencyCode: String(form.get('currencyCode') ?? ''),
      amountMinor: Number(form.get('amountMinor') ?? 0),
      idempotencyKey,
    };
    for (const key of ['reference', 'notes']) {
      const value = String(form.get(key) ?? '').trim();
      if (value) body[key] = value;
    }
    if (invoiceId) {
      body.allocations = [
        {
          invoiceId,
          amountMinor: allocationAmount ? Number(allocationAmount) : Number(body.amountMinor),
        },
      ];
    }
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi('/api/v1/admin/finance/payments', 'POST', csrfToken, body);
      setSuccess(labels.saved);
      setIdempotencyKey(crypto.randomUUID());
      event.currentTarget.reset();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.branch}</span>
          <select
            name="branchId"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {branches.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.student}</span>
          <select
            name="studentId"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {students.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.paymentDate}</span>
          <input
            type="date"
            name="paymentDate"
            required
            defaultValue={new Date().toISOString().slice(0, 10)}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.paymentMethod}</span>
          <select
            name="paymentMethodId"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {methods.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.currency}</span>
          <select
            name="currencyCode"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            {currencies.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.amountMinor}</span>
          <input
            type="number"
            min="1"
            name="amountMinor"
            required
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.invoice}</span>
          <select
            name="invoiceId"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          >
            <option value="">—</option>
            {invoices.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.allocations}</span>
          <input
            type="number"
            min="1"
            name="allocationAmountMinor"
            placeholder="Same as payment"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.idempotencyKey}</span>
          <input
            name="idempotencyKey"
            readOnly
            value={idempotencyKey}
            className="w-full rounded-lg border border-ink/15 bg-slate-50 px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="block font-medium text-ink">{labels.reference}</span>
          <input
            name="reference"
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="block font-medium text-ink">{labels.notes}</span>
          <textarea
            name="notes"
            rows={2}
            className="w-full rounded-lg border border-ink/15 bg-white px-3 py-2"
          />
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
        >
          {pending ? '…' : labels.submit}
        </button>
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
        {success ? <p className="text-sm text-emerald-700">{success}</p> : null}
      </div>
    </form>
  );
}
