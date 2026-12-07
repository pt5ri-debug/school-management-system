import { NextResponse } from 'next/server';
import { upsertAcademicYearFinanceConfig } from '@/lib/finance/settings';
import { academicYearFinanceConfigSchema } from '@/lib/finance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.settings.manage');
    assertCsrf(request, context);
    const input = academicYearFinanceConfigSchema.parse(await readJson(request));
    return NextResponse.json(await upsertAcademicYearFinanceConfig(context, input), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}
