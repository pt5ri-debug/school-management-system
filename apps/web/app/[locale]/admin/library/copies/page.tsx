import { listCopies } from '@/lib/library/copies';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { displayTitle, first, formatDate, statusTone } from '@/lib/library/page-utils';
import { LibraryActionButton, LibraryActionForm } from '@/components/library/library-client';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryCopiesPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.copiesView]);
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
  const result = await listCopies(context, {
    branchId,
    q: first(query.q),
    status: first(query.status),
    pageSize: 100,
  });
  const libraries = options.libraries.filter((library) => library.branchId === branchId);
  const titles = options.titles.map((title) => ({
    value: title.id,
    label: displayTitle(title, locale),
  }));

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="copies" />
      <LibraryPageHeader title={t.copiesTitle} subtitle={t.copiesSubtitle} />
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
            {Object.entries(t.statuses.copy).map(([status, label]) => (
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
        endpoint="/api/v1/admin/library/copies"
        csrfToken={csrfToken ?? ''}
        submitLabel={t.actions.create}
        successMessage={t.messages.created}
        hidden={{ branchId }}
        columns={3}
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
            name: 'titleId',
            label: t.labels.title,
            type: 'select',
            required: true,
            options: titles,
          },
          { name: 'copyNumber', label: t.labels.copyNumber },
          { name: 'barcode', label: t.labels.barcode },
          { name: 'shelfLocation', label: t.labels.shelfLocation },
          {
            name: 'condition',
            label: t.labels.condition,
            type: 'select',
            defaultValue: 'GOOD',
            options: Object.entries(t.statuses.condition).map(([value, label]) => ({
              value,
              label,
            })),
          },
          {
            name: 'status',
            label: t.labels.status,
            type: 'select',
            defaultValue: 'AVAILABLE',
            options: Object.entries(t.statuses.copy).map(([value, label]) => ({ value, label })),
          },
          { name: 'acquisitionCostMinor', label: t.labels.acquisitionCostMinor, type: 'number' },
          { name: 'notes', label: t.labels.notes, type: 'textarea' },
        ]}
      />
      <LibraryTable
        columns={[
          t.labels.barcode,
          t.labels.title,
          t.labels.copyNumber,
          t.labels.shelfLocation,
          t.labels.condition,
          t.labels.status,
          t.labels.date,
          t.actions.update,
        ]}
        rows={result.items.map((copy) => [
          <span key="barcode" className="font-mono text-xs">
            {copy.barcode}
          </span>,
          <span key="title">{displayTitle(copy.title, locale)}</span>,
          copy.copyNumber,
          copy.shelfLocation ?? '—',
          <StatusPill
            key="condition"
            label={
              t.statuses.condition[copy.condition as keyof typeof t.statuses.condition] ??
              copy.condition
            }
            tone={statusTone(copy.condition)}
          />,
          <StatusPill
            key="status"
            label={t.statuses.copy[copy.status as keyof typeof t.statuses.copy] ?? copy.status}
            tone={statusTone(copy.status)}
          />,
          formatDate(copy.createdAt),
          <div key="actions" className="flex flex-wrap gap-1">
            <LibraryActionButton
              endpoint={`/api/v1/admin/library/copies/${copy.id}`}
              label={t.statuses.copy.AVAILABLE}
              csrfToken={csrfToken ?? ''}
              body={{ status: 'AVAILABLE', reason: 'Manual inventory update' }}
              tone="green"
              successMessage={t.messages.saved}
            />
            <LibraryActionButton
              endpoint={`/api/v1/admin/library/copies/${copy.id}`}
              label={t.statuses.copy.WITHDRAWN}
              csrfToken={csrfToken ?? ''}
              body={{ status: 'WITHDRAWN', reason: 'Withdrawn from circulation' }}
              tone="red"
              successMessage={t.messages.saved}
            />
          </div>,
        ])}
        empty={t.messages.noCopies}
      />
    </section>
  );
}
