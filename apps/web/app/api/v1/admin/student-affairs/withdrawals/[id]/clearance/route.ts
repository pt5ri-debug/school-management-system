import { NextResponse } from 'next/server';
import { updateClearanceItem } from '@/lib/student-affairs/withdrawals';
import { updateClearanceItemSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.withdrawal.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateClearanceItemSchema.parse(await readJson(request));
    return NextResponse.json(
      { withdrawal: await updateClearanceItem(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
