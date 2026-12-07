import { NextResponse } from 'next/server';
import { listIncidents, reportIncident } from '@/lib/transportation/incidents';
import { incidentSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.incidentsView);
    const url = new URL(request.url);
    return NextResponse.json(
      {
        incidents: await listIncidents(context, {
          branchId: url.searchParams.get('branchId') ?? undefined,
          status: url.searchParams.get('status') ?? undefined,
          tripId: url.searchParams.get('tripId') ?? undefined,
          studentId: url.searchParams.get('studentId') ?? undefined,
          from: url.searchParams.get('from') ?? undefined,
          to: url.searchParams.get('to') ?? undefined,
        }),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.incidentsManage);
    assertCsrf(request, context);
    const input = incidentSchema.parse(await readJson(request));
    return NextResponse.json(
      { incident: await reportIncident(context, input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
