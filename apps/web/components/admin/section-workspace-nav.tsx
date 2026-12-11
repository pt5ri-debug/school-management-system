'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  findSectionForPath,
  getActiveNavigationTab,
} from '@/lib/navigation/section-navigation-match';
import type {
  SectionNavigationSection,
  SectionNavigationTab,
} from '@/lib/navigation/section-navigation-types';

function tabClass(active: boolean): string {
  return `inline-flex shrink-0 items-center whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
    active ? 'bg-brand text-white shadow-sm' : 'text-ink/65 hover:bg-brand/10 hover:text-brand'
  }`;
}

export function SectionWorkspaceNav({
  locale,
  sections,
  dashboardLabel,
  workspaceLabel,
  children,
}: {
  locale: 'ar' | 'en';
  sections: SectionNavigationSection[];
  dashboardLabel: string;
  workspaceLabel: string;
  children: ReactNode;
}) {
  const pathname = usePathname() ?? `/${locale}/admin`;
  const searchParams = useSearchParams();
  const currentTab = searchParams.get('tab');

  const current = findSectionForPath(sections, pathname);
  if (!current) return <>{children}</>;

  const isWorkspace = current.workspaceHref === pathname;
  if (current.selfNavigating && !(current.showOnWorkspace && isWorkspace)) return <>{children}</>;

  const workspaceTabHref = current.workspaceHref ?? pathname;
  const tabs: SectionNavigationTab[] =
    isWorkspace && !current.tabs.some((tab) => tab.href === workspaceTabHref)
      ? [
          {
            key: 'workspace',
            href: workspaceTabHref,
            label: workspaceLabel,
          },
          ...current.tabs,
        ]
      : current.tabs;
  if (tabs.length === 0) return <>{children}</>;

  const active = getActiveNavigationTab(tabs, pathname, currentTab);

  return (
    <section className="mb-6" data-section-workspace-nav>
      <div className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h2 className="text-lg font-semibold text-ink">{current.title}</h2>
            <p className="mt-1 max-w-4xl text-xs leading-5 text-ink/55">{current.description}</p>
          </div>
          <Link
            href={`/${locale}/admin`}
            className="shrink-0 rounded-lg border border-ink/10 px-3 py-1.5 text-xs font-semibold text-ink/65 transition hover:border-brand/30 hover:text-brand"
          >
            ← {dashboardLabel}
          </Link>
        </div>
        <nav
          aria-label={current.title}
          className="overflow-x-auto overscroll-x-contain border-t border-ink/10 px-2 py-2 sm:px-3"
        >
          <ul className="flex w-max min-w-full items-center gap-1.5">
            {tabs.map((tab) => (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  aria-current={active?.key === tab.key ? 'page' : undefined}
                  className={tabClass(active?.key === tab.key)}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
      {children}
    </section>
  );
}
