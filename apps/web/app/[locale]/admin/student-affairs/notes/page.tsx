import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listStudents } from '@/lib/admissions/people';
import { listNotes } from '@/lib/student-affairs/notes';
import {
  ADMINISTRATIVE_NOTE_CATEGORIES,
  ADMINISTRATIVE_NOTE_CONFIDENTIALITY,
} from '@/lib/student-affairs/constants';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';
import { AffairsForm } from '@/components/student-affairs/affairs-client';

export const dynamic = 'force-dynamic';
type PageProps = { params: Promise<{ locale: string }> };

export default async function StudentAffairsNotesPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.studentAffairs;
  if (!hasPermission(context, 'student-affairs.note.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const [result, students] = await Promise.all([
    listNotes(context, { pageSize: 50 }),
    hasPermission(context, 'student.profile.view')
      ? listStudents(context, { pageSize: 100 })
      : Promise.resolve({ items: [] }),
  ]);
  const csrfToken = await getServerCsrfToken();
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.notesTitle}</h2>
        <p className="mt-1 max-w-4xl text-sm text-ink/65">{labels.notesSubtitle}</p>
      </header>
      {hasPermission(context, 'student-affairs.note.manage') && students.items.length > 0 ? (
        <section className="rounded-2xl border border-ink/10 bg-card p-5">
          <h3 className="text-lg font-semibold text-ink">{labels.actions.addNote}</h3>
          <div className="mt-3">
            <AffairsForm
              endpoint="/api/v1/admin/student-affairs/notes"
              csrfToken={csrfToken}
              submitLabel={labels.actions.addNote}
              successMessage={labels.messages.saved}
              fields={[
                {
                  name: 'studentId',
                  label: labels.fields.student,
                  type: 'select',
                  required: true,
                  options: students.items.map((student) => ({
                    value: student.id,
                    label: `${student.studentNumber} · ${student.nameEn}`,
                  })),
                },
                {
                  name: 'category',
                  label: labels.fields.category,
                  type: 'select',
                  required: true,
                  options: ADMINISTRATIVE_NOTE_CATEGORIES.map((value) => ({ value, label: value })),
                },
                {
                  name: 'confidentiality',
                  label: labels.fields.confidentiality,
                  type: 'select',
                  options: ADMINISTRATIVE_NOTE_CONFIDENTIALITY.map((value) => ({
                    value,
                    label: value,
                  })),
                },
                { name: 'title', label: labels.fields.noteTitle, type: 'text', required: true },
                { name: 'content', label: labels.fields.content, type: 'textarea', required: true },
              ]}
            />
          </div>
        </section>
      ) : null}
      <div className="space-y-3">
        {result.items.map((note) => (
          <div key={note.id} className="rounded-2xl border border-ink/10 bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-semibold text-ink">{note.title}</p>
                <p className="text-xs text-ink/55">
                  {note.studentNumber} ·{' '}
                  {locale === 'ar' ? note.studentNameAr || note.studentNameEn : note.studentNameEn}{' '}
                  · {note.category} · {note.confidentiality}
                </p>
              </div>
              <Link
                href={`/${locale}/admin/student-affairs/records/${note.studentId}`}
                className="text-xs font-semibold text-brand"
              >
                {labels.actions.viewRecord}
              </Link>
            </div>
            <p className="mt-2 whitespace-pre-wrap text-sm text-ink/75">{note.content}</p>
            {hasPermission(context, 'student-affairs.note.manage') && !note.isArchived ? (
              <div className="mt-3 border-t border-ink/10 pt-3">
                <AffairsForm
                  compact
                  method="PATCH"
                  endpoint={`/api/v1/admin/student-affairs/notes/${note.id}`}
                  csrfToken={csrfToken}
                  submitLabel={labels.actions.archive}
                  successMessage={labels.messages.saved}
                  fields={[
                    {
                      name: 'isArchived',
                      label: labels.actions.archive,
                      type: 'checkbox',
                      defaultValue: 'true',
                    },
                  ]}
                />
              </div>
            ) : null}
          </div>
        ))}
        {result.items.length === 0 ? (
          <p className="rounded-2xl border border-ink/10 bg-card p-5 text-sm text-ink/55">
            {labels.fields.noData}
          </p>
        ) : null}
      </div>
    </div>
  );
}
