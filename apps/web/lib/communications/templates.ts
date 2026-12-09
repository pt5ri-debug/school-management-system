import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { COMMUNICATIONS_PERMISSIONS, TEMPLATE_VARIABLES } from './constants';
import {
  assertPermission,
  communicationError,
  normalizeOptionalText,
  recordCommunicationAudit,
} from './shared';

export interface TemplateInput {
  code: string;
  nameEn: string;
  nameAr: string;
  category: string;
  subjectEn: string;
  subjectAr: string;
  bodyEn: string;
  bodyAr: string;
  variables?: string[];
  isActive?: boolean;
}

const placeholderPattern = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;

function placeholders(value: string): string[] {
  return [...value.matchAll(placeholderPattern)].map((match) => match[1] ?? '');
}

function assertTemplateVariables(input: {
  subjectEn: string;
  subjectAr: string;
  bodyEn: string;
  bodyAr: string;
  variables: string[];
}) {
  const declared = new Set(input.variables);
  const used = new Set(
    [input.subjectEn, input.subjectAr, input.bodyEn, input.bodyAr].flatMap(placeholders),
  );
  for (const variable of used) {
    if (!TEMPLATE_VARIABLES.includes(variable as (typeof TEMPLATE_VARIABLES)[number])) {
      throw communicationError(
        400,
        'invalid_template_variable',
        `Unknown template variable: ${variable}`,
      );
    }
    if (!declared.has(variable)) {
      throw communicationError(
        400,
        'undeclared_template_variable',
        `Template variable is used but not declared: ${variable}`,
      );
    }
  }
}

export async function listTemplates(context: AuthContext, includeInactive = false) {
  if (
    !context.permissions.has(COMMUNICATIONS_PERMISSIONS.templateManage) &&
    !context.permissions.has(COMMUNICATIONS_PERMISSIONS.announcementCreate)
  ) {
    throw communicationError(403, 'forbidden', 'You cannot view communication templates');
  }
  return withSqliteRetry(() =>
    prisma.communicationTemplate.findMany({
      where: {
        organizationId: context.user.organizationId,
        ...(includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ category: 'asc' }, { code: 'asc' }],
    }),
  );
}

export async function createTemplate(context: AuthContext, input: TemplateInput) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.templateManage);
  const variables = [...new Set(input.variables ?? [])];
  assertTemplateVariables({ ...input, variables });
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const template = await tx.communicationTemplate.create({
        data: {
          organizationId: context.user.organizationId,
          code: input.code.trim().toUpperCase(),
          nameEn: input.nameEn.trim(),
          nameAr: input.nameAr.trim(),
          category: input.category,
          subjectEn: input.subjectEn.trim(),
          subjectAr: input.subjectAr.trim(),
          bodyEn: input.bodyEn.trim(),
          bodyAr: input.bodyAr.trim(),
          variables: variables.length > 0 ? JSON.stringify(variables) : null,
          isActive: input.isActive ?? true,
          createdBy: context.user.id,
        },
      });
      await recordCommunicationAudit(tx, {
        context,
        branchId: null,
        action: 'communications.template.created',
        entityType: 'CommunicationTemplate',
        entityId: template.id,
        details: { code: template.code, variables },
      });
      return template;
    }),
  );
}

export async function updateTemplate(
  context: AuthContext,
  templateId: string,
  input: Partial<TemplateInput>,
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.templateManage);
  const existing = await withSqliteRetry(() =>
    prisma.communicationTemplate.findFirst({
      where: { id: templateId, organizationId: context.user.organizationId },
    }),
  );
  if (!existing) {
    throw communicationError(404, 'template_not_found', 'Template was not found');
  }
  const merged = {
    subjectEn: input.subjectEn ?? existing.subjectEn,
    subjectAr: input.subjectAr ?? existing.subjectAr,
    bodyEn: input.bodyEn ?? existing.bodyEn,
    bodyAr: input.bodyAr ?? existing.bodyAr,
    variables: input.variables ?? parseVariables(existing.variables),
  };
  assertTemplateVariables(merged);
  return withSqliteRetry(() =>
    prisma.$transaction(async (tx) => {
      const updated = await tx.communicationTemplate.update({
        where: { id: existing.id },
        data: {
          code: input.code?.trim().toUpperCase(),
          nameEn: input.nameEn?.trim(),
          nameAr: input.nameAr?.trim(),
          category: input.category,
          subjectEn: input.subjectEn?.trim(),
          subjectAr: input.subjectAr?.trim(),
          bodyEn: input.bodyEn?.trim(),
          bodyAr: input.bodyAr?.trim(),
          variables:
            input.variables === undefined
              ? undefined
              : input.variables.length > 0
                ? JSON.stringify([...new Set(input.variables)])
                : null,
          isActive: input.isActive,
          updatedBy: context.user.id,
        },
      });
      await recordCommunicationAudit(tx, {
        context,
        branchId: null,
        action: 'communications.template.updated',
        entityType: 'CommunicationTemplate',
        entityId: updated.id,
        details: { code: updated.code },
      });
      return updated;
    }),
  );
}

function parseVariables(value: string | null): string[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

export async function renderTemplate(
  context: AuthContext,
  input: { templateId: string; values: Record<string, string> },
) {
  if (
    !context.permissions.has(COMMUNICATIONS_PERMISSIONS.templateManage) &&
    !context.permissions.has(COMMUNICATIONS_PERMISSIONS.announcementCreate)
  ) {
    throw communicationError(403, 'forbidden', 'You cannot render communication templates');
  }
  const template = await withSqliteRetry(() =>
    prisma.communicationTemplate.findFirst({
      where: {
        id: input.templateId,
        organizationId: context.user.organizationId,
        isActive: true,
      },
    }),
  );
  if (!template) {
    throw communicationError(404, 'template_not_found', 'Template was not found');
  }
  const declared = parseVariables(template.variables);
  for (const variable of declared) {
    if (!input.values[variable]) {
      throw communicationError(
        400,
        'template_value_required',
        `A value is required for ${variable}`,
      );
    }
  }
  const render = (value: string) =>
    value.replace(placeholderPattern, (_match, variable: string) => input.values[variable] ?? '');
  return {
    templateId: template.id,
    code: template.code,
    subjectEn: render(template.subjectEn),
    subjectAr: render(template.subjectAr),
    bodyEn: render(template.bodyEn),
    bodyAr: render(template.bodyAr),
    usedVariables: declared,
  };
}

export async function linkTemplateAttachment(
  context: AuthContext,
  templateId: string,
  attachmentId: string,
) {
  assertPermission(context, COMMUNICATIONS_PERMISSIONS.templateManage);
  const existing = await withSqliteRetry(() =>
    prisma.communicationTemplate.findFirst({
      where: { id: templateId, organizationId: context.user.organizationId },
      select: { id: true, nameEn: true },
    }),
  );
  if (!existing) {
    throw communicationError(404, 'template_not_found', 'Template was not found');
  }
  const attachment = await withSqliteRetry(() =>
    prisma.attachment.findFirst({
      where: {
        id: attachmentId,
        organizationId: context.user.organizationId,
      },
      select: { id: true },
    }),
  );
  if (!attachment) {
    throw communicationError(404, 'attachment_not_found', 'Attachment was not found');
  }
  return {
    templateId,
    attachmentId,
    note: normalizeOptionalText('Template attachments are linked when issued'),
  };
}
