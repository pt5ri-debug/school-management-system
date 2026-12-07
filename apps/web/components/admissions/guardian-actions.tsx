'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';

type Labels = Dictionary['admin']['admissions'];

export function GuardianActions({
  locale,
  guardianId,
  linkedStudents,
  studentOptions,
  csrfToken,
  labels,
  canManage,
}: {
  locale: string;
  guardianId: string;
  linkedStudents: Array<{
    studentId: string;
    studentNumber: string;
    nameEn: string;
    nameAr: string | null;
    relationship: string | null;
    isPrimary: boolean;
  }>;
  studentOptions: Array<{ value: string; label: string }>;
  csrfToken: string | null;
  labels: Labels;
  canManage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields: AcademicFormField[] = [
    {
      name: 'studentId',
      label: labels.fields.student,
      type: 'select',
      required: true,
      options: studentOptions,
    },
    {
      name: 'relationship',
      label: labels.fields.guardianRelationship,
      type: 'text',
      nullable: true,
    },
    { name: 'isPrimary', label: labels.fields.isPrimary, type: 'checkbox' },
    { name: 'isEmergency', label: labels.fields.isEmergency, type: 'checkbox' },
    { name: 'isAuthorizedPickup', label: labels.fields.isAuthorizedPickup, type: 'checkbox' },
    {
      name: 'canReceiveCommunications',
      label: labels.fields.canReceiveCommunications,
      type: 'checkbox',
    },
  ];

  async function unlink(studentId: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/students/${studentId}/guardians/${guardianId}`, {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { 'x-csrf-token': csrfToken ?? '' },
      });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message ?? labels.messages.actionFailed);
      }
      router.refresh();
    } catch (unlinkError) {
      setError(unlinkError instanceof Error ? unlinkError.message : labels.messages.actionFailed);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-4">
      <h3 className="text-lg font-semibold text-ink">{labels.fields.linkedStudents}</h3>
      {linkedStudents.length === 0 ? (
        <p className="text-sm text-ink/55">{labels.messages.noLinkedStudents}</p>
      ) : (
        <ul className="space-y-2">
          {linkedStudents.map((student) => (
            <li
              key={student.studentId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white p-3 text-sm"
            >
              <div>
                <Link
                  className="font-medium text-brand"
                  href={`/${locale}/admin/students/${student.studentId}`}
                >
                  {student.studentNumber}
                </Link>
                <span className="ms-2 text-ink">
                  {locale === 'ar' ? student.nameAr || student.nameEn : student.nameEn}
                </span>
                {student.relationship ? (
                  <span className="ms-2 text-xs text-ink/50">{student.relationship}</span>
                ) : null}
                {student.isPrimary ? (
                  <span className="ms-2 rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">
                    {labels.fields.isPrimary}
                  </span>
                ) : null}
              </div>
              {canManage ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void unlink(student.studentId)}
                  className="rounded border border-red-300 px-2 py-1 text-xs text-red-800 disabled:opacity-50"
                >
                  {labels.actions.unlink}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {canManage && studentOptions.length > 0 ? (
        <AcademicForm
          endpoint={`/api/v1/admin/guardians/${guardianId}/students`}
          method="POST"
          csrfToken={csrfToken}
          fields={fields}
          labels={{
            save: labels.actions.save,
            saved: labels.messages.saved,
            actionFailed: labels.messages.actionFailed,
            select: labels.fields.student,
            none: labels.fields.allStudents,
          }}
          submitLabel={labels.actions.linkStudent}
        />
      ) : null}
    </section>
  );
}
