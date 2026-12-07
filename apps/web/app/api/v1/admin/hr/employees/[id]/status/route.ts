import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { employeeStatusChangeSchema } from '@/lib/hr/schemas';
import { changeEmployeeStatus } from '@/lib/hr/employees';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.employeeUpdate);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = employeeStatusChangeSchema.parse({
      ...((await readJson(request)) as object),
      employeeId: uuidSchema.parse(id),
    });
    return NextResponse.json(
      { item: await changeEmployeeStatus(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
