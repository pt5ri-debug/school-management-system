import { NextResponse } from 'next/server';
import { getExcuse } from '@/lib/attendance/excuses';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'attendance.excuse.submit',
      'attendance.excuse.review',
      'attendance.excuse.approve',
      'attendance.excuse.reject',
    ]);
    const { id } = await route.params;
    return NextResponse.json(
      { excuse: await getExcuse(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
