import { NextResponse } from 'next/server';
import { createNote, listNotes } from '@/lib/student-affairs/notes';
import { affairsListQueryFrom } from '@/lib/student-affairs/http';
import { createNoteSchema } from '@/lib/student-affairs/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'student-affairs.note.view');
    const page = await listNotes(context, affairsListQueryFrom(request));
    return NextResponse.json(
      { notes: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'student-affairs.note.manage');
    assertCsrf(request, context);
    const input = createNoteSchema.parse(await readJson(request));
    return NextResponse.json(
      { note: await createNote(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
