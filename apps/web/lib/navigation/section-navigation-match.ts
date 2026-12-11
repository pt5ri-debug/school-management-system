import type { SectionNavigationSection, SectionNavigationTab } from './section-navigation-types';

function pathMatches(prefix: string, pathname: string): boolean {
  const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
  return pathname === base || pathname.startsWith(`${base}/`);
}

export function findSectionForPath(
  sections: SectionNavigationSection[],
  pathname: string,
): SectionNavigationSection | undefined {
  const matches = sections.flatMap((section) => {
    const prefixes = section.workspaceHref
      ? [...section.prefixes, section.workspaceHref]
      : section.prefixes;
    return prefixes
      .filter((prefix) => pathMatches(prefix, pathname))
      .map((prefix) => ({ section, prefix }));
  });
  matches.sort((left, right) => right.prefix.length - left.prefix.length);
  return matches[0]?.section;
}

function tabMatchLength(tab: SectionNavigationTab, pathname: string): number {
  const hrefPath = tab.href.split('?')[0] ?? '';
  let best = hrefPath && pathMatches(hrefPath, pathname) ? hrefPath.length : -1;
  for (const prefix of tab.activePrefixes ?? []) {
    const base = prefix.endsWith('/') ? prefix.slice(0, -1) : prefix;
    if (pathname.startsWith(`${base}/`)) best = Math.max(best, prefix.length);
  }
  return best;
}

export function getActiveNavigationTab(
  tabs: SectionNavigationTab[],
  pathname: string,
  currentTab: string | null,
): SectionNavigationTab | undefined {
  let active: SectionNavigationTab | undefined;
  let best = -1;
  for (const tab of tabs) {
    const [hrefPath = '', query] = tab.href.split('?');
    const expectedTab = new URLSearchParams(query ?? '').get('tab');
    if (expectedTab) {
      if (pathname === hrefPath && currentTab === expectedTab) return tab;
      continue;
    }
    if (currentTab !== null) continue;
    const length = tabMatchLength(tab, pathname);
    if (length > best) {
      best = length;
      active = tab;
    }
  }
  return active;
}

export function isNavigationTabActive(
  href: string,
  pathname: string,
  currentTab: string | null,
): boolean {
  const [hrefPath = '', query] = href.split('?');
  const expectedTab = new URLSearchParams(query ?? '').get('tab');
  if (expectedTab) return pathname === hrefPath && currentTab === expectedTab;
  return currentTab === null && pathMatches(hrefPath, pathname);
}
