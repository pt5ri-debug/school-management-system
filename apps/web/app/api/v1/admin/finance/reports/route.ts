import { NextResponse } from 'next/server';
import { getFinanceReport } from '@/lib/finance/reports';
import { reportQuerySchema } from '@/lib/finance/schemas';
import { parseQuery } from '@/lib/finance/http';
import { requireAnyPermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.report.view',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(
      await getFinanceReport(context, parseQuery(reportQuerySchema, request)),
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
