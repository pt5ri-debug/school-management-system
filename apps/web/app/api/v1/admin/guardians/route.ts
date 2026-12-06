import { NextResponse } from 'next/server';
import { admissionListQueryFrom } from '@/lib/admissions/http';
import { createGuardianSchema } from '@/lib/admissions/schemas';
import { createGuardian, listGuardians } from '@/lib/admissions/people';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'guardian.view');
    const page = await listGuardians(context, admissionListQueryFrom(request));
    return NextResponse.json(
      { guardians: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'guardian.manage');
    assertCsrf(request, context);
    const input = createGuardianSchema.parse(await readJson(request));
    return NextResponse.json(
      { guardian: await createGuardian(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
