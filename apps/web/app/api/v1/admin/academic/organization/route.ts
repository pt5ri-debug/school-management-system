import { NextResponse } from 'next/server';
import { updateOrganizationSchema } from '@/lib/academic/schemas';
import { getOrganization, updateOrganization } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'organization.view');
    return NextResponse.json(
      { organization: await getOrganization(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'organization.manage');
    assertCsrf(request, context);
    const input = updateOrganizationSchema.parse(await readJson(request));
    return NextResponse.json(
      { organization: await updateOrganization(context, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
