import { describe, expect, it } from 'vitest';
import { buildImportAcademicYearOptions } from '@/lib/admissions/import-options';

describe('buildImportAcademicYearOptions', () => {
  it('keeps inactive years visible, disables them, and sorts active years first', () => {
    const options = buildImportAcademicYearOptions(
      [
        { id: 'future', name: '2026-2027', isActive: false },
        { id: 'current', name: '2025-2026', isActive: true },
      ],
      'ar',
    );

    expect(options).toEqual([
      { value: 'current', label: '2025-2026', disabled: false },
      { value: 'future', label: '2026-2027 (غير مفعّلة)', disabled: true },
    ]);
  });

  it('returns all years when none is active', () => {
    const options = buildImportAcademicYearOptions(
      [{ id: 'past', name: '2024-2025', isActive: false }],
      'en',
    );

    expect(options).toEqual([{ value: 'past', label: '2024-2025 (inactive)', disabled: true }]);
  });
});
