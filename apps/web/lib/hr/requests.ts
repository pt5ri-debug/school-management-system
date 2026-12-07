import 'server-only';
import type { z } from 'zod';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { hasPermission } from '../security/authorization';
import type { AuthContext } from '../security/session';
import {
  HR_AUDIT_ACTIONS,
  HR_PERMISSIONS,
  HR_REQUEST_TRANSITIONS,
  type HrRequestStatus,
} from './constants';
import type {
  employeeRequestSchema,
  employeeRequestTransitionSchema,
  letterActionSchema,
  letterIssueSchema,
} from './schemas';
import {
  accessibleBranchIds,
  assertPermission,
  getEmployee,
  getEmployeeForUser,
  hrError,
  nextHrNumber,
  recordHrAudit,
  requireBranch,
} from './shared';

type EmployeeRequestInput = z.infer<typeof employeeRequestSchema>;
type EmployeeRequestTransitionInput = z.infer<typeof employeeRequestTransitionSchema>;
type LetterIssueInput = z.infer<typeof letterIssueSchema>;
type LetterActionInput = z.infer<typeof letterActionSchema>;

export async function listEmployeeRequests(
  context: AuthContext,
  query: { branchId?: string; status?: string; employeeId?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.requestView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.hrEmployeeRequest.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.status ? { status: query.status } : {}),
        ...(query.employeeId ? { employeeId: query.employeeId } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        requestType: true,
        branch: true,
        history: { orderBy: { createdAt: 'desc' } },
        letters: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 300,
    }),
  );
}

export async function createEmployeeRequest(context: AuthContext, input: EmployeeRequestInput) {
  const canManage = hasPermission(context, HR_PERMISSIONS.requestManage);
  const employee = canManage
    ? await getEmployee(context, input.employeeId)
    : await getEmployeeForUser(context);
  if (!canManage && employee.id !== input.employeeId) {
    throw hrError(403, 'forbidden', 'You can only submit a request for your own employee record');
  }
  if (!canManage && !hasPermission(context, HR_PERMISSIONS.selfRequest)) {
    throw hrError(403, 'forbidden', 'You cannot submit employee requests');
  }
  await requireBranch(context, employee.branchId);
  const requestType = await withSqliteRetry(() =>
    prisma.hrRequestType.findFirst({
      where: {
        id: input.requestTypeId,
        organizationId: context.user.organizationId,
        isActive: true,
      },
    }),
  );
  if (!requestType) throw hrError(400, 'invalid_request_type', 'Request type was not found');
  if (requestType.requiresSalaryData) {
    throw hrError(
      409,
      'salary_data_unavailable',
      'Salary data is not available in this module. Payroll integration requires a separate approved task',
    );
  }
  const submit = input.submit ?? true;
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const referenceNumber = await nextHrNumber(tx, {
        organizationId: context.user.organizationId,
        key: 'request',
        prefix: 'REQ',
        padding: 6,
      });
      const created = await tx.hrEmployeeRequest.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          employeeId: employee.id,
          requestTypeId: requestType.id,
          referenceNumber,
          subject: input.subject,
          details: input.details ?? null,
          status: submit ? 'SUBMITTED' : 'DRAFT',
          createdBy: context.user.id,
        },
      });
      await tx.hrEmployeeRequestHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          requestId: created.id,
          fromStatus: null,
          toStatus: created.status,
          reason: 'Request created',
          changedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.employeeRequestCreated,
        entityType: 'hr_employee_request',
        entityId: created.id,
        details: {
          employeeId: employee.id,
          requestType: requestType.code,
          referenceNumber,
          status: created.status,
        },
      });
      return created;
    }),
  );
}

export async function transitionEmployeeRequest(
  context: AuthContext,
  input: EmployeeRequestTransitionInput,
) {
  const request = await withSqliteRetry(() =>
    prisma.hrEmployeeRequest.findFirst({
      where: { id: input.requestId ?? undefined, organizationId: context.user.organizationId },
      include: { employee: true },
    }),
  );
  if (!request) throw hrError(404, 'request_not_found', 'Employee request was not found');
  await requireBranch(context, request.branchId);
  const isOwn = request.employee.userId === context.user.id;
  const canManage = hasPermission(context, HR_PERMISSIONS.requestManage);
  if (['APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION', 'COMPLETED'].includes(input.status)) {
    if (!canManage) throw hrError(403, 'forbidden', 'You cannot review employee requests');
  } else if (!canManage && !(isOwn && hasPermission(context, HR_PERMISSIONS.selfRequest))) {
    throw hrError(403, 'forbidden', 'You cannot change this request');
  }
  const from = request.status as HrRequestStatus;
  const allowed = HR_REQUEST_TRANSITIONS[from] ?? [];
  if (!allowed.includes(input.status)) {
    throw hrError(
      409,
      'invalid_request_transition',
      `Request cannot move from ${from} to ${input.status}`,
    );
  }
  if (['REJECTED', 'RETURNED_FOR_CORRECTION'].includes(input.status) && !input.reason) {
    throw hrError(400, 'reason_required', 'A reason is required for this decision');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.hrEmployeeRequest.update({
        where: { id: request.id },
        data: {
          status: input.status,
          ...(['APPROVED', 'REJECTED', 'RETURNED_FOR_CORRECTION'].includes(input.status)
            ? {
                reviewedBy: context.user.id,
                reviewedAt: new Date(),
                reviewNotes: input.reason ?? null,
              }
            : {}),
          ...(input.status === 'COMPLETED' ? { completedAt: new Date() } : {}),
          updatedBy: context.user.id,
        },
      });
      await tx.hrEmployeeRequestHistory.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: request.branchId,
          requestId: request.id,
          fromStatus: from,
          toStatus: input.status,
          reason: input.reason ?? null,
          changedBy: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: request.branchId,
        action: HR_AUDIT_ACTIONS.employeeRequestTransitioned,
        entityType: 'hr_employee_request',
        entityId: request.id,
        details: { from, to: input.status, reason: input.reason ?? null },
      });
      return updated;
    }),
  );
}

export async function listLetters(
  context: AuthContext,
  query: { branchId?: string; employeeId?: string; status?: string } = {},
) {
  assertPermission(context, HR_PERMISSIONS.requestView);
  const branchIds = query.branchId ? [query.branchId] : await accessibleBranchIds(context);
  if (query.branchId) await requireBranch(context, query.branchId);
  return withSqliteRetry(() =>
    prisma.hrHrLetter.findMany({
      where: {
        organizationId: context.user.organizationId,
        branchId: { in: branchIds },
        ...(query.employeeId ? { employeeId: query.employeeId } : {}),
        ...(query.status ? { status: query.status } : {}),
      },
      include: {
        employee: { select: { id: true, employeeNumber: true, nameEn: true, nameAr: true } },
        branch: true,
        events: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { issuedAt: 'desc' },
      take: 300,
    }),
  );
}

export async function getLetter(context: AuthContext, letterId: string) {
  assertPermission(context, HR_PERMISSIONS.requestView);
  const letter = await withSqliteRetry(() =>
    prisma.hrHrLetter.findFirst({
      where: { id: letterId, organizationId: context.user.organizationId },
      include: { employee: true, branch: true, events: { orderBy: { createdAt: 'desc' } } },
    }),
  );
  if (!letter) throw hrError(404, 'letter_not_found', 'HR letter was not found');
  await requireBranch(context, letter.branchId);
  return letter;
}

export async function issueLetter(context: AuthContext, input: LetterIssueInput) {
  assertPermission(context, HR_PERMISSIONS.letterIssue);
  const employee = await getEmployee(context, input.employeeId);
  if (input.requestId) {
    const request = await withSqliteRetry(() =>
      prisma.hrEmployeeRequest.findFirst({
        where: {
          id: input.requestId ?? undefined,
          organizationId: context.user.organizationId,
          employeeId: employee.id,
        },
        include: { requestType: true },
      }),
    );
    if (!request) throw hrError(400, 'invalid_request', 'Employee request was not found');
    if (request.requestType.requiresSalaryData) {
      throw hrError(
        409,
        'salary_data_unavailable',
        'Salary letters require approved payroll data that is not available in this module',
      );
    }
    if (!['APPROVED', 'COMPLETED'].includes(request.status)) {
      throw hrError(
        409,
        'request_not_approved',
        'The request must be approved before issuing a letter',
      );
    }
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const referenceNumber = await nextHrNumber(tx, {
        organizationId: context.user.organizationId,
        key: 'letter',
        prefix: 'HR-LTR',
        padding: 6,
        scope: employee.branchId,
      });
      const letter = await tx.hrHrLetter.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          requestId: input.requestId ?? null,
          employeeId: employee.id,
          letterTypeCode: input.letterTypeCode,
          referenceNumber,
          language: input.language,
          contentSnapshot: input.content,
          issuedBy: context.user.id,
          status: 'ISSUED',
          createdBy: context.user.id,
        },
      });
      await tx.hrHrLetterEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: employee.branchId,
          letterId: letter.id,
          eventType: 'ISSUED',
          actorId: context.user.id,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: employee.branchId,
        action: HR_AUDIT_ACTIONS.letterIssued,
        entityType: 'hr_letter',
        entityId: letter.id,
        details: { referenceNumber, employeeId: employee.id, language: input.language },
      });
      return letter;
    }),
  );
}

export async function actOnLetter(context: AuthContext, input: LetterActionInput) {
  assertPermission(context, HR_PERMISSIONS.letterIssue);
  const letter = await getLetter(context, input.letterId);
  if (letter.status === 'CANCELLED' || letter.status === 'SUPERSEDED') {
    throw hrError(409, 'letter_closed', 'This letter is already cancelled or superseded');
  }
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      if (input.action === 'REPRINT') {
        const updated = await tx.hrHrLetter.update({
          where: { id: letter.id },
          data: { reprintCount: { increment: 1 } },
        });
        await tx.hrHrLetterEvent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: letter.branchId,
            letterId: letter.id,
            eventType: 'REPRINTED',
            actorId: context.user.id,
            notes: input.reason,
          },
        });
        await recordHrAudit(tx, {
          context,
          branchId: letter.branchId,
          action: HR_AUDIT_ACTIONS.letterReprinted,
          entityType: 'hr_letter',
          entityId: letter.id,
          details: { reprintCount: updated.reprintCount, reason: input.reason },
        });
        return updated;
      }
      if (input.action === 'CANCEL') {
        const updated = await tx.hrHrLetter.update({
          where: { id: letter.id },
          data: { status: 'CANCELLED', cancelledReason: input.reason },
        });
        await tx.hrHrLetterEvent.create({
          data: {
            organizationId: context.user.organizationId,
            branchId: letter.branchId,
            letterId: letter.id,
            eventType: 'CANCELLED',
            actorId: context.user.id,
            notes: input.reason,
          },
        });
        await recordHrAudit(tx, {
          context,
          branchId: letter.branchId,
          action: HR_AUDIT_ACTIONS.letterCancelled,
          entityType: 'hr_letter',
          entityId: letter.id,
          details: { reason: input.reason },
        });
        return updated;
      }
      if (!input.replacementLetterId) {
        throw hrError(400, 'replacement_required', 'A replacement letter is required');
      }
      const replacement = await tx.hrHrLetter.findFirst({
        where: {
          id: input.replacementLetterId,
          organizationId: context.user.organizationId,
          employeeId: letter.employeeId,
        },
      });
      if (!replacement)
        throw hrError(400, 'invalid_replacement', 'Replacement letter was not found');
      if (replacement.id === letter.id) {
        throw hrError(400, 'invalid_replacement', 'A letter cannot supersede itself');
      }
      const updated = await tx.hrHrLetter.update({
        where: { id: letter.id },
        data: {
          status: 'SUPERSEDED',
          supersededById: replacement.id,
          cancelledReason: input.reason,
        },
      });
      await tx.hrHrLetterEvent.create({
        data: {
          organizationId: context.user.organizationId,
          branchId: letter.branchId,
          letterId: letter.id,
          eventType: 'SUPERSEDED',
          actorId: context.user.id,
          notes: input.reason,
        },
      });
      await recordHrAudit(tx, {
        context,
        branchId: letter.branchId,
        action: HR_AUDIT_ACTIONS.letterSuperseded,
        entityType: 'hr_letter',
        entityId: letter.id,
        details: { replacementLetterId: replacement.id, reason: input.reason },
      });
      return updated;
    }),
  );
}

export function renderLetterHtml(letter: {
  referenceNumber: string;
  language: string;
  contentSnapshot: string;
  issuedAt: Date;
  reprintCount: number;
  status: string;
}): string {
  const direction = letter.language === 'ar' ? 'rtl' : 'ltr';
  return `<!doctype html><html lang="${letter.language}" dir="${direction}"><head><meta charset="utf-8"><title>${escapeHtml(letter.referenceNumber)}</title><style>body{font-family:Arial,Tahoma,sans-serif;margin:40px;line-height:1.8}pre{white-space:pre-wrap;font-family:inherit}.meta{color:#555;font-size:12px;margin-bottom:24px}</style></head><body><div class="meta">${escapeHtml(letter.referenceNumber)} · ${letter.issuedAt.toISOString().slice(0, 10)} · ${escapeHtml(letter.status)} · reprints ${letter.reprintCount}</div><pre>${escapeHtml(letter.contentSnapshot)}</pre></body></html>`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
