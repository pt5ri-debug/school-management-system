import 'server-only';
import { prisma } from '../db';
import { recordAuditEvent } from '../audit';
import { withSqliteRetry } from '../sqlite-retry';
import { assertBranchAccess, hasPermission } from '../security/authorization';
import { SecurityError } from '../security/errors';
import { SECURITY_AUDIT_ACTIONS } from '../security/constants';
import type { AuthContext } from '../security/session';
import type {
  createAcademicTermSchema,
  createAcademicYearSchema,
  createBranchSchema,
  createCalendarEventSchema,
  createClassroomSchema,
  createEducationalStageSchema,
  createGradeSchema,
  createSectionSchema,
  updateAcademicSettingsSchema,
  updateAcademicTermSchema,
  updateAcademicYearSchema,
  updateBranchSchema,
  updateCalendarEventSchema,
  updateClassroomSchema,
  updateEducationalStageSchema,
  updateGradeSchema,
  updateOrganizationSchema,
  updateSectionSchema,
} from './schemas';
import type { z } from 'zod';
import type { SectionStatus } from './defaults';

type CreateBranchInput = z.infer<typeof createBranchSchema>;
type UpdateBranchInput = z.infer<typeof updateBranchSchema>;
type CreateAcademicYearInput = z.infer<typeof createAcademicYearSchema>;
type UpdateAcademicYearInput = z.infer<typeof updateAcademicYearSchema>;
type CreateAcademicTermInput = z.infer<typeof createAcademicTermSchema>;
type UpdateAcademicTermInput = z.infer<typeof updateAcademicTermSchema>;
type CreateStageInput = z.infer<typeof createEducationalStageSchema>;
type UpdateStageInput = z.infer<typeof updateEducationalStageSchema>;
type CreateGradeInput = z.infer<typeof createGradeSchema>;
type UpdateGradeInput = z.infer<typeof updateGradeSchema>;
type CreateClassroomInput = z.infer<typeof createClassroomSchema>;
type UpdateClassroomInput = z.infer<typeof updateClassroomSchema>;
type CreateSectionInput = z.infer<typeof createSectionSchema>;
type UpdateSectionInput = z.infer<typeof updateSectionSchema>;
type CreateCalendarEventInput = z.infer<typeof createCalendarEventSchema>;
type UpdateCalendarEventInput = z.infer<typeof updateCalendarEventSchema>;
type UpdateAcademicSettingsInput = z.infer<typeof updateAcademicSettingsSchema>;
type UpdateOrganizationInput = z.infer<typeof updateOrganizationSchema>;

export interface ListQuery {
  search?: string;
  page?: number;
  pageSize?: number;
  branchId?: string;
  academicYearId?: string;
  stageId?: string;
  gradeId?: string;
  status?: string;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface OrganizationView {
  id: string;
  slug: string;
  nameEn: string;
  nameAr: string;
  defaultLocale: string;
  timeZone: string;
  baseCurrencyCode: string;
  currencyPrecision: number;
  roundingMode: string;
  isActive: boolean;
  branchCount: number;
}

export interface BranchView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  phone: string | null;
  email: string | null;
  addressEn: string | null;
  addressAr: string | null;
  timeZone: string | null;
  isActive: boolean;
  stages: Array<{ id: string; code: string; nameEn: string; nameAr: string }>;
  sectionCount: number;
}

export interface AcademicYearView {
  id: string;
  name: string;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
  termCount: number;
  sectionCount: number;
}

export interface AcademicTermView {
  id: string;
  academicYearId: string;
  academicYearName: string;
  code: string;
  nameEn: string;
  nameAr: string;
  startsOn: string;
  endsOn: string;
  displayOrder: number;
  isActive: boolean;
}

export interface StageView {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  displayOrder: number;
  isActive: boolean;
  branchCount: number;
  gradeCount: number;
}

export interface GradeView {
  id: string;
  stageId: string;
  stageCode: string;
  stageNameEn: string;
  stageNameAr: string;
  code: string;
  nameEn: string;
  nameAr: string;
  displayOrder: number;
  isActive: boolean;
  sectionCount: number;
}

export interface ClassroomView {
  id: string;
  branchId: string;
  branchCode: string;
  branchNameEn: string;
  branchNameAr: string;
  code: string;
  nameEn: string;
  nameAr: string;
  capacity: number | null;
  isActive: boolean;
  sectionCount: number;
}

export interface SectionView {
  id: string;
  branchId: string;
  branchCode: string;
  branchNameEn: string;
  branchNameAr: string;
  academicYearId: string;
  academicYearName: string;
  gradeId: string;
  gradeCode: string;
  gradeNameEn: string;
  gradeNameAr: string;
  stageId: string;
  stageCode: string;
  stageNameEn: string;
  stageNameAr: string;
  classroomId: string | null;
  classroomCode: string | null;
  classroomNameEn: string | null;
  classroomNameAr: string | null;
  code: string;
  nameEn: string;
  nameAr: string;
  capacity: number;
  enrolledCount: number;
  status: SectionStatus;
  createdAt: string;
}

export interface CalendarEventView {
  id: string;
  branchId: string | null;
  branchCode: string | null;
  branchNameEn: string | null;
  branchNameAr: string | null;
  academicYearId: string | null;
  academicYearName: string | null;
  titleEn: string;
  titleAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  eventType: string;
  startsOn: string;
  endsOn: string;
  isActive: boolean;
}

export interface AcademicSettingsView {
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  configured: boolean;
  workingDays: number[];
  calendarNameEn: string | null;
  calendarNameAr: string | null;
}

function forbidden(message = 'You are not authorized to perform this action'): SecurityError {
  return new SecurityError(403, 'forbidden', message);
}

function notFound(message: string): SecurityError {
  return new SecurityError(404, 'not_found', message);
}

function conflict(message: string): SecurityError {
  return new SecurityError(409, 'conflict', message);
}

function requirePermission(context: AuthContext, permission: string): void {
  if (!hasPermission(context, permission)) throw forbidden();
}

function requireAllBranches(context: AuthContext): void {
  if (!context.allBranches)
    throw forbidden('This organization-wide action requires all-branch access');
}

function normalizePage(query: ListQuery): { page: number; pageSize: number; search: string } {
  const page = Number.isFinite(query.page) && (query.page ?? 0) > 0 ? Math.floor(query.page!) : 1;
  const requested =
    Number.isFinite(query.pageSize) && (query.pageSize ?? 0) > 0 ? Math.floor(query.pageSize!) : 50;
  return {
    page,
    pageSize: Math.min(requested, 100),
    search: (query.search ?? '').trim().toLowerCase(),
  };
}

function paginate<T>(items: T[], query: ListQuery): Page<T> {
  const { page, pageSize } = normalizePage(query);
  const total = items.length;
  return {
    items: items.slice((page - 1) * pageSize, page * pageSize),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

function matches(value: string | null | undefined, search: string): boolean {
  return !search || (value ?? '').toLowerCase().includes(search);
}

function iso(value: Date): string {
  return value.toISOString();
}

function assertDateRange(startsOn: Date, endsOn: Date, label: string): void {
  if (Number.isNaN(startsOn.getTime()) || Number.isNaN(endsOn.getTime())) {
    throw new SecurityError(400, 'validation_error', `${label} dates are invalid`);
  }
  if (endsOn.getTime() <= startsOn.getTime()) {
    throw new SecurityError(400, 'validation_error', `${label} end date must be after start date`);
  }
}

function assertEventDateRange(startsOn: Date, endsOn: Date): void {
  if (Number.isNaN(startsOn.getTime()) || Number.isNaN(endsOn.getTime())) {
    throw new SecurityError(400, 'validation_error', 'Calendar event dates are invalid');
  }
  if (endsOn.getTime() < startsOn.getTime()) {
    throw new SecurityError(
      400,
      'validation_error',
      'Calendar event end date cannot be before start date',
    );
  }
}

function handleWriteError(error: unknown, fallback: string): never {
  const message = error instanceof Error ? error.message : '';
  if (message.includes('UNIQUE constraint failed') || message.includes('Unique constraint')) {
    throw conflict('A record with the same code or name already exists in this scope');
  }
  if (message.includes('academic term must') || message.includes('section grade stage')) {
    throw conflict(message);
  }
  if (message.includes('FOREIGN KEY constraint failed')) {
    throw conflict('A related record does not belong to this organization or branch');
  }
  if (error instanceof SecurityError) throw error;
  console.error('Academic write failed without exposing internal details.');
  throw new SecurityError(500, 'server_error', fallback);
}

async function assertAcademicYear(context: AuthContext, academicYearId: string) {
  const year = await withSqliteRetry(() =>
    prisma.academicYear.findFirst({
      where: { id: academicYearId, organizationId: context.user.organizationId },
    }),
  );
  if (!year) throw notFound('Academic year was not found');
  return year;
}

async function assertGrade(context: AuthContext, gradeId: string) {
  const grade = await withSqliteRetry(() =>
    prisma.grade.findFirst({
      where: { id: gradeId, organizationId: context.user.organizationId },
      include: { stage: true },
    }),
  );
  if (!grade) throw notFound('Grade was not found');
  return grade;
}

async function assertClassroom(context: AuthContext, classroomId: string, branchId: string) {
  const classroom = await withSqliteRetry(() =>
    prisma.classroom.findFirst({
      where: { id: classroomId, organizationId: context.user.organizationId, branchId },
    }),
  );
  if (!classroom) throw notFound('Classroom was not found in this branch');
  return classroom;
}

async function assertStageOfferedByBranch(
  context: AuthContext,
  branchId: string,
  stageId: string,
): Promise<void> {
  const offered = await withSqliteRetry(() =>
    prisma.branchStage.findFirst({
      where: {
        organizationId: context.user.organizationId,
        branchId,
        stageId,
      },
      select: { branchId: true },
    }),
  );
  if (!offered) throw conflict('The selected grade stage is not offered by this branch');
}

function stageView(stage: {
  id: string;
  code: string;
  nameEn: string;
  nameAr: string;
  displayOrder: number;
  isActive: boolean;
  _count: { branches: number; grades: number };
}): StageView {
  return {
    id: stage.id,
    code: stage.code,
    nameEn: stage.nameEn,
    nameAr: stage.nameAr,
    displayOrder: stage.displayOrder,
    isActive: stage.isActive,
    branchCount: stage._count.branches,
    gradeCount: stage._count.grades,
  };
}

function sectionView(section: {
  id: string;
  branchId: string;
  branch: { code: string; nameEn: string; nameAr: string };
  academicYearId: string;
  academicYear: { name: string };
  gradeId: string;
  grade: {
    code: string;
    nameEn: string;
    nameAr: string;
    stageId: string;
    stage: { code: string; nameEn: string; nameAr: string };
  };
  classroomId: string | null;
  classroom: { code: string; nameEn: string; nameAr: string } | null;
  code: string;
  nameEn: string;
  nameAr: string;
  capacity: number;
  enrolledCount: number;
  status: string;
  createdAt: Date;
}): SectionView {
  return {
    id: section.id,
    branchId: section.branchId,
    branchCode: section.branch.code,
    branchNameEn: section.branch.nameEn,
    branchNameAr: section.branch.nameAr,
    academicYearId: section.academicYearId,
    academicYearName: section.academicYear.name,
    gradeId: section.gradeId,
    gradeCode: section.grade.code,
    gradeNameEn: section.grade.nameEn,
    gradeNameAr: section.grade.nameAr,
    stageId: section.grade.stageId,
    stageCode: section.grade.stage.code,
    stageNameEn: section.grade.stage.nameEn,
    stageNameAr: section.grade.stage.nameAr,
    classroomId: section.classroomId,
    classroomCode: section.classroom?.code ?? null,
    classroomNameEn: section.classroom?.nameEn ?? null,
    classroomNameAr: section.classroom?.nameAr ?? null,
    code: section.code,
    nameEn: section.nameEn,
    nameAr: section.nameAr,
    capacity: section.capacity,
    enrolledCount: section.enrolledCount,
    status: section.status as SectionStatus,
    createdAt: iso(section.createdAt),
  };
}

function calendarEventView(event: {
  id: string;
  branchId: string | null;
  branch: { code: string; nameEn: string; nameAr: string } | null;
  academicYearId: string | null;
  academicYear: { name: string } | null;
  titleEn: string;
  titleAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  eventType: string;
  startsOn: Date;
  endsOn: Date;
  isActive: boolean;
}): CalendarEventView {
  return {
    id: event.id,
    branchId: event.branchId,
    branchCode: event.branch?.code ?? null,
    branchNameEn: event.branch?.nameEn ?? null,
    branchNameAr: event.branch?.nameAr ?? null,
    academicYearId: event.academicYearId,
    academicYearName: event.academicYear?.name ?? null,
    titleEn: event.titleEn,
    titleAr: event.titleAr,
    descriptionEn: event.descriptionEn,
    descriptionAr: event.descriptionAr,
    eventType: event.eventType,
    startsOn: iso(event.startsOn),
    endsOn: iso(event.endsOn),
    isActive: event.isActive,
  };
}

export async function getOrganization(context: AuthContext): Promise<OrganizationView> {
  requirePermission(context, 'organization.view');
  const organization = await withSqliteRetry(() =>
    prisma.organization.findUniqueOrThrow({
      where: { id: context.user.organizationId },
      include: { _count: { select: { branches: true } } },
    }),
  );
  return {
    id: organization.id,
    slug: organization.slug,
    nameEn: organization.nameEn,
    nameAr: organization.nameAr,
    defaultLocale: organization.defaultLocale,
    timeZone: organization.timeZone,
    baseCurrencyCode: organization.baseCurrencyCode,
    currencyPrecision: organization.currencyPrecision,
    roundingMode: organization.roundingMode,
    isActive: organization.isActive,
    branchCount: organization._count.branches,
  };
}

export async function updateOrganization(
  context: AuthContext,
  input: UpdateOrganizationInput,
): Promise<OrganizationView> {
  requirePermission(context, 'organization.manage');
  requireAllBranches(context);
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const updated = await tx.organization.update({
          where: { id: context.user.organizationId },
          data: {
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            defaultLocale: input.defaultLocale,
            timeZone: input.timeZone,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.organizationUpdated,
          entityType: 'Organization',
          entityId: updated.id,
          details: {
            defaultLocale: updated.defaultLocale,
            timeZone: updated.timeZone,
          },
        });
      }),
    );
    return getOrganization(context);
  } catch (error) {
    handleWriteError(error, 'The organization could not be updated');
  }
}

export async function listBranches(context: AuthContext): Promise<BranchView[]> {
  requirePermission(context, 'branch.view');
  const branches = await withSqliteRetry(() =>
    prisma.branch.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { id: { in: [...context.branchIds] } }),
      },
      include: {
        stages: { include: { stage: true } },
        _count: { select: { sections: true } },
      },
      orderBy: [{ isActive: 'desc' }, { code: 'asc' }],
    }),
  );
  return branches.map((branch) => ({
    id: branch.id,
    code: branch.code,
    nameEn: branch.nameEn,
    nameAr: branch.nameAr,
    phone: branch.phone,
    email: branch.email,
    addressEn: branch.addressEn,
    addressAr: branch.addressAr,
    timeZone: branch.timeZone,
    isActive: branch.isActive,
    stages: branch.stages.map((entry) => ({
      id: entry.stage.id,
      code: entry.stage.code,
      nameEn: entry.stage.nameEn,
      nameAr: entry.stage.nameAr,
    })),
    sectionCount: branch._count.sections,
  }));
}

async function getBranchView(context: AuthContext, branchId: string): Promise<BranchView> {
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: branchId, organizationId: context.user.organizationId },
      include: {
        stages: { include: { stage: true } },
        _count: { select: { sections: true } },
      },
    }),
  );
  if (!branch) throw notFound('Branch was not found');
  return {
    id: branch.id,
    code: branch.code,
    nameEn: branch.nameEn,
    nameAr: branch.nameAr,
    phone: branch.phone,
    email: branch.email,
    addressEn: branch.addressEn,
    addressAr: branch.addressAr,
    timeZone: branch.timeZone,
    isActive: branch.isActive,
    stages: branch.stages.map((entry) => ({
      id: entry.stage.id,
      code: entry.stage.code,
      nameEn: entry.stage.nameEn,
      nameAr: entry.stage.nameAr,
    })),
    sectionCount: branch._count.sections,
  };
}

export async function createBranch(
  context: AuthContext,
  input: CreateBranchInput,
): Promise<BranchView> {
  requirePermission(context, 'organization.branch.manage');
  requireAllBranches(context);
  const stageIds = [...new Set(input.stageIds ?? [])];
  if (stageIds.length > 0) {
    const stages = await withSqliteRetry(() =>
      prisma.educationalStage.findMany({
        where: { organizationId: context.user.organizationId, id: { in: stageIds } },
        select: { id: true },
      }),
    );
    if (stages.length !== stageIds.length)
      throw conflict('One or more stages do not belong to this organization');
  }
  try {
    const branch = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.branch.create({
          data: {
            organizationId: context.user.organizationId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            timeZone: input.timeZone ?? null,
            phone: input.phone ?? null,
            email: input.email ?? null,
            addressEn: input.addressEn ?? null,
            addressAr: input.addressAr ?? null,
          },
        });
        if (stageIds.length > 0) {
          await tx.branchStage.createMany({
            data: stageIds.map((stageId) => ({
              organizationId: context.user.organizationId,
              branchId: created.id,
              stageId,
            })),
          });
        }
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.branchCreated,
          entityType: 'Branch',
          entityId: created.id,
          details: { code: created.code, isActive: created.isActive },
        });
        return created;
      }),
    );
    return getBranchView(context, branch.id);
  } catch (error) {
    handleWriteError(error, 'The branch could not be created');
  }
}

export async function updateBranch(
  context: AuthContext,
  branchId: string,
  input: UpdateBranchInput,
): Promise<BranchView> {
  requirePermission(context, 'organization.branch.manage');
  requireAllBranches(context);
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: branchId, organizationId: context.user.organizationId },
    }),
  );
  if (!branch) throw notFound('Branch was not found');
  if (input.stageIds) {
    const stageIds = [...new Set(input.stageIds)];
    const stages = await withSqliteRetry(() =>
      prisma.educationalStage.findMany({
        where: { organizationId: context.user.organizationId, id: { in: stageIds } },
        select: { id: true },
      }),
    );
    if (stages.length !== stageIds.length)
      throw conflict('One or more stages do not belong to this organization');
    const removedStageIds = (
      await withSqliteRetry(() =>
        prisma.branchStage.findMany({
          where: {
            organizationId: context.user.organizationId,
            branchId,
            stageId: { notIn: stageIds },
          },
          select: { stageId: true },
        }),
      )
    ).map((entry) => entry.stageId);
    if (removedStageIds.length > 0) {
      const sections = await withSqliteRetry(() =>
        prisma.section.count({
          where: {
            organizationId: context.user.organizationId,
            branchId,
            grade: { stageId: { in: removedStageIds } },
          },
        }),
      );
      if (sections > 0) throw conflict('A stage cannot be removed while sections use its grades');
    }
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.branch.update({
          where: { id: branchId },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            timeZone: input.timeZone,
            phone: input.phone,
            email: input.email,
            addressEn: input.addressEn,
            addressAr: input.addressAr,
            isActive: input.isActive,
          },
        });
        if (input.stageIds) {
          const stageIds = [...new Set(input.stageIds)];
          await tx.branchStage.deleteMany({ where: { branchId } });
          if (stageIds.length > 0) {
            await tx.branchStage.createMany({
              data: stageIds.map((stageId) => ({
                organizationId: context.user.organizationId,
                branchId,
                stageId,
              })),
            });
          }
        }
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.isActive === false
              ? SECURITY_AUDIT_ACTIONS.branchDeactivated
              : input.isActive === true
                ? SECURITY_AUDIT_ACTIONS.branchActivated
                : SECURITY_AUDIT_ACTIONS.branchUpdated,
          entityType: 'Branch',
          entityId: branchId,
          details: { code: input.code ?? branch.code, isActive: input.isActive },
        });
      }),
    );
    return getBranchView(context, branchId);
  } catch (error) {
    handleWriteError(error, 'The branch could not be updated');
  }
}

export async function listAcademicYears(context: AuthContext): Promise<AcademicYearView[]> {
  requirePermission(context, 'academic.year.view');
  const years = await withSqliteRetry(() =>
    prisma.academicYear.findMany({
      where: { organizationId: context.user.organizationId },
      include: { _count: { select: { terms: true, sections: true } } },
      orderBy: [{ startsOn: 'desc' }, { name: 'asc' }],
    }),
  );
  return years.map((year) => ({
    id: year.id,
    name: year.name,
    startsOn: iso(year.startsOn),
    endsOn: iso(year.endsOn),
    isActive: year.isActive,
    termCount: year._count.terms,
    sectionCount: year._count.sections,
  }));
}

export async function createAcademicYear(
  context: AuthContext,
  input: CreateAcademicYearInput,
): Promise<AcademicYearView> {
  requirePermission(context, 'academic.year.create');
  requireAllBranches(context);
  if (input.isActive) requirePermission(context, 'academic.year.activate');
  assertDateRange(input.startsOn, input.endsOn, 'Academic year');
  try {
    const year = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        if (input.isActive) {
          await tx.academicYear.updateMany({
            where: { organizationId: context.user.organizationId, isActive: true },
            data: { isActive: false },
          });
        }
        const created = await tx.academicYear.create({
          data: {
            organizationId: context.user.organizationId,
            name: input.name,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            isActive: input.isActive ?? false,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.academicYearCreated,
          entityType: 'AcademicYear',
          entityId: created.id,
          details: { name: created.name, isActive: created.isActive },
        });
        return created;
      }),
    );
    return {
      id: year.id,
      name: year.name,
      startsOn: iso(year.startsOn),
      endsOn: iso(year.endsOn),
      isActive: year.isActive,
      termCount: 0,
      sectionCount: 0,
    };
  } catch (error) {
    handleWriteError(error, 'The academic year could not be created');
  }
}

export async function updateAcademicYear(
  context: AuthContext,
  yearId: string,
  input: UpdateAcademicYearInput,
): Promise<AcademicYearView> {
  requirePermission(context, 'academic.year.update');
  requireAllBranches(context);
  const year = await assertAcademicYear(context, yearId);
  const startsOn = input.startsOn ?? year.startsOn;
  const endsOn = input.endsOn ?? year.endsOn;
  assertDateRange(startsOn, endsOn, 'Academic year');
  const termRange = await withSqliteRetry(() =>
    prisma.academicTerm.aggregate({
      where: { organizationId: context.user.organizationId, academicYearId: yearId },
      _min: { startsOn: true },
      _max: { endsOn: true },
    }),
  );
  if (
    (termRange._min.startsOn && termRange._min.startsOn.getTime() < startsOn.getTime()) ||
    (termRange._max.endsOn && termRange._max.endsOn.getTime() > endsOn.getTime())
  ) {
    throw conflict('Academic year dates must contain all existing terms');
  }
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.academicYear.update({
          where: { id: yearId },
          data: { name: input.name, startsOn: input.startsOn, endsOn: input.endsOn },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.academicYearUpdated,
          entityType: 'AcademicYear',
          entityId: yearId,
          details: { name: input.name ?? year.name },
        });
      }),
    );
    const updated = await withSqliteRetry(() =>
      prisma.academicYear.findUniqueOrThrow({
        where: { id: yearId },
        include: { _count: { select: { terms: true, sections: true } } },
      }),
    );
    return {
      id: updated.id,
      name: updated.name,
      startsOn: iso(updated.startsOn),
      endsOn: iso(updated.endsOn),
      isActive: updated.isActive,
      termCount: updated._count.terms,
      sectionCount: updated._count.sections,
    };
  } catch (error) {
    handleWriteError(error, 'The academic year could not be updated');
  }
}

export async function activateAcademicYear(
  context: AuthContext,
  yearId: string,
): Promise<AcademicYearView> {
  requirePermission(context, 'academic.year.activate');
  requireAllBranches(context);
  const year = await assertAcademicYear(context, yearId);
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        await tx.academicYear.updateMany({
          where: { organizationId: context.user.organizationId, isActive: true },
          data: { isActive: false },
        });
        await tx.academicYear.update({ where: { id: yearId }, data: { isActive: true } });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.academicYearActivated,
          entityType: 'AcademicYear',
          entityId: yearId,
          details: { name: year.name },
        });
      }),
    );
    const updated = await withSqliteRetry(() =>
      prisma.academicYear.findUniqueOrThrow({
        where: { id: yearId },
        include: { _count: { select: { terms: true, sections: true } } },
      }),
    );
    return {
      id: updated.id,
      name: updated.name,
      startsOn: iso(updated.startsOn),
      endsOn: iso(updated.endsOn),
      isActive: updated.isActive,
      termCount: updated._count.terms,
      sectionCount: updated._count.sections,
    };
  } catch (error) {
    handleWriteError(error, 'The active academic year could not be changed');
  }
}

export async function listAcademicTerms(
  context: AuthContext,
  query: ListQuery = {},
): Promise<Page<AcademicTermView>> {
  requirePermission(context, 'academic.term.view');
  const terms = await withSqliteRetry(() =>
    prisma.academicTerm.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      },
      include: { academicYear: true },
      orderBy: [{ startsOn: 'asc' }, { displayOrder: 'asc' }],
    }),
  );
  const { search } = normalizePage(query);
  const filtered = terms
    .filter(
      (term) =>
        !search ||
        matches(term.code, search) ||
        matches(term.nameEn, search) ||
        matches(term.nameAr, search),
    )
    .map((term) => ({
      id: term.id,
      academicYearId: term.academicYearId,
      academicYearName: term.academicYear.name,
      code: term.code,
      nameEn: term.nameEn,
      nameAr: term.nameAr,
      startsOn: iso(term.startsOn),
      endsOn: iso(term.endsOn),
      displayOrder: term.displayOrder,
      isActive: term.isActive,
    }));
  return paginate(filtered, query);
}

async function assertTermWithinYear(
  context: AuthContext,
  academicYearId: string,
  startsOn: Date,
  endsOn: Date,
  excludeTermId?: string,
): Promise<void> {
  const year = await assertAcademicYear(context, academicYearId);
  if (startsOn.getTime() < year.startsOn.getTime() || endsOn.getTime() > year.endsOn.getTime()) {
    throw new SecurityError(
      400,
      'validation_error',
      'Academic term must be inside its academic year',
    );
  }
  const overlapping = await withSqliteRetry(() =>
    prisma.academicTerm.findFirst({
      where: {
        organizationId: context.user.organizationId,
        academicYearId,
        ...(excludeTermId ? { id: { not: excludeTermId } } : {}),
        startsOn: { lte: endsOn },
        endsOn: { gte: startsOn },
      },
      select: { id: true },
    }),
  );
  if (overlapping) throw conflict('Academic terms must not overlap in one academic year');
}

export async function createAcademicTerm(
  context: AuthContext,
  input: CreateAcademicTermInput,
): Promise<AcademicTermView> {
  requirePermission(context, 'academic.term.create');
  requireAllBranches(context);
  assertDateRange(input.startsOn, input.endsOn, 'Academic term');
  await assertTermWithinYear(context, input.academicYearId, input.startsOn, input.endsOn);
  try {
    const term = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.academicTerm.create({
          data: {
            organizationId: context.user.organizationId,
            academicYearId: input.academicYearId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            displayOrder: input.displayOrder ?? 0,
            isActive: input.isActive ?? true,
          },
          include: { academicYear: true },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.academicTermCreated,
          entityType: 'AcademicTerm',
          entityId: created.id,
          details: { code: created.code, academicYearId: created.academicYearId },
        });
        return created;
      }),
    );
    return {
      id: term.id,
      academicYearId: term.academicYearId,
      academicYearName: term.academicYear.name,
      code: term.code,
      nameEn: term.nameEn,
      nameAr: term.nameAr,
      startsOn: iso(term.startsOn),
      endsOn: iso(term.endsOn),
      displayOrder: term.displayOrder,
      isActive: term.isActive,
    };
  } catch (error) {
    handleWriteError(error, 'The academic term could not be created');
  }
}

export async function updateAcademicTerm(
  context: AuthContext,
  termId: string,
  input: UpdateAcademicTermInput,
): Promise<AcademicTermView> {
  requirePermission(context, 'academic.term.update');
  requireAllBranches(context);
  const term = await withSqliteRetry(() =>
    prisma.academicTerm.findFirst({
      where: { id: termId, organizationId: context.user.organizationId },
      include: { academicYear: true },
    }),
  );
  if (!term) throw notFound('Academic term was not found');
  const startsOn = input.startsOn ?? term.startsOn;
  const endsOn = input.endsOn ?? term.endsOn;
  assertDateRange(startsOn, endsOn, 'Academic term');
  await assertTermWithinYear(context, term.academicYearId, startsOn, endsOn, termId);
  if (input.isActive === false) requirePermission(context, 'academic.term.archive');
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.academicTerm.update({
          where: { id: termId },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            displayOrder: input.displayOrder,
            isActive: input.isActive,
          },
          include: { academicYear: true },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.isActive === false
              ? SECURITY_AUDIT_ACTIONS.academicTermArchived
              : SECURITY_AUDIT_ACTIONS.academicTermUpdated,
          entityType: 'AcademicTerm',
          entityId: termId,
          details: { code: saved.code, isActive: saved.isActive },
        });
        return saved;
      }),
    );
    return {
      id: updated.id,
      academicYearId: updated.academicYearId,
      academicYearName: updated.academicYear.name,
      code: updated.code,
      nameEn: updated.nameEn,
      nameAr: updated.nameAr,
      startsOn: iso(updated.startsOn),
      endsOn: iso(updated.endsOn),
      displayOrder: updated.displayOrder,
      isActive: updated.isActive,
    };
  } catch (error) {
    handleWriteError(error, 'The academic term could not be updated');
  }
}

export async function archiveAcademicTerm(context: AuthContext, termId: string): Promise<void> {
  requirePermission(context, 'academic.term.archive');
  requireAllBranches(context);
  const term = await withSqliteRetry(() =>
    prisma.academicTerm.findFirst({
      where: { id: termId, organizationId: context.user.organizationId },
    }),
  );
  if (!term) throw notFound('Academic term was not found');
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.academicTerm.update({ where: { id: termId }, data: { isActive: false } });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.academicTermArchived,
        entityType: 'AcademicTerm',
        entityId: termId,
        details: { code: term.code },
      });
    }),
  );
}

export async function listEducationalStages(context: AuthContext): Promise<StageView[]> {
  requirePermission(context, 'academic.stage.view');
  const stages = await withSqliteRetry(() =>
    prisma.educationalStage.findMany({
      where: { organizationId: context.user.organizationId },
      include: { _count: { select: { branches: true, grades: true } } },
      orderBy: [{ displayOrder: 'asc' }, { code: 'asc' }],
    }),
  );
  return stages.map(stageView);
}

export async function createEducationalStage(
  context: AuthContext,
  input: CreateStageInput,
): Promise<StageView> {
  requirePermission(context, 'academic.stage.create');
  requireAllBranches(context);
  try {
    const stage = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.educationalStage.create({
          data: {
            organizationId: context.user.organizationId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            displayOrder: input.displayOrder ?? 0,
            isActive: input.isActive ?? true,
          },
          include: { _count: { select: { branches: true, grades: true } } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.educationalStageCreated,
          entityType: 'EducationalStage',
          entityId: created.id,
          details: { code: created.code },
        });
        return created;
      }),
    );
    return stageView(stage);
  } catch (error) {
    handleWriteError(error, 'The educational stage could not be created');
  }
}

export async function updateEducationalStage(
  context: AuthContext,
  stageId: string,
  input: UpdateStageInput,
): Promise<StageView> {
  requirePermission(context, 'academic.stage.update');
  requireAllBranches(context);
  const stage = await withSqliteRetry(() =>
    prisma.educationalStage.findFirst({
      where: { id: stageId, organizationId: context.user.organizationId },
    }),
  );
  if (!stage) throw notFound('Educational stage was not found');
  if (input.isActive !== undefined && input.isActive !== stage.isActive) {
    requirePermission(context, 'academic.stage.activate');
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.educationalStage.update({
          where: { id: stageId },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            displayOrder: input.displayOrder,
            isActive: input.isActive,
          },
          include: { _count: { select: { branches: true, grades: true } } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.isActive !== undefined && input.isActive !== stage.isActive
              ? SECURITY_AUDIT_ACTIONS.educationalStageActivated
              : SECURITY_AUDIT_ACTIONS.educationalStageUpdated,
          entityType: 'EducationalStage',
          entityId: stageId,
          details: { code: saved.code, isActive: saved.isActive },
        });
        return saved;
      }),
    );
    return stageView(updated);
  } catch (error) {
    handleWriteError(error, 'The educational stage could not be updated');
  }
}

export async function listGrades(
  context: AuthContext,
  query: ListQuery = {},
): Promise<Page<GradeView>> {
  requirePermission(context, 'academic.grade.view');
  const grades = await withSqliteRetry(() =>
    prisma.grade.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(query.stageId ? { stageId: query.stageId } : {}),
      },
      include: { stage: true, _count: { select: { sections: true } } },
      orderBy: [{ stage: { displayOrder: 'asc' } }, { displayOrder: 'asc' }, { code: 'asc' }],
    }),
  );
  const { search } = normalizePage(query);
  const filtered = grades
    .filter(
      (grade) =>
        !search ||
        matches(grade.code, search) ||
        matches(grade.nameEn, search) ||
        matches(grade.nameAr, search),
    )
    .map((grade) => ({
      id: grade.id,
      stageId: grade.stageId,
      stageCode: grade.stage.code,
      stageNameEn: grade.stage.nameEn,
      stageNameAr: grade.stage.nameAr,
      code: grade.code,
      nameEn: grade.nameEn,
      nameAr: grade.nameAr,
      displayOrder: grade.displayOrder,
      isActive: grade.isActive,
      sectionCount: grade._count.sections,
    }));
  return paginate(filtered, query);
}

export async function createGrade(
  context: AuthContext,
  input: CreateGradeInput,
): Promise<GradeView> {
  requirePermission(context, 'academic.grade.create');
  requireAllBranches(context);
  const stage = await withSqliteRetry(() =>
    prisma.educationalStage.findFirst({
      where: { id: input.stageId, organizationId: context.user.organizationId },
    }),
  );
  if (!stage) throw notFound('Educational stage was not found');
  try {
    const grade = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.grade.create({
          data: {
            organizationId: context.user.organizationId,
            stageId: input.stageId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            displayOrder: input.displayOrder ?? 0,
            isActive: input.isActive ?? true,
          },
          include: { stage: true, _count: { select: { sections: true } } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.gradeCreated,
          entityType: 'Grade',
          entityId: created.id,
          details: { code: created.code, stageId: created.stageId },
        });
        return created;
      }),
    );
    return {
      id: grade.id,
      stageId: grade.stageId,
      stageCode: grade.stage.code,
      stageNameEn: grade.stage.nameEn,
      stageNameAr: grade.stage.nameAr,
      code: grade.code,
      nameEn: grade.nameEn,
      nameAr: grade.nameAr,
      displayOrder: grade.displayOrder,
      isActive: grade.isActive,
      sectionCount: grade._count.sections,
    };
  } catch (error) {
    handleWriteError(error, 'The grade could not be created');
  }
}

export async function updateGrade(
  context: AuthContext,
  gradeId: string,
  input: UpdateGradeInput,
): Promise<GradeView> {
  requirePermission(context, 'academic.grade.update');
  requireAllBranches(context);
  const grade = await assertGrade(context, gradeId);
  if (input.stageId) {
    const stage = await withSqliteRetry(() =>
      prisma.educationalStage.findFirst({
        where: { id: input.stageId!, organizationId: context.user.organizationId },
      }),
    );
    if (!stage) throw notFound('Educational stage was not found');
    if (input.stageId !== grade.stageId) {
      const sections = await withSqliteRetry(() => prisma.section.count({ where: { gradeId } }));
      if (sections > 0) throw conflict('A grade with sections cannot be moved to another stage');
    }
  }
  if (input.isActive !== undefined && input.isActive !== grade.isActive) {
    requirePermission(context, 'academic.grade.activate');
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.grade.update({
          where: { id: gradeId },
          data: {
            stageId: input.stageId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            displayOrder: input.displayOrder,
            isActive: input.isActive,
          },
          include: { stage: true, _count: { select: { sections: true } } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.isActive !== undefined && input.isActive !== grade.isActive
              ? SECURITY_AUDIT_ACTIONS.gradeActivated
              : SECURITY_AUDIT_ACTIONS.gradeUpdated,
          entityType: 'Grade',
          entityId: gradeId,
          details: { code: saved.code, isActive: saved.isActive },
        });
        return saved;
      }),
    );
    return {
      id: updated.id,
      stageId: updated.stageId,
      stageCode: updated.stage.code,
      stageNameEn: updated.stage.nameEn,
      stageNameAr: updated.stage.nameAr,
      code: updated.code,
      nameEn: updated.nameEn,
      nameAr: updated.nameAr,
      displayOrder: updated.displayOrder,
      isActive: updated.isActive,
      sectionCount: updated._count.sections,
    };
  } catch (error) {
    handleWriteError(error, 'The grade could not be updated');
  }
}

export async function listClassrooms(
  context: AuthContext,
  query: ListQuery = {},
): Promise<Page<ClassroomView>> {
  requirePermission(context, 'academic.classroom.view');
  if (query.branchId) await assertBranchAccess(context, query.branchId);
  const classrooms = await withSqliteRetry(() =>
    prisma.classroom.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
      },
      include: { branch: true, _count: { select: { sections: true } } },
      orderBy: [{ branch: { code: 'asc' } }, { code: 'asc' }],
    }),
  );
  const { search } = normalizePage(query);
  const filtered = classrooms
    .filter(
      (room) =>
        !search ||
        matches(room.code, search) ||
        matches(room.nameEn, search) ||
        matches(room.nameAr, search),
    )
    .map((room) => ({
      id: room.id,
      branchId: room.branchId,
      branchCode: room.branch.code,
      branchNameEn: room.branch.nameEn,
      branchNameAr: room.branch.nameAr,
      code: room.code,
      nameEn: room.nameEn,
      nameAr: room.nameAr,
      capacity: room.capacity,
      isActive: room.isActive,
      sectionCount: room._count.sections,
    }));
  return paginate(filtered, query);
}

export async function createClassroom(
  context: AuthContext,
  input: CreateClassroomInput,
): Promise<ClassroomView> {
  requirePermission(context, 'academic.classroom.create');
  await assertBranchAccess(context, input.branchId);
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: input.branchId, organizationId: context.user.organizationId, isActive: true },
    }),
  );
  if (!branch) throw notFound('Active branch was not found');
  try {
    const room = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.classroom.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            capacity: input.capacity ?? null,
            isActive: input.isActive ?? true,
          },
          include: { branch: true, _count: { select: { sections: true } } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.classroomCreated,
          entityType: 'Classroom',
          entityId: created.id,
          details: { code: created.code },
        });
        return created;
      }),
    );
    return {
      id: room.id,
      branchId: room.branchId,
      branchCode: room.branch.code,
      branchNameEn: room.branch.nameEn,
      branchNameAr: room.branch.nameAr,
      code: room.code,
      nameEn: room.nameEn,
      nameAr: room.nameAr,
      capacity: room.capacity,
      isActive: room.isActive,
      sectionCount: room._count.sections,
    };
  } catch (error) {
    handleWriteError(error, 'The classroom could not be created');
  }
}

export async function updateClassroom(
  context: AuthContext,
  classroomId: string,
  input: UpdateClassroomInput,
): Promise<ClassroomView> {
  requirePermission(context, 'academic.classroom.update');
  const room = await withSqliteRetry(() =>
    prisma.classroom.findFirst({
      where: { id: classroomId, organizationId: context.user.organizationId },
      include: { branch: true, _count: { select: { sections: true } } },
    }),
  );
  if (!room) throw notFound('Classroom was not found');
  await assertBranchAccess(context, room.branchId);
  if (input.isActive !== undefined && input.isActive !== room.isActive) {
    requirePermission(context, 'academic.classroom.archive');
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.classroom.update({
          where: { id: classroomId },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            capacity: input.capacity,
            isActive: input.isActive,
          },
          include: { branch: true, _count: { select: { sections: true } } },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: room.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.isActive === false
              ? SECURITY_AUDIT_ACTIONS.classroomArchived
              : SECURITY_AUDIT_ACTIONS.classroomUpdated,
          entityType: 'Classroom',
          entityId: classroomId,
          details: { code: saved.code, isActive: saved.isActive },
        });
        return saved;
      }),
    );
    return {
      id: updated.id,
      branchId: updated.branchId,
      branchCode: updated.branch.code,
      branchNameEn: updated.branch.nameEn,
      branchNameAr: updated.branch.nameAr,
      code: updated.code,
      nameEn: updated.nameEn,
      nameAr: updated.nameAr,
      capacity: updated.capacity,
      isActive: updated.isActive,
      sectionCount: updated._count.sections,
    };
  } catch (error) {
    handleWriteError(error, 'The classroom could not be updated');
  }
}

export async function listSections(
  context: AuthContext,
  query: ListQuery = {},
): Promise<Page<SectionView>> {
  requirePermission(context, 'academic.section.view');
  if (query.branchId) await assertBranchAccess(context, query.branchId);
  const sections = await withSqliteRetry(() =>
    prisma.section.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(context.allBranches ? {} : { branchId: { in: [...context.branchIds] } }),
        ...(query.branchId ? { branchId: query.branchId } : {}),
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.gradeId ? { gradeId: query.gradeId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        branch: true,
        academicYear: true,
        grade: { include: { stage: true } },
        classroom: true,
      },
      orderBy: [
        { branch: { code: 'asc' } },
        { academicYear: { startsOn: 'desc' } },
        { code: 'asc' },
      ],
    }),
  );
  const { search } = normalizePage(query);
  const filtered = sections
    .filter(
      (section) =>
        !search ||
        matches(section.code, search) ||
        matches(section.nameEn, search) ||
        matches(section.nameAr, search),
    )
    .map(sectionView);
  return paginate(filtered, query);
}

async function assertSectionRelations(
  context: AuthContext,
  branchId: string,
  academicYearId: string,
  gradeId: string,
  classroomId: string | null | undefined,
): Promise<void> {
  await assertBranchAccess(context, branchId);
  const [branch, year, grade] = await Promise.all([
    withSqliteRetry(() =>
      prisma.branch.findFirst({
        where: { id: branchId, organizationId: context.user.organizationId, isActive: true },
      }),
    ),
    assertAcademicYear(context, academicYearId),
    assertGrade(context, gradeId),
  ]);
  if (!branch) throw notFound('Active branch was not found');
  if (year.organizationId !== context.user.organizationId)
    throw notFound('Academic year was not found');
  if (grade.organizationId !== context.user.organizationId) throw notFound('Grade was not found');
  await assertStageOfferedByBranch(context, branchId, grade.stageId);
  if (classroomId) await assertClassroom(context, classroomId, branchId);
}

export async function createSection(
  context: AuthContext,
  input: CreateSectionInput,
): Promise<SectionView> {
  requirePermission(context, 'academic.section.create');
  await assertSectionRelations(
    context,
    input.branchId,
    input.academicYearId,
    input.gradeId,
    input.classroomId,
  );
  if (input.status && input.status !== 'ACTIVE')
    requirePermission(context, 'academic.section.archive');
  try {
    const section = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.section.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            academicYearId: input.academicYearId,
            gradeId: input.gradeId,
            classroomId: input.classroomId ?? null,
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            capacity: input.capacity,
            status: input.status ?? 'ACTIVE',
          },
          include: {
            branch: true,
            academicYear: true,
            grade: { include: { stage: true } },
            classroom: true,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.sectionCreated,
          entityType: 'Section',
          entityId: created.id,
          details: { code: created.code, capacity: created.capacity },
        });
        return created;
      }),
    );
    return sectionView(section);
  } catch (error) {
    handleWriteError(error, 'The section could not be created');
  }
}

export async function updateSection(
  context: AuthContext,
  sectionId: string,
  input: UpdateSectionInput,
): Promise<SectionView> {
  requirePermission(context, 'academic.section.update');
  const section = await withSqliteRetry(() =>
    prisma.section.findFirst({
      where: { id: sectionId, organizationId: context.user.organizationId },
      include: {
        branch: true,
        academicYear: true,
        grade: { include: { stage: true } },
        classroom: true,
      },
    }),
  );
  if (!section) throw notFound('Section was not found');
  await assertBranchAccess(context, section.branchId);
  if (input.capacity !== undefined && input.capacity < section.enrolledCount) {
    throw conflict('Section capacity cannot be reduced below the current enrolled count');
  }
  if (input.classroomId !== undefined && input.classroomId !== null) {
    await assertClassroom(context, input.classroomId, section.branchId);
  }
  if (input.status !== undefined && input.status !== section.status && input.status !== 'ACTIVE') {
    requirePermission(context, 'academic.section.archive');
  }
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.section.update({
          where: { id: sectionId },
          data: {
            code: input.code,
            nameEn: input.nameEn,
            nameAr: input.nameAr,
            classroomId: input.classroomId,
            capacity: input.capacity,
            status: input.status,
          },
          include: {
            branch: true,
            academicYear: true,
            grade: { include: { stage: true } },
            classroom: true,
          },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: section.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.status === 'CLOSED'
              ? SECURITY_AUDIT_ACTIONS.sectionArchived
              : SECURITY_AUDIT_ACTIONS.sectionUpdated,
          entityType: 'Section',
          entityId: sectionId,
          details: { code: saved.code, capacity: saved.capacity, status: saved.status },
        });
        return saved;
      }),
    );
    return sectionView(updated);
  } catch (error) {
    handleWriteError(error, 'The section could not be updated');
  }
}

export async function archiveSection(context: AuthContext, sectionId: string): Promise<void> {
  requirePermission(context, 'academic.section.archive');
  const section = await withSqliteRetry(() =>
    prisma.section.findFirst({
      where: { id: sectionId, organizationId: context.user.organizationId },
    }),
  );
  if (!section) throw notFound('Section was not found');
  await assertBranchAccess(context, section.branchId);
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.section.update({ where: { id: sectionId }, data: { status: 'CLOSED' } });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: section.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.sectionArchived,
        entityType: 'Section',
        entityId: sectionId,
        details: { code: section.code },
      });
    }),
  );
}

export async function listCalendarEvents(
  context: AuthContext,
  query: ListQuery = {},
): Promise<Page<CalendarEventView>> {
  requirePermission(context, 'academic.calendar.view');
  if (query.branchId) await assertBranchAccess(context, query.branchId);
  const accessibleBranchIds = context.allBranches ? null : [...context.branchIds];
  const events = await withSqliteRetry(() =>
    prisma.academicCalendarEvent.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(query.branchId
          ? { branchId: query.branchId }
          : accessibleBranchIds
            ? { OR: [{ branchId: null }, { branchId: { in: accessibleBranchIds } }] }
            : { branchId: null }),
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
      },
      include: { branch: true, academicYear: true },
      orderBy: [{ startsOn: 'asc' }, { titleEn: 'asc' }],
    }),
  );
  const { search } = normalizePage(query);
  const filtered = events
    .filter((event) => !search || matches(event.titleEn, search) || matches(event.titleAr, search))
    .map(calendarEventView);
  return paginate(filtered, query);
}

async function assertCalendarEventRelations(
  context: AuthContext,
  branchId: string | null | undefined,
  academicYearId: string | null | undefined,
): Promise<void> {
  if (branchId) await assertBranchAccess(context, branchId);
  else requireAllBranches(context);
  if (academicYearId) await assertAcademicYear(context, academicYearId);
}

export async function createCalendarEvent(
  context: AuthContext,
  input: CreateCalendarEventInput,
): Promise<CalendarEventView> {
  requirePermission(context, 'academic.calendar.create');
  await assertCalendarEventRelations(context, input.branchId, input.academicYearId);
  assertEventDateRange(input.startsOn, input.endsOn);
  try {
    const event = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const created = await tx.academicCalendarEvent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: input.branchId ?? null,
            academicYearId: input.academicYearId ?? null,
            titleEn: input.titleEn,
            titleAr: input.titleAr,
            descriptionEn: input.descriptionEn ?? null,
            descriptionAr: input.descriptionAr ?? null,
            eventType: input.eventType,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            isActive: input.isActive ?? true,
          },
          include: { branch: true, academicYear: true },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: created.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.calendarEventCreated,
          entityType: 'AcademicCalendarEvent',
          entityId: created.id,
          details: { titleEn: created.titleEn, eventType: created.eventType },
        });
        return created;
      }),
    );
    return calendarEventView(event);
  } catch (error) {
    handleWriteError(error, 'The calendar event could not be created');
  }
}

export async function updateCalendarEvent(
  context: AuthContext,
  eventId: string,
  input: UpdateCalendarEventInput,
): Promise<CalendarEventView> {
  requirePermission(context, 'academic.calendar.update');
  const event = await withSqliteRetry(() =>
    prisma.academicCalendarEvent.findFirst({
      where: { id: eventId, organizationId: context.user.organizationId },
      include: { branch: true, academicYear: true },
    }),
  );
  if (!event) throw notFound('Calendar event was not found');
  const branchId = input.branchId === undefined ? event.branchId : input.branchId;
  if (branchId) await assertBranchAccess(context, branchId);
  else requireAllBranches(context);
  if (input.academicYearId) await assertAcademicYear(context, input.academicYearId);
  assertEventDateRange(input.startsOn ?? event.startsOn, input.endsOn ?? event.endsOn);
  if (input.isActive === false) requirePermission(context, 'academic.calendar.archive');
  try {
    const updated = await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const saved = await tx.academicCalendarEvent.update({
          where: { id: eventId },
          data: {
            branchId: input.branchId,
            academicYearId: input.academicYearId,
            titleEn: input.titleEn,
            titleAr: input.titleAr,
            descriptionEn: input.descriptionEn,
            descriptionAr: input.descriptionAr,
            eventType: input.eventType,
            startsOn: input.startsOn,
            endsOn: input.endsOn,
            isActive: input.isActive,
          },
          include: { branch: true, academicYear: true },
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: saved.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action:
            input.isActive === false
              ? SECURITY_AUDIT_ACTIONS.calendarEventArchived
              : SECURITY_AUDIT_ACTIONS.calendarEventUpdated,
          entityType: 'AcademicCalendarEvent',
          entityId: eventId,
          details: { titleEn: saved.titleEn, isActive: saved.isActive },
        });
        return saved;
      }),
    );
    return calendarEventView(updated);
  } catch (error) {
    handleWriteError(error, 'The calendar event could not be updated');
  }
}

export async function archiveCalendarEvent(context: AuthContext, eventId: string): Promise<void> {
  requirePermission(context, 'academic.calendar.archive');
  const event = await withSqliteRetry(() =>
    prisma.academicCalendarEvent.findFirst({
      where: { id: eventId, organizationId: context.user.organizationId },
    }),
  );
  if (!event) throw notFound('Calendar event was not found');
  if (event.branchId) await assertBranchAccess(context, event.branchId);
  else requireAllBranches(context);
  await withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      await tx.academicCalendarEvent.update({ where: { id: eventId }, data: { isActive: false } });
      await recordAuditEvent(tx, {
        organizationId: context.user.organizationId,
        branchId: event.branchId,
        actorType: 'user',
        actorId: context.user.id,
        action: SECURITY_AUDIT_ACTIONS.calendarEventArchived,
        entityType: 'AcademicCalendarEvent',
        entityId: eventId,
        details: { titleEn: event.titleEn },
      });
    }),
  );
}

export async function getAcademicSettings(
  context: AuthContext,
  branchId: string,
): Promise<AcademicSettingsView> {
  requirePermission(context, 'academic.calendar.view');
  await assertBranchAccess(context, branchId);
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: branchId, organizationId: context.user.organizationId },
    }),
  );
  if (!branch) throw notFound('Branch was not found');
  const calendar = await withSqliteRetry(() =>
    prisma.schoolCalendar.findFirst({
      where: { organizationId: context.user.organizationId, branchId },
      include: { days: true },
    }),
  );
  return {
    branchId,
    branchNameEn: branch.nameEn,
    branchNameAr: branch.nameAr,
    configured: Boolean(calendar),
    workingDays:
      calendar?.days
        .filter((day) => day.isWorking)
        .map((day) => day.weekday)
        .sort((a, b) => a - b) ?? [],
    calendarNameEn: calendar?.nameEn ?? null,
    calendarNameAr: calendar?.nameAr ?? null,
  };
}

export async function updateAcademicSettings(
  context: AuthContext,
  input: UpdateAcademicSettingsInput,
): Promise<AcademicSettingsView> {
  requirePermission(context, 'academic.settings.manage');
  await assertBranchAccess(context, input.branchId);
  const workingDays = [...new Set(input.workingDays)].sort((a, b) => a - b);
  if (workingDays.length === 0) {
    throw new SecurityError(400, 'validation_error', 'At least one working day is required');
  }
  const branch = await withSqliteRetry(() =>
    prisma.branch.findFirst({
      where: { id: input.branchId, organizationId: context.user.organizationId },
    }),
  );
  if (!branch) throw notFound('Branch was not found');
  try {
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const calendar = await tx.schoolCalendar.upsert({
          where: { branchId: input.branchId },
          create: {
            organizationId: context.user.organizationId,
            branchId: input.branchId,
            nameEn: input.nameEn ?? `${branch.nameEn} calendar`,
            nameAr: input.nameAr ?? `تقويم ${branch.nameAr}`,
          },
          update: { nameEn: input.nameEn, nameAr: input.nameAr },
        });
        await tx.schoolCalendarDay.deleteMany({ where: { calendarId: calendar.id } });
        await tx.schoolCalendarDay.createMany({
          data: workingDays.map((weekday) => ({
            organizationId: context.user.organizationId,
            calendarId: calendar.id,
            weekday,
            isWorking: true,
          })),
        });
        await recordAuditEvent(tx, {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          actorType: 'user',
          actorId: context.user.id,
          action: SECURITY_AUDIT_ACTIONS.academicSettingsUpdated,
          entityType: 'SchoolCalendar',
          entityId: calendar.id,
          details: { workingDays },
        });
      }),
    );
    return getAcademicSettings(context, input.branchId);
  } catch (error) {
    handleWriteError(error, 'The academic settings could not be updated');
  }
}
