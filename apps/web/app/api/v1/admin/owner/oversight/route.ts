import { NextResponse } from 'next/server';
import { getOwnerOversight } from '@/lib/owner/oversight';
import { ownerOversightQuerySchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { parseQuery } from '@/lib/finance/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, OWNER_PERMISSIONS.oversightView);
    const query = parseQuery(ownerOversightQuerySchema, request);
    return NextResponse.json(
      { oversight: await getOwnerOversight(context, query.fiscalYear) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
