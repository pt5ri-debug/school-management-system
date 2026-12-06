import { z } from 'zod';
import { USER_CATEGORIES, PROFILE_TYPES } from '@sms/shared';
import { isSupportedIso4217Currency } from '@sms/validation';

const emailSchema = z.string().trim().toLowerCase().email().max(320);
const nameSchema = z.string().trim().min(1).max(160);
const codeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(2)
  .max(64)
  .regex(
    /^[a-z][a-z0-9_.-]*$/,
    'Code must start with a letter and use lowercase letters, numbers, _, . or -',
  );
const passwordSchema = z.string().min(1).max(256);
const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9_.-]*$/, 'Username must use lowercase letters, numbers, _, . or -');
const employeeNumberSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[A-Za-z0-9_.-]+$/, 'Employee number contains unsupported characters');
const categorySchema = z.enum(USER_CATEGORIES);
const profileTypeSchema = z.enum(PROFILE_TYPES);
const branchCodeSchema = z.string().trim().min(1).max(32);

export const loginSchema = z
  .object({
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const setupSchema = z
  .object({
    organization: z
      .object({
        slug: z
          .string()
          .trim()
          .toLowerCase()
          .min(2)
          .max(64)
          .regex(
            /^[a-z0-9][a-z0-9-]*$/,
            'Organization slug must be lowercase letters, numbers, or hyphens',
          ),
        nameEn: nameSchema,
        nameAr: nameSchema,
        baseCurrencyCode: z
          .string()
          .trim()
          .toUpperCase()
          .regex(/^[A-Z]{3}$/, 'Base currency must be a three-letter ISO 4217 code')
          .refine(isSupportedIso4217Currency, 'Base currency must be a supported ISO 4217 code'),
      })
      .strict(),
    branch: z
      .object({
        code: z.string().trim().min(1).max(32),
        nameEn: nameSchema,
        nameAr: nameSchema,
      })
      .strict(),
    admin: z
      .object({
        email: emailSchema,
        nameEn: nameSchema,
        nameAr: nameSchema.optional(),
        password: passwordSchema,
      })
      .strict(),
  })
  .strict();

export const createUserSchema = z
  .object({
    email: emailSchema,
    username: usernameSchema.optional(),
    employeeNumber: employeeNumberSchema.optional(),
    nameEn: nameSchema,
    nameAr: nameSchema.optional(),
    category: categorySchema.optional(),
    password: passwordSchema,
    mustChangePassword: z.boolean().optional(),
    roleCodes: z.array(codeSchema).max(20).optional(),
    branchCodes: z.array(branchCodeSchema).max(100).optional(),
    allBranches: z.boolean().optional(),
    defaultBranchCode: branchCodeSchema.optional(),
    personProfileId: z.string().uuid().optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    email: emailSchema.optional(),
    username: usernameSchema.nullable().optional(),
    employeeNumber: employeeNumberSchema.nullable().optional(),
    nameEn: nameSchema.optional(),
    nameAr: nameSchema.nullable().optional(),
    category: categorySchema.optional(),
    isActive: z.boolean().optional(),
    allBranches: z.boolean().optional(),
    defaultBranchCode: branchCodeSchema.nullable().optional(),
    personProfileId: z.string().uuid().nullable().optional(),
  })
  .strict()
  .refine((value) => Object.values(value).some((entry) => entry !== undefined), {
    message: 'At least one field is required',
  });

export const assignRolesSchema = z
  .object({
    roleCodes: z.array(codeSchema).max(20),
  })
  .strict();

export const assignBranchesSchema = z
  .object({
    branchCodes: z.array(branchCodeSchema).max(100),
    allBranches: z.boolean(),
    defaultBranchCode: branchCodeSchema.nullable().optional(),
  })
  .strict();

export const createRoleSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    description: z.string().trim().max(500).optional(),
    permissionCodes: z.array(codeSchema).max(100),
  })
  .strict();

export const updateRoleSchema = z
  .object({
    nameEn: nameSchema,
    nameAr: nameSchema,
    description: z.string().trim().max(500).optional(),
    permissionCodes: z.array(codeSchema).max(100),
  })
  .strict();

export const lockUserSchema = z
  .object({
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

export const createProfileSchema = z
  .object({
    profileType: profileTypeSchema,
    referenceCode: z.string().trim().min(1).max(64),
    nameEn: nameSchema,
    nameAr: nameSchema.optional(),
    branchCode: branchCodeSchema.optional(),
  })
  .strict();

export const guardianLinkSchema = z
  .object({
    studentProfileId: z.string().uuid(),
    relationship: z.string().trim().max(80).optional(),
  })
  .strict();

export const copyRoleSchema = z
  .object({
    code: codeSchema,
    nameEn: nameSchema,
    nameAr: nameSchema,
    description: z.string().trim().max(500).optional(),
  })
  .strict();

export const roleStatusSchema = z.object({ isActive: z.boolean() }).strict();

export const userListQuerySchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    roleCode: codeSchema.optional(),
    branchId: z.string().uuid().optional(),
    status: z.enum(['all', 'active', 'inactive', 'locked']).optional(),
    page: z.coerce.number().int().min(1).max(100000).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
    sort: z.enum(['name', 'email', 'created', 'lastLogin', 'category']).optional(),
    direction: z.enum(['asc', 'desc']).optional(),
  })
  .strict();

export const auditQuerySchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    page: z.coerce.number().int().min(1).max(100000).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();

export const profileListQuerySchema = z
  .object({
    search: z.string().trim().max(160).optional(),
    profileType: profileTypeSchema.optional(),
    branchId: z.string().uuid().optional(),
  })
  .strict();

export const changePasswordSchema = z
  .object({
    currentPassword: passwordSchema,
    newPassword: passwordSchema,
  })
  .strict();

export const resetPasswordSchema = z
  .object({
    token: z.string().min(20).max(512),
    newPassword: passwordSchema,
  })
  .strict();
