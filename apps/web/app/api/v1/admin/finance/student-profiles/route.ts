import { NextResponse } from 'next/server';
import { upsertStudentFinanceProfile } from '@/lib/finance/fee-structures';
import { studentFinanceProfileSchema } from '@/lib/finance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const context = await requirePermission(request, 'finance.student_assignment.manage');
    assertCsrf(request, context);
    const input = studentFinanceProfileSchema.parse(await readJson(request));
    return NextResponse.json(
      { profile: await upsertStudentFinanceProfile(context, input) },
      {
        headers: { 'Cache-Control': 'no-store' },
      },
    );
  } catch (error) {
    return jsonError(error);
  }
}
