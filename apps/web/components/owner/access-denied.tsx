import Link from 'next/link';
import type { Locale } from '@sms/i18n';
import { ownerLabels } from './labels';

export function OwnerAccessDenied({ locale, message }: { locale: Locale; message?: string }) {
  const labels = ownerLabels(locale);
  return (
    <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6">
      <h2 className="text-lg font-semibold text-rose-900">{labels.accessDenied}</h2>
      <p className="mt-2 text-sm text-rose-800">{message ?? labels.ownerOnly}</p>
      <Link
        href={`/${locale}/admin`}
        className="mt-4 inline-block text-sm font-semibold text-rose-900 underline"
      >
        {labels.back}
      </Link>
    </div>
  );
}
