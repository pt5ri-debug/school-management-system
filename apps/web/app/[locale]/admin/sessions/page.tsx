import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getDictionary, isLocale } from '@sms/i18n';
import { SessionRevokeButton } from '@/components/admin/session-revoke-button';
import { listAllSessions } from '@/lib/security/admin';
import { hasPermission } from '@/lib/security/authorization';
import { getServerCsrfToken, getServerSession } from '@/lib/security/server-context';

export const dynamic = 'force-dynamic';

type PageProps = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { locale } = await params;
  if (!isLocale(locale)) return {};
  return { title: getDictionary(locale).admin.userAdmin.sessionsTitle };
}

export default async function SessionsPage({ params }: PageProps) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const context = await getServerSession();
  if (!context) return null;
  const labels = getDictionary(locale).admin.userAdmin;
  if (!hasPermission(context, 'security.session.manage')) {
    return <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800">{labels.forbidden}</p>;
  }
  const [sessions, csrfToken] = await Promise.all([listAllSessions(context), getServerCsrfToken()]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold text-ink">{labels.sessionsTitle}</h2>
        <p className="mt-1 text-sm text-ink/60">{labels.sessionsSubtitle}</p>
      </div>
      {sessions.length === 0 ? (
        <p className="rounded-xl border border-dashed border-ink/15 bg-white/50 p-8 text-center text-sm text-ink/60">
          {labels.noSessions}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-ink/10 bg-card shadow-sm">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-ink/5 text-xs uppercase tracking-wide text-ink/55">
              <tr>
                <th className="p-3 text-start">{labels.user}</th>
                <th className="p-3 text-start">{labels.lastSeen}</th>
                <th className="p-3 text-start">{labels.expires}</th>
                <th className="p-3 text-start">{labels.ipAddress}</th>
                <th className="p-3 text-start">{labels.userAgent}</th>
                <th className="p-3 text-start">{labels.revoke}</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((session) => (
                <tr key={session.id} className="border-t border-ink/10 align-top">
                  <td className="p-3">
                    <div className="font-medium">{session.user.nameEn}</div>
                    <div className="text-xs text-ink/50">{session.user.email}</div>
                  </td>
                  <td className="p-3 text-xs">
                    {new Date(session.lastSeenAt).toLocaleString(locale)}
                  </td>
                  <td className="p-3 text-xs">
                    {new Date(session.idleExpiresAt).toLocaleString(locale)}
                  </td>
                  <td className="p-3 text-xs">{session.ipAddress ?? '—'}</td>
                  <td className="max-w-xs truncate p-3 text-xs text-ink/60">
                    {session.userAgent ?? '—'}
                  </td>
                  <td className="p-3 text-xs">
                    <SessionRevokeButton
                      sessionId={session.id}
                      csrfToken={csrfToken}
                      label={labels.revoke}
                      confirmLabel={labels.confirmRevoke}
                    />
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
