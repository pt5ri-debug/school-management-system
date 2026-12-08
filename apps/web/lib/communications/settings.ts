import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { COMMUNICATIONS_PERMISSIONS } from './constants';
import { accessibleBranchIds, assertPermission, communicationError, requireBranch } from './shared';

export async function getCommunicationSetting(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  const existing = await withSqliteRetry(() =>
    prisma.communicationSetting.findUnique({
      where: {
        organizationId_branchId: {
          organizationId: context.user.organizationId,
          branchId,
        },
      },
    }),
  );
  if (existing) return existing;
  return withSqliteRetry(() =>
    prisma.communicationSetting.create({
      data: {
        organizationId: context.user.organizationId,
        branchId,
        createdBy: context.user.id,
      },
    }),
  );
}

export async function updateCommunicationSetting(
  context: AuthContext,
  input: {
    branchId: string;
    requireAnnouncementApproval?: boolean;
    allowParentRequests?: boolean;
    allowDirectMessages?: boolean;
    maxAttachmentMb?: number;
    retentionDays?: number;
    defaultCategory?: string;
    announcementPrefix?: string;
    requestPrefix?: string;
  },
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.settingsManage);
  await requireBranch(context, input.branchId);
  if (input.allowDirectMessages) {
    throw communicationError(
      400,
      'direct_messaging_not_available',
      'Direct messaging is deferred until portal messaging rules are approved',
    );
  }
  const existing = await getCommunicationSetting(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.communicationSetting.update({
      where: { id: existing.id },
      data: {
        requireAnnouncementApproval: input.requireAnnouncementApproval,
        allowParentRequests: input.allowParentRequests,
        allowDirectMessages: false,
        maxAttachmentMb: input.maxAttachmentMb,
        retentionDays: input.retentionDays,
        defaultCategory: input.defaultCategory,
        announcementPrefix: input.announcementPrefix,
        requestPrefix: input.requestPrefix,
        updatedBy: context.user.id,
      },
    }),
  );
}

export async function getCommunicationOptions(context: AuthContext, branchId: string) {
  await requireBranch(context, branchId);
  const allowedBranches = await accessibleBranchIds(context);
  const [stages, grades, sections, departments, users, branches] = await Promise.all([
    withSqliteRetry(() =>
      prisma.educationalStage.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { displayOrder: 'asc' },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.grade.findMany({
        where: { organizationId: context.user.organizationId, isActive: true },
        orderBy: { displayOrder: 'asc' },
        select: { id: true, stageId: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.section.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId,
          status: 'ACTIVE',
        },
        orderBy: { nameEn: 'asc' },
        select: { id: true, gradeId: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.hrDepartment.findMany({
        where: {
          organizationId: context.user.organizationId,
          branchId,
          isActive: true,
        },
        orderBy: { sortOrder: 'asc' },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.user.findMany({
        where: {
          organizationId: context.user.organizationId,
          isActive: true,
          OR: [{ allBranches: true }, { branchAccess: { some: { branchId } } }],
        },
        orderBy: { nameEn: 'asc' },
        select: { id: true, nameEn: true, nameAr: true, category: true },
      }),
    ),
    withSqliteRetry(() =>
      prisma.branch.findMany({
        where: {
          organizationId: context.user.organizationId,
          isActive: true,
          id: { in: allowedBranches },
        },
        orderBy: { nameEn: 'asc' },
        select: { id: true, nameEn: true, nameAr: true },
      }),
    ),
  ]);
  return { branches, stages, grades, sections, departments, users };
}
