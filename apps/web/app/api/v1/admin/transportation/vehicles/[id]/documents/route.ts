import { NextResponse } from 'next/server';
import { addVehicleDocument } from '@/lib/transportation/fleet';
import { vehicleDocumentSchema } from '@/lib/transportation/schemas';
import { TRANSPORTATION_PERMISSIONS } from '@/lib/transportation/constants';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { uuidSchema } from '@sms/validation';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, routeContext: RouteContext): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, TRANSPORTATION_PERMISSIONS.vehiclesManage);
    assertCsrf(request, context);
    const { id } = await routeContext.params;
    const input = vehicleDocumentSchema.parse(await readJson(request));
    return NextResponse.json(
      { document: await addVehicleDocument(context, uuidSchema.parse(id), input) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
