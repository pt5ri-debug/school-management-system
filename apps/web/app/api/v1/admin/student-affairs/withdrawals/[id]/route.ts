import { NextResponse } from 'next/server';
import { getWithdrawal } from '@/lib/student-affairs/withdrawals';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.record.view');
    const { id } = await route.params;
    return NextResponse.json(
      { withdrawal: await getWithdrawal(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
