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

function tabClass(active: boolean, sidebar: boolean): string {
  if (sidebar) {
    return `block rounded-lg px-3 py-2 text-sm font-medium transition ${
      active ? 'bg-brand text-white shadow-sm' : 'text-ink/70 hover:bg-brand/10 hover:text-brand'
    }`;
  }
  return `block whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${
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

  const tabs: SectionNavigationTab[] = isWorkspace
    ? [
        {
          key: 'workspace',
          href: current.workspaceHref ?? pathname,
          label: workspaceLabel,
          group: 'overview',
        },
        ...current.tabs,
      ]
    : current.tabs;
  if (tabs.length === 0) return <>{children}</>;

  const active = getActiveNavigationTab(tabs, pathname, currentTab);
  const sidebar = current.layout === 'sidebar';
  const groups = (current.groups ?? []).flatMap((group) => {
    const items = tabs.filter((tab) => tab.group === group.key);
    return items.length > 0 ? [{ ...group, items }] : [];
  });
  const ungrouped = tabs.filter((tab) => !tab.group);

  const header = (
    <div className="overflow-hidden rounded-2xl border border-ink/10 bg-card shadow-sm">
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
      {sidebar ? null : (
        <nav aria-label={current.title} className="px-2 py-2 sm:px-3">
          <ul className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => (
              <li key={tab.key}>
                <Link
                  href={tab.href}
                  aria-current={active?.key === tab.key ? 'page' : undefined}
                  className={tabClass(active?.key === tab.key, false)}
                >
                  {tab.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </div>
  );

  if (!sidebar) {
    return (
      <section className="mb-6">
        {header}
        {children}
      </section>
    );
  }

  return (
    <section className="mb-6">
      {header}
      <div className="mt-4 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-6">
        <aside className="hidden lg:sticky lg:top-4 lg:block lg:self-start">
          <nav
            aria-label={current.title}
            className="max-h-[calc(100vh-8rem)] overflow-y-auto rounded-2xl border border-ink/10 bg-card p-3 shadow-sm"
          >
            <div className="grid grid-cols-1 gap-4">
              {groups.map((group) => (
                <div key={group.key}>
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-ink/45">
                    {group.label}
                  </p>
                  <ul className="space-y-0.5">
                    {group.items.map((tab) => (
                      <li key={tab.key}>
                        <Link
                          href={tab.href}
                          aria-current={active?.key === tab.key ? 'page' : undefined}
                          className={tabClass(active?.key === tab.key, true)}
                        >
                          {tab.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {ungrouped.length > 0 ? (
                <ul className="space-y-0.5">
                  {ungrouped.map((tab) => (
                    <li key={tab.key}>
                      <Link
                        href={tab.href}
                        aria-current={active?.key === tab.key ? 'page' : undefined}
                        className={tabClass(active?.key === tab.key, true)}
                      >
                        {tab.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </nav>
        </aside>
        <div className="min-w-0">
          <nav
            aria-label={current.title}
            className="mb-3 overflow-x-auto rounded-2xl border border-ink/10 bg-card p-2 shadow-sm lg:hidden"
          >
            <ul className="flex w-max items-center gap-1.5">
              {tabs.map((tab) => (
                <li key={tab.key}>
                  <Link
                    href={tab.href}
                    aria-current={active?.key === tab.key ? 'page' : undefined}
                    className={tabClass(active?.key === tab.key, false)}
                  >
                    {tab.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          {children}
        </div>
      </div>
    </section>
  );
}
