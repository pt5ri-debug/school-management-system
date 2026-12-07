import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import {
  ADMIN_ROLE_CODE,
  STAFF_ROLE_CODE,
  STAFF_PERMISSION_CODES,
  SECURITY_AUDIT_ACTIONS,
} from './constants';
import { SecurityError } from './errors';
import { normalizeEmail } from './auth';
import { assertPasswordPolicy, hashPassword } from './password';
import { ensureSecurityPermissions } from './permissions';
import { DEFAULT_EDUCATIONAL_STAGES } from '../academic/defaults';
import { ensureAdmissionSettings, ensureDocumentCategories } from '../admissions/shared';

export interface BootstrapInput {
  organization: {
    slug: string;
    nameEn: string;
    nameAr: string;
    baseCurrencyCode: string;
  };
  branch: {
    code: string;
    nameEn: string;
    nameAr: string;
  };
  admin: {
    email: string;
    nameEn: string;
    nameAr?: string;
    password: string;
  };
}

export async function countUsers(): Promise<number> {
  return prisma.user.count();
}

function currencyMetadata(code: string): { minorUnits: number } {
  try {
    const formatter = new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return { minorUnits: formatter.resolvedOptions().maximumFractionDigits ?? 2 };
  } catch {
    return { minorUnits: 2 };
  }
}

export async function bootstrapFirstAdministrator(
  input: BootstrapInput,
): Promise<{ organizationId: string; branchId: string; userId: string }> {
  if ((await countUsers()) > 0) {
    throw new SecurityError(409, 'already_initialized', 'Initial administrator already exists');
  }

  const email = normalizeEmail(input.admin.email);
  assertPasswordPolicy(input.admin.password, { email });
  const passwordHash = await hashPassword(input.admin.password);
  await ensureSecurityPermissions(prisma);

  return prisma.$transaction(async (tx) => {
    if ((await tx.user.count()) > 0) {
      throw new SecurityError(409, 'already_initialized', 'Initial administrator already exists');
    }

    const currency =
      (await tx.currency.findUnique({ where: { code: input.organization.baseCurrencyCode } })) ??
      (await tx.currency.create({
        data: {
          code: input.organization.baseCurrencyCode,
          nameEn: input.organization.baseCurrencyCode,
          nameAr: input.organization.baseCurrencyCode,
          minorUnits: currencyMetadata(input.organization.baseCurrencyCode).minorUnits,
        },
      }));

    const organization =
      (await tx.organization.findUnique({ where: { slug: input.organization.slug } })) ??
      (await tx.organization.create({
        data: {
          slug: input.organization.slug,
          nameEn: input.organization.nameEn,
          nameAr: input.organization.nameAr,
          baseCurrencyCode: currency.code,
          currencyPrecision: currency.minorUnits,
        },
      }));

    await tx.organizationCurrency.upsert({
      where: {
        organizationId_currencyCode: {
          organizationId: organization.id,
          currencyCode: currency.code,
        },
      },
      create: {
        organizationId: organization.id,
        currencyCode: currency.code,
        isEnabled: true,
      },
      update: { isEnabled: true },
    });

    const stages: Array<{ id: string }> = [];
    for (const stage of DEFAULT_EDUCATIONAL_STAGES) {
      stages.push(
        await tx.educationalStage.upsert({
          where: {
            organizationId_code: { organizationId: organization.id, code: stage.code },
          },
          create: {
            organizationId: organization.id,
            code: stage.code,
            nameEn: stage.nameEn,
            nameAr: stage.nameAr,
            displayOrder: stage.displayOrder,
          },
          update: {},
        }),
      );
    }

    const branch =
      (await tx.branch.findUnique({
        where: {
          organizationId_code: { organizationId: organization.id, code: input.branch.code },
        },
      })) ??
      (await tx.branch.create({
        data: {
          organizationId: organization.id,
          code: input.branch.code,
          nameEn: input.branch.nameEn,
          nameAr: input.branch.nameAr,
        },
      }));

    for (const stage of stages) {
      await tx.branchStage.upsert({
        where: { branchId_stageId: { branchId: branch.id, stageId: stage.id } },
        create: {
          organizationId: organization.id,
          branchId: branch.id,
          stageId: stage.id,
        },
        update: {},
      });
    }

    await ensureAdmissionSettings(tx, organization.id);
    await ensureDocumentCategories(tx, organization.id);

    const permissions = await tx.permission.findMany({ select: { id: true, code: true } });
    const adminRole =
      (await tx.role.findUnique({
        where: { organizationId_code: { organizationId: organization.id, code: ADMIN_ROLE_CODE } },
      })) ??
      (await tx.role.create({
        data: {
          organizationId: organization.id,
          code: ADMIN_ROLE_CODE,
          nameEn: 'Administrator',
          nameAr: 'مدير النظام',
          description: 'Full local administration role created during first setup.',
          isSystem: true,
        },
      }));

    await tx.rolePermission.deleteMany({ where: { roleId: adminRole.id } });
    await tx.rolePermission.createMany({
      data: permissions.map((permission) => ({
        roleId: adminRole.id,
        permissionId: permission.id,
      })),
    });

    const staffRole =
      (await tx.role.findUnique({
        where: { organizationId_code: { organizationId: organization.id, code: STAFF_ROLE_CODE } },
      })) ??
      (await tx.role.create({
        data: {
          organizationId: organization.id,
          code: STAFF_ROLE_CODE,
          nameEn: 'Staff',
          nameAr: 'الموظفون',
          description: 'Read-only organization, branch, and attachment access.',
          isSystem: true,
        },
      }));
    const staffPermissions = permissions.filter((permission) =>
      (STAFF_PERMISSION_CODES as readonly string[]).includes(permission.code),
    );
    await tx.rolePermission.deleteMany({ where: { roleId: staffRole.id } });
    await tx.rolePermission.createMany({
      data: staffPermissions.map((permission) => ({
        roleId: staffRole.id,
        permissionId: permission.id,
      })),
    });

    const user = await tx.user.create({
      data: {
        organizationId: organization.id,
        email,
        nameEn: input.admin.nameEn,
        nameAr: input.admin.nameAr ?? null,
        passwordHash,
        category: 'SYSTEM_ADMIN',
        allBranches: true,
        defaultBranchId: branch.id,
      },
    });
    await tx.userBranchAccess.create({
      data: { organizationId: organization.id, userId: user.id, branchId: branch.id },
    });
    await tx.userRole.create({
      data: { organizationId: organization.id, userId: user.id, roleId: adminRole.id },
    });
    await recordAuditEvent(tx, {
      organizationId: organization.id,
      actorType: 'system',
      action: SECURITY_AUDIT_ACTIONS.bootstrap,
      entityType: 'organization',
      entityId: organization.id,
      details: { userId: user.id, branchId: branch.id },
    });

    return { organizationId: organization.id, branchId: branch.id, userId: user.id };
  });
}
