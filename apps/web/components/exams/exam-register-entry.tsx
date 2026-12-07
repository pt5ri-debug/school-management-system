'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Dictionary } from '@sms/i18n';

type RegisterMark = {
  id: string;
  studentId: string;
  studentNumber: string;
  nameEn: string;
  nameAr: string;
  scoreCenti: number | null;
  examStatus: string;
  excuseId: string | null;
  version: number;
};

type Row = {
  score: string;
  status: string;
  excuseId: string;
  version: number;
};

function scoreText(centi: number | null): string {
  if (centi === null) return '';
  return `${Math.trunc(centi / 100)}.${String(Math.abs(centi % 100)).padStart(2, '0')}`;
}

export function ExamRegisterEntry({
  examId,
  examSubjectId,
  marks,
  csrfToken,
  labels,
  readOnly,
}: {
  examId: string;
  examSubjectId: string;
  marks: RegisterMark[];
  csrfToken: string | null;
  labels: Dictionary['admin']['exams']['management'];
  readOnly: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, Row>>(() =>
    Object.fromEntries(
      marks.map((mark) => [
        mark.studentId,
        {
          score: scoreText(mark.scoreCenti),
          status: mark.examStatus,
          excuseId: mark.excuseId ?? '',
          version: mark.version,
        },
      ]),
    ),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function update(studentId: string, patch: Partial<Row>) {
    setRows((current) => ({ ...current, [studentId]: { ...current[studentId]!, ...patch } }));
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const payload = marks
      .map((mark) => {
        const row = rows[mark.studentId]!;
        if (row.status === 'NOT_ENTERED' && !row.score.trim() && !mark.id) return null;
        return {
          examSubjectId,
          studentId: mark.studentId,
          score: ['PRESENT', 'MAKEUP_COMPLETED'].includes(row.status)
            ? row.score.trim() || null
            : null,
          examStatus: row.status,
          excuseId: row.status === 'EXCUSED' ? row.excuseId.trim() || null : null,
          version: row.version,
        };
      })
      .filter((row) => row !== null);
    if (payload.length === 0) {
      setMessage(labels.messages.saved);
      setSaving(false);
      return;
    }
    try {
      const response = await fetch(`/api/v1/admin/exams/${examId}/marks`, {
        method: 'PUT',
        headers: { 'content-type': 'application/json', 'x-csrf-token': csrfToken ?? '' },
        body: JSON.stringify({ marks: payload }),
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? labels.actions.actionFailed);
      }
      setMessage(labels.messages.saved);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : labels.actions.actionFailed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={submit}>
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{labels.fields.student}</th>
              <th className="px-4 py-3 text-start">{labels.fields.examStatus}</th>
              <th className="px-4 py-3 text-start">{labels.fields.score}</th>
              <th className="px-4 py-3 text-start">{labels.fields.excuse}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {marks.map((mark) => {
              const row = rows[mark.studentId]!;
              return (
                <tr key={mark.studentId}>
                  <td className="px-4 py-3">
                    <div className="font-medium">{mark.nameEn}</div>
                    <div className="text-xs text-ink/55">{mark.studentNumber}</div>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      className="rounded-lg border border-ink/15 bg-white px-2 py-1"
                      value={row.status}
                      disabled={readOnly}
                      onChange={(event) => update(mark.studentId, { status: event.target.value })}
                    >
                      {[
                        'PRESENT',
                        'ABSENT',
                        'EXCUSED',
                        'MAKEUP_REQUIRED',
                        'MAKEUP_COMPLETED',
                        'NOT_ENTERED',
                      ].map((status) => (
                        <option key={status} value={status}>
                          {(labels.statuses as Record<string, string>)[status] ?? status}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <input
                      className="w-28 rounded-lg border border-ink/15 bg-white px-2 py-1"
                      value={row.score}
                      disabled={readOnly || !['PRESENT', 'MAKEUP_COMPLETED'].includes(row.status)}
                      onChange={(event) => update(mark.studentId, { score: event.target.value })}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      className="w-56 rounded-lg border border-ink/15 bg-white px-2 py-1 text-xs"
                      value={row.excuseId}
                      disabled={readOnly || row.status !== 'EXCUSED'}
                      placeholder="approved excuse id"
                      onChange={(event) => update(mark.studentId, { excuseId: event.target.value })}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {!readOnly ? (
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {labels.actions.save}
          </button>
          {message ? <span className="text-sm text-emerald-700">{message}</span> : null}
          {error ? <span className="text-sm text-red-700">{error}</span> : null}
        </div>
      ) : null}
    </form>
  );
}
