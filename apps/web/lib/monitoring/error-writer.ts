import 'server-only';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { prisma } from '../db';
import { resolveLogDir } from '../paths';
import { withSqliteRetry } from '../sqlite-retry';
import type { ErrorSeverity } from './constants';
import { redactSecrets, safeErrorMessage, sanitizeText } from './sanitize';

const MAX_LOG_BYTES = 5 * 1024 * 1024;

export interface ErrorLogInput {
  organizationId?: string | null;
  branchId?: string | null;
  actorId?: string | null;
  severity: ErrorSeverity;
  component: string;
  category: string;
  message: string;
  errorCode?: string | null;
  correlationId?: string | null;
  requestPath?: string | null;
  requestMethod?: string | null;
  statusCode?: number | null;
  details?: Record<string, unknown> | null;
}

function safeDetails(details: Record<string, unknown> | null | undefined): string | null {
  if (!details) return null;
  const safe: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(details).slice(0, 20)) {
    if (typeof value === 'string') safe[key] = redactSecrets(sanitizeText(value, 500));
    else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      safe[key] = value;
    }
  }
  return JSON.stringify(safe);
}

async function appendLogFile(input: ErrorLogInput): Promise<void> {
  try {
    const directory = resolveLogDir();
    await fsp.mkdir(directory, { recursive: true });
    const file = path.join(directory, 'application-errors.jsonl');
    try {
      const stats = await fsp.stat(file);
      if (stats.size > MAX_LOG_BYTES) {
        await fsp.rename(file, path.join(directory, 'application-errors.1.jsonl'));
      }
    } catch {
      // The file does not exist yet.
    }
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      severity: input.severity,
      component: sanitizeText(input.component, 80),
      category: sanitizeText(input.category, 80),
      message: redactSecrets(sanitizeText(input.message, 2000)),
      errorCode: input.errorCode ? sanitizeText(input.errorCode, 80) : null,
      correlationId: input.correlationId ? sanitizeText(input.correlationId, 80) : null,
      statusCode: input.statusCode ?? null,
    });
    await fsp.appendFile(file, `${line}\n`, { mode: 0o600 });
    await fsp.chmod(file, 0o600).catch(() => undefined);
  } catch {
    // File logging failure must not break the request.
  }
}

export async function logApplicationError(input: ErrorLogInput): Promise<void> {
  try {
    await withSqliteRetry(() =>
      prisma.applicationErrorLog.create({
        data: {
          organizationId: input.organizationId ?? null,
          branchId: input.branchId ?? null,
          actorId: input.actorId ?? null,
          severity: input.severity,
          component: sanitizeText(input.component, 80),
          category: sanitizeText(input.category, 80),
          message: redactSecrets(sanitizeText(input.message, 2000)),
          errorCode: input.errorCode ? sanitizeText(input.errorCode, 80) : null,
          correlationId: input.correlationId ? sanitizeText(input.correlationId, 80) : null,
          requestPath: input.requestPath ? sanitizeText(input.requestPath, 300) : null,
          requestMethod: input.requestMethod ? sanitizeText(input.requestMethod, 12) : null,
          statusCode: input.statusCode ?? null,
          detailsJson: safeDetails(input.details),
        },
      }),
    );
  } catch {
    // Database logging failure must not break the request.
  }
  await appendLogFile(input);
}

export async function logUnknownError(
  error: unknown,
  input: Omit<ErrorLogInput, 'message' | 'severity'> & { severity?: ErrorSeverity },
): Promise<void> {
  await logApplicationError({
    ...input,
    severity: input.severity ?? 'ERROR',
    message: safeErrorMessage(error),
  });
}
