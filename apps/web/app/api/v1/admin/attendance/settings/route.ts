import { NextResponse } from 'next/server';
import { getAttendanceSettings, updateAttendanceSettings } from '@/lib/attendance/settings';
import { attendanceSettingsSchema } from '@/lib/attendance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'attendance.register.view');
    const branchId = new URL(request.url).searchParams.get('branchId') ?? '';
    return NextResponse.json(
      { settings: await getAttendanceSettings(context, branchId) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'attendance.settings.manage');
    assertCsrf(request, context);
    const input = attendanceSettingsSchema.parse(await readJson(request));
    return NextResponse.json(
      { settings: await updateAttendanceSettings(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
