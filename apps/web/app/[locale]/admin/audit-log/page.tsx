import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { listAuditPage } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = {
  params: Promise<{ locale: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.auditTitle };
}

function param(
  query: Record<string, string | string[] | undefined>,
  name: string,
): string | undefined {
  const value = query[name];
  return typeof value === 'string' ? value : undefined;
}

export default async function AuditLogPage({ params, searchParams }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.audit.view')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const query = await searchParams;
  const search = param(query, 'search');
  const page = Math.max(1, Number(param(query, 'page') ?? '1') || 1);
  const result = await listAuditPage(context, { search, page, pageSize: 25 });
  function pageHref(nextPage: number): string {
    const next = new URLSearchParams();
    if (search) next.set('search', search);
    next.set('page', String(nextPage));
    return `/${locale}/admin/audit-log?${next.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{labels.auditTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.auditSubtitle}</p>
      </div>
      <form method="get" className="flex flex-wrap items-end gap-2">
        <label className="min-w-64 flex-1 text-xs font-medium text-ink">
          {labels.searchPlaceholder}
          <input
            name="search"
            defaultValue={search ?? ''}
            className="mt-1 w-full rounded-lg border border-ink/15 bg-white px-3 py-2 text-sm"
          />
        </label>
        <button
          type="submit"
          className="rounded-lg bg-brand px-4 py-2 text-sm font-semibold text-white"
        >
          {labels.applyFilters}
        </button>
        <Link
          href={`/${locale}/admin/audit-log`}
          className="rounded-lg border border-ink/15 px-4 py-2 text-sm"
        >
          {labels.clearFilters}
        </Link>
      </form>
      {result.items.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink/15 bg-white/50 p-8 text-center text-sm text-ink/60">
          {labels.noAudit}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
          <table className="w-full min-w-[860px] text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="p-3 text-start">{labels.action}</th>
                <th className="p-3 text-start">{labels.entity}</th>
                <th className="p-3 text-start">{labels.timestamp}</th>
                <th className="p-3 text-start">{labels.details}</th>
              </tr>
            </thead>
            <tbody>
              {result.items.map((event) => (
                <tr key={event.id} className="border-t border-ink/10 align-top">
                  <td className="p-3 font-mono text-xs">{event.action}</td>
                  <td className="p-3 text-xs">
                    {event.entityType}
                    {event.entityId ? ` · ${event.entityId.slice(0, 8)}` : ''}
                  </td>
                  <td className="p-3 text-xs">
                    {new Date(event.createdAt).toLocaleString(locale)}
                  </td>
                  <td className="max-w-md break-all p-3 text-xs text-ink/60">
                    {event.details ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex items-center justify-between text-sm text-ink/60">
        <span>
          {labels.showing} {result.items.length} {labels.of} {result.total}
        </span>
        <div className="flex items-center gap-2">
          {result.page > 1 ? (
            <Link
              href={pageHref(result.page - 1)}
              className="rounded border border-ink/15 px-3 py-1.5"
            >
              {labels.previous}
            </Link>
          ) : null}
          <span>
            {result.page} / {result.totalPages}
          </span>
          {result.page < result.totalPages ? (
            <Link
              href={pageHref(result.page + 1)}
              className="rounded border border-ink/15 px-3 py-1.5"
            >
              {labels.next}
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );
}
