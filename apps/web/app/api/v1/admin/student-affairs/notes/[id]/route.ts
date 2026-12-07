import { NextResponse } from 'next/server';
import { getNote, updateNote } from '@/lib/student-affairs/notes';
import { updateNoteSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.note.view');
    const { id } = await route.params;
    return NextResponse.json(
      { note: await getNote(context, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function PATCH(request: Request, route: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.note.manage');
    assertCsrf(request, context);
    const { id } = await route.params;
    const input = updateNoteSchema.parse(await readJson(request));
    return NextResponse.json(
      { note: await updateNote(context, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
