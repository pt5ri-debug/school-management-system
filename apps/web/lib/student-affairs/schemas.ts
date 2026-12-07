import { z } from 'zod';
import {
  ADMINISTRATIVE_NOTE_CATEGORIES,
  ADMINISTRATIVE_NOTE_CONFIDENTIALITY,
  CLEARANCE_ITEM_STATUSES,
  CLEARANCE_SOURCES,
  OFFICIAL_DOCUMENT_TYPES,
  STUDENT_AFFAIRS_PRIORITIES,
  STUDENT_AFFAIRS_REQUEST_STATUSES,
  STUDENT_TRANSFER_TYPES,
} from './constants';

const idSchema = z.string().uuid();
const dateSchema = z.coerce.date();
const textSchema = z.string().trim().max(4000);
const reasonSchema = z.string().trim().min(3).max(2000);
const optionalTextSchema = z.string().trim().max(2000).nullable().optional();

export const affairsListQuerySchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
    branchId: idSchema.optional(),
    studentId: idSchema.optional(),
    status: z.string().trim().max(40).optional(),
    requestTypeId: idSchema.optional(),
    academicYearId: idSchema.optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
  })
  .strict();

export const createRequestSchema = z
  .object({
    studentId: idSchema,
    requestTypeId: idSchema,
    description: textSchema.min(3),
    priority: z.enum(STUDENT_AFFAIRS_PRIORITIES).optional(),
    dueDate: dateSchema.optional(),
    assignedToId: idSchema.optional(),
    attachmentIds: z.array(idSchema).max(20).optional(),
  })
  .strict();

export const transitionRequestSchema = z
  .object({
    status: z.enum(STUDENT_AFFAIRS_REQUEST_STATUSES),
    comment: textSchema.optional(),
    rejectionReason: reasonSchema.optional(),
    assignedToId: idSchema.nullable().optional(),
    decision: textSchema.optional(),
  })
  .strict();

export const createTransferSchema = z
  .object({
    studentId: idSchema,
    fromEnrollmentId: idSchema.optional(),
    transferType: z.enum(STUDENT_TRANSFER_TYPES),
    toSectionId: idSchema.optional(),
    destinationSchool: z.string().trim().max(200).optional(),
    effectiveDate: dateSchema,
    reason: reasonSchema,
    requestId: idSchema.optional(),
    attachmentIds: z.array(idSchema).max(20).optional(),
  })
  .strict();

export const transferActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'COMPLETE', 'CANCEL']),
    comment: textSchema.optional(),
  })
  .strict();

export const createWithdrawalSchema = z
  .object({
    studentId: idSchema,
    enrollmentId: idSchema.optional(),
    reason: reasonSchema,
    requestedEffectiveDate: dateSchema,
    requestId: idSchema.optional(),
  })
  .strict();

export const withdrawalActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'COMPLETE', 'CANCEL']),
    comment: textSchema.optional(),
  })
  .strict();

export const updateClearanceItemSchema = z
  .object({
    itemId: idSchema,
    status: z.enum(CLEARANCE_ITEM_STATUSES),
    notes: optionalTextSchema,
  })
  .strict();

export const createReAdmissionSchema = z
  .object({
    studentId: idSchema,
    withdrawalId: idSchema,
    sectionId: idSchema,
    effectiveDate: dateSchema,
    reason: reasonSchema,
    requestId: idSchema.optional(),
  })
  .strict();

export const reAdmissionActionSchema = z
  .object({
    action: z.enum(['SUBMIT', 'APPROVE', 'REJECT', 'COMPLETE', 'CANCEL']),
    comment: textSchema.optional(),
  })
  .strict();

export const issueDocumentSchema = z
  .object({
    studentId: idSchema,
    templateId: idSchema,
    recipient: z.string().trim().max(200).optional(),
    destination: z.string().trim().max(200).optional(),
    transferId: idSchema.optional(),
    withdrawalId: idSchema.optional(),
  })
  .strict();

export const revokeDocumentSchema = z
  .object({
    reason: reasonSchema,
  })
  .strict();

export const createNoteSchema = z
  .object({
    studentId: idSchema,
    category: z.enum(ADMINISTRATIVE_NOTE_CATEGORIES),
    title: z.string().trim().min(1).max(200),
    content: textSchema.min(1),
    confidentiality: z.enum(ADMINISTRATIVE_NOTE_CONFIDENTIALITY).optional(),
    attachmentIds: z.array(idSchema).max(20).optional(),
  })
  .strict();

export const updateNoteSchema = z
  .object({
    category: z.enum(ADMINISTRATIVE_NOTE_CATEGORIES).optional(),
    title: z.string().trim().min(1).max(200).optional(),
    content: textSchema.min(1).optional(),
    confidentiality: z.enum(ADMINISTRATIVE_NOTE_CONFIDENTIALITY).optional(),
    isArchived: z.boolean().optional(),
  })
  .strict();

export const requestTypeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(64)
      .regex(/^[A-Z][A-Z0-9_]*$/, 'Code must use uppercase letters, numbers, or underscores'),
    nameEn: z.string().trim().min(1).max(160),
    nameAr: z.string().trim().min(1).max(160),
    category: z.string().trim().min(1).max(40),
    requiresApproval: z.boolean().optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const clearanceRequirementSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(64)
      .regex(/^[A-Z][A-Z0-9_]*$/, 'Code must use uppercase letters, numbers, or underscores'),
    nameEn: z.string().trim().min(1).max(160),
    nameAr: z.string().trim().min(1).max(160),
    description: optionalTextSchema,
    isRequired: z.boolean().optional(),
    source: z.enum(CLEARANCE_SOURCES).optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const documentTemplateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(64)
      .regex(/^[A-Z][A-Z0-9_]*$/, 'Code must use uppercase letters, numbers, or underscores'),
    nameEn: z.string().trim().min(1).max(160),
    nameAr: z.string().trim().min(1).max(160),
    documentType: z.enum(OFFICIAL_DOCUMENT_TYPES),
    titleEn: z.string().trim().min(1).max(200),
    titleAr: z.string().trim().min(1).max(200),
    bodyEn: z.string().trim().min(10).max(4000),
    bodyAr: z.string().trim().min(10).max(4000),
    requiresApproval: z.boolean().optional(),
    isActive: z.boolean().optional(),
    displayOrder: z.number().int().min(0).max(10000).optional(),
  })
  .strict();

export const reportQuerySchema = z
  .object({
    branchId: idSchema.optional(),
    academicYearId: idSchema.optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional(),
  })
  .strict();
