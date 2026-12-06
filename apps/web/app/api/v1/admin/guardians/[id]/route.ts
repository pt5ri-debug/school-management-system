import { NextResponse } from 'next/server';
import { updateGuardianSchema } from '@/lib/admissions/schemas';
import { getGuardian, updateGuardian } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'guardian.view');
    const { id } = await route.params;
    return NextResponse.json(
      { guardian: await getGuardian(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'guardian.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateGuardianSchema.parse(await readJson(request));
    return NextResponse.json(
      { guardian: await updateGuardian(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
