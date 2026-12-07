import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { listMyAttendance } from '@/lib/hr/attendance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.selfView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        attendance: await listMyAttendance(
          context,
          url.searchParams.get('from') ?? undefined,
          url.searchParams.get('to') ?? undefined,
        ),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
