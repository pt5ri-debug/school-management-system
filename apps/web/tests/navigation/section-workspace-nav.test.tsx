import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SectionWorkspaceNav } from '../../components/admin/section-workspace-nav';
import type { SectionNavigationSection } from '../../lib/navigation/section-navigation-types';

const navigation = vi.hoisted(() => ({ pathname: '/en/admin/hr/employees', search: '' }));

vi.mock('next/navigation', () => ({
  usePathname: () => navigation.pathname,
  useSearchParams: () => new URLSearchParams(navigation.search),
}));

const hr: SectionNavigationSection = {
  key: 'hr',
  title: 'Human resources',
  description: 'Employee records and HR workflows.',
  prefixes: ['/en/admin/hr'],
  tabs: [
    { key: 'dashboard', href: '/en/admin/hr', label: 'Dashboard' },
    { key: 'employees', href: '/en/admin/hr/employees', label: 'Employees' },
    { key: 'leaves', href: '/en/admin/hr/leaves', label: 'Leave requests' },
  ],
};

const payroll: SectionNavigationSection = {
  key: 'payroll',
  title: 'Payroll',
  description: 'Payroll workflows.',
  prefixes: ['/en/admin/payroll'],
  tabs: [
    { key: 'dashboard', href: '/en/admin/payroll', label: 'Dashboard' },
    { key: 'settings', href: '/en/admin/payroll?tab=settings', label: 'Payroll settings' },
  ],
};

function renderNav(section: SectionNavigationSection) {
  return render(
    <SectionWorkspaceNav
      locale="en"
      sections={[section]}
      dashboardLabel="Dashboard"
      workspaceLabel="Overview"
    >
      <p>Page content</p>
    </SectionWorkspaceNav>,
  );
}

describe('SectionWorkspaceNav', () => {
  beforeEach(() => {
    navigation.pathname = '/en/admin/hr/employees';
    navigation.search = '';
  });

  it('renders section tabs horizontally above the page content without a sidebar', () => {
    const { container } = renderNav(hr);
    const section = container.querySelector('section[data-section-workspace-nav]');
    const nav = screen.getByRole('navigation', { name: 'Human resources' });
    const list = nav.querySelector('ul');

    expect(section).not.toBeNull();
    expect(section?.querySelector('aside')).toBeNull();
    expect(nav.className).toContain('overflow-x-auto');
    expect(list?.className).toContain('flex');
    expect(list?.className).toContain('w-max');
    expect(section?.textContent?.indexOf('Human resources')).toBeLessThan(
      section?.textContent?.indexOf('Page content') ?? 0,
    );
  });

  it('marks the current route as the active tab', () => {
    renderNav(hr);

    expect(screen.getByRole('link', { name: 'Employees' }).getAttribute('aria-current')).toBe(
      'page',
    );
    expect(screen.getByRole('link', { name: 'Dashboard' }).getAttribute('aria-current')).toBeNull();
  });

  it('marks the active query-string tab', () => {
    navigation.pathname = '/en/admin/payroll';
    navigation.search = 'tab=settings';
    renderNav(payroll);

    expect(
      screen.getByRole('link', { name: 'Payroll settings' }).getAttribute('aria-current'),
    ).toBe('page');
  });
});
