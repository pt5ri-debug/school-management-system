export const en = {
  meta: {
    localeName: 'English',
    direction: 'ltr',
  },
  common: {
    appName: 'School Management System',
    appShortName: 'SMS',
    phaseLabel: 'Phase 0 · Foundation',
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
    eyebrow: 'Bilingual · Multi-branch · Multi-currency',
    title: 'A dependable foundation for every school branch.',
    description:
      'Phase 0 establishes the shared platform: strict organization and branch scoping, Arabic and English layouts with full RTL support, ISO 4217 currency configuration, and portable cloud or on-premises deployment.',
    badges: [
      'Arabic + English',
      'Organization and branch isolation',
      'ISO 4217 currency model',
      'Cloud or on-premises',
    ],
    pillarsTitle: 'Foundation capabilities',
    pillars: {
      tenancy: {
        title: 'Tenant and branch isolation',
        body: 'Every tenant-owned record carries an organization identifier. Branch-scoped records also carry a branch identifier, with composite uniqueness enforced in PostgreSQL.',
      },
      localization: {
        title: 'Arabic and English from day one',
        body: 'Translation dictionaries, locale-aware routing, and RTL/LTR layout primitives live in shared packages rather than being added later.',
      },
      money: {
        title: 'Currency-safe by design',
        body: 'Monetary values use fixed-point decimals, never floating point. Organizations configure an ISO 4217 base currency, precision, and rounding policy. Exchange-rate snapshots are reserved for future finance modules.',
      },
      deployment: {
        title: 'Two deployment profiles',
        body: 'The same containerized application supports cloud and on-premises/local-network profiles. Cloud and local installations remain separate; synchronization is not implemented or claimed.',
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
      'These checks exercise the Phase 0 health endpoints. The API readiness check verifies a real PostgreSQL connection.',
    status: {
      webLabel: 'Web application',
      apiLabel: 'API readiness',
      databaseLabel: 'PostgreSQL',
      checking: 'Checking…',
      online: 'Online',
      offline: 'Unavailable',
      refresh: 'Refresh',
      apiHint: 'The API readiness endpoint returns 200 only when PostgreSQL is reachable.',
      errorHint:
        'Start the API and PostgreSQL, then refresh. No sensitive error details are displayed.',
    },
    stackTitle: 'Phase 0 stack',
    stack: {
      web: 'Next.js App Router · React · Tailwind CSS',
      api: 'NestJS REST API · TypeScript',
      data: 'PostgreSQL · Prisma',
      tooling: 'npm workspaces · Docker Compose · GitHub Actions',
    },
    guardrailsTitle: 'Scope guardrails',
    guardrails: [
      'No student, attendance, examination, or finance workflows in Phase 0.',
      'No student health or other sensitive personal data is stored.',
      'No accounting, tax, grading, or legal rules are invented.',
      'No offline synchronization is implemented or implied.',
    ],
    footer: 'Phase 0 foundation · Bilingual school management platform',
  },
};

export type Dictionary = typeof en;
