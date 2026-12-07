import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';
import { requirePermission } from '@/lib/security/authorization';
import { HR_PERMISSIONS } from '@/lib/hr/constants';
import { uuidSchema } from '@sms/validation';
import { z } from 'zod';
import { bootstrapHrDefaults } from '@/lib/hr/settings';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, HR_PERMISSIONS.settingsManage);
    assertCsrf(request, context);
    const { branchId } = z
      .object({ branchId: uuidSchema })
      .strict()
      .parse(await readJson(request));
    return NextResponse.json(
      { result: await bootstrapHrDefaults(context, branchId) },
      { status: 201, headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
