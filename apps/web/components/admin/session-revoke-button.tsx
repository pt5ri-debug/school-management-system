'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { adminApi } from './api';

export function SessionRevokeButton({
  sessionId,
  csrfToken,
  label,
  confirmLabel,
}: {
  sessionId: string;
  csrfToken: string | null;
  label: string;
  confirmLabel: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  async function revoke() {
    if (!window.confirm(confirmLabel)) return;
    setBusy(true);
    try {
      await adminApi(
        `/api/v1/admin/sessions/${encodeURIComponent(sessionId)}/revoke`,
        'POST',
        csrfToken,
      );
      router.refresh();
    } finally {
      setBusy(false);
    }
  }
  return (
    <button
      type="button"
      onClick={revoke}
      disabled={busy}
      className="rounded border border-ink/15 px-2 py-1 text-xs disabled:opacity-50"
    >
      {label}
    </button>
  );
}
