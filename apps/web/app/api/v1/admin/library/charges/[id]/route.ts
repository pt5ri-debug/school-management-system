import { NextResponse } from 'next/server';
import { actOnCharge } from '@/lib/library/incidents';
import { chargeActionSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, LIBRARY_PERMISSIONS.chargesApprove);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = chargeActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { charge: await actOnCharge(auth, id, input.action, input.reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
