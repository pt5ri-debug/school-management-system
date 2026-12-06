import { NextResponse } from 'next/server';
import type { ReadinessResponse } from '@sms/shared';
import { pingDatabase } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse<ReadinessResponse>> {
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
