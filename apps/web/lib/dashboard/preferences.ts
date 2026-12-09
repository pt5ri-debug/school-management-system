import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import { recordAuditEvent } from '../audit';
import type { AuthContext } from '../security/session';
import { SecurityError } from '../security/errors';
import { hasPermission } from '../security/authorization';
import {
  DASHBOARD_WIDGET_KEYS,
  DASHBOARD_WORKSPACES,
  type DashboardWidgetKey,
  workspaceByKey,
} from './constants';
import { dashboardPreferencesSchema } from './schemas';

export interface DashboardPreferences {
  widgets: DashboardWidgetKey[];
  order: DashboardWidgetKey[];
  defaultBranchId: string | null;
  version: number;
}

const EMPTY: DashboardPreferences = {
  widgets: [],
  order: [],
  defaultBranchId: null,
  version: 0,
};

function parseJson(value: string | null | undefined): Record<string, unknown> {
  if (!value) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function normalizeKeys(value: unknown): DashboardWidgetKey[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<string>(DASHBOARD_WIDGET_KEYS);
  return [
    ...new Set(
      value.filter((item): item is DashboardWidgetKey => {
        return typeof item === 'string' && allowed.has(item);
      }),
    ),
  ];
}

export function accessibleWidgets(context: AuthContext): DashboardWidgetKey[] {
  const widgets: DashboardWidgetKey[] = [];
  if (
    context.allBranches &&
    hasPermission(context, 'reporting.dashboard.view') &&
    hasPermission(context, 'reporting.finance.view') &&
    hasPermission(context, 'reporting.hr.view')
  ) {
    widgets.push('owner');
  }
  if (
    hasPermission(context, 'monitoring.dashboard.view') ||
    hasPermission(context, 'security.user.view') ||
    hasPermission(context, 'settings.dashboard.view') ||
    hasPermission(context, 'security.audit.view')
  ) {
    widgets.push('system');
  }
  if (
    hasPermission(context, 'hr.self.view') ||
    hasPermission(context, 'payroll.self.view') ||
    hasPermission(context, 'attendance.register.view')
  ) {
    widgets.push('self-service');
  }
  for (const workspace of DASHBOARD_WORKSPACES) {
    if (workspace.permissions.some((permission) => hasPermission(context, permission))) {
      widgets.push(workspace.key);
    }
  }
  return widgets;
}

export function widgetHref(key: DashboardWidgetKey): string {
  if (key === 'owner') return '/admin/owner';
  if (key === 'system') return '/admin/system';
  if (key === 'self-service') return '/admin/account';
  return workspaceByKey(key)?.href ?? '/admin';
}

export async function getDashboardPreferences(context: AuthContext): Promise<DashboardPreferences> {
  const row = await withSqliteRetry(() =>
    prisma.userPreference.findUnique({
      where: {
        organizationId_userId: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
      },
      select: { dashboardPreferencesJson: true, version: true },
    }),
  );
  if (!row) return { ...EMPTY };
  const parsed = parseJson(row.dashboardPreferencesJson);
  const defaultBranchId =
    typeof parsed.defaultBranchId === 'string' &&
    (context.allBranches || context.branchIds.has(parsed.defaultBranchId))
      ? parsed.defaultBranchId
      : null;
  return {
    widgets: normalizeKeys(parsed.widgets),
    order: normalizeKeys(parsed.order),
    defaultBranchId,
    version: row.version,
  };
}

export async function updateDashboardPreferences(
  context: AuthContext,
  input: unknown,
): Promise<DashboardPreferences> {
  const parsed = dashboardPreferencesSchema.parse(input);
  const allowed = new Set(accessibleWidgets(context));
  const widgets = parsed.widgets.filter((widget) => allowed.has(widget));
  const order = parsed.order.filter((widget) => allowed.has(widget));
  if (parsed.defaultBranchId) {
    const defaultBranchId = parsed.defaultBranchId;
    if (!context.allBranches && !context.branchIds.has(defaultBranchId)) {
      throw new SecurityError(403, 'branch_forbidden', 'You cannot use this branch as a default');
    }
    const branch = await withSqliteRetry(() =>
      prisma.branch.findFirst({
        where: {
          id: defaultBranchId,
          organizationId: context.user.organizationId,
          isActive: true,
        },
        select: { id: true },
      }),
    );
    if (!branch) {
      throw new SecurityError(403, 'branch_forbidden', 'You cannot use this branch as a default');
    }
  }
  const existing = await prisma.userPreference.findUnique({
    where: {
      organizationId_userId: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
      },
    },
    select: { version: true },
  });
  const payload = {
    widgets,
    order,
    defaultBranchId: parsed.defaultBranchId ?? null,
  };
  const row = await withSqliteRetry(() =>
    prisma.userPreference.upsert({
      where: {
        organizationId_userId: {
          organizationId: context.user.organizationId,
          userId: context.user.id,
        },
      },
      create: {
        organizationId: context.user.organizationId,
        userId: context.user.id,
        dashboardPreferencesJson: JSON.stringify(payload),
      },
      update: {
        dashboardPreferencesJson: JSON.stringify(payload),
        version: { increment: 1 },
      },
      select: { dashboardPreferencesJson: true, version: true },
    }),
  );
  await recordAuditEvent(prisma, {
    organizationId: context.user.organizationId,
    branchId: null,
    actorType: 'user',
    actorId: context.user.id,
    action: 'dashboard.preferences.updated',
    entityType: 'UserPreference',
    entityId: context.user.id,
    details: { widgets, order, defaultBranchId: payload.defaultBranchId },
  });
  return {
    widgets,
    order,
    defaultBranchId: payload.defaultBranchId,
    version: row.version,
    previousVersion: existing?.version ?? 0,
  } as DashboardPreferences & { previousVersion: number };
}
