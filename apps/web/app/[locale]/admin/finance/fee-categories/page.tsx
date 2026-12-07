import { listFeeCategories } from '@/lib/finance/catalog';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForm } from '@/components/finance/finance-client';
import { EmptyState, FinanceForbidden, FinanceHeader } from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function FeeCategoriesPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const page = await requireFinancePage(params, [
    'finance.fee_category.manage',
    'finance.dashboard.view',
  ]);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const categories = await listFeeCategories(context);
  return (
    <div>
      <FinanceHeader
        title={labels.nav.feeCategories}
        subtitle={labels.overview.categoriesText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.create}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/fee-categories"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.create}
          fields={[
            { name: 'code', label: labels.fields.code, required: true },
            { name: 'nameEn', label: labels.fields.nameEn, required: true },
            { name: 'nameAr', label: labels.fields.nameAr, required: true },
            { name: 'description', label: labels.fields.description, type: 'textarea' },
          ]}
        />
      </section>
      {categories.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-start text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.code}</th>
                <th className="px-3 py-2 text-start">{labels.fields.nameEn}</th>
                <th className="px-3 py-2 text-start">{labels.fields.nameAr}</th>
                <th className="px-3 py-2 text-start">{labels.fields.status}</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((category) => (
                <tr key={category.id} className="border-t border-ink/5">
                  <td className="px-3 py-2 font-mono">{category.code}</td>
                  <td className="px-3 py-2">{category.nameEn}</td>
                  <td className="px-3 py-2" dir="rtl">
                    {category.nameAr}
                  </td>
                  <td className="px-3 py-2">
                    {category.isActive ? '✓' : '—'} ({category.itemCount})
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
