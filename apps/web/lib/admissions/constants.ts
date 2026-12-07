export const APPLICATION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'DOCUMENTS_PENDING',
  'WAITLISTED',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
  'ENROLLED',
] as const;

export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export const APPLICATION_STATUS_TRANSITIONS: Readonly<
  Record<ApplicationStatus, readonly ApplicationStatus[]>
> = {
  DRAFT: ['SUBMITTED', 'WITHDRAWN'],
  SUBMITTED: ['UNDER_REVIEW', 'DOCUMENTS_PENDING', 'WITHDRAWN'],
  UNDER_REVIEW: ['DOCUMENTS_PENDING', 'WAITLISTED', 'APPROVED', 'REJECTED', 'WITHDRAWN'],
  DOCUMENTS_PENDING: ['SUBMITTED', 'UNDER_REVIEW', 'WAITLISTED', 'WITHDRAWN'],
  WAITLISTED: ['UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN'],
  APPROVED: ['ENROLLED'],
  REJECTED: [],
  WITHDRAWN: [],
  ENROLLED: [],
};

export const APPLICATION_GENDERS = ['MALE', 'FEMALE', 'UNSPECIFIED'] as const;
export type ApplicationGender = (typeof APPLICATION_GENDERS)[number];

export const DOCUMENT_REVIEW_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'REJECTED',
  'REPLACEMENT_REQUIRED',
] as const;
export type DocumentReviewStatus = (typeof DOCUMENT_REVIEW_STATUSES)[number];

export const ENROLLMENT_TYPES = [
  'NEW',
  'RETURNING',
  'GRADE_PROGRESSION',
  'TRANSFER',
  'RE_ADMISSION',
] as const;
export type EnrollmentType = (typeof ENROLLMENT_TYPES)[number];

export const ENROLLMENT_STATUSES = [
  'ACTIVE',
  'COMPLETED',
  'TRANSFERRED',
  'WITHDRAWN',
  'CANCELLED',
] as const;
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number];

export const STUDENT_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
  'GRADUATED',
  'WITHDRAWN',
  'TRANSFERRED',
  'ARCHIVED',
] as const;
export type StudentStatus = (typeof STUDENT_STATUSES)[number];

export const TRANSFER_TYPES = ['SECTION', 'GRADE', 'BRANCH'] as const;
export type TransferType = (typeof TRANSFER_TYPES)[number];

export const DEFAULT_DOCUMENT_CATEGORIES = [
  {
    code: 'birth_certificate',
    nameEn: 'Birth certificate',
    nameAr: 'شهادة الميلاد',
    isRequired: true,
    displayOrder: 0,
  },
  {
    code: 'student_id',
    nameEn: 'Student identity document',
    nameAr: 'وثيقة هوية الطالب',
    isRequired: true,
    displayOrder: 1,
  },
  {
    code: 'previous_school_report',
    nameEn: 'Previous school report',
    nameAr: 'كشف المدرسة السابقة',
    isRequired: false,
    displayOrder: 2,
  },
  {
    code: 'student_photo',
    nameEn: 'Student photo',
    nameAr: 'صورة الطالب',
    isRequired: false,
    displayOrder: 3,
  },
  {
    code: 'other',
    nameEn: 'Other document',
    nameAr: 'مستند آخر',
    isRequired: false,
    displayOrder: 4,
  },
] as const;

export const DEFAULT_ADMISSION_SETTINGS = {
  applicationPrefix: 'APP',
  studentPrefix: 'STU',
  guardianPrefix: 'GRD',
  requireDocumentsForApproval: true,
  duplicateNameDobWarning: true,
} as const;

export const ADMISSION_REVIEW_ACTIONS = [
  'START_REVIEW',
  'REQUEST_DOCUMENTS',
  'WAITLIST',
  'RETURN_FOR_CORRECTION',
] as const;
export type AdmissionReviewAction = (typeof ADMISSION_REVIEW_ACTIONS)[number];

export const ADMISSION_REVIEW_TARGET: Readonly<Record<AdmissionReviewAction, ApplicationStatus>> = {
  START_REVIEW: 'UNDER_REVIEW',
  REQUEST_DOCUMENTS: 'DOCUMENTS_PENDING',
  WAITLIST: 'WAITLISTED',
  RETURN_FOR_CORRECTION: 'DOCUMENTS_PENDING',
};

export function isApplicationStatus(value: string): value is ApplicationStatus {
  return (APPLICATION_STATUSES as readonly string[]).includes(value);
}

export function canTransitionApplication(from: ApplicationStatus, to: ApplicationStatus): boolean {
  return APPLICATION_STATUS_TRANSITIONS[from].includes(to);
}
