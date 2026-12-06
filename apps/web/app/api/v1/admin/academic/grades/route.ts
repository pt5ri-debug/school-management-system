import { NextResponse } from 'next/server';
import { listQueryFrom } from '@/lib/academic/http';
import { listGrades } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { createGrade } from '@/lib/academic/service';
import { createGradeSchema } from '@/lib/academic/schemas';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.grade.view');
    const page = await listGrades(context, listQueryFrom(request));
    return NextResponse.json(
      { grades: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.grade.create');
    assertCsrf(request, context);
    const input = createGradeSchema.parse(await readJson(request));
    return NextResponse.json(
      { grade: await createGrade(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
