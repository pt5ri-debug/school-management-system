import { z } from 'zod';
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
    nameEn: nameSchema,
    nameAr: nameSchema.optional(),
    password: passwordSchema,
    roleCodes: z.array(codeSchema).max(20).optional(),
    branchCodes: z.array(z.string().trim().min(1).max(32)).max(100).optional(),
    allBranches: z.boolean().optional(),
  })
  .strict();

export const updateUserSchema = z
  .object({
    email: emailSchema.optional(),
    nameEn: nameSchema.optional(),
    nameAr: nameSchema.nullable().optional(),
    isActive: z.boolean().optional(),
    allBranches: z.boolean().optional(),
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
    branchCodes: z.array(z.string().trim().min(1).max(32)).max(100),
    allBranches: z.boolean(),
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
