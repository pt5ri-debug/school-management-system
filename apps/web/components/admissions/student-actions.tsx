'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dictionary } from '@sms/i18n';
import { AcademicForm, type AcademicFormField } from '@/components/academic/academic-form';
import type { StudentDetail } from '@/lib/admissions/people';

type Labels = Dictionary['admin']['admissions'];

export function StudentActions({
  locale,
  student,
  csrfToken,
  labels,
  guardianOptions,
  canUpdate,
  canArchive,
  canManageGuardians,
}: {
  locale: string;
  student: StudentDetail;
  csrfToken: string | null;
  labels: Labels;
  guardianOptions: Array<{ value: string; label: string }>;
  canUpdate: boolean;
  canArchive: boolean;
  canManageGuardians: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const editFields: AcademicFormField[] = [
    { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
    { name: 'nameAr', label: labels.fields.nameAr, type: 'text', nullable: true },
    { name: 'dateOfBirth', label: labels.fields.dateOfBirth, type: 'date', required: true },
    {
      name: 'gender',
      label: labels.fields.gender,
      type: 'select',
      required: true,
      options: Object.entries(labels.genders).map(([value, label]) => ({ value, label })),
    },
    { name: 'nationality', label: labels.fields.nationality, type: 'text', nullable: true },
    { name: 'address', label: labels.fields.address, type: 'textarea', nullable: true },
    { name: 'phone', label: labels.fields.phone, type: 'text', nullable: true },
    { name: 'email', label: labels.fields.email, type: 'text', nullable: true },
    { name: 'previousSchool', label: labels.fields.previousSchool, type: 'text', nullable: true },
  ];
  const statusFields: AcademicFormField[] = [
    {
      name: 'status',
      label: labels.fields.status,
      type: 'select',
      required: true,
      options: ['ACTIVE', 'INACTIVE', 'GRADUATED', 'WITHDRAWN', 'ARCHIVED'].map((value) => ({
        value,
        label: labels.statuses[value as keyof typeof labels.statuses],
      })),
    },
    { name: 'reason', label: labels.fields.reason, type: 'textarea', nullable: true },
  ];
  const linkFields: AcademicFormField[] = [
    {
      name: 'guardianId',
      label: labels.fields.guardian,
      type: 'select',
      required: true,
      options: guardianOptions,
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

  async function unlink(guardianId: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/v1/admin/students/${student.id}/guardians/${guardianId}`, {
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
    <div className="space-y-8">
      {canUpdate ? (
        <section>
          <h3 className="mb-3 text-lg font-semibold text-ink">{labels.actions.edit}</h3>
          <AcademicForm
            endpoint={`/api/v1/admin/students/${student.id}`}
            method="PATCH"
            csrfToken={csrfToken}
            fields={editFields}
            initial={student}
            labels={{
              save: labels.actions.save,
              saved: labels.messages.saved,
              actionFailed: labels.messages.actionFailed,
              select: labels.fields.status,
              none: labels.fields.allStatuses,
            }}
            submitLabel={labels.actions.save}
          />
        </section>
      ) : null}

      {canArchive ? (
        <section>
          <h3 className="mb-3 text-lg font-semibold text-ink">{labels.actions.changeStatus}</h3>
          <AcademicForm
            endpoint={`/api/v1/admin/students/${student.id}/status`}
            method="POST"
            csrfToken={csrfToken}
            fields={statusFields}
            initial={{ status: student.status }}
            labels={{
              save: labels.actions.save,
              saved: labels.messages.saved,
              actionFailed: labels.messages.actionFailed,
              select: labels.fields.status,
              none: labels.fields.allStatuses,
            }}
            submitLabel={labels.actions.changeStatus}
          />
        </section>
      ) : null}

      <section>
        <h3 className="mb-3 text-lg font-semibold text-ink">{labels.fields.guardian}</h3>
        <div className="mb-4 space-y-2">
          {student.guardians.map((guardian) => (
            <div
              key={guardian.guardianId}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white p-3 text-sm"
            >
              <div>
                <span className="font-medium text-ink">{guardian.nameEn}</span>
                <span className="ms-2 text-xs text-ink/50">{guardian.phone}</span>
                {guardian.isPrimary ? (
                  <span className="ms-2 rounded bg-green-100 px-1.5 py-0.5 text-xs text-green-800">
                    {labels.fields.isPrimary}
                  </span>
                ) : null}
              </div>
              {canManageGuardians ? (
                <button
                  disabled={busy}
                  onClick={() => void unlink(guardian.guardianId)}
                  className="rounded border border-red-300 px-2 py-1 text-xs text-red-800"
                >
                  {labels.actions.unlink}
                </button>
              ) : null}
            </div>
          ))}
          {student.guardians.length === 0 ? (
            <p className="text-sm text-ink/55">{labels.messages.noGuardians}</p>
          ) : null}
        </div>
        {canManageGuardians && student.guardians.length === 0 && guardianOptions.length === 0 ? (
          <p className="text-sm text-ink/55">
            {labels.messages.noGuardians}{' '}
            <Link className="font-semibold text-brand" href={`/${locale}/admin/guardians`}>
              {labels.actions.createGuardian}
            </Link>
          </p>
        ) : null}
        {canManageGuardians && guardianOptions.length > 0 ? (
          <AcademicForm
            endpoint={`/api/v1/admin/students/${student.id}/guardians`}
            method="POST"
            csrfToken={csrfToken}
            fields={linkFields}
            labels={{
              save: labels.actions.save,
              saved: labels.messages.saved,
              actionFailed: labels.messages.actionFailed,
              select: labels.fields.guardian,
              none: labels.fields.allStatuses,
            }}
            submitLabel={labels.actions.linkGuardian}
          />
        ) : null}
      </section>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
    </div>
  );
}
