import { NextResponse } from 'next/server';
import { createBudgetTransfer } from '@/lib/owner/budgets';
import { ownerBudgetTransferSchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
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
    const auth = await requirePermission(request, OWNER_PERMISSIONS.budgetManage);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = ownerBudgetTransferSchema.parse(await readJson(request));
    return NextResponse.json(
      { transfer: await createBudgetTransfer(auth, id, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
