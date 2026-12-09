import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { getServerSession } from '@/lib/security/server-context';
import { SecurityError } from '@/lib/security/errors';
import { getSystemWorkspace } from '@/lib/dashboard/system';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).dashboard.systemTitle };
}

function bytes(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  if (value < 1024 * 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  return `${(value / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export default async function SystemWorkspacePage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) redirect(`/${locale}/login`);
  const labels = getDictionary(locale).dashboard;
  let workspace;
  try {
    workspace = await getSystemWorkspace(context);
  } catch (error) {
    if (error instanceof SecurityError && (error.status === 403 || error.status === 404)) {
      return (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
          <h2 className="text-lg font-semibold text-rose-900">{labels.accessDenied}</h2>
          <p className="mt-2 text-sm text-rose-800">{error.message}</p>
          <Link
            href={`/${locale}/admin`}
            className="mt-4 inline-block text-sm font-semibold text-rose-900 underline"
          >
            {labels.nav.dashboard}
          </Link>
        </div>
      );
    }
    throw error;
  }
  return (
    <div className="space-y-6">
      <section className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
          {labels.systemTitle}
        </p>
        <h2 className="mt-2 text-2xl font-semibold text-ink">
          {locale === 'ar' ? workspace.organization.nameAr : workspace.organization.nameEn}
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-ink/60">{labels.systemSubtitle}</p>
        <div className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div className="rounded-xl bg-brand/10 px-4 py-3">
            <p className="text-xs text-ink/50">{labels.system.version}</p>
            <p className="mt-1 font-semibold text-ink">{workspace.version}</p>
          </div>
          <div className="rounded-xl bg-brand/10 px-4 py-3">
            <p className="text-xs text-ink/50">{labels.system.environment}</p>
            <p className="mt-1 font-semibold text-ink">{workspace.environment}</p>
          </div>
          <div className="rounded-xl bg-brand/10 px-4 py-3">
            <p className="text-xs text-ink/50">{labels.system.migrationStatus}</p>
            <p className="mt-1 font-semibold text-ink">
              {workspace.migrationStatus === 'AVAILABLE' ? labels.available : labels.unavailable}
            </p>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.health}</h3>
          {workspace.health ? (
            <>
              <p className="mt-2 text-sm text-ink/60">
                {labels.status[
                  workspace.health.health.status.toLowerCase() as keyof typeof labels.status
                ] ?? workspace.health.health.status}
              </p>
              <ul className="mt-4 divide-y divide-ink/10 text-sm">
                {workspace.health.health.components.map((component) => (
                  <li key={component.key} className="flex items-start justify-between gap-3 py-2">
                    <span>
                      <span className="font-medium text-ink">{component.key}</span>
                      {component.reasonEn ? (
                        <span className="mt-1 block text-xs text-ink/50">
                          {locale === 'ar'
                            ? (component.reasonAr ?? component.reasonEn)
                            : component.reasonEn}
                        </span>
                      ) : null}
                    </span>
                    <span className="shrink-0 rounded-full bg-ink/5 px-2 py-1 text-xs font-semibold">
                      {component.status}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-sm text-ink/50">{labels.system.noHealth}</p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Link
              href={`/${locale}/admin/monitoring`}
              className="rounded-xl bg-brand px-3 py-2 text-sm font-semibold text-white"
            >
              {labels.system.openMonitoring}
            </Link>
            <Link
              href={`/${locale}/admin/audit-log`}
              className="rounded-xl border border-ink/10 px-3 py-2 text-sm font-semibold text-ink/70"
            >
              {labels.system.openAudit}
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.userSummary}</h3>
          {workspace.userSummary ? (
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-xl border border-ink/10 p-3">
                <p className="text-xs text-ink/50">Total users</p>
                <p className="mt-1 text-xl font-semibold">{workspace.userSummary.counts.total}</p>
              </div>
              <div className="rounded-xl border border-ink/10 p-3">
                <p className="text-xs text-ink/50">Active users</p>
                <p className="mt-1 text-xl font-semibold">{workspace.userSummary.counts.active}</p>
              </div>
              <div className="rounded-xl border border-ink/10 p-3">
                <p className="text-xs text-ink/50">Locked users</p>
                <p className="mt-1 text-xl font-semibold">{workspace.userSummary.counts.locked}</p>
              </div>
              <div className="rounded-xl border border-ink/10 p-3">
                <p className="text-xs text-ink/50">Audit events</p>
                <p className="mt-1 text-xl font-semibold">
                  {workspace.auditEvents.toLocaleString(locale)}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-sm text-ink/50">{labels.noPermission}</p>
          )}
          <p className="mt-4 text-xs text-ink/45">
            {labels.system.configurationChanges}:{' '}
            {workspace.configurationChanges.toLocaleString(locale)}
          </p>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.database}</h3>
          {workspace.database ? (
            <ul className="mt-3 space-y-2 text-sm text-ink/65">
              <li>
                Status: <strong>{workspace.database.status}</strong>
              </li>
              <li>Engine: {workspace.database.engine}</li>
              <li>Version: {workspace.database.version ?? '—'}</li>
              <li>Journal: {workspace.database.journalMode ?? '—'}</li>
              <li>Migrations: {workspace.database.appliedMigrations ?? '—'}</li>
              <li>Size: {bytes(workspace.database.databaseBytes)}</li>
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink/50">{labels.noPermission}</p>
          )}
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.storage}</h3>
          {workspace.storage ? (
            <ul className="mt-3 space-y-2 text-sm text-ink/65">
              <li>
                Status: <strong>{workspace.storage.status}</strong>
              </li>
              <li>
                Available: {workspace.storage.available ? labels.available : labels.unavailable}
              </li>
              <li>Documents: {workspace.storage.documentCount.toLocaleString(locale)}</li>
              <li>Used: {bytes(workspace.storage.totalDocumentBytes)}</li>
              <li>Disk free: {bytes(workspace.storage.diskFreeBytes)}</li>
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink/50">{labels.noPermission}</p>
          )}
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.backup}</h3>
          {workspace.backup ? (
            <ul className="mt-3 space-y-2 text-sm text-ink/65">
              <li>
                Status: <strong>{workspace.backup.status}</strong>
              </li>
              <li>
                Destination:{' '}
                {workspace.backup.destinationAvailable ? labels.available : labels.unavailable}
              </li>
              <li>
                {labels.system.lastBackup}:{' '}
                {workspace.backup.lastSuccessAt
                  ? new Date(workspace.backup.lastSuccessAt).toLocaleString(locale)
                  : '—'}
              </li>
              <li>
                Age:{' '}
                {workspace.backup.backupAgeHours === null
                  ? '—'
                  : `${workspace.backup.backupAgeHours}h`}
              </li>
              <li>
                Overdue: {workspace.backup.overdue ? labels.status.warning : labels.status.healthy}
              </li>
            </ul>
          ) : (
            <p className="mt-3 text-sm text-ink/50">{labels.noPermission}</p>
          )}
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.migrations}</h3>
          {workspace.migrations.length === 0 ? (
            <p className="mt-3 text-sm text-ink/50">{labels.system.migrationUnavailable}</p>
          ) : (
            <ul className="mt-3 max-h-80 divide-y divide-ink/10 overflow-y-auto text-xs">
              {workspace.migrations.map((migration) => (
                <li key={migration.name} className="py-2">
                  <p className="font-medium text-ink/75">{migration.name}</p>
                  <p className="mt-1 text-ink/45">
                    {migration.rolledBackAt
                      ? 'ROLLED BACK'
                      : migration.finishedAt
                        ? 'APPLIED'
                        : 'PENDING'}
                    {migration.finishedAt
                      ? ` · ${new Date(migration.finishedAt).toLocaleString(locale)}`
                      : ''}
                  </p>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-xs text-ink/45">{labels.system.migrationsHint}</p>
        </section>
        <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-ink">{labels.system.criticalActions}</h3>
          <ul className="mt-3 space-y-2 text-sm">
            <li>
              <Link
                href={`/${locale}/admin/settings`}
                className="font-semibold text-brand hover:underline"
              >
                {labels.system.openSettings}
              </Link>
            </li>
            <li>
              <Link
                href={`/${locale}/admin/audit-log`}
                className="font-semibold text-brand hover:underline"
              >
                {labels.system.openAudit}
              </Link>
            </li>
            <li className="text-ink/60">
              {labels.system.backupProcedure}: docs/operations/backup-and-restore.md
            </li>
            <li className="text-ink/60">
              {labels.system.startupProcedure}: docs/operations/startup-and-shutdown.md
            </li>
          </ul>
          <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
            {workspace.maintenance?.active
              ? labels.system.maintenanceActive
              : labels.system.maintenanceInactive}
          </p>
        </section>
      </div>

      <section className="rounded-2xl border border-ink/10 bg-card p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-ink">{labels.owner.notes}</h3>
        <ul className="mt-3 space-y-2 text-sm text-ink/60">
          {workspace.notes.map((note) => (
            <li key={note}>• {note}</li>
          ))}
        </ul>
      </section>
    </div>
  );
}
