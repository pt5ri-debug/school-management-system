import { z } from 'zod';
import {
  ATTENDANCE_EXCUSE_CATEGORIES,
  ATTENDANCE_EXCUSE_SOURCES,
  ATTENDANCE_EXCUSE_STATUSES,
  ATTENDANCE_MODES,
  ATTENDANCE_REGISTER_STATUSES,
  ATTENDANCE_REPORT_TYPES,
  ATTENDANCE_STATUSES,
} from './constants';

const idSchema = z.string().uuid();
const dateSchema = z.coerce.date();
const timeSchema = z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, 'Time must use HH:mm');
const optionalText = z.string().trim().max(2000).nullable().optional();
const reasonSchema = z.string().trim().min(3).max(2000);

export const openRegisterSchema = z
  .object({
    branchId: idSchema,
    academicYearId: idSchema,
    sectionId: idSchema,
    date: dateSchema,
    mode: z.enum(ATTENDANCE_MODES).optional(),
    exceptionReason: z.string().trim().max(1000).optional(),
  })
  .strict();

export const registerListQuerySchema = z
  .object({
    branchId: idSchema.optional(),
    academicYearId: idSchema.optional(),
    gradeId: idSchema.optional(),
    sectionId: idSchema.optional(),
    status: z.enum(ATTENDANCE_REGISTER_STATUSES).optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const updateRecordSchema = z
  .object({
    status: z.enum(ATTENDANCE_STATUSES).exclude(['NOT_RECORDED']),
    arrivalTime: timeSchema.nullable().optional(),
    earlyDepartureTime: timeSchema.nullable().optional(),
    remarks: optionalText,
    reason: reasonSchema.optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict();

export const bulkMarkSchema = z
  .object({
    status: z.literal('PRESENT'),
    recordIds: z.array(idSchema).max(200).optional(),
  })
  .strict();

export const registerActionSchema = z
  .object({
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const excuseListQuerySchema = z
  .object({
    branchId: idSchema.optional(),
    studentId: idSchema.optional(),
    status: z.enum(ATTENDANCE_EXCUSE_STATUSES).optional(),
    from: z.string().trim().max(40).optional(),
    to: z.string().trim().max(40).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const createExcuseSchema = z
  .object({
    studentId: idSchema,
    academicYearId: idSchema.optional(),
    attendanceRecordId: idSchema.optional(),
    dateFrom: dateSchema,
    dateTo: dateSchema,
    category: z.enum(ATTENDANCE_EXCUSE_CATEGORIES),
    source: z.enum(ATTENDANCE_EXCUSE_SOURCES),
    reason: reasonSchema,
    attachmentIds: z.array(idSchema).max(10).optional(),
  })
  .strict();

export const excuseActionSchema = z
  .object({
    action: z.enum(['START_REVIEW', 'APPROVE', 'REJECT', 'RETURN_FOR_CORRECTION', 'RESUBMIT']),
    comment: z.string().trim().max(2000).optional(),
    rejectionReason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const attendanceSettingsSchema = z
  .object({
    branchId: idSchema,
    mode: z.enum(ATTENDANCE_MODES).optional(),
    schoolStartTime: timeSchema.optional(),
    schoolEndTime: timeSchema.optional(),
    lateThresholdMinutes: z.number().int().min(0).max(240).optional(),
    earlyDepartureThresholdMinutes: z.number().int().min(0).max(240).optional(),
    requireCompleteRegister: z.boolean().optional(),
    allowReopen: z.boolean().optional(),
    repeatedAbsenceThreshold: z.number().int().min(1).max(100).optional(),
    consecutiveAbsenceThreshold: z.number().int().min(1).max(100).optional(),
    notifyGuardiansOnAbsence: z.boolean().optional(),
    notifyGuardiansOnLate: z.boolean().optional(),
    notifyGuardiansOnEarlyLeave: z.boolean().optional(),
  })
  .strict();

export const reportQuerySchema = z
  .object({
    type: z.enum(ATTENDANCE_REPORT_TYPES).default('DAILY_REGISTER'),
    branchId: idSchema.optional(),
    academicYearId: idSchema.optional(),
    gradeId: idSchema.optional(),
    sectionId: idSchema.optional(),
    studentId: idSchema.optional(),
    registerId: idSchema.optional(),
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    termId: idSchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

export const notificationQuerySchema = z
  .object({
    status: z.enum(['UNREAD', 'READ']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export type OpenRegisterInput = z.infer<typeof openRegisterSchema>;
export type UpdateRecordInput = z.infer<typeof updateRecordSchema>;
export type BulkMarkInput = z.infer<typeof bulkMarkSchema>;
export type RegisterActionInput = z.infer<typeof registerActionSchema>;
export type CreateExcuseInput = z.infer<typeof createExcuseSchema>;
export type ExcuseActionInput = z.infer<typeof excuseActionSchema>;
export type AttendanceSettingsInput = z.infer<typeof attendanceSettingsSchema>;
export type ReportQueryInput = z.infer<typeof reportQuerySchema>;
