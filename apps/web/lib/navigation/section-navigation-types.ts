export interface SectionNavigationTab {
  key: string;
  href: string;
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
  tabs: SectionNavigationTab[];
}
