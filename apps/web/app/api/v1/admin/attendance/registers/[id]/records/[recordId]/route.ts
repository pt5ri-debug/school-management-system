import { NextResponse } from 'next/server';
import { updateAttendanceRecord } from '@/lib/attendance/registers';
import { updateRecordSchema } from '@/lib/attendance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string; recordId: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'attendance.record.update');
    assertCsrf(request, context);
    const { id, recordId } = await route.params;
    const input = updateRecordSchema.parse(await readJson(request));
    return NextResponse.json(
      { register: await updateAttendanceRecord(context, id, recordId, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
