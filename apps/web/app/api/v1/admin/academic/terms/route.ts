import { NextResponse } from 'next/server';
import { listQueryFrom } from '@/lib/academic/http';
import { listAcademicTerms } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { createAcademicTerm } from '@/lib/academic/service';
import { createAcademicTermSchema } from '@/lib/academic/schemas';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.term.view');
    const page = await listAcademicTerms(context, listQueryFrom(request));
    return NextResponse.json(
      { terms: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.term.create');
    assertCsrf(request, context);
    const input = createAcademicTermSchema.parse(await readJson(request));
    return NextResponse.json(
      { term: await createAcademicTerm(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
