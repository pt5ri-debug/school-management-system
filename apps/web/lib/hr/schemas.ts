import { z } from 'zod';
import { uuidSchema } from '@sms/validation';
import {
  HR_ACCRUAL_PERIODS,
  HR_ASSIGNMENT_TYPES,
  HR_ATTENDANCE_SOURCES,
  HR_ATTENDANCE_STATUSES,
  HR_CONTRACT_STATUSES,
  HR_CONTRACT_TRANSITIONS,
  HR_EVALUATION_STATUSES,
  HR_LEAVE_CATEGORIES,
  HR_LEAVE_STATUSES,
  HR_PERMISSION_REQUEST_STATUSES,
  HR_PERMISSION_REQUEST_TYPES,
  HR_REQUEST_STATUSES,
  HR_REPORT_TYPES,
  HR_SKILL_PROFICIENCIES,
  HR_TEACHER_ASSIGNMENT_ROLES,
  HR_TRAINING_COMPLETION_STATUSES,
  HR_TRAINING_DELIVERY_METHODS,
  HR_TRAINING_PLAN_STATUSES,
  HR_TRAINING_STATUSES,
  HR_UNIT_TYPES,
} from './constants';

const optionalText = z.string().trim().max(8000).nullable().optional();
const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Z0-9_-]+$/, 'Code must use uppercase letters, numbers, dashes, or underscores');
const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:MM in 24-hour format');
const dateSchema = z.coerce.date();
const emailSchema = z.string().trim().email().max(320).nullable().optional();
const phoneSchema = z.string().trim().max(40).nullable().optional();
const nameSchema = z.string().trim().min(2).max(160);
const pageSchema = z.coerce.number().int().min(1).max(100000).optional();
const pageSizeSchema = z.coerce.number().int().min(1).max(100).optional();

export const hrSettingsSchema = z
  .object({
    branchId: uuidSchema,
    isEnabled: z.boolean(),
    employeeNumberPrefix: z
      .string()
      .trim()
      .min(1)
      .max(20)
      .regex(/^[A-Z0-9_-]+$/, 'Prefix must use uppercase letters, numbers, dashes, or underscores'),
    employeeNumberPadding: z.number().int().min(1).max(10),
    contractExpiryAlertDays: z.number().int().min(0).max(365),
    probationDefaultDays: z.number().int().min(0).max(365),
    defaultWorkScheduleId: uuidSchema.nullable().optional(),
    allowEmployeeSelfService: z.boolean(),
    requireLeaveApproval: z.boolean(),
    allowPartialDayLeave: z.boolean(),
    attendanceRequiresApproval: z.boolean(),
    notes: optionalText,
  })
  .strict();

export const departmentSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    unitType: z.enum(HR_UNIT_TYPES).optional(),
    parentId: uuidSchema.nullable().optional(),
    managerEmployeeId: uuidSchema.nullable().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const departmentUpdateSchema = departmentSchema.partial().extend({ id: uuidSchema });

export const jobGradeSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    level: z.number().int().min(1).max(100),
    description: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();
export const jobGradeUpdateSchema = jobGradeSchema.partial().extend({ id: uuidSchema });

export const jobTitleSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    jobGradeId: uuidSchema.nullable().optional(),
    description: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();
export const jobTitleUpdateSchema = jobTitleSchema.partial().extend({ id: uuidSchema });

export const employmentTypeSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    isTeaching: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const employmentTypeUpdateSchema = employmentTypeSchema.partial().extend({ id: uuidSchema });

export const contractTypeSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const contractTypeUpdateSchema = contractTypeSchema.partial().extend({ id: uuidSchema });

export const employmentStatusSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    category: z.enum(['ACTIVE', 'PROBATION', 'SUSPENDED', 'SEPARATED']),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const employmentStatusUpdateSchema = employmentStatusSchema
  .partial()
  .extend({ id: uuidSchema });

const workScheduleBaseSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    workingDays: z.string().trim().max(40),
    startTime: timeSchema,
    endTime: timeSchema,
    breakMinutes: z.number().int().min(0).max(720).optional(),
    graceMinutes: z.number().int().min(0).max(240).optional(),
    requiredMinutesPerDay: z.number().int().min(1).max(1440).nullable().optional(),
    isDefault: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const workScheduleSchema = workScheduleBaseSchema.superRefine((value, ctx) => {
  if (value.startTime >= value.endTime) {
    ctx.addIssue({
      code: 'custom',
      message: 'End time must be after start time',
      path: ['endTime'],
    });
  }
});
export const workScheduleUpdateSchema = workScheduleBaseSchema.partial().extend({ id: uuidSchema });

export const leaveTypeSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    category: z.enum(HR_LEAVE_CATEGORIES),
    requiresDocument: z.boolean().optional(),
    allowPartialDay: z.boolean().optional(),
    isPaid: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const leaveTypeUpdateSchema = leaveTypeSchema.partial().extend({ id: uuidSchema });

const leavePolicyBaseSchema = z
  .object({
    branchId: uuidSchema,
    leaveTypeId: uuidSchema,
    employmentTypeId: uuidSchema.nullable().optional(),
    entitlementDays: z.number().int().min(0).max(365),
    accrualPeriod: z.enum(HR_ACCRUAL_PERIODS),
    maxCarryOverDays: z.number().int().min(0).max(365),
    minNoticeDays: z.number().int().min(0).max(365),
    maxConsecutiveDays: z.number().int().min(1).max(365).nullable().optional(),
    requiresDocument: z.boolean().optional(),
    effectiveFrom: dateSchema.nullable().optional(),
    effectiveTo: dateSchema.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const leavePolicySchema = leavePolicyBaseSchema.superRefine((value, ctx) => {
  if (value.effectiveFrom && value.effectiveTo && value.effectiveTo < value.effectiveFrom) {
    ctx.addIssue({
      code: 'custom',
      message: 'Effective end must be after effective start',
      path: ['effectiveTo'],
    });
  }
});
export const leavePolicyUpdateSchema = leavePolicyBaseSchema.partial().extend({ id: uuidSchema });

export const documentCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    isConfidential: z.boolean().optional(),
    requiresExpiry: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const documentCategoryUpdateSchema = documentCategorySchema
  .partial()
  .extend({ id: uuidSchema });

export const requestTypeSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    requiresApproval: z.boolean().optional(),
    requiresSalaryData: z.boolean().optional(),
    templateEn: optionalText,
    templateAr: optionalText,
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const requestTypeUpdateSchema = requestTypeSchema.partial().extend({ id: uuidSchema });

export const employeeSchema = z
  .object({
    branchId: uuidSchema,
    employeeNumber: z.string().trim().min(1).max(40).nullable().optional(),
    userId: uuidSchema.nullable().optional(),
    nameEn: nameSchema,
    nameAr: nameSchema,
    dateOfBirth: dateSchema.nullable().optional(),
    gender: z.string().trim().max(20).nullable().optional(),
    personalEmail: emailSchema,
    workEmail: emailSchema,
    phone: phoneSchema,
    addressEn: optionalText,
    addressAr: optionalText,
    emergencyContactName: optionalText,
    emergencyContactPhone: phoneSchema,
    emergencyContactRelation: optionalText,
    departmentId: uuidSchema.nullable().optional(),
    jobTitleId: uuidSchema.nullable().optional(),
    jobGradeId: uuidSchema.nullable().optional(),
    employmentTypeId: uuidSchema.nullable().optional(),
    employmentStatusId: uuidSchema,
    hireDate: dateSchema,
    probationEndDate: dateSchema.nullable().optional(),
    contractStartDate: dateSchema.nullable().optional(),
    contractEndDate: dateSchema.nullable().optional(),
    reportingManagerId: uuidSchema.nullable().optional(),
    workLocation: optionalText,
    workScheduleId: uuidSchema.nullable().optional(),
    qualificationsSummary: optionalText,
    certificationsSummary: optionalText,
    teachingSpecializations: optionalText,
    yearsExperience: z.number().int().min(0).max(80).nullable().optional(),
    previousEmployment: optionalText,
    skills: optionalText,
    isActive: z.boolean().optional(),
  })
  .strict();
export const employeeUpdateSchema = employeeSchema.partial().extend({ id: uuidSchema });

export const employeeStatusChangeSchema = z
  .object({
    employeeId: uuidSchema,
    employmentStatusId: uuidSchema,
    effectiveDate: dateSchema,
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const assignmentSchema = z
  .object({
    employeeId: uuidSchema,
    branchId: uuidSchema.nullable().optional(),
    departmentId: uuidSchema.nullable().optional(),
    jobTitleId: uuidSchema.nullable().optional(),
    jobGradeId: uuidSchema.nullable().optional(),
    reportingManagerId: uuidSchema.nullable().optional(),
    workLocation: optionalText,
    assignmentType: z.enum(HR_ASSIGNMENT_TYPES),
    isPrimary: z.boolean().optional(),
    effectiveFrom: dateSchema,
    effectiveTo: dateSchema.nullable().optional(),
    reason: z.string().trim().min(3).max(2000),
    approvedBy: uuidSchema.nullable().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.effectiveTo && value.effectiveTo < value.effectiveFrom) {
      ctx.addIssue({
        code: 'custom',
        message: 'Effective end must be after effective start',
        path: ['effectiveTo'],
      });
    }
  });

export const qualificationSchema = z
  .object({
    employeeId: uuidSchema,
    degree: z.string().trim().min(2).max(200),
    institution: z.string().trim().min(2).max(200),
    fieldOfStudy: optionalText,
    startYear: z.number().int().min(1900).max(2200).nullable().optional(),
    endYear: z.number().int().min(1900).max(2200).nullable().optional(),
    grade: optionalText,
    attachmentId: uuidSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();
export const certificationSchema = z
  .object({
    employeeId: uuidSchema,
    name: z.string().trim().min(2).max(200),
    issuer: z.string().trim().min(2).max(200),
    referenceNumber: optionalText,
    issuedAt: dateSchema.nullable().optional(),
    expiresAt: dateSchema.nullable().optional(),
    attachmentId: uuidSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();
export const skillSchema = z
  .object({
    employeeId: uuidSchema,
    skill: z.string().trim().min(1).max(120),
    proficiency: z.enum(HR_SKILL_PROFICIENCIES),
    notes: optionalText,
  })
  .strict();
export const employeeNoteSchema = z
  .object({
    employeeId: uuidSchema,
    note: z.string().trim().min(3).max(8000),
    isConfidential: z.boolean().optional(),
  })
  .strict();

const contractBaseSchema = z
  .object({
    employeeId: uuidSchema,
    contractNumber: z.string().trim().min(1).max(60).nullable().optional(),
    contractTypeId: uuidSchema,
    jobTitleId: uuidSchema.nullable().optional(),
    departmentId: uuidSchema.nullable().optional(),
    startDate: dateSchema,
    endDate: dateSchema.nullable().optional(),
    workingHoursPerWeek: z.number().int().min(1).max(168).nullable().optional(),
    status: z.enum(HR_CONTRACT_STATUSES).optional(),
    notes: optionalText,
  })
  .strict();
export const contractSchema = contractBaseSchema.superRefine((value, ctx) => {
  if (value.endDate && value.endDate < value.startDate) {
    ctx.addIssue({
      code: 'custom',
      message: 'Contract end must be after start',
      path: ['endDate'],
    });
  }
});
export const contractUpdateSchema = contractBaseSchema.partial().extend({ id: uuidSchema });
export const contractStatusSchema = z
  .object({
    contractId: uuidSchema,
    status: z.enum(HR_CONTRACT_STATUSES),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();
export const contractRenewalSchema = z
  .object({
    contractId: uuidSchema,
    startDate: dateSchema,
    endDate: dateSchema.nullable().optional(),
    contractTypeId: uuidSchema.optional(),
    jobTitleId: uuidSchema.nullable().optional(),
    departmentId: uuidSchema.nullable().optional(),
    workingHoursPerWeek: z.number().int().min(1).max(168).nullable().optional(),
    notes: optionalText,
  })
  .strict();
export const contractDocumentSchema = z
  .object({
    contractId: uuidSchema,
    attachmentId: uuidSchema,
    documentType: z.string().trim().min(2).max(80),
  })
  .strict();

export const employeeDocumentSchema = z
  .object({
    employeeId: uuidSchema,
    attachmentId: uuidSchema,
    categoryId: uuidSchema,
    title: z.string().trim().min(2).max(200),
    expiresAt: dateSchema.nullable().optional(),
    isConfidential: z.boolean().optional(),
  })
  .strict();

export const attendanceSchema = z
  .object({
    employeeId: uuidSchema,
    attendanceDate: dateSchema,
    workScheduleId: uuidSchema.nullable().optional(),
    checkInAt: dateSchema.nullable().optional(),
    checkOutAt: dateSchema.nullable().optional(),
    status: z.enum(HR_ATTENDANCE_STATUSES).optional(),
    overtimeMinutes: z.number().int().min(0).max(1440).optional(),
    source: z.enum(HR_ATTENDANCE_SOURCES).optional(),
    notes: optionalText,
  })
  .strict();
export const attendanceCorrectionRequestSchema = z
  .object({
    attendanceId: uuidSchema,
    requestedCheckInAt: dateSchema.nullable().optional(),
    requestedCheckOutAt: dateSchema.nullable().optional(),
    requestedStatus: z.enum(HR_ATTENDANCE_STATUSES).nullable().optional(),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();
export const attendanceCorrectionReviewSchema = z
  .object({
    correctionId: uuidSchema,
    decision: z.enum(['APPROVED', 'REJECTED']),
    reviewNotes: z.string().trim().min(3).max(2000),
  })
  .strict();

export const leaveBalanceSchema = z
  .object({
    employeeId: uuidSchema,
    leaveTypeId: uuidSchema,
    periodKey: z.string().trim().min(4).max(20),
    entitledDays: z.number().int().min(0).max(365),
    accruedDays: z.number().int().min(0).max(365).optional(),
    carriedOverDays: z.number().int().min(0).max(365).optional(),
    adjustmentDays: z.number().int().min(-365).max(365).optional(),
  })
  .strict();

export const leaveRequestSchema = z
  .object({
    employeeId: uuidSchema,
    leaveTypeId: uuidSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    isPartialDay: z.boolean().optional(),
    startTime: timeSchema.nullable().optional(),
    endTime: timeSchema.nullable().optional(),
    days: z.number().int().min(1).max(365),
    reason: z.string().trim().min(3).max(2000),
    attachmentId: uuidSchema.nullable().optional(),
    submit: z.boolean().optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.endDate < value.startDate) {
      ctx.addIssue({
        code: 'custom',
        message: 'End date must be after start date',
        path: ['endDate'],
      });
    }
    if (value.isPartialDay && (!value.startTime || !value.endTime)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Partial-day leave requires start and end times',
        path: ['startTime'],
      });
    }
  });
export const leaveTransitionSchema = z
  .object({
    leaveRequestId: uuidSchema,
    status: z.enum(HR_LEAVE_STATUSES),
    reason: z.string().trim().max(2000).optional(),
    returnToWorkDate: dateSchema.nullable().optional(),
  })
  .strict();

export const permissionRequestSchema = z
  .object({
    employeeId: uuidSchema,
    requestType: z.enum(HR_PERMISSION_REQUEST_TYPES),
    requestDate: dateSchema,
    startTime: timeSchema,
    endTime: timeSchema,
    minutes: z.number().int().min(1).max(720),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.startTime >= value.endTime) {
      ctx.addIssue({
        code: 'custom',
        message: 'End time must be after start time',
        path: ['endTime'],
      });
    }
  });
export const permissionRequestReviewSchema = z
  .object({
    permissionRequestId: uuidSchema,
    status: z.enum(HR_PERMISSION_REQUEST_STATUSES),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const evaluationPeriodSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    startDate: dateSchema,
    endDate: dateSchema,
    status: z.enum(['DRAFT', 'OPEN', 'CLOSED']).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.endDate < value.startDate) {
      ctx.addIssue({
        code: 'custom',
        message: 'End date must be after start date',
        path: ['endDate'],
      });
    }
  });
export const evaluationTemplateSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    description: optionalText,
    appliesToTeaching: z.boolean().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const evaluationCriterionSchema = z
  .object({
    templateId: uuidSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    description: optionalText,
    maxScore: z.number().int().min(1).max(100),
    weight: z.number().int().min(1).max(100),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();
export const evaluationSchema = z
  .object({
    employeeId: uuidSchema,
    periodId: uuidSchema,
    templateId: uuidSchema,
    reviewerUserId: uuidSchema.nullable().optional(),
    status: z.enum(HR_EVALUATION_STATUSES).optional(),
    employeeComment: optionalText,
    reviewerComment: optionalText,
    finalComment: optionalText,
  })
  .strict();
export const evaluationScoresSchema = z
  .object({
    evaluationId: uuidSchema,
    scores: z
      .array(
        z
          .object({
            criterionId: uuidSchema,
            selfScore: z.number().int().min(0).max(100).nullable().optional(),
            reviewerScore: z.number().int().min(0).max(100).nullable().optional(),
            comment: optionalText,
          })
          .strict(),
      )
      .max(100),
  })
  .strict();
export const evaluationTransitionSchema = z
  .object({
    evaluationId: uuidSchema,
    status: z.enum(HR_EVALUATION_STATUSES),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const trainingCourseSchema = z
  .object({
    branchId: uuidSchema,
    code: codeSchema,
    titleEn: nameSchema,
    titleAr: nameSchema,
    provider: z.string().trim().min(2).max(200),
    category: z.string().trim().min(2).max(80),
    startDate: dateSchema,
    endDate: dateSchema.nullable().optional(),
    durationHours: z.number().int().min(0).max(10000).nullable().optional(),
    deliveryMethod: z.enum(HR_TRAINING_DELIVERY_METHODS),
    location: optionalText,
    status: z.enum(HR_TRAINING_STATUSES).optional(),
    description: optionalText,
  })
  .strict();
export const trainingAttendeeSchema = z
  .object({
    courseId: uuidSchema,
    employeeId: uuidSchema,
    completionStatus: z.enum(HR_TRAINING_COMPLETION_STATUSES).optional(),
    certificateReference: optionalText,
    score: z.number().int().min(0).max(100).nullable().optional(),
    feedback: optionalText,
    attachmentId: uuidSchema.nullable().optional(),
  })
  .strict();
export const trainingPlanSchema = z
  .object({
    employeeId: uuidSchema,
    titleEn: nameSchema,
    titleAr: nameSchema,
    description: optionalText,
    targetDate: dateSchema.nullable().optional(),
    status: z.enum(HR_TRAINING_PLAN_STATUSES).optional(),
  })
  .strict();

export const employeeRequestSchema = z
  .object({
    employeeId: uuidSchema,
    requestTypeId: uuidSchema,
    subject: z.string().trim().min(2).max(200),
    details: optionalText,
    submit: z.boolean().optional(),
  })
  .strict();
export const employeeRequestTransitionSchema = z
  .object({
    requestId: uuidSchema,
    status: z.enum(HR_REQUEST_STATUSES),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();
export const letterIssueSchema = z
  .object({
    employeeId: uuidSchema,
    requestId: uuidSchema.nullable().optional(),
    letterTypeCode: z.string().trim().min(2).max(40),
    language: z.enum(['ar', 'en']),
    content: z.string().trim().min(10).max(20000),
  })
  .strict();
export const letterActionSchema = z
  .object({
    letterId: uuidSchema,
    action: z.enum(['REPRINT', 'CANCEL', 'SUPERSEDE']),
    reason: z.string().trim().min(3).max(2000),
    replacementLetterId: uuidSchema.nullable().optional(),
  })
  .strict();

export const teacherSubjectSchema = z
  .object({
    employeeId: uuidSchema,
    subjectId: uuidSchema,
    isPrimary: z.boolean().optional(),
    notes: optionalText,
  })
  .strict();
export const teacherStageSchema = z
  .object({
    employeeId: uuidSchema,
    stageId: uuidSchema,
    notes: optionalText,
  })
  .strict();
export const teacherAssignmentSchema = z
  .object({
    employeeId: uuidSchema,
    academicYearId: uuidSchema,
    gradeId: uuidSchema.nullable().optional(),
    sectionId: uuidSchema.nullable().optional(),
    classroomId: uuidSchema.nullable().optional(),
    subjectId: uuidSchema.nullable().optional(),
    role: z.enum(HR_TEACHER_ASSIGNMENT_ROLES).optional(),
    effectiveFrom: dateSchema,
    effectiveTo: dateSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const hrListQuerySchema = z
  .object({
    branchId: uuidSchema.optional(),
    departmentId: uuidSchema.optional(),
    jobTitleId: uuidSchema.optional(),
    employmentTypeId: uuidSchema.optional(),
    employmentStatusId: uuidSchema.optional(),
    search: z.string().trim().max(120).optional(),
    status: z.string().trim().max(40).optional(),
    page: pageSchema,
    pageSize: pageSizeSchema,
  })
  .strict();

export const hrReportQuerySchema = z
  .object({
    report: z.enum(HR_REPORT_TYPES),
    branchId: uuidSchema.optional(),
    departmentId: uuidSchema.optional(),
    jobTitleId: uuidSchema.optional(),
    employmentTypeId: uuidSchema.optional(),
    employmentStatusId: uuidSchema.optional(),
    from: z.string().trim().max(30).optional(),
    to: z.string().trim().max(30).optional(),
    format: z.enum(['json', 'csv']).optional(),
  })
  .strict();

export const contractStatusListSchema = z.enum(HR_CONTRACT_STATUSES);
export const contractTransitionStatuses = HR_CONTRACT_TRANSITIONS;
