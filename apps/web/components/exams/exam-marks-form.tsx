'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Dictionary } from '@sms/i18n';

type Subject = {
  id: string;
  code: string;
  nameEn: string;
  maxMarkCenti: number;
};
type Student = {
  studentId: string;
  studentNumber: string;
  nameEn: string;
};
type Mark = {
  examSubjectId: string;
  studentId: string;
  scoreCenti: number | null;
  isAbsent: boolean;
  remarks: string | null;
  version: number;
};

function scoreText(centi: number | null): string {
  if (centi === null) return '';
  return `${Math.trunc(centi / 100)}.${String(Math.abs(centi % 100)).padStart(2, '0')}`;
}

export function ExamMarksForm({
  examId,
  status,
  subjects,
  students,
  marks,
  csrfToken,
  labels,
}: {
  examId: string;
  status: string;
  subjects: Subject[];
  students: Student[];
  marks: Mark[];
  csrfToken: string | null;
  labels: Dictionary['admin']['exams'];
}) {
  const router = useRouter();
  const readOnly = status !== 'DRAFT';
  const markByKey = new Map(marks.map((mark) => [`${mark.examSubjectId}:${mark.studentId}`, mark]));
  const [values, setValues] = useState<Record<string, { score: string; absent: boolean }>>(() =>
    Object.fromEntries(
      students.flatMap((student) =>
        subjects.map((subject) => {
          const mark = markByKey.get(`${subject.id}:${student.studentId}`);
          return [
            `${subject.id}:${student.studentId}`,
            { score: scoreText(mark?.scoreCenti ?? null), absent: mark?.isAbsent ?? false },
          ];
        }),
      ),
    ),
  );
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError(null);
    setMessage(null);
    const payload = [];
    for (const student of students) {
      for (const subject of subjects) {
        const key = `${subject.id}:${student.studentId}`;
        const entry = values[key] ?? { score: '', absent: false };
        const existing = markByKey.get(key);
        if (!entry.score.trim() && !entry.absent && !existing) continue;
        payload.push({
          examSubjectId: subject.id,
          studentId: student.studentId,
          score: entry.absent || !entry.score.trim() ? null : entry.score.trim(),
          isAbsent: entry.absent,
          version: existing?.version,
        });
      }
    }
    if (payload.length === 0) {
      setMessage(labels.actions.saved);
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
      setMessage(labels.messages.marksSaved);
      router.refresh();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : labels.actions.actionFailed);
    } finally {
      setSaving(false);
    }
  }

  if (students.length === 0 || subjects.length === 0) {
    return (
      <p className="rounded-lg bg-ink/5 p-4 text-sm text-ink/60">
        {students.length === 0 ? labels.messages.noStudents : labels.messages.noSubjects}
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      {readOnly ? (
        <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          {labels.messages.draftOnly}
        </p>
      ) : null}
      <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
        <table className="w-full text-left text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-3 py-3">{labels.fields.student}</th>
              {subjects.map((subject) => (
                <th key={subject.id} className="px-3 py-3">
                  {subject.code}
                  <span className="block font-normal normal-case text-ink/45">
                    / {scoreText(subject.maxMarkCenti)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/10">
            {students.map((student) => (
              <tr key={student.studentId}>
                <td className="px-3 py-2">
                  <span className="font-medium text-ink">{student.nameEn}</span>
                  <span className="block text-xs text-ink/50">{student.studentNumber}</span>
                </td>
                {subjects.map((subject) => {
                  const key = `${subject.id}:${student.studentId}`;
                  const entry = values[key] ?? { score: '', absent: false };
                  return (
                    <td key={subject.id} className="px-3 py-2">
                      <div className="flex items-center gap-1">
                        <input
                          aria-label={`${student.nameEn} ${subject.nameEn}`}
                          type="text"
                          inputMode="decimal"
                          disabled={readOnly || entry.absent}
                          value={entry.absent ? '' : entry.score}
                          onChange={(event) =>
                            setValues((current) => ({
                              ...current,
                              [key]: { ...entry, score: event.target.value },
                            }))
                          }
                          className="w-20 rounded border border-ink/15 bg-white px-2 py-1 disabled:bg-ink/5"
                        />
                        <label className="flex items-center gap-1 text-xs text-ink/60">
                          <input
                            type="checkbox"
                            disabled={readOnly}
                            checked={entry.absent}
                            onChange={(event) =>
                              setValues((current) => ({
                                ...current,
                                [key]: { ...entry, absent: event.target.checked, score: '' },
                              }))
                            }
                          />
                          {labels.fields.absent}
                        </label>
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!readOnly ? (
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
          >
            {saving ? '…' : labels.actions.saveMarks}
          </button>
          {message ? <span className="text-sm text-green-700">{message}</span> : null}
          {error ? <span className="text-sm text-red-700">{error}</span> : null}
        </div>
      ) : null}
    </form>
  );
}
