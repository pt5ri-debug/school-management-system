import { NextResponse } from 'next/server';
import { getBudget } from '@/lib/owner/budgets';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      OWNER_PERMISSIONS.budgetView,
      OWNER_PERMISSIONS.oversightView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { budget: await getBudget(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
