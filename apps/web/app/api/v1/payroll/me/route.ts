import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import { getMyPayroll } from '@/lib/payroll/portal';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, PAYROLL_PERMISSIONS.selfView);
    return NextResponse.json(await getMyPayroll(context), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}
