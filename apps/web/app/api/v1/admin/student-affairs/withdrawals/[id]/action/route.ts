import { NextResponse } from 'next/server';
import { actOnWithdrawal } from '@/lib/student-affairs/withdrawals';
import { withdrawalActionSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.withdrawal.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = withdrawalActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { withdrawal: await actOnWithdrawal(context, id, input.action, input.comment) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
