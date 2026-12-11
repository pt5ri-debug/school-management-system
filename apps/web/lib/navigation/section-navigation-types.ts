export interface SectionNavigationTab {
  key: string;
  href: string;
  label: string;
  group?: string;
  activePrefixes?: string[];
}

export interface SectionNavigationGroup {
  key: string;
  label: string;
}

export interface SectionNavigationSection {
  key: string;
  title: string;
  description: string;
  prefixes: string[];
  workspaceHref?: string;
  selfNavigating?: boolean;
  showOnWorkspace?: boolean;
  layout?: 'tabs' | 'sidebar';
  groups?: SectionNavigationGroup[];
  tabs: SectionNavigationTab[];
}
