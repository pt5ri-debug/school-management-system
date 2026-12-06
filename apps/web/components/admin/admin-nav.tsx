import Link from 'next/link';
import type { Dictionary, Locale } from '@sms/i18n';

export function AdminNav({
  locale,
  labels,
  canManageRoles,
  canAudit,
  canManageSessions,
  canManageProfiles,
}: {
  locale: Locale;
  labels: Dictionary['admin']['userAdmin'];
  canManageRoles: boolean;
  canAudit: boolean;
  canManageSessions: boolean;
  canManageProfiles: boolean;
}) {
  const links = [
    { href: `/${locale}/admin`, label: labels.nav.dashboard },
    { href: `/${locale}/admin/users`, label: labels.nav.users },
    ...(canManageRoles
      ? [
          { href: `/${locale}/admin/roles`, label: labels.nav.roles },
          { href: `/${locale}/admin/permissions`, label: labels.nav.permissions },
        ]
      : []),
    { href: `/${locale}/admin/branch-access`, label: labels.nav.branchAccess },
    ...(canManageSessions
      ? [{ href: `/${locale}/admin/sessions`, label: labels.nav.sessions }]
      : []),
    ...(canManageProfiles
      ? [{ href: `/${locale}/admin/profiles`, label: labels.nav.profiles }]
      : []),
    ...(canAudit ? [{ href: `/${locale}/admin/audit-log`, label: labels.nav.auditLog }] : []),
  ];
  return (
    <nav
      aria-label={labels.nav.dashboard}
      className="mb-8 flex flex-wrap gap-2 border-b border-ink/10 pb-4"
    >
      {links.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="rounded-lg border border-ink/10 bg-white/60 px-3 py-1.5 text-sm text-ink/75 transition hover:border-brand/30 hover:text-brand"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
