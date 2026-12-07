import { NextResponse } from 'next/server';
import { createReAdmission, listReAdmissions } from '@/lib/student-affairs/readmissions';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { createReAdmissionSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.record.view');
    const page = await listReAdmissions(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { reAdmissions: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.readmission.approve');
    assertCsrf(request, context);
    const input = createReAdmissionSchema.parse(await readJson(request));
    return NextResponse.json(
      { reAdmission: await createReAdmission(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
