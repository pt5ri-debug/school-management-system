import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { leaveTransitionSchema } from '@/lib/hr/schemas';
import { transitionLeaveRequest } from '@/lib/hr/leaves';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      HR_PERMISSIONS.leaveManage,
      HR_PERMISSIONS.leaveApprove,
      HR_PERMISSIONS.selfRequest,
    ]);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = leaveTransitionSchema.parse({
      ...body,
      leaveRequestId: uuidSchema.parse(String(body['leaveRequestId'] ?? id)),
    });
    return NextResponse.json(
      { leaveRequest: await transitionLeaveRequest(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
