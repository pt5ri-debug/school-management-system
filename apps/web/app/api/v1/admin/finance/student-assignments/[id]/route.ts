import { NextResponse } from 'next/server';
import { actOnStudentFeeAssignment } from '@/lib/finance/fee-structures';
import { studentFeeAssignmentActionSchema } from '@/lib/finance/schemas';
import { requirePermission } from '@/lib/security/authorization';
import { jsonError } from '@/lib/security/errors';
import { assertCsrf, assertSameOrigin, readJson } from '@/lib/security/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  try {
    assertSameOrigin(request);
    const auth = await requirePermission(request, 'finance.student_assignment.manage');
    assertCsrf(request, auth);
    const input = studentFeeAssignmentActionSchema.parse(await readJson(request));
    const { id } = await context.params;
    return NextResponse.json(
      { assignment: await actOnStudentFeeAssignment(auth, id, input.action, input.reason) },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
