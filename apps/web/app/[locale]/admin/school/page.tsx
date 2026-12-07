import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AcademicForm } from '@/components/academic/academic-form';
import { CurrencySettingsForm } from '@/components/configuration/currency-settings-form';
import { getOrganization } from '@/lib/academic/service';
import { getCurrencySettings } from '@/lib/configuration/currency';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export default async function SchoolProfilePage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const dictionary = getDictionary(locale);
  const labels = dictionary.admin.academic;
  if (!hasPermission(context, 'organization.view')) {
    return (
      <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.messages.forbidden}</p>
    );
  }
  const organization = await getOrganization(context);
  const canManageOrganization = hasPermission(context, 'organization.manage');
  const canManageCurrency = hasPermission(context, 'organization.currency.manage');
  const currencySettings = hasPermission(context, 'organization.view')
    ? await getCurrencySettings(context)
    : null;
  const csrfToken = await getServerCsrfToken();
  const rows = [
    [dictionary.auth.organizationSlug, organization.slug],
    [labels.fields.nameEn, organization.nameEn],
    [labels.fields.nameAr, organization.nameAr],
    [labels.fields.defaultLocale, organization.defaultLocale],
    [labels.fields.timeZone, organization.timeZone],
    [dictionary.auth.baseCurrency, organization.baseCurrencyCode],
    [
      dictionary.common.status,
      organization.isActive ? labels.messages.active : labels.messages.inactive,
    ],
    [labels.fields.branchesCount, String(organization.branchCount)],
  ];
  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-2xl font-semibold text-ink">{labels.schoolTitle}</h2>
        <p className="mt-1 max-w-3xl text-sm text-ink/65">{labels.schoolSubtitle}</p>
      </header>
      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <dl className="grid gap-4 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold uppercase tracking-wide text-ink/45">{label}</dt>
              <dd className="mt-1 text-sm text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {canManageOrganization ? (
        <section className="space-y-3">
          <h3 className="text-lg font-semibold text-ink">{labels.messages.organizationIdentity}</h3>
          <AcademicForm
            endpoint="/api/v1/admin/academic/organization"
            method="PATCH"
            csrfToken={csrfToken}
            fields={[
              { name: 'nameEn', label: labels.fields.nameEn, type: 'text', required: true },
              { name: 'nameAr', label: labels.fields.nameAr, type: 'text', required: true },
              {
                name: 'defaultLocale',
                label: labels.fields.defaultLocale,
                type: 'select',
                required: true,
                options: [
                  { value: 'ar', label: 'العربية' },
                  { value: 'en', label: 'English' },
                ],
              },
              {
                name: 'timeZone',
                label: labels.fields.timeZone,
                type: 'text',
                required: true,
                hint: labels.messages.timeZoneHint,
              },
            ]}
            initial={organization}
            labels={{ ...labels.actions, ...labels.messages }}
            submitLabel={labels.actions.save}
            onDoneHref={`/${locale}/admin/school`}
          />
        </section>
      ) : null}

      {currencySettings ? (
        <CurrencySettingsForm
          locale={locale}
          csrfToken={csrfToken}
          initial={currencySettings}
          labels={labels}
          canEdit={canManageCurrency}
        />
      ) : null}

      <Link
        href={`/${locale}/admin/branches`}
        className="inline-flex text-sm font-medium text-brand"
      >
        {labels.nav.branches} →
      </Link>
    </div>
  );
}
