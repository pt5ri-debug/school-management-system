// @vitest-environment node
import { describe, expect, it } from 'vitest';
import type { AuthContext } from '@/lib/security/session';
import {
  findSectionForPath,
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

  it('marks modules that already own their tab bar as self-navigating', () => {
    const sections = getSectionNavigation(
      'en',
      contextWith(['hr.dashboard.view', 'payroll.dashboard.view']),
    );
    expect(sections.find((section) => section.key === 'hr')?.selfNavigating).toBe(true);
    expect(sections.find((section) => section.key === 'payroll')?.selfNavigating).toBe(true);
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
