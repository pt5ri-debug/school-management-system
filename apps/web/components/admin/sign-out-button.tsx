'use client';

import { useState } from 'react';
import type { Locale } from '@sms/i18n';
import { adminApi } from './api';

export function SignOutButton({
  locale,
  csrfToken,
  label,
}: {
  locale: Locale;
  csrfToken: string | null;
  label: string;
}) {
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    try {
      await adminApi('/api/v1/auth/logout', 'POST', csrfToken);
    } finally {
      window.location.assign(`/${locale}/login`);
    }
  }
  return (
    <button
      type="button"
      onClick={signOut}
      disabled={busy}
      className="text-sm text-ink/60 underline disabled:opacity-50"
    >
      {label}
    </button>
  );
}
