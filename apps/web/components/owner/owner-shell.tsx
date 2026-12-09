import type { ReactNode } from 'react';
import type { Locale } from '@sms/i18n';
import { OwnerSubnav } from './owner-subnav';

export function OwnerShell({
  locale,
  title,
  subtitle,
  children,
}: {
  locale: Locale;
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <OwnerSubnav locale={locale} />
      <header className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">OWNER</p>
        <h2 className="mt-2 text-2xl font-semibold text-ink">{title}</h2>
        <p className="mt-2 max-w-4xl text-sm leading-6 text-ink/60">{subtitle}</p>
      </header>
      {children}
    </div>
  );
}
