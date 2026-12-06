import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requireAuth } from '@/lib/security/authorization';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAuth(request);
    return NextResponse.json(
      {
        user: context.user,
        roles: [...context.roleCodes],
        permissions: [...context.permissions],
        branchIds: [...context.branchIds],
        allBranches: context.allBranches,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
