import { NextResponse } from 'next/server';
import { assignBranches } from '@/lib/security/admin';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { assignBranchesSchema } from '@/lib/security/schemas';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'security.user.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = assignBranchesSchema.parse(await readJson(request));
    const user = await assignBranches(
      context,
      id,
      input.branchCodes,
      input.allBranches,
      input.defaultBranchCode,
    );
    return NextResponse.json({ user }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}
