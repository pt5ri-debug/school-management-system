import { NextResponse } from 'next/server';
import { createBranchSchema } from '@/lib/academic/schemas';
import { createBranch, listBranches } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'branch.view');
    return NextResponse.json(
      { branches: await listBranches(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'organization.branch.manage');
    assertCsrf(request, context);
    const input = createBranchSchema.parse(await readJson(request));
    return NextResponse.json(
      { branch: await createBranch(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
