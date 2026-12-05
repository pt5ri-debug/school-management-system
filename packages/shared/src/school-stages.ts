export const SCHOOL_STAGES = ['kindergarten', 'primary', 'preparatory', 'secondary'] as const;

export type SchoolStage = (typeof SCHOOL_STAGES)[number];

export function isSchoolStage(value: unknown): value is SchoolStage {
  return typeof value === 'string' && (SCHOOL_STAGES as readonly string[]).includes(value);
}
