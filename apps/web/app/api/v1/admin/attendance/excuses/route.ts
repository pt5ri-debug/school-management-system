import { NextResponse } from 'next/server';
import { createExcuse, listExcuses } from '@/lib/attendance/excuses';
import { excuseListQueryFrom } from '@/lib/attendance/http';
import { createExcuseSchema } from '@/lib/attendance/schemas';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'attendance.excuse.submit',
      'attendance.excuse.review',
      'attendance.excuse.approve',
      'attendance.excuse.reject',
    ]);
    const page = await listExcuses(context, excuseListQueryFrom(request));
    return NextResponse.json(
      { excuses: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'attendance.excuse.submit');
    assertCsrf(request, context);
    const input = createExcuseSchema.parse(await readJson(request));
    return NextResponse.json(
      { excuse: await createExcuse(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
