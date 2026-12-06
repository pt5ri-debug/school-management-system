/** Account categories are stable codes. They do not replace role-based permissions. */
export const USER_CATEGORIES = [
  'SYSTEM_ADMIN',
  'ORG_ADMIN',
  'BRANCH_MANAGER',
  'PRINCIPAL',
  'ADMIN_STAFF',
  'TEACHER',
  'ACCOUNTANT',
  'STUDENT_AFFAIRS',
  'LIBRARIAN',
  'STUDENT',
  'GUARDIAN',
  'AUDITOR',
] as const;

export type UserCategory = (typeof USER_CATEGORIES)[number];

/** Minimal profile kinds used for account linking; academic and health data are deferred. */
export const PROFILE_TYPES = ['STAFF', 'TEACHER', 'STUDENT', 'GUARDIAN'] as const;

export type ProfileType = (typeof PROFILE_TYPES)[number];

export const PROFILE_TYPES_BY_CATEGORY: Readonly<Record<UserCategory, readonly ProfileType[]>> = {
  SYSTEM_ADMIN: ['STAFF'],
  ORG_ADMIN: ['STAFF'],
  BRANCH_MANAGER: ['STAFF'],
  PRINCIPAL: ['STAFF'],
  ADMIN_STAFF: ['STAFF'],
  TEACHER: ['TEACHER', 'STAFF'],
  ACCOUNTANT: ['STAFF'],
  STUDENT_AFFAIRS: ['STAFF'],
  LIBRARIAN: ['STAFF'],
  STUDENT: ['STUDENT'],
  GUARDIAN: ['GUARDIAN'],
  AUDITOR: ['STAFF'],
};

export function isUserCategory(value: string): value is UserCategory {
  return (USER_CATEGORIES as readonly string[]).includes(value);
}

export function isProfileType(value: string): value is ProfileType {
  return (PROFILE_TYPES as readonly string[]).includes(value);
}

export function profileTypesForCategory(category: UserCategory): readonly ProfileType[] {
  return PROFILE_TYPES_BY_CATEGORY[category];
}
