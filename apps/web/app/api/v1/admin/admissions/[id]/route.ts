import { NextResponse } from 'next/server';
import { updateApplicationSchema } from '@/lib/admissions/schemas';
import { getApplication, updateApplication } from '@/lib/admissions/applications';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'admission.application.view');
    const { id } = await route.params;
    return NextResponse.json(
      { application: await getApplication(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.application.update');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateApplicationSchema.parse(await readJson(request));
    return NextResponse.json(
      { application: await updateApplication(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
