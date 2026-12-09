'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi } from '@/components/admin/api';
import type { OwnerLabels } from './labels';

export function OwnerSettingsForm({
  csrfToken,
  labels,
  settings,
}: {
  csrfToken: string | null;
  labels: OwnerLabels;
  settings: {
    segregationOfDuties: boolean;
    allowSelfApproval: boolean;
    requireDecisionAck: boolean;
    requireExecutionProof: boolean;
  };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [form, setForm] = useState(settings);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setSuccess(null);
    try {
      await adminApi('/api/v1/admin/owner/settings', 'PATCH', csrfToken, form);
      setSuccess(labels.saved);
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : labels.failed);
    } finally {
      setPending(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="space-y-4 rounded-2xl border border-ink/10 bg-card p-6 shadow-sm"
    >
      {error ? <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p> : null}
      {success ? (
        <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{success}</p>
      ) : null}
      {(
        [
          ['segregationOfDuties', labels.segregationOfDuties],
          ['allowSelfApproval', labels.allowSelfApproval],
          ['requireDecisionAck', labels.requireDecisionAck],
          ['requireExecutionProof', labels.requireExecutionProof],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-center gap-3 text-sm">
          <input
            type="checkbox"
            checked={Boolean(form[key as keyof typeof form])}
            onChange={(event) =>
              setForm((current) => ({ ...current, [key]: event.target.checked }))
            }
          />
          <span className="font-medium text-ink">{label}</span>
        </label>
      ))}
      <button
        type="submit"
        disabled={pending}
        className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
      >
        {pending ? '…' : labels.save}
      </button>
    </form>
  );
}
