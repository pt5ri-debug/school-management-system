import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { AdminConsole } from '@/components/admin-console';
import { listAudit, listBranches, listRoles, listUsers } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.title };
}

export default async function AdminPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const dictionary = getDictionary(locale);

  if (!hasPermission(context, 'security.user.view')) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <h1 className="text-2xl font-semibold text-ink">{dictionary.admin.title}</h1>
        <p className="mt-3 rounded-lg bg-red-50 p-4 text-sm text-red-800">
          {dictionary.admin.forbidden}
        </p>
      </section>
    );
  }

  const [users, roles, branches, audit] = await Promise.all([
    listUsers(context),
    hasPermission(context, 'security.role.manage') ? listRoles(context) : Promise.resolve([]),
    hasPermission(context, 'branch.view') ? listBranches(context) : Promise.resolve([]),
    hasPermission(context, 'security.audit.view') ? listAudit(context) : Promise.resolve([]),
  ]);
  const csrfToken = await getServerCsrfToken();

  return (
    <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
          {dictionary.auth.signedInAs}: {context.user.email}
        </p>
        <h1 className="mt-2 text-3xl font-semibold text-ink">{dictionary.admin.title}</h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/65">{dictionary.admin.subtitle}</p>
      </div>
      <AdminConsole
        locale={locale}
        csrfToken={csrfToken}
        currentUserId={context.user.id}
        users={users}
        roles={roles}
        audit={audit}
        labels={dictionary.admin}
        authLabels={dictionary.auth}
      />
      {branches.length > 0 ? (
        <p className="mt-6 text-xs text-ink/45">
          {dictionary.admin.branches}: {branches.map((branch) => branch.code).join(', ')}
        </p>
      ) : null}
    </section>
  );
}
