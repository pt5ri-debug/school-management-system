import { NextResponse } from 'next/server';
import { listQueryFrom } from '@/lib/academic/http';
import { listCalendarEvents } from '@/lib/academic/service';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { createCalendarEvent } from '@/lib/academic/service';
import { createCalendarEventSchema } from '@/lib/academic/schemas';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, 'academic.calendar.view');
    const page = await listCalendarEvents(context, listQueryFrom(request));
    return NextResponse.json(
      { events: page.items, pagination: page },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'academic.calendar.create');
    assertCsrf(request, context);
    const input = createCalendarEventSchema.parse(await readJson(request));
    return NextResponse.json(
      { event: await createCalendarEvent(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
