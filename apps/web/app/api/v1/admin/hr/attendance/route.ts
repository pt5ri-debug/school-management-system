import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { attendanceSchema } from '@/lib/hr/schemas';
import { listAttendance, recordAttendance } from '@/lib/hr/attendance';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.attendanceView);
    const url = new URL(request.url);
    return NextResponse.json(
      await listAttendance(context, {
        branchId: url.searchParams.get('branchId') ?? undefined,
        employeeId: url.searchParams.get('employeeId') ?? undefined,
        from: url.searchParams.get('from') ?? undefined,
        to: url.searchParams.get('to') ?? undefined,
        status: url.searchParams.get('status') ?? undefined,
        page: url.searchParams.get('page') ? Number(url.searchParams.get('page')) : undefined,
        pageSize: url.searchParams.get('pageSize')
          ? Number(url.searchParams.get('pageSize'))
          : undefined,
      }),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.attendanceManage);
    assertCsrf(request, context);
    const input = attendanceSchema.parse(await readJson(request));
    return NextResponse.json(
      { attendance: await recordAttendance(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
