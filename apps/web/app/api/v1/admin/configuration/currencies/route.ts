import { NextResponse } from 'next/server';
import { getCurrencySettings, updateCurrencySettings } from '@/lib/configuration/currency';
import { updateCurrencySettingsSchema } from '@/lib/configuration/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'organization.view');
    return NextResponse.json(
      { settings: await getCurrencySettings(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'organization.currency.manage');
    assertCsrf(request, context);
    const input = updateCurrencySettingsSchema.parse(await readJson(request));
    return NextResponse.json(
      { settings: await updateCurrencySettings(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
