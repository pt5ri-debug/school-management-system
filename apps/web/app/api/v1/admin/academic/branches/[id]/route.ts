import { NextResponse } from 'next/server';
import { updateBranch } from '@/lib/academic/service';
import { updateBranchSchema } from '@/lib/academic/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'organization.branch.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateBranchSchema.parse(await readJson(request));
    return NextResponse.json(
      { branch: await updateBranch(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
