import 'server-only';
import { prisma } from '../db';
import { withSqliteRetry } from '../sqlite-retry';
import type { AuthContext } from '../security/session';
import { MONITORING_PERMISSIONS } from './constants';
import {
  getMonitoringConfiguration,
  requireAllBranches,
  requireMonitoringPermission,
  scopeKey,
} from './shared';

export interface PerformanceMetricInput {
  context?: AuthContext | null;
  organizationId?: string | null;
  branchId?: string | null;
  metric: string;
  operation: string;
  durationMs: number;
  success?: boolean;
  slowThresholdMs?: number;
}

const MAX_METRIC_LENGTH = 120;

function normalize(value: string): string {
  return value.trim().slice(0, MAX_METRIC_LENGTH);
}

export async function recordPerformanceMetric(input: PerformanceMetricInput): Promise<void> {
  try {
    const duration = Math.max(0, Math.round(input.durationMs));
    const now = new Date();
    const windowStart = new Date(Math.floor(now.getTime() / 60_000) * 60_000);
    const windowEnd = new Date(windowStart.getTime() + 60_000);
    const organizationId = input.organizationId ?? input.context?.user.organizationId ?? null;
    const branchId = input.branchId ?? null;
    const key = scopeKey(organizationId, branchId);
    const metric = normalize(input.metric);
    const operation = normalize(input.operation);
    const slow = input.slowThresholdMs ? duration >= input.slowThresholdMs : false;
    await withSqliteRetry(() =>
      prisma.$transaction(async (tx) => {
        const existing = await tx.performanceMetric.findUnique({
          where: {
            scopeKey_metric_operation_windowStart: {
              scopeKey: key,
              metric,
              operation,
              windowStart,
            },
          },
        });
        if (existing) {
          await tx.performanceMetric.update({
            where: { id: existing.id },
            data: {
              count: { increment: 1 },
              errorCount: input.success === false ? { increment: 1 } : undefined,
              slowCount: slow ? { increment: 1 } : undefined,
              totalMs: { increment: duration },
              maxMs: Math.max(existing.maxMs, duration),
            },
          });
        } else {
          await tx.performanceMetric.create({
            data: {
              scopeKey: key,
              organizationId,
              branchId,
              metric,
              operation,
              windowStart,
              windowEnd,
              count: 1,
              errorCount: input.success === false ? 1 : 0,
              slowCount: slow ? 1 : 0,
              totalMs: duration,
              maxMs: duration,
            },
          });
        }
      }),
    );
  } catch {
    // Monitoring must never break a business request.
  }
}

export async function measureOperation<T>(
  input: Omit<PerformanceMetricInput, 'durationMs' | 'success'>,
  operation: () => Promise<T>,
): Promise<T> {
  const started = performance.now();
  try {
    const result = await operation();
    await recordPerformanceMetric({
      ...input,
      durationMs: performance.now() - started,
      success: true,
    });
    return result;
  } catch (error) {
    await recordPerformanceMetric({
      ...input,
      durationMs: performance.now() - started,
      success: false,
    });
    throw error;
  }
}

export interface PerformanceAggregate {
  metric: string;
  operation: string;
  count: number;
  errorCount: number;
  slowCount: number;
  totalMs: number;
  maxMs: number;
  averageMs: number;
  errorRate: number;
}

export async function getPerformanceMetrics(
  context: AuthContext,
  input: { hours?: number; metric?: string; operation?: string } = {},
): Promise<{
  windowHours: number;
  aggregates: PerformanceAggregate[];
  slowRequestThresholdMs: number;
}> {
  requireMonitoringPermission(context, MONITORING_PERMISSIONS.performanceView);
  requireAllBranches(context);
  const hours = Math.min(Math.max(input.hours ?? 24, 1), 720);
  const since = new Date(Date.now() - hours * 3_600_000);
  const config = await getMonitoringConfiguration(context);
  const groups = await withSqliteRetry(() =>
    prisma.performanceMetric.groupBy({
      by: ['metric', 'operation'],
      where: {
        organizationId: context.user.organizationId,
        windowStart: { gte: since },
        ...(input.metric ? { metric: input.metric } : {}),
        ...(input.operation ? { operation: input.operation } : {}),
      },
      _sum: { count: true, errorCount: true, slowCount: true, totalMs: true },
      _max: { maxMs: true },
      orderBy: { _sum: { totalMs: 'desc' } },
      take: 100,
    }),
  );
  return {
    windowHours: hours,
    slowRequestThresholdMs: config.slowRequestMs,
    aggregates: groups.map((group) => {
      const count = group._sum.count ?? 0;
      const totalMs = group._sum.totalMs ?? 0;
      return {
        metric: group.metric,
        operation: group.operation,
        count,
        errorCount: group._sum.errorCount ?? 0,
        slowCount: group._sum.slowCount ?? 0,
        totalMs,
        maxMs: group._max.maxMs ?? 0,
        averageMs: count > 0 ? Number((totalMs / count).toFixed(2)) : 0,
        errorRate:
          count > 0 ? Number((((group._sum.errorCount ?? 0) / count) * 100).toFixed(2)) : 0,
      };
    }),
  };
}
