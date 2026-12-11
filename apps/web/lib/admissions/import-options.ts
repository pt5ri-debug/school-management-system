export interface ImportAcademicYearOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface ImportAcademicYearSource {
  id: string;
  name: string;
  isActive: boolean;
}

export function buildImportAcademicYearOptions(
  years: readonly ImportAcademicYearSource[],
  locale: 'ar' | 'en',
): ImportAcademicYearOption[] {
  return years
    .slice()
    .sort((left, right) => Number(right.isActive) - Number(left.isActive))
    .map((year) => ({
      value: year.id,
      label: year.isActive
        ? year.name
        : `${year.name} (${locale === 'ar' ? 'غير مفعّلة' : 'inactive'})`,
      disabled: !year.isActive,
    }));
}
