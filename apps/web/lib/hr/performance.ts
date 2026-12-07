import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  HR_AUDIT_ACTIONS,
  HR_EVALUATION_TRANSITIONS,
  HR_PERMISSIONS,
  type HrEvaluationStatus,
} from './constants';
import type {
  evaluationCriterionSchema,
  evaluationPeriodSchema,
  evaluationSchema,
  evaluationScoresSchema,
  evaluationTemplateSchema,
  evaluationTransitionSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  dateOnly,
  getEmployee,
  hrError,
  recordHrAudit,
  requireBranch,
} from './shared';

type PeriodInput = z.infer<typeof evaluationPeriodSchema>;
type TemplateInput = z.infer<typeof evaluationTemplateSchema>;
type CriterionInput = z.infer<typeof evaluationCriterionSchema>;
type EvaluationInput = z.infer<typeof evaluationSchema>;
type ScoresInput = z.infer<typeof evaluationScoresSchema>;
type TransitionInput = z.infer<typeof evaluationTransitionSchema>;

export async function listEvaluationPeriods(context: AuthContext, branchId?: string) {
  assertPermission(context, HR_PERMISSIONS.evaluationView);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrEvaluationPeriod.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true, _count: { select: { evaluations: true } } },
      orderBy: { startDate: 'desc' },
    }),
  );
}

export async function createEvaluationPeriod(context: AuthContext, input: PeriodInput) {
  assertPermission(context, HR_PERMISSIONS.evaluationManage);
  await requireBranch(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEvaluationPeriod.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          startDate: dateOnly(input.startDate),
          endDate: dateOnly(input.endDate),
          status: input.status ?? 'DRAFT',
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_evaluation_period',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function listEvaluationTemplates(context: AuthContext, branchId?: string) {
  assertPermission(context, HR_PERMISSIONS.evaluationView);
  const branchIds = branchId ? [branchId] : await accessibleBranchIds(context);
  if (branchId) await requireBranch(context, branchId);
  return withSqliteRetry(() =>
    prisma.hrEvaluationTemplate.findMany({
      where: { organizationId: context.user.organizationId, branchId: { in: branchIds } },
      include: { branch: true, criteria: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { code: 'asc' },
    }),
  );
}

export async function createEvaluationTemplate(context: AuthContext, input: TemplateInput) {
  assertPermission(context, HR_PERMISSIONS.evaluationManage);
  await requireBranch(context, input.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEvaluationTemplate.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: input.branchId,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          appliesToTeaching: input.appliesToTeaching ?? false,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: created.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_evaluation_template',
        entityId: created.id,
        details: { code: created.code },
      });
      return created;
    }),
  );
}

export async function createEvaluationCriterion(context: AuthContext, input: CriterionInput) {
  assertPermission(context, HR_PERMISSIONS.evaluationManage);
  const template = await withSqliteRetry(() =>
    prisma.hrEvaluationTemplate.findFirst({
      where: { id: input.templateId, organizationId: context.user.organizationId },
    }),
  );
  if (!template) throw hrError(404, 'template_not_found', 'Evaluation template was not found');
  await requireBranch(context, template.branchId);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const created = await tx.hrEvaluationCriterion.create({
        data: {
          organizationId: context.user.organizationId,
          templateId: template.id,
          code: input.code,
          nameEn: input.nameEn,
          nameAr: input.nameAr,
          description: input.description ?? null,
          maxScore: input.maxScore,
          weight: input.weight,
          sortOrder: input.sortOrder ?? 0,
          isActive: input.isActive ?? true,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: template.branchId,
        action: HR_AUDIT_ACTIONS.configCreated,
        entityType: 'hr_evaluation_criterion',
        entityId: created.id,
        details: { templateId: template.id, code: created.code },
      });
      return created;
    }),
  );
}

export async function listEvaluations(
  context: AuthContext,
  query: { branchId?: string; status?: string; employeeId?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.evaluationView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  const confidential = hasPermission(context, HR_PERMISSIONS.evaluationConfidentialView);
  const rows = await withSqliteRetry(() =>
    prisma.hrEvaluation.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
        ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        period: true,
        template: true,
        scores: { include: { criterion: true } },
        branch: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
  );
  return rows.map((row) => (confidential ? row : redactEvaluation(row)));
}

function redactEvaluation<
  T extends {
    overallScore: number | null;
    finalComment: string | null;
    reviewerComment: string | null;
    scores: unknown[];
  },
>(evaluation: T) {
  return {
    ...evaluation,
    overallScore: null,
    finalComment: null,
    reviewerComment: null,
    scores: [],
  };
}

export async function getEvaluation(context: AuthContext, evaluationId: string) {
  assertPermission(context, HR_PERMISSIONS.evaluationView);
  const evaluation = await withSqliteRetry(() =>
    prisma.hrEvaluation.findFirst({
      where: { id: evaluationId, organizationId: context.user.organizationId },
      include: {
        employee: true,
        period: true,
        template: { include: { criteria: { orderBy: { sortOrder: 'asc' } } } },
        scores: { include: { criterion: true } },
        branch: true,
      },
    }),
  );
  if (!evaluation) throw hrError(404, 'evaluation_not_found', 'Evaluation was not found');
  await requireBranch(context, evaluation.branchId);
  return hasPermission(context, HR_PERMISSIONS.evaluationConfidentialView)
    ? evaluation
    : redactEvaluation(evaluation);
}

export async function createEvaluation(context: AuthContext, input: EvaluationInput) {
  assertPermission(context, HR_PERMISSIONS.evaluationManage);
  const employee = await getEmployee(context, input.employeeId);
  const [period, template] = await Promise.all([
    withSqliteRetry(() =>
      prisma.hrEvaluationPeriod.findFirst({
        where: {
          id: input.periodId,
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
        },
      }),
    ),
    withSqliteRetry(() =>
      prisma.hrEvaluationTemplate.findFirst({
        where: {
          id: input.templateId,
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
        },
      }),
    ),
  ]);
  if (!period) throw hrError(400, 'invalid_period', 'Evaluation period was not found');
  if (!template) throw hrError(400, 'invalid_template', 'Evaluation template was not found');
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const existing = await tx.hrEvaluation.findFirst({
        where: {
          organizationId: context.user.organizationId,
          employeeId: employee.id,
          periodId: period.id,
        },
        select: { id: true },
      });
      if (existing) {
        throw hrError(409, 'evaluation_exists', 'An evaluation already exists for this period');
      }
      const created = await tx.hrEvaluation.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          periodId: period.id,
          templateId: template.id,
          reviewerUserId: input.reviewerUserId ?? context.user.id,
          status: input.status ?? 'DRAFT',
          employeeComment: input.employeeComment ?? null,
          reviewerComment: input.reviewerComment ?? null,
          finalComment: input.finalComment ?? null,
          createdBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.evaluationCreated,
        entityType: 'hr_evaluation',
        entityId: created.id,
        details: { employeeId: employee.id, periodId: period.id, templateId: template.id },
      });
      return created;
    }),
  );
}

export async function saveEvaluationScores(context: AuthContext, input: ScoresInput) {
  assertPermission(context, HR_PERMISSIONS.evaluationManage);
  const evaluation = await withSqliteRetry(() =>
    prisma.hrEvaluation.findFirst({
      where: { id: input.evaluationId, organizationId: context.user.organizationId },
      include: { template: { include: { criteria: true } } },
    }),
  );
  if (!evaluation) throw hrError(404, 'evaluation_not_found', 'Evaluation was not found');
  await requireBranch(context, evaluation.branchId);
  if (evaluation.status === 'APPROVED') {
    throw hrError(409, 'evaluation_approved', 'Approved evaluations cannot be edited');
  }
  const criteria = new Map(
    evaluation.template.criteria.map((criterion) => [criterion.id, criterion]),
  );
  for (const score of input.scores) {
    const criterion = criteria.get(score.criterionId);
    if (!criterion) {
      throw hrError(400, 'invalid_criterion', 'A score criterion does not belong to the template');
    }
    if (
      score.selfScore !== null &&
      score.selfScore !== undefined &&
      score.selfScore > criterion.maxScore
    ) {
      throw hrError(400, 'score_out_of_range', 'Self score exceeds the criterion maximum');
    }
    if (
      score.reviewerScore !== null &&
      score.reviewerScore !== undefined &&
      score.reviewerScore > criterion.maxScore
    ) {
      throw hrError(400, 'score_out_of_range', 'Reviewer score exceeds the criterion maximum');
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      for (const score of input.scores) {
        await tx.hrEvaluationScore.upsert({
          where: {
            organizationId_evaluationId_criterionId: {
              organizationId: context.user.organizationId,
              evaluationId: evaluation.id,
              criterionId: score.criterionId,
            },
          },
          create: {
            organizationId: context.user.organizationId,
            evaluationId: evaluation.id,
            criterionId: score.criterionId,
            selfScore: score.selfScore ?? null,
            reviewerScore: score.reviewerScore ?? null,
            comment: score.comment ?? null,
          },
          update: {
            ...(score.selfScore === undefined ? {} : { selfScore: score.selfScore }),
            ...(score.reviewerScore === undefined ? {} : { reviewerScore: score.reviewerScore }),
            ...(score.comment === undefined ? {} : { comment: score.comment }),
          },
        });
      }
      const updated = await tx.hrEvaluation.update({
        where: { id: evaluation.id },
        data: { updatedBy: context.user.id },
      });
      await recordHrAudit(tx, {
        context,
        branchId: evaluation.branchId,
        action: HR_AUDIT_ACTIONS.evaluationUpdated,
        entityType: 'hr_evaluation',
        entityId: evaluation.id,
        details: { scores: input.scores.length },
      });
      return updated;
    }),
  );
}

export async function transitionEvaluation(context: AuthContext, input: TransitionInput) {
  assertPermission(context, HR_PERMISSIONS.evaluationManage);
  const evaluation = await withSqliteRetry(() =>
    prisma.hrEvaluation.findFirst({
      where: { id: input.evaluationId, organizationId: context.user.organizationId },
      include: {
        template: { include: { criteria: true } },
        scores: { include: { criterion: true } },
      },
    }),
  );
  if (!evaluation) throw hrError(404, 'evaluation_not_found', 'Evaluation was not found');
  await requireBranch(context, evaluation.branchId);
  const from = evaluation.status as HrEvaluationStatus;
  const allowed = HR_EVALUATION_TRANSITIONS[from] ?? [];
  if (!allowed.includes(input.status)) {
    throw hrError(
      409,
      'invalid_evaluation_transition',
      `Evaluation cannot move from ${from} to ${input.status}`,
    );
  }
  if (input.status === 'REJECTED' && !input.reason) {
    throw hrError(400, 'reason_required', 'A rejection reason is required');
  }
  let overallScore: number | null = null;
  if (input.status === 'APPROVED') {
    const criteria = new Map(
      evaluation.template.criteria.map((criterion) => [criterion.id, criterion]),
    );
    let weighted = 0;
    let weight = 0;
    for (const score of evaluation.scores) {
      const criterion = criteria.get(score.criterionId);
      if (!criterion || score.reviewerScore === null) continue;
      weighted += (score.reviewerScore / criterion.maxScore) * criterion.weight * 100;
      weight += criterion.weight;
    }
    overallScore = weight > 0 ? Math.round(weighted / weight) : null;
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrEvaluation.update({
        where: { id: evaluation.id },
        data: {
          status: input.status,
          ...(input.status === 'APPROVED'
            ? {
                overallScore,
                approvedBy: context.user.id,
                approvedAt: new Date(),
                reviewerComment: input.reason ?? evaluation.reviewerComment,
              }
            : {}),
          updatedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: evaluation.branchId,
        action:
          input.status === 'APPROVED'
            ? HR_AUDIT_ACTIONS.evaluationApproved
            : HR_AUDIT_ACTIONS.evaluationUpdated,
        entityType: 'hr_evaluation',
        entityId: evaluation.id,
        details: { from, to: input.status, reason: input.reason ?? null, overallScore },
      });
      return updated;
    }),
  );
}
