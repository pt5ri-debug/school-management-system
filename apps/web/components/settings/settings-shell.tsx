'use client';

import { useState } from 'react';
import { DashboardTab } from './settings-dashboard';
import { OrganizationTab, PrintingTab } from './settings-organization';
import { BrandingTab } from './settings-branding';
import { BranchesTab } from './settings-branches';
import { LocalizationTab, RegionalTab, TranslationsTab } from './settings-localization';
import { CurrencyTab, NumberingTab, ReferenceTab } from './settings-operations';
import {
  BackupTab,
  HistoryTab,
  ImportExportTab,
  ModulesTab,
  PreferencesTab,
  SecurityTab,
} from './settings-misc';
import type { SettingsLabels } from './settings-common';

type Tab =
  | 'dashboard'
  | 'organization'
  | 'branding'
  | 'branches'
  | 'localization'
  | 'translations'
  | 'regional'
  | 'currency'
  | 'numbering'
  | 'reference'
  | 'modules'
  | 'printing'
  | 'security'
  | 'backup'
  | 'history'
  | 'preferences'
  | 'importExport';

const TABS: Tab[] = [
  'dashboard',
  'organization',
  'branding',
  'branches',
  'localization',
  'translations',
  'regional',
  'currency',
  'numbering',
  'reference',
  'modules',
  'printing',
  'security',
  'backup',
  'history',
  'preferences',
  'importExport',
];

export function SettingsShell({
  labels,
  locale,
  csrfToken,
  initialTab,
  allowedTabs,
}: {
  labels: SettingsLabels;
  locale: string;
  csrfToken: string;
  initialTab?: Tab;
  allowedTabs?: string[];
}) {
  const [tab, setTab] = useState<Tab>(initialTab ?? 'dashboard');
  return (
    <div className="space-y-6">
      <header className="rounded-3xl border border-ink/10 bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-semibold text-ink">{labels.title}</h1>
        <p className="mt-2 max-w-4xl text-sm text-ink/60">{labels.subtitle}</p>
        <nav className="mt-5 flex flex-wrap gap-1.5" aria-label={labels.title}>
          {TABS.filter((item) => !allowedTabs || allowedTabs.includes(item)).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setTab(item)}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                tab === item ? 'bg-brand text-white' : 'border border-ink/10 bg-white text-ink/60'
              }`}
            >
              {labels.tabs[item]}
            </button>
          ))}
        </nav>
      </header>
      {tab === 'dashboard' ? <DashboardTab labels={labels} /> : null}
      {tab === 'organization' ? <OrganizationTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'branding' ? (
        <BrandingTab labels={labels} csrfToken={csrfToken} locale={locale} />
      ) : null}
      {tab === 'branches' ? <BranchesTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'localization' ? <LocalizationTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'translations' ? <TranslationsTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'regional' ? <RegionalTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'currency' ? <CurrencyTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'numbering' ? <NumberingTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'reference' ? <ReferenceTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'modules' ? <ModulesTab labels={labels} locale={locale} /> : null}
      {tab === 'printing' ? <PrintingTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'security' ? <SecurityTab labels={labels} /> : null}
      {tab === 'backup' ? <BackupTab labels={labels} /> : null}
      {tab === 'history' ? <HistoryTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'preferences' ? <PreferencesTab labels={labels} csrfToken={csrfToken} /> : null}
      {tab === 'importExport' ? <ImportExportTab labels={labels} csrfToken={csrfToken} /> : null}
    </div>
  );
}
