import { listBorrowers } from '@/lib/library/borrowers';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { first, formatDate, statusTone } from '@/lib/library/page-utils';
import { LibraryActionButton, LibraryActionForm } from '@/components/library/library-client';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryBorrowersPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.borrowersView]);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.library.messages.forbidden}
      </p>
    );
  const { locale, context, dictionary, csrfToken } = auth;
  const t = dictionary.admin.library;
  const query = await searchParams;
  const options = await getLibraryPageOptions(context);
  const branchId = first(query.branchId) ?? options.branches[0]?.id;
  if (!branchId) return <p className="p-6 text-sm text-slate-600">{t.messages.selectBranch}</p>;
  const result = await listBorrowers(context, {
    branchId,
    q: first(query.q),
    status: first(query.status),
    pageSize: 100,
  });
  const libraries = options.libraries.filter((library) => library.branchId === branchId);
  const students = options.students.filter((student) => student.branchId === branchId);
  const staff = options.staff;

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="borrowers" />
      <LibraryPageHeader title={t.borrowersTitle} subtitle={t.borrowersSubtitle} />
      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <label className="text-xs font-medium text-slate-600">
          {t.labels.branch}
          <select
            name="branchId"
            defaultValue={branchId}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            {options.branches.map((branch) => (
              <option key={branch.id} value={branch.id}>
                {locale === 'ar' ? branch.nameAr : branch.nameEn}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.q}
          <input
            name="q"
            defaultValue={first(query.q) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.status}
          <select
            name="status"
            defaultValue={first(query.status) ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {Object.entries(t.statuses.borrower).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
      </form>
      <LibraryActionForm
        endpoint="/api/v1/admin/library/borrowers"
        csrfToken={csrfToken ?? ''}
        submitLabel={t.actions.create}
        successMessage={t.messages.created}
        hidden={{ branchId }}
        columns={2}
        fields={[
          {
            name: 'libraryId',
            label: t.labels.library,
            type: 'select',
            required: true,
            options: libraries.map((library) => ({
              value: library.id,
              label: locale === 'ar' ? library.nameAr : library.nameEn,
            })),
          },
          {
            name: 'borrowerType',
            label: t.labels.borrowerType,
            type: 'select',
            required: true,
            defaultValue: 'STUDENT',
            options: [
              { value: 'STUDENT', label: t.labels.student },
              { value: 'STAFF', label: t.labels.staff },
              { value: 'OTHER', label: t.labels.other },
            ],
          },
          {
            name: 'studentId',
            label: t.labels.student,
            type: 'select',
            options: students.map((student) => ({
              value: student.id,
              label: `${student.studentNumber} — ${locale === 'ar' ? (student.personProfile.nameAr ?? student.personProfile.nameEn) : student.personProfile.nameEn}`,
            })),
          },
          {
            name: 'userId',
            label: t.labels.staff,
            type: 'select',
            options: staff.map((user) => ({
              value: user.id,
              label: `${user.nameEn}${user.employeeNumber ? ` (${user.employeeNumber})` : ''}`,
            })),
          },
          { name: 'notes', label: t.labels.notes, type: 'textarea' },
        ]}
      />
      <LibraryTable
        columns={[
          t.labels.borrower,
          t.labels.library,
          t.labels.borrowerType,
          t.labels.status,
          t.labels.date,
          t.actions.update,
        ]}
        rows={result.items.map((borrower) => [
          <div key="borrower">
            <p className="font-medium text-slate-900">
              {borrower.student
                ? `${borrower.student.studentNumber} — ${locale === 'ar' ? (borrower.student.personProfile.nameAr ?? borrower.student.personProfile.nameEn) : borrower.student.personProfile.nameEn}`
                : (borrower.userId ?? borrower.id)}
            </p>
            <p className="text-xs text-slate-500">
              {borrower.student ? t.labels.student : t.labels.staff}
            </p>
          </div>,
          locale === 'ar' ? borrower.library.nameAr : borrower.library.nameEn,
          borrower.borrowerType,
          <StatusPill
            key="status"
            label={
              t.statuses.borrower[borrower.status as keyof typeof t.statuses.borrower] ??
              borrower.status
            }
            tone={statusTone(borrower.status)}
          />,
          formatDate(borrower.createdAt),
          <div key="actions" className="flex flex-wrap gap-1">
            <LibraryActionButton
              endpoint={`/api/v1/admin/library/borrowers/${borrower.id}`}
              label={t.statuses.borrower.ACTIVE}
              csrfToken={csrfToken ?? ''}
              body={{ status: 'ACTIVE', reason: 'Borrower reinstated' }}
              tone="green"
              successMessage={t.messages.saved}
            />
            <LibraryActionButton
              endpoint={`/api/v1/admin/library/borrowers/${borrower.id}`}
              label={t.statuses.borrower.SUSPENDED}
              csrfToken={csrfToken ?? ''}
              body={{ status: 'SUSPENDED', reason: 'Suspended by library staff' }}
              tone="red"
              successMessage={t.messages.saved}
            />
          </div>,
        ])}
        empty={t.messages.noBorrowers}
      />
    </section>
  );
}
