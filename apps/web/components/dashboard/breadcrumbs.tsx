'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LABELS: Record<string, string> = {
  admin: 'Dashboard',
  workspaces: 'Workspaces',
  owner: 'Owner portal',
  system: 'System administration',
  search: 'Search',
  account: 'My account',
  hr: 'Human resources',
  payroll: 'Payroll',
  finance: 'Finance',
  library: 'Library',
  transportation: 'Transportation',
  procurement: 'Procurement',
  facilities: 'Facilities',
  communications: 'Communications',
  reporting: 'Reporting',
  documents: 'Documents',
  settings: 'Settings',
  users: 'Users',
  roles: 'Roles',
  branches: 'Branches',
};

const LABELS_AR: Record<string, string> = {
  admin: 'لوحة التحكم',
  workspaces: 'المساحات',
  owner: 'بوابة المالك',
  system: 'إدارة النظام',
  search: 'البحث',
  account: 'حسابي',
  hr: 'الموارد البشرية',
  payroll: 'الرواتب',
  finance: 'المالية',
  library: 'المكتبة',
  transportation: 'النقل المدرسي',
  procurement: 'المشتريات',
  facilities: 'المرافق',
  communications: 'الاتصالات',
  reporting: 'التقارير',
  documents: 'المستندات',
  settings: 'الإعدادات',
  users: 'المستخدمون',
  roles: 'الأدوار',
  branches: 'الفروع',
};

function labelFor(segment: string, locale: string): string {
  if (/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(segment)) return '…';
  const labels = locale === 'ar' ? LABELS_AR : LABELS;
  return (
    labels[segment] ?? segment.replace(/-/g, ' ').replace(/^./, (value) => value.toUpperCase())
  );
}

export function Breadcrumbs({ locale }: { locale: string }) {
  const pathname = usePathname() || `/${locale}/admin`;
  const parts = pathname.split('/').filter(Boolean).slice(1);
  if (parts.length === 0) return null;
  const links = parts.map((part, index) => ({
    label: labelFor(part, locale),
    href: `/${locale}/${parts.slice(0, index + 1).join('/')}`,
  }));
  return (
    <nav aria-label="Breadcrumb" className="mb-4 overflow-x-auto">
      <ol className="flex min-w-max items-center gap-2 text-xs text-ink/55">
        {links.map((link, index) => (
          <li key={link.href} className="flex items-center gap-2">
            {index > 0 ? <span aria-hidden="true">/</span> : null}
            {index === links.length - 1 ? (
              <span className="font-medium text-ink/75">{link.label}</span>
            ) : (
              <Link href={link.href} className="transition hover:text-brand">
                {link.label}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
