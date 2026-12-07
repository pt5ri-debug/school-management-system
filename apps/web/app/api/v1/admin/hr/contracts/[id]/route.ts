import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { contractUpdateSchema } from '@/lib/hr/schemas';
import { getContractDetail, updateContract } from '@/lib/hr/contracts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, HR_PERMISSIONS.employeeView);
    const { id } = await routeContext.params;
    return NextResponse.json(
      { contract: await getContractDetail(context, uuidSchema.parse(id)) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.contractManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = contractUpdateSchema.parse({
      ...((await readJson(request)) as object),
      id: uuidSchema.parse(id),
    });
    return NextResponse.json(
      { contract: await updateContract(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
