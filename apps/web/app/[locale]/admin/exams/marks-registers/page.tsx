import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listMarkRegisters } from '@/lib/exams/workflow';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function MarkRegistersPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const ui = dictionary.admin.exams.management;
  if (!hasPermission(context, 'exam.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{ui.messages.forbidden}</p>;
  }
  const registers = await listMarkRegisters(context);
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{ui.marksEntryTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{ui.marksEntrySubtitle}</p>
      </header>
      <section className="overflow-x-auto rounded-2xl border border-ink/10 bg-card">
        <table className="min-w-full text-sm">
          <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
            <tr>
              <th className="px-4 py-3 text-start">{ui.fields.exam}</th>
              <th className="px-4 py-3 text-start">{ui.fields.subject}</th>
              <th className="px-4 py-3 text-start">{ui.fields.section}</th>
              <th className="px-4 py-3 text-start">{ui.fields.date}</th>
              <th className="px-4 py-3 text-start">{ui.fields.entered}</th>
              <th className="px-4 py-3 text-start">{ui.fields.registerStatus}</th>
              <th className="px-4 py-3 text-start">{ui.actions.select}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-ink/5">
            {registers.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-ink/55" colSpan={7}>
                  {ui.messages.noRegisters}
                </td>
              </tr>
            ) : (
              registers.map((register) => (
                <tr key={register.id}>
                  <td className="px-4 py-3 font-medium">{register.examCode}</td>
                  <td className="px-4 py-3">{register.subjectNameEn}</td>
                  <td className="px-4 py-3">{register.sectionNameEn}</td>
                  <td className="px-4 py-3">{register.examDate.toISOString().slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    {register.enteredCount}/{register.expectedCount}
                  </td>
                  <td className="px-4 py-3">
                    {(ui.statuses as Record<string, string>)[register.status] ?? register.status}
                  </td>
                  <td className="px-4 py-3">
                    <Link
                      href={`/${locale}/admin/exams/marks-registers/${register.id}`}
                      className="text-brand underline"
                    >
                      {ui.actions.select}
                    </Link>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
