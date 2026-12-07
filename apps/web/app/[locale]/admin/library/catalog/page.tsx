import Link from 'next/link';
import { getBookTitle, listBookTitles } from '@/lib/library/catalog';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireLibraryPage } from '@/lib/library/page-auth';
import { getLibraryPageOptions } from '@/lib/library/page-options';
import { displayTitle, first } from '@/lib/library/page-utils';
import { LibraryActionForm } from '@/components/library/library-client';
import {
  LibraryHeader,
  LibraryPageHeader,
  LibraryTable,
  StatusPill,
} from '@/components/library/library-ui';

export const dynamic = 'force-dynamic';

export default async function LibraryCatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const auth = await requireLibraryPage(params, [LIBRARY_PERMISSIONS.catalogView]);
  if (!auth.allowed)
    return (
      <p className="p-6 text-sm text-rose-700">
        {auth.dictionary.admin.library.messages.forbidden}
      </p>
    );
  const { locale, context, dictionary, csrfToken } = auth;
  const t = dictionary.admin.library;
  const query = await searchParams;
  const q = first(query.q);
  const categoryId = first(query.categoryId);
  const editId = first(query.edit);
  const options = await getLibraryPageOptions(context);
  const result = await listBookTitles(context, { q, categoryId, pageSize: 100 });
  const editTitle = editId ? await getBookTitle(context, editId) : null;
  const currencies = options.currencies.map((row) => ({
    value: row.currencyCode,
    label: row.currencyCode,
  }));

  return (
    <section className="space-y-6">
      <LibraryHeader locale={locale} dictionary={dictionary} context={context} active="catalog" />
      <LibraryPageHeader title={t.catalogTitle} subtitle={t.catalogSubtitle} />
      <form
        method="get"
        className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4"
      >
        <label className="text-xs font-medium text-slate-600">
          {t.labels.q}
          <input
            name="q"
            defaultValue={q ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          {t.labels.category}
          <select
            name="categoryId"
            defaultValue={categoryId ?? ''}
            className="mt-1 block rounded-md border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">—</option>
            {options.categories.map((category) => (
              <option key={category.id} value={category.id}>
                {locale === 'ar' ? category.nameAr : category.nameEn}
              </option>
            ))}
          </select>
        </label>
        <button className="rounded-md bg-slate-900 px-3 py-2 text-sm font-semibold text-white">
          {t.actions.search}
        </button>
        {editTitle ? (
          <Link
            href={`/${locale}/admin/library/catalog`}
            className="text-sm text-slate-600 underline"
          >
            {t.actions.cancel}
          </Link>
        ) : null}
      </form>
      <LibraryActionForm
        endpoint={
          editTitle
            ? `/api/v1/admin/library/catalog/${editTitle.id}`
            : '/api/v1/admin/library/catalog'
        }
        method={editTitle ? 'PATCH' : 'POST'}
        csrfToken={csrfToken ?? ''}
        submitLabel={editTitle ? t.actions.update : t.actions.create}
        successMessage={t.messages.saved}
        hidden={editTitle ? { id: editTitle.id } : undefined}
        columns={3}
        fields={[
          { name: 'isbn', label: t.labels.isbn, defaultValue: editTitle?.isbn ?? '' },
          {
            name: 'titleEn',
            label: t.labels.titleEn,
            required: true,
            defaultValue: editTitle?.titleEn ?? '',
          },
          {
            name: 'titleAr',
            label: t.labels.titleAr,
            required: true,
            defaultValue: editTitle?.titleAr ?? '',
          },
          {
            name: 'authorsText',
            label: t.labels.authors,
            defaultValue: editTitle?.authors.map((link) => link.author.nameEn).join(', ') ?? '',
          },
          {
            name: 'publishersText',
            label: t.labels.publishers,
            defaultValue:
              editTitle?.publishers.map((link) => link.publisher.nameEn).join(', ') ?? '',
          },
          {
            name: 'categoriesText',
            label: t.labels.categories,
            defaultValue: editTitle?.categories.map((link) => link.category.code).join(', ') ?? '',
            help: 'Comma-separated category codes',
          },
          {
            name: 'keywordsText',
            label: t.labels.keywords,
            defaultValue:
              editTitle?.keywords.map((link) => link.keyword.keywordEn).join(', ') ?? '',
          },
          {
            name: 'languageCode',
            label: t.labels.languageCode,
            defaultValue: editTitle?.languageCode ?? '',
          },
          {
            name: 'publicationYear',
            label: t.labels.publicationYear,
            type: 'number',
            defaultValue: editTitle?.publicationYear ?? '',
          },
          { name: 'edition', label: t.labels.edition, defaultValue: editTitle?.edition ?? '' },
          {
            name: 'classificationCode',
            label: t.labels.classificationCode,
            defaultValue: editTitle?.classificationCode ?? '',
          },
          {
            name: 'shelfLocation',
            label: t.labels.shelfLocation,
            defaultValue: editTitle?.shelfLocation ?? '',
          },
          {
            name: 'acquisitionCostMinor',
            label: t.labels.acquisitionCostMinor,
            type: 'number',
            defaultValue: editTitle?.acquisitionCostMinor ?? '',
          },
          {
            name: 'currencyCode',
            label: t.labels.currencyCode,
            type: 'select',
            defaultValue: editTitle?.currencyCode ?? '',
            options: currencies,
          },
          {
            name: 'descriptionEn',
            label: t.labels.descriptionEn,
            type: 'textarea',
            defaultValue: editTitle?.descriptionEn ?? '',
          },
          {
            name: 'descriptionAr',
            label: t.labels.descriptionAr,
            type: 'textarea',
            defaultValue: editTitle?.descriptionAr ?? '',
          },
          {
            name: 'notes',
            label: t.labels.notes,
            type: 'textarea',
            defaultValue: editTitle?.notes ?? '',
          },
        ]}
      />
      <LibraryTable
        columns={[
          t.labels.title,
          t.labels.authors,
          t.labels.categories,
          t.labels.total,
          t.labels.available,
          t.labels.status,
          t.actions.update,
        ]}
        rows={result.items.map((title) => [
          <div key="title">
            <p className="font-medium text-slate-900">{displayTitle(title, locale)}</p>
            <p className="text-xs text-slate-500">
              {title.classificationCode ?? ''}{' '}
              {title.shelfLocation ? `· ${title.shelfLocation}` : ''}
            </p>
          </div>,
          title.authors.map((link) => link.author.nameEn).join(', ') || '—',
          title.categories.map((link) => link.category.code).join(', ') || '—',
          title.copies.length,
          title.copies.filter((copy) => copy.status === 'AVAILABLE').length,
          <StatusPill
            key="status"
            label={title.isActive ? t.labels.active : t.labels.inactive}
            tone={title.isActive ? 'green' : 'slate'}
          />,
          <Link
            key="edit"
            href={`/${locale}/admin/library/catalog?edit=${title.id}`}
            className="text-xs font-semibold text-slate-700 underline"
          >
            {t.actions.update}
          </Link>,
        ])}
        empty={t.messages.noCatalog}
      />
    </section>
  );
}
