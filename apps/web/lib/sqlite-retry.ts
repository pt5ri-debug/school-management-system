const BUSY_ERROR_PATTERN = /SQLITE_(BUSY|LOCKED)|database is locked|database table is locked/i;

export function isSqliteBusyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as { code?: unknown; message?: unknown };
  return BUSY_ERROR_PATTERN.test(
    `${String(candidate.code ?? '')} ${String(candidate.message ?? '')}`,
  );
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

export async function withSqliteRetry<T>(
  operation: () => Promise<T>,
  options: { retries?: number; baseDelayMs?: number } = {},
): Promise<T> {
  const retries = options.retries ?? 8;
  const baseDelayMs = options.baseDelayMs ?? 25;
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (!isSqliteBusyError(error) || attempt >= retries) {
        throw error;
      }
      await sleep(Math.min(baseDelayMs * 2 ** attempt, 500) + Math.floor(Math.random() * 25));
    }
  }
}
