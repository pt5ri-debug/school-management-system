// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AuthContext } from '@/lib/security/session';
import {
  findSectionForPath,
  getActiveNavigationTab,
  isNavigationTabActive,
} from '@/lib/navigation/section-navigation-match';
import { getSectionNavigation } from '@/lib/navigation/section-navigation';

function contextWith(permissions: string[]): AuthContext {
  return {
    sessionId: 'session',
    user: {
      id: 'user',
      organizationId: 'organization',
      email: 'user@example.com',
      nameEn: 'User',
      nameAr: 'مستخدم',
      category: 'ADMIN_STAFF',
      mustChangePassword: false,
      allBranches: true,
    },
    permissions: new Set(permissions),
    roleCodes: new Set(),
    branchIds: new Set(),
    allBranches: true,
    csrfTokenHash: '',
    absoluteExpiresAt: new Date('2030-01-01T00:00:00.000Z'),
  } as unknown as AuthContext;
}

describe('section navigation', () => {
  it('returns no section when the actor has no module permissions', () => {
    expect(getSectionNavigation('en', contextWith([]))).toEqual([]);
  });

  it('filters student-affairs tabs by permission', () => {
    const sections = getSectionNavigation('en', contextWith(['student-affairs.record.view']));
    const studentAffairs = sections.find((section) => section.key === 'student-affairs');
    expect(studentAffairs).toBeDefined();
    expect(studentAffairs?.tabs.map((tab) => tab.href)).toEqual([
      '/en/admin/student-affairs',
      '/en/admin/student-affairs/records',
      '/en/admin/student-affairs/transfers',
      '/en/admin/student-affairs/withdrawals',
      '/en/admin/student-affairs/readmissions',
    ]);
  });

  it('exposes a flat top-tab set for large modules', () => {
    const sections = getSectionNavigation(
      'en',
      contextWith([
        'hr.dashboard.view',
        'hr.employee.view',
        'hr.attendance.view',
        'payroll.dashboard.view',
        'payroll.settings.manage',
      ]),
    );
    const hr = sections.find((section) => section.key === 'hr');
    const payroll = sections.find((section) => section.key === 'payroll');
    expect(hr?.selfNavigating).toBeUndefined();
    expect(hr && 'layout' in hr).toBe(false);
    expect(hr && 'groups' in hr).toBe(false);
    expect(hr?.tabs.some((tab) => tab.href.endsWith('/admin/hr/attendance/corrections'))).toBe(
      true,
    );
    expect(payroll?.selfNavigating).toBeUndefined();
    expect(payroll && 'layout' in payroll).toBe(false);
    expect(payroll && 'groups' in payroll).toBe(false);
    expect(payroll?.tabs.some((tab) => tab.href.endsWith('?tab=settings'))).toBe(true);
  });

  it('selects the most specific active tab for nested and query routes', () => {
    const sections = getSectionNavigation(
      'en',
      contextWith([
        'hr.attendance.view',
        'documents.document.view',
        'payroll.dashboard.view',
        'payroll.settings.manage',
      ]),
    );
    const hr = sections.find((section) => section.key === 'hr');
    const documents = sections.find((section) => section.key === 'documents');
    const payroll = sections.find((section) => section.key === 'payroll');
    expect(
      getActiveNavigationTab(hr?.tabs ?? [], '/en/admin/hr/attendance/corrections', null)?.href,
    ).toBe('/en/admin/hr/attendance/corrections');
    expect(getActiveNavigationTab(documents?.tabs ?? [], '/en/admin/documents', null)?.href).toBe(
      '/en/admin/documents',
    );
    expect(
      getActiveNavigationTab(documents?.tabs ?? [], '/en/admin/documents/abc', null)?.href,
    ).toBe('/en/admin/documents/register');
    expect(getActiveNavigationTab(payroll?.tabs ?? [], '/en/admin/payroll', 'settings')?.href).toBe(
      '/en/admin/payroll?tab=settings',
    );
  });

  it('filters reporting and document tabs by their specific permissions', () => {
    const sections = getSectionNavigation(
      'en',
      contextWith(['reporting.audit.view', 'documents.audit.view']),
    );
    expect(
      sections.find((section) => section.key === 'reporting')?.tabs.map((tab) => tab.href),
    ).toEqual(['/en/admin/reporting/audit']);
    expect(
      sections.find((section) => section.key === 'documents')?.tabs.map((tab) => tab.href),
    ).toEqual(['/en/admin/documents/audit']);
  });

  it('matches the longest section prefix', () => {
    const sections = getSectionNavigation(
      'en',
      contextWith([
        'procurement.dashboard.view',
        'procurement.assets.view',
        'procurement.report.view',
      ]),
    );
    expect(findSectionForPath(sections, '/en/admin/procurement/assets')?.key).toBe('procurement');
    expect(findSectionForPath(sections, '/en/admin/workspaces/assets')?.key).toBe('assets');
  });

  it('distinguishes query-based tabs from the default tab', () => {
    expect(isNavigationTabActive('/en/admin/payroll', '/en/admin/payroll', null)).toBe(true);
    expect(isNavigationTabActive('/en/admin/payroll', '/en/admin/payroll', 'settings')).toBe(false);
    expect(
      isNavigationTabActive('/en/admin/payroll?tab=settings', '/en/admin/payroll', 'settings'),
    ).toBe(true);
    expect(
      isNavigationTabActive('/en/admin/payroll?tab=settings', '/en/admin/payroll', 'payslips'),
    ).toBe(false);
  });
});
