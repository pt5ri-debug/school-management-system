'use client';

import {
  asRecord,
  asRecords,
  booleanValue,
  EmptyState,
  numberValue,
  PageMessage,
  Pill,
  Section,
  SettingsLabels,
  text,
  useSettingsLoad,
} from './settings-common';

export function DashboardTab({ labels }: { labels: SettingsLabels }) {
  const { data, loading, error } = useSettingsLoad('/dashboard');
  const dashboard = asRecord(data);
  const organization = asRecord(dashboard.organization);
  const counts = asRecord(dashboard.counts);
  const validation = asRecord(dashboard.validation);
  const issues = asRecords(validation.issues);
  const recent = asRecords(dashboard.recentChanges);
  const backup = asRecord(dashboard.backup);
  const capabilities = asRecord(dashboard.capabilities);
  if (loading) return <p className="text-sm text-ink/50">{labels.common.loading}</p>;
  if (error) return <PageMessage error={error} />;
  return (
    <div className="space-y-5">
      <Section title={labels.dashboard.title} description={labels.dashboard.subtitle}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Metric label={labels.dashboard.organization} value={text(organization.nameEn)} />
          <Metric
            label={labels.dashboard.activeBranches}
            value={String(numberValue(counts.activeBranches))}
          />
          <Metric
            label={labels.dashboard.activeYear}
            value={text(counts.activeAcademicYear, labels.dashboard.noActiveYear)}
          />
          <Metric
            label={labels.dashboard.currencies}
            value={String(numberValue(counts.enabledCurrencies))}
          />
          <Metric
            label={labels.dashboard.numbering}
            value={String(numberValue(counts.numberingSchemes))}
          />
          <Metric
            label={labels.dashboard.translations}
            value={String(numberValue(counts.translationOverrides))}
          />
          <Metric
            label={labels.dashboard.baseCurrency}
            value={text(organization.baseCurrencyCode)}
          />
          <Metric label={labels.dashboard.timeZone} value={text(organization.timeZone)} />
        </div>
      </Section>
      <Section title={labels.dashboard.validation}>
        {issues.length === 0 ? (
          <p className="rounded-2xl bg-emerald-50 p-4 text-sm text-emerald-700">
            {labels.dashboard.healthy}
          </p>
        ) : (
          <div className="space-y-2">
            {issues.map((issue, index) => {
              const severity = text(issue.severity, 'info');
              return (
                <div
                  key={`${text(issue.key)}-${index}`}
                  className="flex flex-wrap items-start gap-3 rounded-2xl border border-ink/10 bg-white p-3"
                >
                  <Pill
                    tone={
                      severity === 'error' ? 'bad' : severity === 'warning' ? 'warn' : 'neutral'
                    }
                  >
                    {severity === 'error'
                      ? labels.dashboard.errors
                      : severity === 'warning'
                        ? labels.dashboard.warnings
                        : labels.dashboard.info}
                  </Pill>
                  <p className="min-w-0 flex-1 text-sm text-ink/70">{text(issue.messageEn)}</p>
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <Section title={labels.dashboard.recentChanges}>
        {recent.length === 0 ? (
          <EmptyState label={labels.dashboard.noChanges} />
        ) : (
          <div className="space-y-2">
            {recent.map((change) => {
              const actor = asRecord(change.actor);
              return (
                <div
                  key={text(change.id)}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white p-3 text-sm"
                >
                  <span className="font-medium text-ink">{text(change.key)}</span>
                  <span className="text-ink/50">
                    {text(actor.nameEn)} · {new Date(text(change.createdAt)).toLocaleString()}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <div className="grid gap-5 lg:grid-cols-2">
        <Section title={labels.dashboard.backup}>
          {booleanValue(backup.configured) ? (
            <div className="space-y-1 text-sm text-ink/70">
              <p>
                {labels.backup.status}: {text(backup.status, labels.backup.unknown)}
              </p>
              <p>
                {labels.backup.lastBackup}: {text(backup.lastBackupAt, labels.common.none)}
              </p>
              <p>
                {labels.backup.backupCount}: {numberValue(backup.backupCount)}
              </p>
              <p className="text-xs text-ink/45">{text(backup.guidance)}</p>
            </div>
          ) : (
            <EmptyState label={labels.dashboard.noBackup} />
          )}
        </Section>
        <Section title={labels.dashboard.capabilities}>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(capabilities).map(([key, value]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-xl border border-ink/10 bg-white px-3 py-2 text-sm"
              >
                <span className="text-ink/60">{key}</span>
                <Pill tone={booleanValue(value) ? 'good' : 'neutral'}>
                  {booleanValue(value) ? labels.common.yes : labels.common.no}
                </Pill>
              </div>
            ))}
          </div>
        </Section>
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-ink/10 bg-white p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-ink/40">{label}</p>
      <p className="mt-1 break-words text-lg font-semibold text-ink">{value || '—'}</p>
    </div>
  );
}
