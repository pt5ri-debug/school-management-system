import { NextResponse } from 'next/server';
import { transitionExcuse } from '@/lib/attendance/excuses';
import { excuseActionSchema } from '@/lib/attendance/schemas';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      'attendance.excuse.submit',
      'attendance.excuse.review',
      'attendance.excuse.approve',
      'attendance.excuse.reject',
    ]);
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = excuseActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { excuse: await transitionExcuse(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
