import { NextResponse } from 'next/server';
import { createDecision, listDecisions } from '@/lib/owner/decisions';
import { ownerDecisionCreateSchema, ownerDecisionListQuerySchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      OWNER_PERMISSIONS.decisionView,
      OWNER_PERMISSIONS.decisionAcknowledge,
    ]);
    return NextResponse.json(
      await listDecisions(context, parseQuery(ownerDecisionListQuerySchema, request)),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, OWNER_PERMISSIONS.decisionManage);
    assertCsrf(request, context);
    const input = ownerDecisionCreateSchema.parse(await readJson(request));
    return NextResponse.json(
      { decision: await createDecision(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
