import { listFeeItems } from '@/lib/finance/catalog';
import { getFinanceOptions, categoryOptions } from '@/lib/finance/page-options';
import { requireFinancePage } from '@/lib/finance/page-auth';
import { FinanceForm } from '@/components/finance/finance-client';
import { EmptyState, FinanceForbidden, FinanceHeader } from '@/components/finance/finance-ui';

export const dynamic = 'force-dynamic';

export default async function FeeItemsPage({ params }: { params: Promise<{ locale: string }> }) {
  const page = await requireFinancePage(params, [
    'finance.fee_item.manage',
    'finance.dashboard.view',
  ]);
  if (!page.allowed)
    return <FinanceForbidden message={page.dictionary.admin.finance.messages.forbidden} />;
  const { locale, context, dictionary, csrfToken } = page;
  const labels = dictionary.admin.finance;
  const [items, options] = await Promise.all([listFeeItems(context), getFinanceOptions(context)]);
  return (
    <div>
      <FinanceHeader
        title={labels.nav.feeItems}
        subtitle={labels.overview.categoriesText}
        locale={locale}
        labels={labels}
      />
      <section className="mb-8 rounded-2xl border border-ink/10 bg-white p-5">
        <h3 className="mb-4 text-lg font-semibold">{labels.actions.create}</h3>
        <FinanceForm
          endpoint="/api/v1/admin/finance/fee-items"
          csrfToken={csrfToken}
          successMessage={labels.messages.saved}
          errorMessage={labels.messages.actionFailed}
          submitLabel={labels.actions.create}
          fields={[
            {
              name: 'categoryId',
              label: labels.fields.category,
              type: 'select',
              required: true,
              options: categoryOptions(options, locale),
            },
            { name: 'code', label: labels.fields.code, required: true },
            { name: 'nameEn', label: labels.fields.nameEn, required: true },
            { name: 'nameAr', label: labels.fields.nameAr, required: true },
            { name: 'description', label: labels.fields.description, type: 'textarea' },
          ]}
        />
      </section>
      {items.length === 0 ? (
        <EmptyState message={labels.messages.noData} />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-white">
          <table className="min-w-full text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-ink/60">
              <tr>
                <th className="px-3 py-2 text-start">{labels.fields.code}</th>
                <th className="px-3 py-2 text-start">{labels.fields.nameEn}</th>
                <th className="px-3 py-2 text-start">{labels.fields.nameAr}</th>
                <th className="px-3 py-2 text-start">{labels.fields.category}</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item.id} className="border-t border-ink/5">
                  <td className="px-3 py-2 font-mono">{item.code}</td>
                  <td className="px-3 py-2">{item.nameEn}</td>
                  <td className="px-3 py-2" dir="rtl">
                    {item.nameAr}
                  </td>
                  <td className="px-3 py-2">
                    {locale === 'ar' ? item.categoryNameAr : item.categoryNameEn}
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
