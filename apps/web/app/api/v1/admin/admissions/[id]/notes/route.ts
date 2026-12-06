import { NextResponse } from 'next/server';
import { applicationNoteSchema } from '@/lib/admissions/schemas';
import { addApplicationNote } from '@/lib/admissions/applications';
import { requireAuth } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requireAuth(request);
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = applicationNoteSchema.parse(await readJson(request));
    return NextResponse.json(
      { application: await addApplicationNote(context, id, input.note) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
