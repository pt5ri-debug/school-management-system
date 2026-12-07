import { NextResponse } from 'next/server';
import { getFinanceSettings, updateFinanceSettings } from '@/lib/finance/settings';
import { financeSettingsUpdateSchema } from '@/lib/finance/schemas';
import { queryObject } from '@/lib/finance/http';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requireAnyPermission(request, [
      'finance.settings.manage',
      'finance.dashboard.view',
    ]);
    return NextResponse.json(await getFinanceSettings(context, queryObject(request).branchId), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.settings.manage');
    assertCsrf(request, context);
    const input = financeSettingsUpdateSchema.parse(await readJson(request));
    return NextResponse.json(await updateFinanceSettings(context, input), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}
