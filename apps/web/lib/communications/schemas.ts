import { z } from 'zod';
import {
  ANNOUNCEMENT_CATEGORIES,
  ANNOUNCEMENT_STATUSES,
  AUDIENCE_TARGET_TYPES,
  COMMUNICATION_PRIORITIES,
  EVENT_STATUSES,
  REQUEST_CATEGORIES,
  REQUEST_STATUSES,
} from './constants';

const text = (max = 500) => z.string().trim().min(1).max(max);
const optionalText = (max = 2000) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .nullable()
    .transform((value) => value || null);
const dateString = z.string().trim().min(1);
const uuid = z.string().uuid();

export const audienceSchema = z.object({
  targetType: z.enum(AUDIENCE_TARGET_TYPES),
  targetId: uuid.optional().nullable(),
});

export const createAnnouncementSchema = z.object({
  branchId: uuid.optional().nullable(),
  titleEn: text(250),
  titleAr: text(250),
  contentEn: text(20000),
  contentAr: text(20000),
  category: z.enum(ANNOUNCEMENT_CATEGORIES).default('GENERAL'),
  priority: z.enum(COMMUNICATION_PRIORITIES).default('NORMAL'),
  publishAt: dateString.optional().nullable(),
  expiresAt: dateString.optional().nullable(),
  audiences: z.array(audienceSchema).min(1).max(50),
  attachmentIds: z.array(uuid).max(20).optional(),
});

export const updateAnnouncementSchema = createAnnouncementSchema.partial().extend({
  reason: optionalText(1000),
});

export const announcementActionSchema = z.object({
  action: z.enum(['submit', 'approve', 'reject', 'schedule', 'publish', 'cancel', 'archive']),
  reason: optionalText(1000),
  publishAt: dateString.optional().nullable(),
});

export const announcementQuerySchema = z.object({
  branchId: uuid.optional(),
  status: z.enum(ANNOUNCEMENT_STATUSES).optional(),
  category: z.string().trim().max(50).optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const communicationSettingSchema = z.object({
  branchId: uuid,
  requireAnnouncementApproval: z.boolean().optional(),
  allowParentRequests: z.boolean().optional(),
  allowDirectMessages: z.boolean().optional(),
  maxAttachmentMb: z.coerce.number().int().min(1).max(100).optional(),
  retentionDays: z.coerce.number().int().min(30).max(3650).optional(),
  defaultCategory: z.enum(ANNOUNCEMENT_CATEGORIES).optional(),
  announcementPrefix: z.string().trim().min(2).max(12).optional(),
  requestPrefix: z.string().trim().min(2).max(12).optional(),
});

export const templateSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2)
    .max(50)
    .regex(/^[A-Z0-9_-]+$/),
  nameEn: text(150),
  nameAr: text(150),
  category: z.enum(ANNOUNCEMENT_CATEGORIES).default('GENERAL'),
  subjectEn: text(250),
  subjectAr: text(250),
  bodyEn: text(20000),
  bodyAr: text(20000),
  variables: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  isActive: z.boolean().optional(),
});

export const renderTemplateSchema = z.object({
  templateId: uuid,
  values: z.record(z.string(), z.string().max(500)).default({}),
});

export const createEventSchema = z.object({
  branchId: uuid,
  academicYearId: uuid.optional().nullable(),
  titleEn: text(250),
  titleAr: text(250),
  descriptionEn: optionalText(4000),
  descriptionAr: optionalText(4000),
  category: z.enum(ANNOUNCEMENT_CATEGORIES).default('EVENT'),
  location: optionalText(500),
  startsAt: dateString,
  endsAt: dateString,
  reminderAt: dateString.optional().nullable(),
  audiences: z.array(audienceSchema).min(1).max(50),
  attachmentIds: z.array(uuid).max(20).optional(),
});

export const eventActionSchema = z.object({
  action: z.enum(['publish', 'cancel', 'complete']),
  reason: optionalText(1000),
});

export const createRequestSchema = z.object({
  branchId: uuid.optional().nullable(),
  studentId: uuid.optional().nullable(),
  category: z.enum(REQUEST_CATEGORIES).default('GENERAL'),
  subject: text(250),
  description: text(10000),
  priority: z.enum(COMMUNICATION_PRIORITIES).default('NORMAL'),
  attachmentIds: z.array(uuid).max(20).optional(),
});

export const requestActionSchema = z.object({
  action: z.enum(['assign', 'start', 'wait', 'respond', 'resolve', 'close', 'cancel', 'reopen']),
  assignedDepartmentId: uuid.optional().nullable(),
  assignedUserId: uuid.optional().nullable(),
  reason: optionalText(1000),
  resolutionNotes: optionalText(4000),
  message: optionalText(10000),
  isInternal: z.boolean().optional(),
});

export const requestQuerySchema = z.object({
  branchId: uuid.optional(),
  status: z.enum(REQUEST_STATUSES).optional(),
  category: z.string().trim().max(50).optional(),
  assignedUserId: uuid.optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});

export const notificationQuerySchema = z.object({
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
  category: z.string().trim().max(50).optional(),
  status: z.enum(['UNREAD', 'READ', 'ARCHIVED', 'EXPIRED', 'ALL']).optional(),
  search: z.string().trim().max(200).optional(),
});

export const notificationPreferenceSchema = z.object({
  preferences: z
    .array(
      z.object({
        category: z.string().trim().min(1).max(50),
        enabled: z.boolean(),
      }),
    )
    .min(1)
    .max(50),
});

export const sendNotificationSchema = z.object({
  branchId: uuid,
  userIds: z.array(uuid).min(1).max(200),
  titleEn: text(250),
  titleAr: text(250),
  bodyEn: text(5000),
  bodyAr: text(5000),
  category: z.string().trim().max(50).optional(),
  priority: z.enum(COMMUNICATION_PRIORITIES).optional(),
  actionUrl: optionalText(500),
  entityType: optionalText(100),
  entityId: uuid.optional().nullable(),
});

export const reportQuerySchema = z.object({
  report: z.enum([
    'ANNOUNCEMENTS_BY_BRANCH',
    'ANNOUNCEMENTS_BY_CATEGORY',
    'NOTIFICATIONS_BY_GROUP',
    'READ_UNREAD',
    'REQUESTS_BY_STATUS',
    'RESPONSE_TIME',
    'EXTERNAL_FAILURES',
  ]),
  branchId: uuid.optional(),
  from: z.string().trim().optional(),
  to: z.string().trim().optional(),
  format: z.enum(['json', 'csv']).optional(),
});

export const eventQuerySchema = z.object({
  branchId: uuid.optional(),
  status: z.enum(EVENT_STATUSES).optional(),
  search: z.string().trim().max(200).optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
});
