import { NextResponse } from 'next/server';
import { getOwnerHistory } from '@/lib/owner/oversight';
import { ownerHistoryQuerySchema } from '@/lib/owner/schemas';
import { OWNER_PERMISSIONS } from '@/lib/owner/constants';
import { parseQuery } from '@/lib/finance/http';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  try {
    const context = await requirePermission(request, OWNER_PERMISSIONS.reportView);
    return NextResponse.json(
      await getOwnerHistory(context, parseQuery(ownerHistoryQuerySchema, request)),
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
