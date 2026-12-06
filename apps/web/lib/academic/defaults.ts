export const DEFAULT_EDUCATIONAL_STAGES = [
  { code: 'kindergarten', nameEn: 'Kindergarten', nameAr: 'رياض الأطفال', displayOrder: 0 },
  { code: 'primary', nameEn: 'Primary', nameAr: 'الابتدائي', displayOrder: 1 },
  { code: 'preparatory', nameEn: 'Preparatory', nameAr: 'الإعدادي', displayOrder: 2 },
  { code: 'secondary', nameEn: 'Secondary', nameAr: 'الثانوي', displayOrder: 3 },
] as const;

export const SECTION_STATUSES = ['ACTIVE', 'INACTIVE', 'CLOSED'] as const;
export type SectionStatus = (typeof SECTION_STATUSES)[number];

export const CALENDAR_EVENT_TYPES = ['HOLIDAY', 'CLOSURE', 'EVENT', 'OTHER'] as const;
export type CalendarEventType = (typeof CALENDAR_EVENT_TYPES)[number];

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;
