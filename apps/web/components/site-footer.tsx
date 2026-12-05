import type { Dictionary } from '@sms/i18n';

export function SiteFooter({ dictionary }: { dictionary: Dictionary }) {
  return (
    <footer className="border-t border-ink/10 bg-card">
      <div className="mx-auto flex max-w-6xl flex-col gap-2 px-4 py-6 text-sm text-ink/60 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <p>{dictionary.home.footer}</p>
        <p className="text-xs uppercase tracking-[0.18em] text-ink/40">
          {dictionary.common.phaseLabel}
        </p>
      </div>
    </footer>
  );
}
