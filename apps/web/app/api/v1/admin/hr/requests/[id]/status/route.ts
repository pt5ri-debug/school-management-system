import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requireAnyPermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { employeeRequestTransitionSchema } from '@/lib/hr/schemas';
import { transitionEmployeeRequest } from '@/lib/hr/requests';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAnyPermission(request, [
      HR_PERMISSIONS.requestManage,
      HR_PERMISSIONS.selfRequest,
    ]);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = employeeRequestTransitionSchema.parse({
      ...body,
      requestId: uuidSchema.parse(String(body['requestId'] ?? id)),
    });
    return NextResponse.json(
      { employeeRequest: await transitionEmployeeRequest(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
