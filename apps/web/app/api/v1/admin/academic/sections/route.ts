import { NextResponse } from 'next/server';
import { listQueryFrom } from '@/lib/academic/http';
import { createSectionSchema } from '@/lib/academic/schemas';
import { createSection, listSections } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.section.view');
    const page = await listSections(context, listQueryFrom(request));
    return NextResponse.json(
      { sections: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.section.create');
    assertCsrf(request, context);
    const input = createSectionSchema.parse(await readJson(request));
    return NextResponse.json(
      { section: await createSection(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
