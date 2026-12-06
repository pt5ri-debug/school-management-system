import { NextResponse } from 'next/server';
import { listQueryFrom } from '@/lib/academic/http';
import { listClassrooms } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { createClassroom } from '@/lib/academic/service';
import { createClassroomSchema } from '@/lib/academic/schemas';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.classroom.view');
    const page = await listClassrooms(context, listQueryFrom(request));
    return NextResponse.json(
      { classrooms: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.classroom.create');
    assertCsrf(request, context);
    const input = createClassroomSchema.parse(await readJson(request));
    return NextResponse.json(
      { classroom: await createClassroom(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
