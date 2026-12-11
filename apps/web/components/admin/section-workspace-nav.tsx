'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import {
  findSectionForPath,
  isNavigationTabActive,
} from '@/lib/navigation/section-navigation-match';
import type { SectionNavigationSection } from '@/lib/navigation/section-navigation-types';

export function SectionWorkspaceNav({
  locale,
  sections,
  dashboardLabel,
  workspaceLabel,
}: {
  locale: 'ar' | 'en';
  sections: SectionNavigationSection[];
  dashboardLabel: string;
  workspaceLabel: string;
}) {
  const pathname = usePathname() ?? `/${locale}/admin`;
  const searchParams = useSearchParams();
  const currentTab = searchParams.get('tab');

  const current = findSectionForPath(sections, pathname);
  if (!current) return null;

  const isWorkspace = current.workspaceHref === pathname;
  if (current.selfNavigating && !(current.showOnWorkspace && isWorkspace)) return null;

  const tabs = isWorkspace
    ? [
        {
          key: 'workspace',
          href: current.workspaceHref ?? pathname,
          label: workspaceLabel,
        },
        ...current.tabs,
      ]
    : current.tabs;
  if (tabs.length === 0) return null;

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ink/10 px-4 py-3 sm:px-5">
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
      <nav aria-label={current.title} className="px-2 py-2 sm:px-3">
        <ul className="flex flex-wrap items-center gap-1.5">
          {tabs.map((tab) => {
            const active = isNavigationTabActive(tab.href, pathname, currentTab);
            return (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  aria-current={active ? 'page' : undefined}
                  className={`block whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                    active
                      ? 'bg-brand text-white shadow-sm'
                      : 'text-ink/65 hover:bg-brand/10 hover:text-brand'
                  }`}
                >
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </section>
  );
}
