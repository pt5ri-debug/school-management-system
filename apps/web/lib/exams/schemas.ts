import { z } from 'zod';

export const EXAM_STATUSES = ['DRAFT', 'PUBLISHED', 'CLOSED'] as const;
export type ExamStatus = (typeof EXAM_STATUSES)[number];

const nameSchema = z.string().trim().min(1).max(160);
const codeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(64)
  .regex(
    /^[a-z][a-z0-9_.-]*$/,
    'Code must start with a letter and use lowercase letters or numbers',
  );
const idSchema = z.string().uuid();
const optionalTextSchema = z.string().trim().max(500).nullable().optional();
const assessmentTypeSchema = z.string().trim().min(1).max(80);
const reasonSchema = z.string().trim().min(5).max(500);

export const markValueSchema = z
  .string()
  .trim()
  .regex(/^\d{1,6}(\.\d{1,2})?$/, 'Marks must be a non-negative decimal with at most two places')
  .transform((value) => {
    const [whole, fraction = ''] = value.split('.');
    return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  });

export const basisPointsSchema = z.number().int().min(0).max(10000);

function atLeastOneField<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  return schema.refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'At least one field is required',
  });
}

export const createSubjectSchema = z
  .object({ code: codeSchema, nameEn: nameSchema, nameAr: nameSchema })
  .strict();

export const updateSubjectSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createGradingScaleSchema = z
  .object({ code: codeSchema, nameEn: nameSchema, nameAr: nameSchema })
  .strict();

export const updateGradingScaleSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createGradingBandSchema = z
  .object({
    gradingScaleId: idSchema,
    labelEn: nameSchema,
    labelAr: nameSchema,
    minBasisPoints: basisPointsSchema,
    maxBasisPoints: basisPointsSchema,
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict()
  .refine((value) => value.minBasisPoints < value.maxBasisPoints, {
    message: 'Minimum percentage must be lower than maximum percentage',
    path: ['maxBasisPoints'],
  });

export const updateGradingBandSchema = atLeastOneField(
  z
    .object({
      labelEn: nameSchema.optional(),
      labelAr: nameSchema.optional(),
      minBasisPoints: basisPointsSchema.optional(),
      maxBasisPoints: basisPointsSchema.optional(),
      displayOrder: z.number().int().min(0).max(10000).optional(),
    })
    .strict(),
);

export const createExamSchema = z
  .object({
    sectionId: idSchema,
    termId: idSchema.nullable().optional(),
    gradingScaleId: idSchema.nullable().optional(),
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    assessmentType: assessmentTypeSchema,
    examDate: z.coerce.date(),
    isMakeup: z.boolean().optional(),
  })
  .strict();

export const updateExamSchema = atLeastOneField(
  z
    .object({
      termId: idSchema.nullable().optional(),
      gradingScaleId: idSchema.nullable().optional(),
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      assessmentType: assessmentTypeSchema.optional(),
      examDate: z.coerce.date().optional(),
    })
    .strict(),
);

export const createExamSubjectSchema = z
  .object({
    subjectId: idSchema,
    maxMark: markValueSchema,
    passMark: markValueSchema.nullable().optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict()
  .refine((value) => value.maxMark > 0, {
    message: 'Maximum mark must be greater than zero',
    path: ['maxMark'],
  })
  .refine(
    (value) =>
      value.passMark === null || value.passMark === undefined || value.passMark <= value.maxMark,
    {
      message: 'Pass mark cannot exceed the maximum mark',
      path: ['passMark'],
    },
  );

export const updateExamSubjectSchema = atLeastOneField(
  z
    .object({
      maxMark: markValueSchema.optional(),
      passMark: markValueSchema.nullable().optional(),
      displayOrder: z.number().int().min(0).max(10000).optional(),
    })
    .strict(),
);

export const markEntrySchema = z
  .object({
    examSubjectId: idSchema,
    studentId: idSchema,
    score: markValueSchema.nullable().optional(),
    isAbsent: z.boolean().optional(),
    examStatus: z
      .enum(['NOT_ENTERED', 'PRESENT', 'ABSENT', 'EXCUSED', 'MAKEUP_REQUIRED', 'MAKEUP_COMPLETED'])
      .optional(),
    excuseId: idSchema.nullable().optional(),
    remarks: optionalTextSchema,
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .refine(
    (value) => !(value.isAbsent === true && value.score !== null && value.score !== undefined),
    {
      message: 'An absent student cannot have a numeric score',
      path: ['score'],
    },
  )
  .refine(
    (value) =>
      !(
        value.examStatus &&
        ['ABSENT', 'EXCUSED', 'MAKEUP_REQUIRED', 'NOT_ENTERED'].includes(value.examStatus) &&
        value.score !== null &&
        value.score !== undefined
      ),
    {
      message: 'A non-present status cannot carry a numeric score',
      path: ['score'],
    },
  )
  .refine((value) => value.examStatus !== 'EXCUSED' || Boolean(value.excuseId), {
    message: 'An excused mark requires an approved excuse reference',
    path: ['excuseId'],
  });

export const saveExamMarksSchema = z
  .object({ marks: z.array(markEntrySchema).min(1).max(2000) })
  .strict();

export const examReasonSchema = z.object({ reason: reasonSchema }).strict();

export const EXAM_PERIOD_STATUSES = ['DRAFT', 'PUBLISHED', 'CANCELLED'] as const;
export const MARK_REGISTER_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'RETURNED',
  'APPROVED',
  'LOCKED',
] as const;
export const EXAM_MARK_STATUSES = [
  'NOT_ENTERED',
  'PRESENT',
  'ABSENT',
  'EXCUSED',
  'MAKEUP_REQUIRED',
  'MAKEUP_COMPLETED',
] as const;
export const MAKEUP_STATUSES = [
  'REQUESTED',
  'APPROVED',
  'SCHEDULED',
  'COMPLETED',
  'CANCELLED',
] as const;
export const RESULT_BATCH_STATUSES = [
  'DRAFT',
  'CALCULATED',
  'APPROVED',
  'PUBLISHED',
  'LOCKED',
  'REVOKED',
  'SUPERSEDED',
] as const;

const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:MM in 24-hour format');

export const createAssessmentCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const updateAssessmentCategorySchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      displayOrder: z.number().int().min(0).max(10000).optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createExamPeriodSchema = z
  .object({
    branchId: idSchema,
    academicYearId: idSchema,
    termId: idSchema.nullable().optional(),
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    startsOn: z.coerce.date(),
    endsOn: z.coerce.date(),
  })
  .strict()
  .refine((value) => value.startsOn <= value.endsOn, {
    message: 'Period end date must be on or after the start date',
    path: ['endsOn'],
  });

export const updateExamPeriodSchema = atLeastOneField(
  z
    .object({
      termId: idSchema.nullable().optional(),
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      startsOn: z.coerce.date().optional(),
      endsOn: z.coerce.date().optional(),
    })
    .strict(),
);

export const examScheduleSchema = z
  .object({
    periodId: idSchema.nullable().optional(),
    assessmentCategoryId: idSchema.nullable().optional(),
    startTime: timeSchema.nullable().optional(),
    durationMinutes: z.number().int().min(1).max(1440).nullable().optional(),
    roomId: idSchema.nullable().optional(),
    termExceptionReason: z.string().trim().min(5).max(500).nullable().optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict();

export const assignExamTeacherSchema = z.object({ userId: idSchema }).strict();

export const examMarkStatusSchema = z.enum(EXAM_MARK_STATUSES);

export const markEntrySchemaV2 = z
  .object({
    examSubjectId: idSchema,
    studentId: idSchema,
    score: markValueSchema.nullable().optional(),
    examStatus: examMarkStatusSchema.optional(),
    excuseId: idSchema.nullable().optional(),
    remarks: optionalTextSchema,
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .refine(
    (value) =>
      !(
        (value.examStatus === 'ABSENT' ||
          value.examStatus === 'EXCUSED' ||
          value.examStatus === 'MAKEUP_REQUIRED' ||
          value.examStatus === 'NOT_ENTERED') &&
        value.score !== null &&
        value.score !== undefined
      ),
    { message: 'A non-present status cannot carry a numeric score', path: ['score'] },
  )
  .refine((value) => value.examStatus !== 'EXCUSED' || Boolean(value.excuseId), {
    message: 'An excused mark requires an approved excuse reference',
    path: ['excuseId'],
  });

export const saveExamMarksSchemaV2 = z
  .object({ marks: z.array(markEntrySchemaV2).min(1).max(2000) })
  .strict();

export const markRegisterActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'RETURN', 'APPROVE', 'REOPEN', 'LOCK']),
    reason: z.string().trim().min(5).max(500).optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .refine(
    (value) => !(value.action === 'RETURN' || value.action === 'REOPEN') || Boolean(value.reason),
    { message: 'A reason is required for this action', path: ['reason'] },
  );

export const makeupRequestSchema = z
  .object({
    markId: idSchema,
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export const makeupDecisionSchema = z
  .object({
    action: z.enum(['APPROVE', 'SCHEDULE', 'COMPLETE', 'CANCEL']),
    reason: z.string().trim().min(5).max(500).optional(),
    makeupExamId: idSchema.optional(),
    makeupMarkId: idSchema.optional(),
    includeInResult: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.action !== 'SCHEDULE' || Boolean(value.makeupExamId), {
    message: 'A makeup exam is required when scheduling',
    path: ['makeupExamId'],
  })
  .refine((value) => value.action !== 'COMPLETE' || Boolean(value.makeupMarkId), {
    message: 'A makeup mark is required when completing',
    path: ['makeupMarkId'],
  });

export const calculateResultBatchSchema = z
  .object({
    sectionId: idSchema,
    academicYearId: idSchema,
    termId: idSchema.nullable().optional(),
    examPeriodId: idSchema.nullable().optional(),
    gradingScaleId: idSchema.nullable().optional(),
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    subjectWeighting: z.enum(['EQUAL', 'SCORE']).optional(),
    supersedesBatchId: idSchema.nullable().optional(),
    reason: z.string().trim().min(5).max(500).optional(),
  })
  .strict();

export const resultBatchActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'PUBLISH', 'LOCK', 'REVOKE']),
    reason: z.string().trim().min(5).max(500).optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict()
  .refine((value) => value.action !== 'REVOKE' || Boolean(value.reason), {
    message: 'A reason is required to revoke a publication',
    path: ['reason'],
  });
