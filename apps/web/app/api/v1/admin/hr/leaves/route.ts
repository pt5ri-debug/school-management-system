import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { leaveRequestSchema } from '@/lib/hr/schemas';
import { createLeaveRequest, listLeaveRequests } from '@/lib/hr/leaves';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.leaveView);
    const url = new URL(request.url);
    return NextResponse.json(
      await listLeaveRequests(context, {
        branchId: url.searchParams.get('branchId') ?? undefined,
        employeeId: url.searchParams.get('employeeId') ?? undefined,
        status: url.searchParams.get('status') ?? undefined,
        from: url.searchParams.get('from') ?? undefined,
        to: url.searchParams.get('to') ?? undefined,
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
    const context = await requireAnyPermission(request, [
      HR_PERMISSIONS.leaveManage,
      HR_PERMISSIONS.selfRequest,
    ]);
    assertCsrf(request, context);
    const input = leaveRequestSchema.parse(await readJson(request));
    return NextResponse.json(
      { leaveRequest: await createLeaveRequest(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
