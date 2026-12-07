import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { requirePermission } from '@/lib/security/authorization';
import { PAYROLL_PERMISSIONS } from '@/lib/payroll/constants';
import { getMyPayslip, getMyPayslips } from '@/lib/payroll/payslips';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ path: string[] }> };

export async function GET(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, PAYROLL_PERMISSIONS.selfView);
    const { path } = await routeContext.params;
    const segments = path ?? [];
    if (segments[0] === 'payslips' && segments[1]) {
      return NextResponse.json(
        { payslip: await getMyPayslip(context, segments[1]) },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    if (segments[0] === 'payslips') {
      return NextResponse.json(await getMyPayslips(context), {
        headers: { 'Cache-Control': 'no-store' },
      });
    }
    return NextResponse.json(
      { error: 'not_found', message: 'Payroll self-service route was not found' },
      { status: 404 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
