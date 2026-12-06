import { NextResponse } from 'next/server';
import { admissionSettingsSchema } from '@/lib/admissions/schemas';
import { getAdmissionSettings, updateAdmissionSettings } from '@/lib/admissions/settings';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'admission.settings.manage');
    return NextResponse.json(await getAdmissionSettings(context), {
      headers: { 'Cache-Control': 'no-store' },
    });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.settings.manage');
    assertCsrf(request, context);
    const input = admissionSettingsSchema.parse(await readJson(request));
    return NextResponse.json(
      { settings: await updateAdmissionSettings(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
