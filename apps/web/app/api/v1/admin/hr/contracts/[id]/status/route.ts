import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { contractStatusSchema } from '@/lib/hr/schemas';
import { changeContractStatus } from '@/lib/hr/contracts';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.contractManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const body = (await readJson(request)) as Record<string, unknown>;
    const input = contractStatusSchema.parse({
      ...body,
      contractId: uuidSchema.parse(String(body['contractId'] ?? id)),
    });
    return NextResponse.json(
      { item: await changeContractStatus(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
