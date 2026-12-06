import { NextResponse } from 'next/server';
import { getAcademicSettings, updateAcademicSettings } from '@/lib/academic/service';
import { updateAcademicSettingsSchema } from '@/lib/academic/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.calendar.view');
    const branchId = new URL(request.url).searchParams.get('branchId');
    if (!branchId) {
      return NextResponse.json(
        { error: 'validation_error', message: 'branchId is required' },
        { status: 400 },
      );
    }
    return NextResponse.json(
      { settings: await getAcademicSettings(context, branchId) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.settings.manage');
    assertCsrf(request, context);
    const input = updateAcademicSettingsSchema.parse(await readJson(request));
    return NextResponse.json(
      { settings: await updateAcademicSettings(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
