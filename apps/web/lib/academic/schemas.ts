import { z } from 'zod';
import { ianaTimeZoneSchema, localeSchema } from '@sms/validation';
import { CALENDAR_EVENT_TYPES, SECTION_STATUSES } from './defaults';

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
const optionalTextSchema = z.string().trim().max(500).nullable().optional();
const emailSchema = z.string().trim().toLowerCase().email().max(320).nullable().optional();
const phoneSchema = z.string().trim().max(40).nullable().optional();
const dateSchema = z.coerce.date();
const idSchema = z.string().uuid();
const displayOrderSchema = z.number().int().min(0).max(10000);

function atLeastOneField<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  return schema.refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'At least one field is required',
  });
}

export const updateOrganizationSchema = atLeastOneField(
  z
    .object({
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      defaultLocale: localeSchema.optional(),
      timeZone: ianaTimeZoneSchema.optional(),
    })
    .strict(),
);

export const createBranchSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    timeZone: ianaTimeZoneSchema.nullable().optional(),
    phone: phoneSchema,
    email: emailSchema,
    addressEn: optionalTextSchema,
    addressAr: optionalTextSchema,
    stageIds: z.array(idSchema).max(20).optional(),
  })
  .strict();

export const updateBranchSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      timeZone: ianaTimeZoneSchema.nullable().optional(),
      phone: phoneSchema,
      email: emailSchema,
      addressEn: optionalTextSchema,
      addressAr: optionalTextSchema,
      isActive: z.boolean().optional(),
      stageIds: z.array(idSchema).max(20).optional(),
    })
    .strict(),
);

export const createAcademicYearSchema = z
  .object({
    name: z.string().trim().min(1).max(120),
    startsOn: dateSchema,
    endsOn: dateSchema,
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateAcademicYearSchema = atLeastOneField(
  z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      startsOn: dateSchema.optional(),
      endsOn: dateSchema.optional(),
    })
    .strict(),
);

export const createAcademicTermSchema = z
  .object({
    academicYearId: idSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    startsOn: dateSchema,
    endsOn: dateSchema,
    displayOrder: displayOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateAcademicTermSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      startsOn: dateSchema.optional(),
      endsOn: dateSchema.optional(),
      displayOrder: displayOrderSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createEducationalStageSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    displayOrder: displayOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateEducationalStageSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      displayOrder: displayOrderSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createGradeSchema = z
  .object({
    stageId: idSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    displayOrder: displayOrderSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateGradeSchema = atLeastOneField(
  z
    .object({
      stageId: idSchema.optional(),
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      displayOrder: displayOrderSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createClassroomSchema = z
  .object({
    branchId: idSchema,
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    capacity: z.number().int().positive().max(10000).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateClassroomSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      capacity: z.number().int().positive().max(10000).nullable().optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const createSectionSchema = z
  .object({
    branchId: idSchema,
    academicYearId: idSchema,
    gradeId: idSchema,
    classroomId: idSchema.nullable().optional(),
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    capacity: z.number().int().positive().max(10000),
    status: z.enum(SECTION_STATUSES).optional(),
  })
  .strict();

export const updateSectionSchema = atLeastOneField(
  z
    .object({
      code: codeSchema.optional(),
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      classroomId: idSchema.nullable().optional(),
      capacity: z.number().int().positive().max(10000).optional(),
      status: z.enum(SECTION_STATUSES).optional(),
    })
    .strict(),
);

export const createCalendarEventSchema = z
  .object({
    branchId: idSchema.nullable().optional(),
    academicYearId: idSchema.nullable().optional(),
    titleEn: nameSchema,
    titleAr: nameSchema,
    descriptionEn: optionalTextSchema,
    descriptionAr: optionalTextSchema,
    eventType: z.enum(CALENDAR_EVENT_TYPES),
    startsOn: dateSchema,
    endsOn: dateSchema,
    isActive: z.boolean().optional(),
  })
  .strict();

export const updateCalendarEventSchema = atLeastOneField(
  z
    .object({
      branchId: idSchema.nullable().optional(),
      academicYearId: idSchema.nullable().optional(),
      titleEn: nameSchema.optional(),
      titleAr: nameSchema.optional(),
      descriptionEn: optionalTextSchema,
      descriptionAr: optionalTextSchema,
      eventType: z.enum(CALENDAR_EVENT_TYPES).optional(),
      startsOn: dateSchema.optional(),
      endsOn: dateSchema.optional(),
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const updateAcademicSettingsSchema = z
  .object({
    branchId: idSchema,
    workingDays: z.array(z.coerce.number().int().min(0).max(6)).min(1).max(7),
    nameEn: nameSchema.optional(),
    nameAr: nameSchema.optional(),
  })
  .strict();
