'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { Locale } from '@sms/i18n';
import { ownerLabels } from './labels';

export function OwnerSubnav({ locale }: { locale: Locale }) {
  const labels = ownerLabels(locale);
  const pathname = usePathname();
  const links = [
    { href: `/${locale}/admin/owner`, label: labels.dashboard },
    { href: `/${locale}/admin/owner/approvals`, label: labels.approvals },
    { href: `/${locale}/admin/owner/budgets`, label: labels.budgets },
    { href: `/${locale}/admin/owner/decisions`, label: labels.decisions },
    { href: `/${locale}/admin/owner/delegations`, label: labels.delegations },
    { href: `/${locale}/admin/owner/authority`, label: labels.authority },
    { href: `/${locale}/admin/owner/oversight`, label: labels.oversight },
    { href: `/${locale}/admin/owner/history`, label: labels.history },
    { href: `/${locale}/admin/owner/settings`, label: labels.settings },
  ];
  return (
    <nav className="flex flex-wrap gap-2 rounded-2xl border border-ink/10 bg-card p-2 text-sm shadow-sm">
      {links.map((link) => {
        const active =
          pathname === link.href ||
          (link.href !== `/${locale}/admin/owner` && pathname.startsWith(`${link.href}/`));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={active ? 'page' : undefined}
            className={`rounded-xl px-3 py-2 font-medium transition ${
              active ? 'bg-brand text-white' : 'text-ink/70 hover:bg-brand/10 hover:text-brand'
            }`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
