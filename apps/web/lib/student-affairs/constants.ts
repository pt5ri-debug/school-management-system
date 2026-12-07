export const STUDENT_AFFAIRS_REQUEST_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'RETURNED_FOR_CORRECTION',
  'APPROVED',
  'REJECTED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export type StudentAffairsRequestStatus = (typeof STUDENT_AFFAIRS_REQUEST_STATUSES)[number];

export const STUDENT_AFFAIRS_REQUEST_TRANSITIONS: Readonly<
  Record<StudentAffairsRequestStatus, readonly StudentAffairsRequestStatus[]>
> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['UNDER_REVIEW', 'RETURNED_FOR_CORRECTION', 'CANCELLED'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION', 'IN_PROGRESS', 'CANCELLED'],
  RETURNED_FOR_CORRECTION: ['SUBMITTED', 'CANCELLED'],
  APPROVED: ['IN_PROGRESS', 'COMPLETED'],
  REJECTED: [],
  IN_PROGRESS: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],
  CANCELLED: [],
};

export const STUDENT_AFFAIRS_PRIORITIES = ['LOW', 'NORMAL', 'HIGH', 'URGENT'] as const;

export const STUDENT_TRANSFER_TYPES = ['SECTION', 'GRADE', 'BRANCH', 'EXTERNAL'] as const;
export type StudentTransferType = (typeof STUDENT_TRANSFER_TYPES)[number];

export const STUDENT_TRANSFER_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type StudentTransferStatus = (typeof STUDENT_TRANSFER_STATUSES)[number];

export const STUDENT_TRANSFER_TRANSITIONS: Readonly<
  Record<StudentTransferStatus, readonly StudentTransferStatus[]>
> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export const STUDENT_WITHDRAWAL_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type StudentWithdrawalStatus = (typeof STUDENT_WITHDRAWAL_STATUSES)[number];

export const STUDENT_WITHDRAWAL_TRANSITIONS: Readonly<
  Record<StudentWithdrawalStatus, readonly StudentWithdrawalStatus[]>
> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export const STUDENT_RE_ADMISSION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'APPROVED',
  'REJECTED',
  'COMPLETED',
  'CANCELLED',
] as const;
export type StudentReAdmissionStatus = (typeof STUDENT_RE_ADMISSION_STATUSES)[number];

export const STUDENT_RE_ADMISSION_TRANSITIONS: Readonly<
  Record<StudentReAdmissionStatus, readonly StudentReAdmissionStatus[]>
> = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['COMPLETED', 'CANCELLED'],
  REJECTED: [],
  COMPLETED: [],
  CANCELLED: [],
};

export const CLEARANCE_ITEM_STATUSES = [
  'PENDING',
  'APPROVED',
  'REJECTED',
  'WAIVED',
  'NOT_APPLICABLE',
] as const;
export type ClearanceItemStatus = (typeof CLEARANCE_ITEM_STATUSES)[number];

export const CLEARANCE_SOURCES = ['MANUAL', 'FINANCE', 'LIBRARY', 'DOCUMENTS', 'OTHER'] as const;

export const ADMINISTRATIVE_NOTE_CATEGORIES = [
  'GENERAL',
  'PARENT_COMMUNICATION',
  'DOCUMENT_FOLLOW_UP',
  'INTERNAL_CASE',
  'ADMIN_ACTION',
] as const;

export const ADMINISTRATIVE_NOTE_CONFIDENTIALITY = [
  'NORMAL',
  'RESTRICTED',
  'CONFIDENTIAL',
] as const;
export type NoteConfidentiality = (typeof ADMINISTRATIVE_NOTE_CONFIDENTIALITY)[number];

export const OFFICIAL_DOCUMENT_TYPES = [
  'ENROLLMENT_CERTIFICATE',
  'STATUS_CERTIFICATE',
  'TRANSFER_CERTIFICATE',
  'WITHDRAWAL_CERTIFICATE',
  'CLEARANCE_LETTER',
  'OFFICIAL_LETTER',
] as const;
export type OfficialDocumentType = (typeof OFFICIAL_DOCUMENT_TYPES)[number];

export const OFFICIAL_DOCUMENT_STATUSES = ['ISSUED', 'REVOKED', 'CANCELLED'] as const;

export const STUDENT_STATUS_TRANSITIONS: Readonly<Record<string, readonly string[]>> = {
  ACTIVE: ['INACTIVE', 'SUSPENDED', 'WITHDRAWN', 'TRANSFERRED', 'GRADUATED', 'ARCHIVED'],
  INACTIVE: ['ACTIVE', 'WITHDRAWN', 'TRANSFERRED', 'ARCHIVED'],
  SUSPENDED: ['ACTIVE', 'WITHDRAWN', 'TRANSFERRED', 'ARCHIVED'],
  WITHDRAWN: ['ACTIVE', 'ARCHIVED'],
  TRANSFERRED: ['ARCHIVED'],
  GRADUATED: ['ARCHIVED'],
  ARCHIVED: [],
};

export const SIGNIFICANT_STUDENT_STATUSES = new Set([
  'INACTIVE',
  'SUSPENDED',
  'WITHDRAWN',
  'TRANSFERRED',
  'GRADUATED',
  'ARCHIVED',
]);

export const DEFAULT_REQUEST_TYPES = [
  {
    code: 'ENROLLMENT_CERTIFICATE',
    nameEn: 'Enrollment certificate request',
    nameAr: 'طلب شهادة قيد',
    category: 'CERTIFICATE',
    requiresApproval: true,
    displayOrder: 10,
  },
  {
    code: 'STATUS_CERTIFICATE',
    nameEn: 'Student status certificate request',
    nameAr: 'طلب شهادة حالة طالب',
    category: 'CERTIFICATE',
    requiresApproval: true,
    displayOrder: 20,
  },
  {
    code: 'ACADEMIC_STATEMENT',
    nameEn: 'Academic statement request',
    nameAr: 'طلب بيان أكاديمي',
    category: 'CERTIFICATE',
    requiresApproval: true,
    displayOrder: 30,
  },
  {
    code: 'TRANSFER',
    nameEn: 'Transfer request',
    nameAr: 'طلب نقل',
    category: 'TRANSFER',
    requiresApproval: true,
    displayOrder: 40,
  },
  {
    code: 'WITHDRAWAL',
    nameEn: 'Withdrawal request',
    nameAr: 'طلب سحب',
    category: 'WITHDRAWAL',
    requiresApproval: true,
    displayOrder: 50,
  },
  {
    code: 'RE_ADMISSION',
    nameEn: 'Re-admission request',
    nameAr: 'طلب إعادة قبول',
    category: 'RE_ADMISSION',
    requiresApproval: true,
    displayOrder: 60,
  },
  {
    code: 'DATA_CORRECTION',
    nameEn: 'Personal data correction request',
    nameAr: 'طلب تصحيح بيانات شخصية',
    category: 'RECORDS',
    requiresApproval: true,
    displayOrder: 70,
  },
  {
    code: 'CONTACT_UPDATE',
    nameEn: 'Contact information update request',
    nameAr: 'طلب تحديث بيانات الاتصال',
    category: 'RECORDS',
    requiresApproval: false,
    displayOrder: 80,
  },
  {
    code: 'DOCUMENT_COLLECTION',
    nameEn: 'Document collection request',
    nameAr: 'طلب استلام مستند',
    category: 'DOCUMENTS',
    requiresApproval: false,
    displayOrder: 90,
  },
  {
    code: 'OFFICIAL_LETTER',
    nameEn: 'Official letter request',
    nameAr: 'طلب خطاب رسمي',
    category: 'LETTER',
    requiresApproval: true,
    displayOrder: 100,
  },
  {
    code: 'OTHER',
    nameEn: 'Other administrative request',
    nameAr: 'طلب إداري آخر',
    category: 'GENERAL',
    requiresApproval: true,
    displayOrder: 110,
  },
] as const;

export const DEFAULT_DOCUMENT_TEMPLATES = [
  {
    code: 'ENROLLMENT_CERTIFICATE',
    nameEn: 'Student enrollment certificate',
    nameAr: 'شهادة قيد طالب',
    documentType: 'ENROLLMENT_CERTIFICATE',
    titleEn: 'STUDENT ENROLLMENT CERTIFICATE',
    titleAr: 'شهادة قيد طالب',
    bodyEn:
      'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) is enrolled at {{branchNameEn}} for the academic year {{academicYearName}}, grade {{gradeNameEn}}, section {{sectionNameEn}}.',
    bodyAr:
      'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) مسجل في {{branchNameAr}} للعام الدراسي {{academicYearName}}، الصف {{gradeNameAr}}، الشعبة {{sectionNameAr}}.',
    displayOrder: 10,
  },
  {
    code: 'STATUS_CERTIFICATE',
    nameEn: 'Student status certificate',
    nameAr: 'شهادة حالة طالب',
    documentType: 'STATUS_CERTIFICATE',
    titleEn: 'STUDENT STATUS CERTIFICATE',
    titleAr: 'شهادة حالة طالب',
    bodyEn:
      'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) has the administrative status {{studentStatus}} as of {{issueDate}}.',
    bodyAr:
      'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) حالته الإدارية {{studentStatusAr}} بتاريخ {{issueDate}}.',
    displayOrder: 20,
  },
  {
    code: 'TRANSFER_CERTIFICATE',
    nameEn: 'Transfer certificate',
    nameAr: 'شهادة نقل',
    documentType: 'TRANSFER_CERTIFICATE',
    titleEn: 'TRANSFER CERTIFICATE',
    titleAr: 'شهادة نقل',
    bodyEn:
      'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) has completed the transfer process from {{branchNameEn}} effective {{effectiveDate}}.',
    bodyAr:
      'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) أكمل إجراءات النقل من {{branchNameAr}} اعتباراً من {{effectiveDate}}.',
    displayOrder: 30,
  },
  {
    code: 'WITHDRAWAL_CERTIFICATE',
    nameEn: 'Withdrawal certificate',
    nameAr: 'شهادة سحب',
    documentType: 'WITHDRAWAL_CERTIFICATE',
    titleEn: 'WITHDRAWAL CERTIFICATE',
    titleAr: 'شهادة سحب',
    bodyEn:
      'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) withdrew from {{branchNameEn}} effective {{effectiveDate}}.',
    bodyAr:
      'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) انسحب من {{branchNameAr}} اعتباراً من {{effectiveDate}}.',
    displayOrder: 40,
  },
  {
    code: 'CLEARANCE_LETTER',
    nameEn: 'Student clearance letter',
    nameAr: 'خطاب براءة ذمة طالب',
    documentType: 'CLEARANCE_LETTER',
    titleEn: 'STUDENT CLEARANCE LETTER',
    titleAr: 'خطاب براءة ذمة طالب',
    bodyEn:
      'This is to certify that {{studentNameEn}} (student number {{studentNumber}}) has completed the configured school clearance checklist for the withdrawal dated {{effectiveDate}}.',
    bodyAr:
      'تشهد إدارة المدرسة بأن الطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) أكمل قائمة البراءة المكونة من {{clearanceSummaryAr}} بتاريخ {{effectiveDate}}.',
    displayOrder: 50,
  },
  {
    code: 'OFFICIAL_LETTER',
    nameEn: 'Official administrative letter',
    nameAr: 'خطاب إداري رسمي',
    documentType: 'OFFICIAL_LETTER',
    titleEn: 'OFFICIAL LETTER',
    titleAr: 'خطاب رسمي',
    bodyEn:
      'To whom it may concern: this letter confirms the student affairs record of {{studentNameEn}} (student number {{studentNumber}}) at {{branchNameEn}}.',
    bodyAr:
      'إلى من يهمه الأمر: يفيد هذا الخطاب بالسجل الإداري للطالب {{studentNameAr}} (رقم الطالب {{studentNumber}}) في {{branchNameAr}}.',
    displayOrder: 60,
  },
] as const;

export const DOCUMENT_TYPE_SOURCE_REQUIREMENTS: Readonly<Record<string, string[]>> = {
  ENROLLMENT_CERTIFICATE: ['ACTIVE_ENROLLMENT'],
  STATUS_CERTIFICATE: ['STUDENT'],
  TRANSFER_CERTIFICATE: ['COMPLETED_TRANSFER'],
  WITHDRAWAL_CERTIFICATE: ['COMPLETED_WITHDRAWAL'],
  CLEARANCE_LETTER: ['COMPLETED_WITHDRAWAL', 'APPROVED_CLEARANCE'],
  OFFICIAL_LETTER: ['STUDENT'],
};

export const STUDENT_STATUS_LABELS_AR: Readonly<Record<string, string>> = {
  ACTIVE: 'نشط',
  INACTIVE: 'غير نشط',
  SUSPENDED: 'موقوف',
  WITHDRAWN: 'منسحب',
  TRANSFERRED: 'منقول',
  GRADUATED: 'متخرج',
  ARCHIVED: 'مؤرشف',
};
