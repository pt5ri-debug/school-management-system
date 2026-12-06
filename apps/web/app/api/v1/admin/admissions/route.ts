import { NextResponse } from 'next/server';
import { createApplicationSchema } from '@/lib/admissions/schemas';
import { admissionListQueryFrom } from '@/lib/admissions/http';
import { createApplication, listApplications } from '@/lib/admissions/applications';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'admission.application.view');
    const page = await listApplications(context, admissionListQueryFrom(request));
    return NextResponse.json(
      { applications: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'admission.application.create');
    assertCsrf(request, context);
    const input = createApplicationSchema.parse(await readJson(request));
    const application = await createApplication(context, input);
    return NextResponse.json(
      { application },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
