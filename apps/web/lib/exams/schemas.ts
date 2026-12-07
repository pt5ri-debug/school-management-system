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
  );

export const saveExamMarksSchema = z
  .object({ marks: z.array(markEntrySchema).min(1).max(2000) })
  .strict();

export const examReasonSchema = z.object({ reason: reasonSchema }).strict();
