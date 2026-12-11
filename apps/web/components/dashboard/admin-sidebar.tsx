'use client';

import { useState, type ReactNode } from 'react';

export function AdminSidebar({
  children,
  label,
  openLabel,
  closeLabel,
}: {
  children: ReactNode;
  label: string;
  openLabel: string;
  closeLabel: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <aside className="lg:sticky lg:top-20 lg:self-start">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="mb-3 w-full rounded-xl border border-ink/10 bg-card px-3 py-2 text-start text-sm font-semibold text-ink/75 transition hover:border-brand/30 hover:text-brand lg:hidden"
        aria-expanded={open}
      >
        {open ? closeLabel : openLabel}
      </button>
      <div
        className={`${open ? 'block' : 'hidden'} max-h-[calc(100vh-12rem)] overflow-y-auto rounded-2xl border border-ink/10 bg-card p-3 shadow-sm lg:block`}
        aria-label={label}
      >
        {children}
      </div>
    </aside>
  );
}
