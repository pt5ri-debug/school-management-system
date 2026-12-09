import { NextResponse } from 'next/server';
import type { ReadinessResponse } from '@sms/shared';
import { pingDatabase } from '@/lib/db';
import { requirePermission } from '@/lib/security/authorization';
import { isSecurityError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse<ReadinessResponse>> {
  try {
    await requirePermission(request, 'monitoring.health.view');
  } catch (error) {
    const status = isSecurityError(error) ? error.status : 403;
    return NextResponse.json(
      {
        status: 'error',
        checks: [
          {
            name: 'authorization',
            status: 'down',
            message: 'Readiness details require authorization',
          },
        ],
        timestamp: new Date().toISOString(),
      },
      { status: status === 401 ? 401 : 403 },
    );
  }
  try {
    await pingDatabase();
    return NextResponse.json({
      status: 'ok',
      checks: [{ name: 'database', status: 'up' }],
      timestamp: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: 'error',
        checks: [
          {
            name: 'database',
            status: 'down',
            message: 'Local database is unavailable',
          },
        ],
        timestamp: new Date().toISOString(),
      },
      { status: 503 },
    );
  }
}
