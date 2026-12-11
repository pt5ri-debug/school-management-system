import type { SectionNavigationSection } from './section-navigation-types';

export function findSectionForPath(
  sections: SectionNavigationSection[],
  pathname: string,
): SectionNavigationSection | undefined {
  const matches = sections.flatMap((section) => {
    const prefixes = section.workspaceHref
      ? [...section.prefixes, section.workspaceHref]
      : section.prefixes;
    return prefixes
      .filter((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
      .map((prefix) => ({ section, prefix }));
  });
  matches.sort((left, right) => right.prefix.length - left.prefix.length);
  return matches[0]?.section;
}

export function isNavigationTabActive(
  href: string,
  pathname: string,
  currentTab: string | null,
): boolean {
  const [hrefPath, query] = href.split('?');
  if (pathname !== hrefPath) return false;
  const expectedTab = new URLSearchParams(query ?? '').get('tab');
  if (expectedTab) return currentTab === expectedTab;
  return currentTab === null;
}
