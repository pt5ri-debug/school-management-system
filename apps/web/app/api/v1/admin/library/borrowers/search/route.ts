import { NextResponse } from 'next/server';
import { searchBorrowerCandidates } from '@/lib/library/borrowers';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, LIBRARY_PERMISSIONS.borrowersManage);
    const url = new URL(request.url);
    const q = url.searchParams.get('q') ?? '';
    const branchId = url.searchParams.get('branchId') ?? '';
    return NextResponse.json(
      { candidates: await searchBorrowerCandidates(context, q, branchId) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
