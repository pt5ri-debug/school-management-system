import { z } from 'zod';
import {
  ADMISSION_REVIEW_ACTIONS,
  APPLICATION_GENDERS,
  APPLICATION_STATUSES,
  DOCUMENT_REVIEW_STATUSES,
  ENROLLMENT_TYPES,
  STUDENT_STATUSES,
} from './constants';

const idSchema = z.string().uuid();
const nameSchema = z.string().trim().min(1).max(160);
const optionalNameSchema = z.string().trim().max(160).nullable().optional();
const optionalTextSchema = z.string().trim().max(1000).nullable().optional();
const optionalLongTextSchema = z.string().trim().max(4000).nullable().optional();
const emailSchema = z.string().trim().toLowerCase().email().max(320).nullable().optional();
const phoneSchema = z.string().trim().max(40).nullable().optional();
const identifierSchema = z.string().trim().max(80).nullable().optional();
const dateSchema = z.coerce.date();

const registrationDetailShape = {
  schoolStudentCode: identifierSchema,
  nationalId: identifierSchema,
  studentCode: identifierSchema,
  registrationNumber: identifierSchema,
  nonEgyptianBirthDate: z.coerce.date().nullable().optional(),
  originalNationality: optionalNameSchema,
  countryComingFrom: optionalNameSchema,
  otherNationality: optionalNameSchema,
  religion: optionalNameSchema,
  registrationType: optionalNameSchema,
  inclusionStatus: optionalNameSchema,
  educationalGovernorate: optionalNameSchema,
  guardianshipReason: optionalNameSchema,
  chronicDiseases: optionalLongTextSchema,
  fatherNameEn: optionalNameSchema,
  fatherNameAr: optionalNameSchema,
  fatherNationalId: identifierSchema,
  fatherQualification: optionalNameSchema,
  fatherOccupation: optionalNameSchema,
  fatherPhone: phoneSchema,
  fatherAddress: optionalTextSchema,
  motherNameEn: optionalNameSchema,
  motherNameAr: optionalNameSchema,
  motherNationalId: identifierSchema,
  motherQualification: optionalNameSchema,
  motherOccupation: optionalNameSchema,
  motherPhone: phoneSchema,
  motherAddress: optionalTextSchema,
  guardianNationalId: identifierSchema,
  guardianQualification: optionalNameSchema,
  guardianOccupation: optionalNameSchema,
  guardianAddress: optionalTextSchema,
  enrollmentRegistrationType: optionalNameSchema,
  enrollmentNote: optionalLongTextSchema,
  foreignLanguage: optionalNameSchema,
  secondLanguage: optionalNameSchema,
  exemptions: optionalLongTextSchema,
  specialization: optionalNameSchema,
  gradeId: idSchema.optional(),
};
const codeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(64)
  .regex(/^[a-z][a-z0-9_.-]*$/, 'Code must start with a letter and use lowercase characters');
const prefixSchema = z
  .string()
  .trim()
  .toUpperCase()
  .min(2)
  .max(10)
  .regex(/^[A-Z][A-Z0-9]*$/, 'Prefix must contain uppercase letters or numbers');

const pastDateSchema = dateSchema.refine((value) => value.getTime() < Date.now(), {
  message: 'Date of birth must be in the past',
});

function atLeastOneField<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  return schema.refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'At least one field is required',
  });
}

export const createApplicationSchema = z
  .object({
    branchId: idSchema,
    academicYearId: idSchema,
    stageId: idSchema,
    gradeId: idSchema,
    applicationDate: dateSchema.optional(),
    studentNameEn: nameSchema,
    studentNameAr: nameSchema,
    dateOfBirth: pastDateSchema,
    placeOfBirth: optionalNameSchema,
    gender: z.enum(APPLICATION_GENDERS),
    nationality: optionalNameSchema,
    address: optionalTextSchema,
    phone: phoneSchema,
    email: emailSchema,
    previousSchool: optionalNameSchema,
    guardianNameEn: nameSchema,
    guardianNameAr: optionalNameSchema,
    guardianPhone: z.string().trim().min(3).max(40),
    guardianEmail: emailSchema,
    guardianRelationship: optionalNameSchema,
    notes: optionalTextSchema,
  })
  .strict();

export const updateApplicationSchema = atLeastOneField(
  z
    .object({
      academicYearId: idSchema.optional(),
      stageId: idSchema.optional(),
      gradeId: idSchema.optional(),
      applicationDate: dateSchema.optional(),
      studentNameEn: nameSchema.optional(),
      studentNameAr: nameSchema.optional(),
      dateOfBirth: pastDateSchema.optional(),
      placeOfBirth: optionalNameSchema,
      gender: z.enum(APPLICATION_GENDERS).optional(),
      nationality: optionalNameSchema,
      address: optionalTextSchema,
      phone: phoneSchema,
      email: emailSchema,
      previousSchool: optionalNameSchema,
      guardianNameEn: nameSchema.optional(),
      guardianNameAr: optionalNameSchema,
      guardianPhone: z.string().trim().min(3).max(40).optional(),
      guardianEmail: emailSchema,
      guardianRelationship: optionalNameSchema,
      notes: optionalTextSchema,
    })
    .strict(),
);

export const reviewApplicationSchema = z
  .object({
    action: z.enum(ADMISSION_REVIEW_ACTIONS),
    comment: z.string().trim().max(2000).optional(),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const approveApplicationSchema = z
  .object({
    sectionId: idSchema.optional(),
    existingStudentId: idSchema.optional(),
    existingGuardianId: idSchema.optional(),
    duplicateAcknowledged: z.boolean().optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .strict();

export const rejectApplicationSchema = z
  .object({
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const waitlistApplicationSchema = z
  .object({
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const withdrawApplicationSchema = z
  .object({
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const applicationNoteSchema = z
  .object({
    note: z.string().trim().min(1).max(4000),
  })
  .strict();

export const applicationDocumentReviewSchema = z
  .object({
    reviewStatus: z.enum(DOCUMENT_REVIEW_STATUSES),
    rejectionReason: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine(
    (value) =>
      !['REJECTED', 'REPLACEMENT_REQUIRED'].includes(value.reviewStatus) ||
      Boolean(value.rejectionReason?.trim()),
    { message: 'A reason is required when a document is rejected or a replacement is requested' },
  );

export const updateStudentSchema = atLeastOneField(
  z
    .object({
      nameEn: nameSchema.optional(),
      nameAr: optionalNameSchema,
      dateOfBirth: pastDateSchema.optional(),
      placeOfBirth: optionalNameSchema,
      gender: z.enum(APPLICATION_GENDERS).optional(),
      nationality: optionalNameSchema,
      address: optionalTextSchema,
      phone: phoneSchema,
      email: emailSchema,
      previousSchool: optionalNameSchema,
      photoAttachmentId: idSchema.nullable().optional(),
      sectionId: idSchema.optional(),
      enrollmentDate: dateSchema.optional(),
      guardianNameEn: optionalNameSchema,
      guardianNameAr: optionalNameSchema,
      guardianPhone: phoneSchema,
      guardianRelationship: optionalNameSchema,
      ...registrationDetailShape,
    })
    .strict(),
);

export const studentStatusSchema = z
  .object({
    status: z.enum(STUDENT_STATUSES),
    reason: z.string().trim().max(2000).optional(),
    effectiveDate: z.coerce.date().optional(),
  })
  .strict();

export const createGuardianSchema = z
  .object({
    branchId: idSchema.nullable().optional(),
    nameEn: nameSchema,
    nameAr: optionalNameSchema,
    phone: phoneSchema,
    email: emailSchema,
    address: optionalTextSchema,
    occupation: optionalNameSchema,
  })
  .strict();

export const updateGuardianSchema = atLeastOneField(
  z
    .object({
      nameEn: nameSchema.optional(),
      nameAr: optionalNameSchema,
      phone: phoneSchema,
      email: emailSchema,
      address: optionalTextSchema,
      occupation: optionalNameSchema,
      isActive: z.boolean().optional(),
    })
    .strict(),
);

export const guardianLinkSchema = z
  .object({
    guardianId: idSchema,
    relationship: z.string().trim().max(80).optional(),
    isPrimary: z.boolean().optional(),
    isEmergency: z.boolean().optional(),
    isAuthorizedPickup: z.boolean().optional(),
    canReceiveCommunications: z.boolean().optional(),
  })
  .strict();

export const createEnrollmentSchema = z
  .object({
    studentId: idSchema,
    sectionId: idSchema,
    enrollmentDate: dateSchema,
    enrollmentType: z.enum(ENROLLMENT_TYPES),
    notes: z.string().trim().max(2000).nullable().optional(),
    enrollmentRegistrationType: optionalNameSchema,
    enrollmentNote: optionalLongTextSchema,
    foreignLanguage: optionalNameSchema,
    secondLanguage: optionalNameSchema,
    exemptions: optionalLongTextSchema,
    specialization: optionalNameSchema,
  })
  .strict();

export const registerStudentSchema = z
  .object({
    sectionId: idSchema,
    enrollmentDate: dateSchema,
    enrollmentType: z.enum(ENROLLMENT_TYPES),
    nameEn: nameSchema,
    nameAr: nameSchema,
    dateOfBirth: pastDateSchema,
    placeOfBirth: optionalNameSchema,
    gender: z.enum(APPLICATION_GENDERS),
    nationality: optionalNameSchema,
    address: optionalTextSchema,
    phone: phoneSchema,
    email: emailSchema,
    previousSchool: optionalNameSchema,
    guardianNameEn: nameSchema,
    guardianNameAr: optionalNameSchema,
    guardianPhone: z.string().trim().min(3).max(40),
    guardianEmail: emailSchema,
    guardianRelationship: optionalNameSchema,
    notes: optionalTextSchema,
    ...registrationDetailShape,
  })
  .strict();

export const linkGuardianStudentSchema = z
  .object({
    studentId: idSchema,
    relationship: z.string().trim().max(80).optional(),
    isPrimary: z.boolean().optional(),
    isEmergency: z.boolean().optional(),
    isAuthorizedPickup: z.boolean().optional(),
    canReceiveCommunications: z.boolean().optional(),
  })
  .strict();

export const transferEnrollmentSchema = z
  .object({
    targetSectionId: idSchema,
    effectiveDate: dateSchema,
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const withdrawEnrollmentSchema = z
  .object({
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const admissionSettingsSchema = atLeastOneField(
  z
    .object({
      applicationPrefix: prefixSchema.optional(),
      studentPrefix: prefixSchema.optional(),
      guardianPrefix: prefixSchema.optional(),
      requireDocumentsForApproval: z.boolean().optional(),
      duplicateNameDobWarning: z.boolean().optional(),
    })
    .strict(),
);

export const documentCategorySchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    isRequired: z.boolean().optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const updateDocumentCategorySchema = atLeastOneField(
  z
    .object({
      nameEn: nameSchema.optional(),
      nameAr: nameSchema.optional(),
      isRequired: z.boolean().optional(),
      isActive: z.boolean().optional(),
      displayOrder: z.number().int().min(0).max(10000).optional(),
    })
    .strict(),
);

export const applicationStatusSchema = z.enum(APPLICATION_STATUSES);

export const confirmStudentImportSchema = z
  .object({
    batchId: z.string().uuid(),
    duplicateStrategy: z.enum(['SKIP', 'FAIL']).optional(),
    forceImport: z.boolean().optional(),
  })
  .strict();
