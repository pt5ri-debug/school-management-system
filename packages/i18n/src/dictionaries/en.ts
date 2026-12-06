export const en = {
  meta: {
    localeName: 'English',
    direction: 'ltr',
  },
  common: {
    appName: 'School Management System',
    appShortName: 'SMS',
    phaseLabel: 'Phase 0 · Local-first foundation',
    language: 'Language',
    switchLanguage: 'العربية',
    loading: 'Loading…',
    retry: 'Retry',
    status: 'Status',
    unknown: 'Unknown',
  },
  nav: {
    overview: 'Overview',
    status: 'System status',
    primary: 'Primary navigation',
  },
  home: {
    eyebrow: 'Local-first · Bilingual · LAN-capable',
    title: 'A dependable school system that runs on your school network.',
    description:
      'Phase 0 establishes a single local application: strict organization and branch scoping, Arabic and English layouts with full RTL support, ISO 4217 currency configuration, SQLite storage, and Windows start, stop, and backup scripts. No cloud service or internet connection is required.',
    badges: [
      'Arabic + English',
      'Organization and branch isolation',
      'ISO 4217 currency model',
      'Local-only default · no cloud',
    ],
    pillarsTitle: 'Foundation capabilities',
    pillars: {
      tenancy: {
        title: 'Tenant and branch isolation',
        body: 'Every tenant-owned record carries an organization identifier. Branch-scoped records also carry a branch identifier, with composite uniqueness enforced by the SQLite schema and application scoping.',
      },
      localization: {
        title: 'Arabic and English from day one',
        body: 'Translation dictionaries, locale-aware routing, and RTL/LTR layout primitives live in shared packages rather than being added later.',
      },
      money: {
        title: 'Currency-safe by design',
        body: 'Future monetary values must use fixed-point decimals, never floating point. Organizations configure an ISO 4217 base currency, precision, and rounding policy. Exchange-rate snapshots are reserved for future finance modules.',
      },
      deployment: {
        title: 'Local-first deployment',
        body: 'The application runs on one Windows laptop and serves authorized school LAN clients. Cloud hosting, Docker, and synchronization are not part of this profile.',
      },
    },
    stagesTitle: 'Supported school stages',
    stages: {
      kindergarten: 'Kindergarten',
      primary: 'Primary',
      preparatory: 'Preparatory',
      secondary: 'Secondary',
    },
    statusTitle: 'Live platform status',
    statusDescription:
      'These checks exercise the local application. The readiness check verifies a real SQLite connection.',
    status: {
      webLabel: 'Web application',
      apiLabel: 'Application readiness',
      databaseLabel: 'SQLite',
      checking: 'Checking…',
      online: 'Online',
      offline: 'Unavailable',
      refresh: 'Refresh',
      apiHint:
        'The readiness endpoint returns 200 only when the local SQLite database is reachable.',
      errorHint:
        'The local database is unavailable. Check the data folder and restart the application. No sensitive details are displayed.',
    },
    stackTitle: 'Phase 0 stack',
    stack: {
      web: 'Next.js App Router · React · Tailwind CSS',
      api: 'Next.js Route Handlers · TypeScript',
      data: 'SQLite · Prisma',
      tooling: 'npm workspaces · Windows scripts · GitHub Actions',
    },
    guardrailsTitle: 'Scope guardrails',
    guardrails: [
      'No authentication or authorization yet; LAN access must stay restricted until Task 004.',
      'No student, attendance, examination, or finance workflows in Phase 0.',
      'No student health or other sensitive personal data is stored.',
      'No cloud services, Docker, separate backend servers, or offline synchronization.',
    ],
    footer: 'Phase 0 local-first foundation · Bilingual school management platform',
  },
};

export type Dictionary = typeof en;
