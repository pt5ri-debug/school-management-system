import { NextResponse } from 'next/server';
import { listAcademicYears } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { createAcademicYear } from '@/lib/academic/service';
import { createAcademicYearSchema } from '@/lib/academic/schemas';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.year.view');
    return NextResponse.json(
      { years: await listAcademicYears(context) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.year.create');
    assertCsrf(request, context);
    const input = createAcademicYearSchema.parse(await readJson(request));
    return NextResponse.json(
      { year: await createAcademicYear(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
