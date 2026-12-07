import { NextResponse } from 'next/server';
import { getIncident, resolveIncident } from '@/lib/library/incidents';
import { incidentActionSchema } from '@/lib/library/schemas';
import { LIBRARY_PERMISSIONS } from '@/lib/library/constants';
import { requireAnyPermission, requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    const auth = await requireAnyPermission(request, [
      LIBRARY_PERMISSIONS.incidentsView,
      LIBRARY_PERMISSIONS.dashboardView,
    ]);
    const { id } = await context.params;
    return NextResponse.json(
      { incident: await getIncident(auth, id) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, LIBRARY_PERMISSIONS.incidentsManage);
    assertCsrf(request, auth);
    const { id } = await context.params;
    const input = incidentActionSchema.parse(await readJson(request));
    return NextResponse.json(
      { result: await resolveIncident(auth, id, input) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
