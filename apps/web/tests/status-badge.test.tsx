import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from '../components/status-badge';

describe('StatusBadge', () => {
  it('renders an accessible online status', () => {
    render(<StatusBadge tone="ok">Online</StatusBadge>);
    const badge = screen.getByRole('status');

    expect(badge.textContent).toContain('Online');
    expect(badge.className).toContain('emerald');
  });

  it('renders an error tone', () => {
    render(<StatusBadge tone="error">Unavailable</StatusBadge>);
    const badge = screen.getByRole('status');

    expect(badge.textContent).toContain('Unavailable');
    expect(badge.className).toContain('rose');
  });
});
