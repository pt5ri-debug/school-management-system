import { NextResponse } from 'next/server';
import { getDecision, updateDecision } from '@/lib/owner/decisions';
import { ownerDecisionCreateSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      OWNER_PERMISSIONS.decisionView,
      OWNER_PERMISSIONS.decisionAcknowledge,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { decision: await getDecision(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, OWNER_PERMISSIONS.decisionManage);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = ownerDecisionCreateSchema.parse(await readJson(request));
    return NextResponse.json(
      { decision: await updateDecision(auth, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
